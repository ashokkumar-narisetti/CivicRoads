import { Prisma, type Complaint } from '@repo/database';
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon';
import { pointToLineDistance } from '@turf/point-to-line-distance';
import { validGeometry } from './boundary.service';

type Match = { id: string; boundaryVersion: string; covers: boolean; near: boolean };
type Resolution = {
  municipalityId?: string;
  wardId?: string;
  boundaryVersion?: string;
  wardBoundaryVersion?: string;
  review?: 'AMBIGUOUS' | 'UNMATCHED' | 'MANUAL_REVIEW';
  reason?: string;
};

export async function resolveJurisdiction(tx: Prisma.TransactionClient, c: Complaint): Promise<Resolution> {
  const { longitude: x, latitude: y } = c;
  const radius = c.locationAccuracyMeters ?? 0;
  if (
    !c.locationConfirmed ||
    ![x, y, radius].every(Number.isFinite) ||
    Math.abs(x) > 180 ||
    Math.abs(y) > 90 ||
    radius < 0
  )
    return { review: 'MANUAL_REVIEW', reason: 'Unconfirmed or invalid point' };

  // Concurrent routes share this lock. Boundary imports wait until selection finishes.
  await tx.$executeRaw`LOCK TABLE "Municipality","Ward" IN SHARE MODE`;
  const [spatial] = await tx.$queryRaw<{ path: string }[]>`
    SELECT set_config('search_path','pg_catalog,' || extnamespace::regnamespace::text || ',public',true) AS path
    FROM pg_extension WHERE extname='postgis'
    AND EXISTS (SELECT FROM pg_attribute WHERE attrelid='public."Municipality"'::regclass AND attname='shape' AND NOT attisdropped)`;
  async function matches(parent?: string): Promise<Match[]> {
    if (spatial) {
      const from = parent ? Prisma.sql`"Ward"` : Prisma.sql`"Municipality"`;
      const scope = parent ? Prisma.sql`AND "municipalityId"=${parent}` : Prisma.empty;
      return tx.$queryRaw<Match[]>`
        WITH point AS (SELECT ST_SetSRID(ST_MakePoint(${x}::float8,${y}::float8),4326) AS p)
        SELECT id,"boundaryVersion", ST_Covers(shape,p) AS covers,
          (${radius}::float8>0 AND ST_DWithin(ST_Boundary(shape)::geography,p::geography,${radius}::float8)) AS near
        FROM ${from},point WHERE "isActive" AND "boundaryVerified" ${scope}
          AND (ST_Covers(shape,p) OR (${radius}::float8>0 AND ST_DWithin(shape::geography,p::geography,${radius}::float8)))`;
    }
    const where = { isActive: true, boundaryVerified: true };
    const rows = parent
      ? await tx.ward.findMany({ where: { ...where, municipalityId: parent } })
      : await tx.municipality.findMany({ where });
    return rows.map((row) => {
      const shape = validGeometry(row.boundaryData);
      const rings = shape.type === 'Polygon' ? shape.coordinates : shape.coordinates.flat();
      return {
        id: row.id,
        boundaryVersion: row.boundaryVersion!,
        covers: booleanPointInPolygon([x, y], shape),
        near:
          radius > 0 &&
          rings.some(
            (r) =>
              pointToLineDistance([x, y], { type: 'LineString', coordinates: r }, { units: 'meters' }) <=
              radius,
          ),
      };
    });
  }
  return resolveMatches(matches);
}
export async function resolveMatches(matches: (parent?: string) => Promise<Match[]>): Promise<Resolution> {
  const cities = await matches();
  const covered = cities.filter((m) => m.covers);
  if (!covered.length) return { review: 'UNMATCHED', reason: 'No verified municipality covers point' };
  if (covered.length > 1) return { review: 'AMBIGUOUS', reason: 'Multiple municipalities cover point' };
  if (cities.some((m) => m.near))
    return { review: 'MANUAL_REVIEW', reason: 'Accuracy reaches municipal edge' };
  const city = covered[0];
  const result = { municipalityId: city.id, boundaryVersion: city.boundaryVersion };
  const wards = await matches(city.id);
  const hits = wards.filter((w) => w.covers);
  if (hits.length > 1) return { ...result, review: 'AMBIGUOUS', reason: 'Multiple wards cover point' };
  if (wards.some((w) => w.near))
    return { ...result, review: 'MANUAL_REVIEW', reason: 'Accuracy reaches ward edge' };
  return hits.length
    ? { ...result, wardId: hits[0].id, wardBoundaryVersion: hits[0].boundaryVersion }
    : result;
}
