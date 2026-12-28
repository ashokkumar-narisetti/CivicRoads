import { hostedAcademic } from '../academic';
import { recoverAI } from './recover-ai';
import { randomUUID } from 'node:crypto';
import { Prisma } from '@repo/database';
import { prisma as db } from './complaint.service';
import { demoAllowed, lookup, temporary, type Geo } from './geocoder';
import { routeComplaint } from './assignment.service';
import { reminders } from './notification.service';

let ready: boolean | undefined;
export async function installed() {
  if (ready === undefined) {
    const [r] = await db.$queryRaw<
      { installed: boolean }[]
    >`SELECT to_regclass('public."RoutingJob"') IS NOT NULL installed`;
    ready = r.installed;
  }
  return ready;
}
export function districtConflict(address: { district?: string; state?: string }) {
  if (process.env.CIVIC_LOCAL !== '1' && !hostedAcademic()) return false;
  const normalize = (s = '') =>
    s
      .toLowerCase()
      .replace(/district/g, '')
      .replace(/[^a-z]/g, '');
  return normalize(address.district) !== 'medchalmalkajgiri' || normalize(address.state) !== 'telangana';
}
export async function postalOwner(tx: Prisma.TransactionClient, postalCode: string) {
  const mapping = await tx.postalVersion.findFirst({
    where: { postalCode, effectiveTo: null },
    select: {
      id: true,
      displayName: true,
      municipality: { select: { id: true, name: true, isActive: true } },
    },
  });
  return {
    mapping,
    status: !mapping
      ? 'UNREGISTERED'
      : !mapping.municipality.isActive
        ? 'INACTIVE_MUNICIPALITY'
        : 'IDENTIFIED',
  };
}
const safe = (e: unknown) =>
  console.error(
    JSON.stringify({
      event: 'routing_storage_error',
      cause: e instanceof Prisma.PrismaClientKnownRequestError ? e.code : 'processing',
    }),
  );
