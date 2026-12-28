import { Prisma } from '@repo/database';
import { modeChange, postalChange, indianPin, locationPoint } from '@repo/shared';
import { z } from 'zod';
import { prisma as db } from './complaint.service';
import { candidates } from './assignment.service';
import { districtConflict, postalOwner } from './routing-worker';
import { WorkflowError } from './workflow.service';
import { cacheKey, lookup, demoAllowed, provider, type Geo } from './geocoder';
type Tx = Prisma.TransactionClient;
const current = (tx: Tx) => tx.routingConfig.findFirstOrThrow({ orderBy: { version: 'desc' } });
const audit = (tx: Tx, actorId: string, event: string, targetId: string, reason: string) =>
  tx.authEvent.create({ data: { actorId, actorRole: 'ADMIN', event, targetId, reason, success: true } });
function academic() {
  if (!demoAllowed()) throw new WorkflowError('Postal routing is restricted to academic installations.', 403);
}
async function serialize(tx: Tx) {
  await tx.$executeRaw`LOCK TABLE "Municipality","PostalVersion","RoutingConfig" IN SHARE ROW EXCLUSIVE MODE`;
}
export async function configure(actor: string, input: unknown) {
  const x = modeChange.parse(input);
  if (x.mode === 'PIN_CODE_BASED') academic();
  return db.$transaction(async (tx) => {
    await serialize(tx);
    const active = await current(tx);
    if (active.version !== x.version || active.mode === x.mode)
      throw new WorkflowError('Refresh the current configuration.');
    if (x.mode === 'PIN_CODE_BASED') {
      if (
        !provider() ||
        !(await tx.postalVersion.count({ where: { effectiveTo: null, municipality: { isActive: true } } }))
      )
        throw new WorkflowError('Configure a provider and at least one active postal mapping.');
    } else if (!(await tx.municipality.count({ where: { isActive: true, boundaryVerified: true } })))
      throw new WorkflowError('Activate verified operational boundaries first.');
    const row = await tx.routingConfig.create({ data: { createdBy: actor, mode: x.mode, reason: x.reason } });
    await audit(tx, actor, 'ROUTING_MODE', String(row.version), x.reason);
    return row;
  });
}
export async function savePostal(actor: string, input: unknown) {
  academic();
  const x = postalChange.parse(input);
  return db.$transaction(async (tx) => {
    await serialize(tx);
    const { action, previousId, confirmed:_confirmed, ...data } = x;
    const last = await tx.postalVersion.findFirst({
      where: { postalCode: x.postalCode },
      orderBy: { effectiveFrom: 'desc' },
    });
    if (action === 'REGISTER' && last)
      throw new WorkflowError('PIN already registered. Use transfer or activation instead.');
    if (
      action !== 'REGISTER' &&
      (!last || last.id !== previousId || Boolean(last.effectiveTo) !== (action === 'ACTIVATE'))
    )
      throw new WorkflowError('Mapping has changed. Refresh to see the current owner.');
    if (last && (action === 'TRANSFER') === (last.municipalityId === x.municipalityId))
      throw new WorkflowError('Use Transfer to change the municipality.');
    if (
      action !== 'DEACTIVATE' &&
      !(await tx.municipality.count({ where: { id: x.municipalityId, isActive: true } }))
    )
      throw new WorkflowError('Select an active municipality.');
    const now = new Date(Math.max(Date.now(), (last?.effectiveFrom.getTime() ?? 0) + 1));
    if (last && !last.effectiveTo)
      await tx.postalVersion.update({ where: { id: last.id }, data: { effectiveTo: now, closedBy: actor } });
    const row =
      action === 'DEACTIVATE'
        ? last!
        : await tx.postalVersion.create({ data: { ...data, createdBy: actor, effectiveFrom: now } });
    await audit(tx, actor, 'POSTAL_' + action, row.id, x.reason);
    return { id: row.id, postalCode: x.postalCode, previousId: last?.id };
  });
}
const query = z.object({
  q: z.string().max(120).default(''),
  district: z.string().max(120).default(''),
  state: z.string().max(120).default(''),
  status: z.enum(['active', 'inactive', 'history', 'all']).default('all'),
  page: z.coerce.number().int().positive().max(100000).default(1),
});
export async function mappings(input: unknown) {
  const f = query.parse(input);
  return db.$queryRaw`SELECT v.*,m.name,m."isActive",a.name AS editor,coalesce(v."effectiveTo",v."effectiveFrom") AS updated,
staff.names,counts.total,counts.pending,counts.orders,
(SELECT count(*)::int FROM "RoutingJob" j JOIN "Complaint" c ON j."complaintId"=c.id WHERE j."postalCode"=v."postalCode" AND j."nextAt" IS NULL AND c."assignedOfficerId" IS NULL AND c.status NOT IN ('COMPLETED','REJECTED')) AS retryable
FROM "PostalVersion" v JOIN "Municipality" m ON m.id=v."municipalityId" JOIN "Admin" a ON a.id=coalesce(v."closedBy",v."createdBy")
CROSS JOIN LATERAL (SELECT coalesce(json_agg(o.name ORDER BY o.name),'[]'::json) names FROM "Officer" o WHERE m."isActive" AND o."municipalityId"=m.id AND o."wardId" IS NULL AND o.role='OFFICER' AND o."isActive" AND o."isAvailable" AND NOT o.suspended AND NOT o."onLeave") staff
CROSS JOIN LATERAL (SELECT count(*)::int total,count(*) FILTER(WHERE c.status NOT IN ('REJECTED','COMPLETED'))::int pending,count(w.id) FILTER(WHERE w."completedAt" IS NULL)::int orders FROM "Complaint" c LEFT JOIN "WorkOrder" w ON w."complaintId"=c.id WHERE c.id IN (SELECT "complaintId" FROM "RoutingAttempt" WHERE "mappingId"=v.id)) counts
WHERE (v."postalCode" LIKE '%'||${f.q}||'%' OR m.name ILIKE '%'||${f.q}||'%') AND v.state ILIKE '%'||${f.state}||'%' AND v.district ILIKE '%'||${f.district}||'%'
AND (${f.status}='history' OR NOT EXISTS (SELECT FROM "PostalVersion" n WHERE n."postalCode"=v."postalCode" AND n."effectiveFrom">v."effectiveFrom"))
AND (${f.status} NOT IN ('active','inactive') OR (v."effectiveTo" IS NULL)=(${f.status}='active'))
ORDER BY v."effectiveFrom" DESC,v.id LIMIT 20 OFFSET ${(f.page - 1) * 20}`;
}
export async function overview() {
  const [history, outcomes, recent, metrics, missing] = await Promise.all([
    db.routingConfig.findMany({ take: 12, orderBy: { version: 'desc' } }),
    db.routingJob.groupBy({ by: ['outcome'], _count: true }),
    db.routingAttempt.findMany({
      take: 12,
      orderBy: { createdAt: 'desc' },
      select: {
        outcome: true,
        postalCode: true,
        provider: true,
        createdAt: true,
        durationMs: true,
        cacheHit: true,
        job: { select: { configVersion: true, complaint: { select: { complaintCode: true } } } },
      },
    }),
    db.$queryRaw<
      object[]
    >`SELECT (SELECT count(distinct "postalCode")::int FROM "PostalVersion") registered,(SELECT count(*)::int FROM "PostalVersion" WHERE "effectiveTo" IS NULL) active,count(*)::int attempts,count("mappingId")::int identified,count("officerId")::int assignments,count(*) FILTER(WHERE outcome='TIMEOUT')::int timeouts,count(*) FILTER(WHERE outcome IN ('TIMEOUT','INVALID_RESPONSE','UNAVAILABLE','RATE_LIMITED'))::int failures,round(avg("cacheHit"::int)*100,1)::float8 AS "hitPercent",round(avg("durationMs"))::int AS "meanMs",
(SELECT count(*)::int FROM "RoutingJob" WHERE "nextAt" IS NOT NULL) pending,
(SELECT extract(epoch FROM clock_timestamp()-min("createdAt"))::int FROM "RoutingJob" WHERE "nextAt" IS NOT NULL) AS "oldestSeconds",
(SELECT count(distinct "postalCode")::int FROM "RoutingJob" WHERE outcome='UNREGISTERED') unmatched,
(SELECT count(*)::int FROM "RoutingJob" WHERE "nextAt" IS NULL AND outcome NOT IN ('ASSIGNED','MANUAL','CLOSED')) review,
(count(*)-count(distinct "complaintId"))::int retries FROM "RoutingAttempt"`,
    db.$queryRaw<
      { name: string }[]
    >`SELECT DISTINCT m.name FROM "PostalVersion" v JOIN "Municipality" m ON v."municipalityId"=m.id WHERE v."effectiveTo" IS NULL AND NOT EXISTS(SELECT FROM "Officer" o WHERE o."municipalityId"=m.id AND m."isActive" AND o.role='OFFICER' AND o."wardId" IS NULL AND o."isActive" AND o."isAvailable" AND NOT o.suspended AND NOT o."onLeave") LIMIT 30`,
  ]);
  return {
    config: history[0],
    history,
    academic: demoAllowed(),
    provider: provider()?.id,
    counts: metrics[0],
    outcomes,
    recent,
    missing,
  };
}
export async function simulatePostal(input: unknown) {
  academic();
  const start = Date.now();
  const point = z.union([z.object({ postalCode: indianPin }).strict(), locationPoint.strict()]).parse(input);
  const geo: Geo =
    'postalCode' in point
      ? { address: { postalCode: point.postalCode }, provider: 'Manual simulation', status: 'RESOLVED' }
      : await lookup(point);
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const { mapping, status } = geo.address.postalCode
        ? await postalOwner(tx, geo.address.postalCode)
        : { mapping: null, status: geo.status };
      const conflict = !('postalCode' in point) && districtConflict(geo.address);
      const eligible =
        !conflict && mapping?.municipality.isActive ? await candidates(tx, mapping.municipality.id) : [];
      return {
        point,
        geo,
        mapping,
        eligible,
        proposed: eligible[0]?.name,
        reason: conflict
          ? 'DISTRICT_REVIEW'
          : eligible.length
            ? 'Lowest active workload, then least recently assigned and officer ID.'
            : status === 'IDENTIFIED'
              ? 'NO_OFFICER_AVAILABLE'
              : status,
        ms: Date.now() - start,
      };
    },
    { isolationLevel: 'RepeatableRead' },
  );
}
export async function review(input: unknown) {
  const { outcome, pin, page } = z
    .object({
      outcome: z.string().max(40).optional(),
      pin: indianPin.optional(),
      page: z.coerce.number().int().positive().default(1),
    })
    .parse(input);
  return db.routingJob.findMany({
    where: {
      config: { mode: 'PIN_CODE_BASED' },
      outcome,
      postalCode: pin,
      complaint: { assignedOfficerId: null, status: { notIn: ['REJECTED', 'COMPLETED'] } },
    },
    orderBy: { createdAt: 'desc' },
    skip: (page - 1) * 20,
    take: 20,
    select: {
      complaintId: true,
      outcome: true,
      postalCode: true,
      address: true,
      attempts: true,
      nextAt: true,
      history: { orderBy: { createdAt: 'desc' }, take: 5 },
      complaint: {
        select: {
          complaintCode: true,
          latitude: true,
          longitude: true,
          locationAccuracyMeters: true,
          routingRevision: true,
        },
      },
    },
  });
}
export async function retry(actor: string, input: unknown) {
  academic();
  const { ids, reason } = z
    .object({ ids: z.array(z.string().uuid()).min(1).max(20), reason: z.string().trim().min(3).max(500) })
    .parse(input);
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Complaint" WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
    const changed = await tx.complaint.updateMany({
      where: {
        id: { in: ids },
        assignedOfficerId: null,
        locationConfirmed: true,
        status: { notIn: ['REJECTED', 'COMPLETED'] },
        routingJob: { config: { mode: 'PIN_CODE_BASED' }, nextAt: null },
      },
      data: { routingStatus: 'PENDING', routingReason: 'Administrator requested retry' },
    });
    if (changed.count !== ids.length)
      throw new WorkflowError('Refresh the queue. Only unresolved, idle postal jobs may be retried.');
    const p = provider();
    if (p) {
      // Refresh missing or invalid results only. A successful PIN can be remapped without another external call.
      const unresolved = await tx.complaint.findMany({
        where: { id: { in: ids }, routingJob: { postalCode: null } },
        select: { latitude: true, longitude: true },
      });
      if (unresolved.length)
        await tx.geoEntry.deleteMany({
          where: { key: { in: unresolved.map((point) => cacheKey(point, p)) } },
        });
    }
    await tx.routingJob.updateMany({
      where: { complaintId: { in: ids } },
      data: { attempts: 0, nextAt: new Date(), outcome: 'PENDING' },
    });
    await tx.authEvent.createMany({
      data: ids.map((targetId) => ({
        actorId: actor,
        actorRole: 'ADMIN',
        success: true,
        event: 'POSTAL_RETRY',
        targetId,
        reason,
      })),
    });
    return changed;
  });
}
