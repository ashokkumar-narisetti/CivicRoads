import { hostedAcademic } from '../academic';
import { createHash, randomUUID } from 'node:crypto';
import { indianPin, locationPoint } from '@repo/shared';
import { z } from 'zod';
import axios from 'axios';
import { prisma as db } from './complaint.service';
export type Point = z.infer<typeof locationPoint>;
export type Address = {
  postalCode?: string;
  locality?: string;
  village?: string;
  town?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  formatted?: string;
  resolvedAt?: string;
};
export type Geo = {
  status: string;
  address: Address;
  provider: string;
  cacheHit?: boolean;
  retryMs?: number;
  providerMs?: number;
};
export const demoAllowed = () => hostedAcademic() ||
  process.env.NODE_ENV !== 'production' &&
  ['test', 'development'].includes(process.env.NODE_ENV ?? '') &&
  process.env.CIVIC_ENV === 'academic';
const transient = new Set(['TIMEOUT', 'RATE_LIMITED', 'UNAVAILABLE', 'INVALID_RESPONSE', 'BUSY']);
export const temporary = (g: Geo) => transient.has(g.status);
const field = z.string().trim().max(600).optional();
const wire = z.object({
  display_name: field,
  address: z.object({
    postcode: field,
    village: field,
    hamlet: field,
    locality: field,
    neighbourhood: field,
    suburb: field,
    town: field,
    city: field,
    county: field,
    state_district: field,
    district: field,
    state: field,
    country: field,
    country_code: field,
  }),
});
export function extract(raw: unknown): Pick<Geo, 'status' | 'address'> {
  const parsed = wire.safeParse(raw);
  if (!parsed.success) return { status: 'INVALID_RESPONSE', address: {} };
  const { address: a, display_name: formatted } = parsed.data;
  const address: Address = {
    village: a.village,
    locality: a.locality || a.suburb || a.neighbourhood || a.village || a.hamlet || a.town || a.city,
    town: a.town,
    city: a.city,
    district: a.state_district || a.district || a.county,
    state: a.state,
    country: a.country,
    countryCode: a.country_code?.toUpperCase(),
    formatted,
    resolvedAt: new Date().toISOString(),
  };
  const pin = a.postcode;
  const status =
    address.countryCode !== 'IN'
      ? 'UNSUPPORTED_COUNTRY'
      : !pin
        ? 'MISSING_PIN'
        : !indianPin.safeParse(pin).success
          ? 'INVALID_PIN'
          : 'RESOLVED';
  if (status === 'RESOLVED') address.postalCode = pin;
  return { status, address };
}
export interface GeocodingProvider {
  id: string;
  endpoint: string;
  request: (point: Point | string) => Promise<unknown>;
}
export function provider(): GeocodingProvider | undefined {
  const env = process.env;
  try {
    const url = new URL(env.GEOCODER_URL || '');
    const local = url.hostname === '127.0.0.1' && env.NODE_ENV === 'test';
    const agent = env.GEOCODER_AGENT;
    if (
      (!local && url.protocol !== 'https:') ||
      !agent ||
      agent.length < 10 ||
      !/^[ -~]+$/.test(agent) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return;
    if (
      url.hostname.replace(/\.$/, '') === 'nominatim.openstreetmap.org' &&
      env.PUBLIC_OSM_POLICY_ACCEPTED !== 'true'
    )
      return;
    const id = local ? 'Controlled fixture' : 'Nominatim / ' + url.hostname;
    return {
      id,
      endpoint: url.href,
      async request(point) {
        const search = typeof point === 'string';
        const params = search ? { q: point, limit: 1 } : { lat: point.latitude, lon: point.longitude };
        const r = await axios.get(
          new URL(search ? 'search' : 'reverse', url.href.replace(/\/?$/, '/')).href,
          {
            params: { ...params, format: 'jsonv2', addressdetails: 1 },
            headers: { 'User-Agent': agent },
            maxRedirects: 0,
            maxContentLength: 65536,
            timeout: Math.min(10000, Math.max(250, Number(env.GEOCODER_TIMEOUT_MS) || 3500)),
            signal: AbortSignal.timeout(11000),
          },
        );
        return r.data;
      },
    };
  } catch {
    return undefined;
  }
}
function failure(e: unknown) {
  if (!axios.isAxiosError(e)) return { status: 'UNAVAILABLE' };
  const value = e.response?.headers['retry-after'];
  const retryMs = Number(value) * 1000 || Date.parse(value) - Date.now();
  return {
    status:
      e.response?.status === 429
        ? 'RATE_LIMITED'
        : ['ECONNABORTED', 'ETIMEDOUT', 'ERR_CANCELED'].includes(e.code ?? '')
          ? 'TIMEOUT'
          : 'UNAVAILABLE',
    retryMs: Number.isFinite(retryMs) && retryMs > 0 ? Math.min(retryMs, 31536000000) : undefined,
  };
}
const inflight = new Map<string, Promise<Geo>>();
// Cross-process lease. No database transaction spans a provider call.
async function request(p: GeocodingProvider, point: Point | string, key: string): Promise<Geo> {
  const provider = p.id;
  const cached = await db.geoEntry.findUnique({ where: { key } });
  if (cached?.value && cached.expires > new Date())
    return { ...(cached.value as unknown as Geo), cacheHit: true };
  const lease = randomUUID();
  const acquired =
    await db.$executeRaw`INSERT INTO "GeoEntry"(key,expires,lease) VALUES ('provider-slot',clock_timestamp()+interval '20 seconds',${lease})
ON CONFLICT(key) DO UPDATE SET lease=excluded.lease,expires=excluded.expires WHERE "GeoEntry".expires<=clock_timestamp()`;
  if (!acquired) {
    const slot = await db.geoEntry.findUnique({ where: { key: 'provider-slot' } });
    return {
      status: 'BUSY',
      provider,
      address: {},
      retryMs: Math.max(1200, (slot?.expires.getTime() || 0) - Date.now()),
    };
  }
  let result: Geo;
  const started = performance.now();
  try {
    const raw = await p.request(point);
    if (typeof point === 'string') {
      const first = z.array(z.object({ lat: z.string(), lon: z.string() })).safeParse(raw);
      const hit = first.success && first.data[0];
      result = {
        provider,
        status: hit ? 'FOUND' : 'NOT_FOUND',
        address: hit ? { formatted: hit.lat + ',' + hit.lon } : {},
      };
    } else result = { provider, ...extract(raw) };
  } catch (e) {
    result = { provider, address: {}, ...failure(e) };
  }
  const providerMs = performance.now() - started;
  const ttl = temporary(result)
    ? Math.max(1200, result.retryMs || 0)
    : Math.min(86400, Math.max(1, Number(process.env.GEOCODER_TTL_SECONDS) || 3600)) * 1000;
  const data = { value: JSON.parse(JSON.stringify(result)), expires: new Date(Date.now() + ttl) };
  await db.$transaction([
    db.geoEntry.upsert({ where: { key }, create: { key, ...data }, update: data }),
    db.$executeRaw`UPDATE "GeoEntry" SET lease=NULL,expires=clock_timestamp()+${Math.max(1100, result.retryMs || 0)}::float8*interval '1 millisecond' WHERE key='provider-slot' AND lease=${lease}`,
  ]);
  return { ...result, cacheHit: false, providerMs };
}
export function cacheKey(point: Point | string, p: GeocodingProvider) {
  const key = createHash('sha256')
    .update(
      JSON.stringify([
        p.endpoint,
        process.env.GEOCODER_CACHE_VERSION,
        typeof point === 'string' ? point : [point.latitude, point.longitude],
      ]),
    )
    .digest('hex');
  return key;
}
export async function lookup(point: Point | string, p = provider()): Promise<Geo> {
  if (!p) return { status: 'CONFIGURATION', address: {}, provider: 'Unavailable' };
  if (typeof point !== 'string' && (point.accuracy ?? 0) > 100)
    return { status: 'LOCATION_UNCERTAIN', provider: p.id, address: {} };
  const key = cacheKey(point, p);
  const pending = inflight.get(key);
  if (pending) return pending;
  const work = request(p, point, key).finally(() => inflight.delete(key));
  inflight.set(key, work);
  return work;
}