const maximum = 4;
export async function runJob(code?: string) {
  const start = Date.now(),
    lease = randomUUID();
  const [claim] = await db.$queryRaw<{ complaintId: string }[]>`WITH chosen AS (
SELECT j."complaintId" FROM "RoutingJob" j JOIN "Complaint" c ON c.id=j."complaintId"
WHERE j."nextAt"<=clock_timestamp() ${code ? Prisma.sql`AND c."complaintCode"=${code}` : Prisma.empty}
ORDER BY j."nextAt" LIMIT 1 FOR UPDATE OF j SKIP LOCKED)
UPDATE "RoutingJob" j SET lease=${lease},"nextAt"=clock_timestamp()+interval '45 seconds',outcome='PROCESSING',attempts=attempts+1 FROM chosen WHERE j."complaintId"=chosen."complaintId" RETURNING j."complaintId"`;
  if (!claim) return false;
  const { complaintId } = claim;
  const job = await db.routingJob.findUniqueOrThrow({
    where: claim,
    include: {
      config: true,
      complaint: {
        select: {
          latitude: true,
          longitude: true,
          locationAccuracyMeters: true,
          complaintCode: true,
          routingStatus: true,
          assignedOfficerId: true,
          status: true,
        },
      },
    },
  });
  const c = job.complaint,
    postal = job.config.mode === 'PIN_CODE_BASED';
  const where = { complaintId, lease };
  if (job.lease !== lease) return false;
  if (c.assignedOfficerId || c.routingStatus !== 'PENDING' || ['REJECTED', 'COMPLETED'].includes(c.status)) {
    await db.routingJob.updateMany({ where, data: { lease: null, nextAt: null, outcome: 'CLOSED' } });
    return false;
  }
  if (job.attempts > maximum) {
    await db.$transaction(async (tx) => {
      const changed = await tx.complaint.updateMany({
        where: {
          id: complaintId,
          routingStatus: 'PENDING',
          assignedOfficerId: null,
          status: { notIn: ['COMPLETED', 'REJECTED'] },
        },
        data: { routingStatus: 'MANUAL_REVIEW', routingReason: 'Retry limit reached' },
      });
      if (!changed.count) return;
      await tx.routingJob.update({
        where: { complaintId, lease },
        data: { outcome: 'EXHAUSTED', lease: null, nextAt: null },
      });
      await tx.routingAttempt.create({
        data: { id: lease, complaintId, outcome: 'EXHAUSTED', durationMs: Date.now() - start },
      });
    });
    return false;
  }
  const geo: Geo = !postal
    ? { status: 'BOUNDARY', provider: 'PostGIS', address: {} }
    : !demoAllowed()
      ? { status: 'CONFIGURATION', address: {}, provider: 'Disabled' }
      : await lookup({ latitude: c.latitude, longitude: c.longitude, accuracy: c.locationAccuracyMeters });
  const postalCode = geo.address.postalCode;
  let mappingId: string | undefined,
    outcome = geo.status;
  async function record(tx: Prisma.TransactionClient, officerId: string | null, nextAt: Date | null = null) {
    const durationMs = Date.now() - start;
    const saved = await tx.routingJob.updateMany({
      where,
      data: {
        lease: null,
        nextAt,
        outcome,
        postalCode: postalCode ?? null,
        address: JSON.parse(JSON.stringify(geo.address)),
      },
    });
    if (!saved.count) throw Error('Lease changed');
    await tx.routingAttempt.create({
      data: {
        id: lease,
        complaintId,
        outcome,
        postalCode,
        mappingId,
        officerId,
        provider: geo.provider,
        cacheHit: geo.cacheHit,
        durationMs,
      },
    });
  }
  if (temporary(geo) && job.attempts < maximum) {
    const delay =
      Math.max(geo.retryMs ?? 0, 2000 * 2 ** (job.attempts - 1)) + Math.floor(Math.random() * 500);
    await db.$transaction((tx) => record(tx, null, new Date(Date.now() + delay)));
  } else {
    await routeComplaint(db, c.complaintCode, undefined, {
      postal,
      async resolve(tx) {
        await tx.$executeRaw`LOCK TABLE "Municipality","PostalVersion" IN SHARE MODE`;
        if (postalCode && demoAllowed()) {
          const r = await postalOwner(tx, postalCode);
          mappingId = r.mapping?.id;
          if (districtConflict(geo.address)) {
            outcome = 'DISTRICT_REVIEW';
            return { review: 'MANUAL_REVIEW', reason: outcome };
          }
          outcome = r.status;
          if (r.mapping?.municipality.isActive) return { municipalityId: r.mapping.municipality.id };
        }
        return { review: outcome === 'UNREGISTERED' ? 'UNMATCHED' : 'MANUAL_REVIEW', reason: outcome };
      },
      async finish(tx, status, officerId) {
        if (!postal || outcome === 'IDENTIFIED') outcome = status;
        await record(tx, officerId);
      },
    });
    if (outcome === 'ASSIGNED') await reminders({ complaintCode: c.complaintCode }).catch(safe);
  }
  console.info(
    JSON.stringify({
      event: 'routing_attempt',
      correlationId: lease,
      mode: job.config.mode,
      outcome,
      attempt: job.attempts,
      ms: Date.now() - start,
      cacheHit: geo.cacheHit,
      providerMs: geo.providerMs,
    }),
  );
  return true;
}
export async function dispatch(code: string) {
  if (!(await installed())) return routeComplaint(db, code);
  const job = await db.routingJob.findFirst({
    where: { complaint: { complaintCode: code } },
    select: { config: { select: { mode: true } } },
  });
  if (!job) return routeComplaint(db, code);
  if (job.config.mode === 'BOUNDARY_BASED') return runJob(code);
  void runJob(code).catch(safe);
}
export function startWorker() {
  let running = false,
    cycle = 0;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      if (await installed()) {
        await runJob();
        if (++cycle % 30 === 0 && process.env.RECOVER_AI === '1') await recoverAI(db);
        if (cycle % 150 === 0)
          await db.geoEntry.deleteMany({
            where: { expires: { lt: new Date() }, key: { not: 'provider-slot' } },
          });
      }
    } catch (e) {
      safe(e);
    } finally {
      running = false;
    }
  }, 2000);
  timer.unref();
  return timer;
}
