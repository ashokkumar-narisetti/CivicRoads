import { aggregate } from './dashboard.service';
import { AIStatus, RoutingStatus, Prisma } from '@repo/database';
import { z } from 'zod';
import type { Request } from 'express';
import { prisma as db } from './complaint.service';
import { cohort, line, summaryFields, metrics, local } from './portal.service';

const fields = {
  ...summaryFields,
  municipalityId: true,
  assignedOfficerId: true,
  routingStatus: true,
  routingReason: true,
  routingRevision: true,
  municipality: { select: { name: true, code: true } },
  assignedOfficer: { select: { name: true, employeeId: true } },
  imageUrl: true,
  locationAccuracyMeters: true,
  aiConfidence: true,
  processingTimeMs: true,
  inferenceTimeMs: true,
  modelVersion: true,
  workOrder: {
    select: {
      ...summaryFields.workOrder.select,
      contractor: { select: { name: true, vendorId: true } },
      instructions: true,
      engineerId: true,
      contractorId: true,
    },
  },
} as const;
const id = z.string().max(120).optional();
const extra = z.object({
  municipalityId: id,
  officerId: id,
  engineerId: id,
  contractorId: id,
  aiStatus: z.nativeEnum(AIStatus).optional(),
  routingStatus: z.nativeEnum(RoutingStatus).optional(),
  review: z.literal('true').optional(),
  orders: z.enum(['all', 'open', 'completed', 'overdue']).optional(),
});
export async function registry(req: Request, raw: unknown, paged = false) {
  const { where, f, period, orderBy } = cohort(req, raw, true);
  const { municipalityId, officerId, engineerId, contractorId, aiStatus, routingStatus, review, orders } =
    extra.parse(raw);
  Object.assign(where, { municipalityId, assignedOfficerId: officerId, aiStatus, routingStatus });
  if (review)
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      { OR: [{ routingStatus: { not: 'ASSIGNED' } }, { assignedOfficerId: null }] },
    ];
  if (orders || engineerId || contractorId) {
    const overdue = orders === 'overdue' || f.overdue === 'true';
    const assignedAt = orders ? (where.createdAt as { gte?: Date; lt: Date }) : undefined;
    if (orders) delete where.createdAt;
    where.workOrder = {
      is: {
        assignedAt,
        engineerId,
        contractorId,
        completedAt: overdue || orders === 'open' ? null : orders === 'completed' ? { not: null } : undefined,
        expectedAt: overdue ? { lt: new Date() } : undefined,
      },
    };
  }
  const skip = (f.page - 1) * f.size;
  const readPage = async () => {
    if (paged && skip >= 100) {
      const ids = await db.complaint.findMany({ where, orderBy, skip, take: f.size, select: { id: true } });
      return db.complaint.findMany({
        where: { ...where, id: { in: ids.map((x) => x.id) } },
        orderBy,
        select: fields,
      });
    }
    return db.complaint.findMany({
      where,
      orderBy,
      select: fields,
      ...(paged ? { skip: (f.page - 1) * f.size, take: f.size } : {}),
    });
  };
  const [records, count] = await Promise.all([
    readPage(),
    paged ? db.complaint.count({ where }) : Promise.resolve(0),
  ]);
  const rows = records.map((r) => {
    const base = line(r);
    return {
      ...base,
      cityLabel: r.municipality
        ? r.municipality.name + ' / ' + (r.municipality.code || r.municipalityId)
        : 'Unassigned',
      employeeId: r.assignedOfficer?.employeeId,
      vendorId: r.workOrder?.contractor?.vendorId,
      municipality: r.municipality?.name,
      verifiedMin: base.verified ?? (r.verifications[0]?.costConfirmed && !base.demo ? base.low : null),
      verifiedMax: base.verified ?? (r.verifications[0]?.costConfirmed && !base.demo ? base.high : null),
      municipalityId: r.municipalityId,
      officer: r.assignedOfficer?.name,
      officerId: r.assignedOfficerId,
      wardId: r.wardId,
      latitude: r.latitude,
      longitude: r.longitude,
      image: r.imageUrl,
      accuracy: r.locationAccuracyMeters,
      routing: r.routingStatus,
      reason: r.routingReason,
      revision: r.routingRevision,
      work: r.workOrder
        ? r.workOrder.completedAt
          ? 'Completed'
          : r.workOrder.startedAt
            ? 'In progress'
            : 'Assigned'
        : null,
      instructions: r.workOrder?.instructions,
      assignedAt: r.workOrder?.assignedAt,
      contractor: r.workOrder?.contractor?.name,
      contractorId: r.workOrder?.contractorId,
      model: r.modelVersion,
      confidence: r.aiConfidence,
      inference: r.inferenceTimeMs,
      processing: r.processingTimeMs,
      miss:
        r.verificationStatus === 'MODIFIED' &&
        r.potholeCount != null &&
        (r.verifications[0]?.potholeCount ?? 0) > r.potholeCount,
    };
  });
  return { rows, period, total: paged ? count : rows.length };
}
type Rows = Awaited<ReturnType<typeof registry>>['rows'];
const avg = (ns: (number | null)[]) => {
  const a = ns.filter((n): n is number => n != null);
  return a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : null;
};
function group(rows: Rows, key: (r: Rows[number]) => string) {
  const groups = new Map<string, Rows>();
  for (const r of rows) {
    const k = key(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return [...groups]
    .map(([name, a]) => {
      const done = a.filter((x) => x.status === 'COMPLETED').length;
      const costs = a.flatMap((x) => (x.actual == null ? [] : [Math.round(x.actual * 100)]));
      return {
        name,
        total: a.length,
        completed: done,
        open: a.filter((x) => !['COMPLETED', 'REJECTED'].includes(x.status)).length,
        actual: costs.length ? costs.reduce((s, x) => s + x, 0) / 100 : null,
        overdue: a.filter((x) => x.overdue).length,
        resolution: +((100 * done) / a.length).toFixed(1),
        detections: a.reduce((s, x) => s + (x.count ?? 0), 0),
        confidence: avg(a.map((x) => x.confidence)),
        latency: avg(a.map((x) => x.inference)),
        failed: a.filter((x) => x.ai === 'FAILED').length,
        unassigned: a.filter((x) => !x.officerId).length,
        latitude: a[0].latitude,
        longitude: a[0].longitude,
      };
    })
    .sort((a, b) => b.total - a.total);
}
export function analyse(rows: Rows) {
  const s = metrics(rows);
  const priced = rows.filter((x) => x.verifiedMin != null && x.verifiedMax != null);
  const sum = (k: 'verifiedMin' | 'verifiedMax') =>
    priced.length ? priced.reduce((total, x) => total + Math.round(x[k]! * 100), 0) / 100 : null;
  const pairs = rows.filter((x) => x.actual != null && x.verified != null);
  const success = rows.filter((x) => x.ai === 'COMPLETED'),
    failed = rows.filter((x) => x.ai === 'FAILED').length;
  const ai = {
    processed: success.length + failed,
    successful: success.length,
    failed,
    pending: rows.length - success.length - failed,
    potholes: success.reduce((s, x) => s + (x.count || 0), 0),
    meanConfidence: avg(success.map((x) => x.confidence)),
    inferenceMs: avg(success.map((x) => x.inference)),
    processingMs: avg(success.map((x) => x.processing)),
    zero: success.filter((x) => x.count === 0).length,
    multiple: success.filter((x) => (x.count || 0) > 1).length,
    confirmed: rows.filter((x) => x.verification === 'CONFIRMED').length,
    modified: rows.filter((x) => x.verification === 'MODIFIED').length,
    falsePositiveReports: rows.filter((x) => x.verification === 'INCORRECT_DETECTION').length,
    possibleMisses: rows.filter((x) => x.miss).length,
    models: [...new Set(success.map((x) => x.model).filter(Boolean))].join(', ') || null,
  };
  return {
    ...s,
    verifiedMin: sum('verifiedMin'),
    verifiedMax: sum('verifiedMax'),
    ai,
    unassigned: rows.filter((r) => !r.officerId).length,
    openOrders: s.orders - s.ordersDone,
    repairHours: avg(
      rows.map((x) => (x.assignedAt && x.completedAt ? (+x.completedAt - +x.assignedAt) / 3600000 : null)),
    ),
    actualMinusVerified: pairs.length
      ? pairs.reduce((s, r) => s + Math.round(r.actual! * 100) - Math.round(r.verified! * 100), 0) / 100
      : null,
    cities: group(rows, (r) => r.cityLabel),
    wards: group(rows, (r) => r.cityLabel + ' / ' + (r.ward || 'No ward')),
    officers: group(
      rows.filter((r) => r.officerId),
      (r) => r.officer + ' / ' + (r.employeeId || r.officerId),
    ),
    contractors: group(
      rows.filter((r) => r.contractorId),
      (r) => r.contractor + ' / ' + (r.vendorId || r.contractorId),
    ),
    outcomes: group(rows, (r) => r.verification),
    trends: group(rows, (r) => local(r.createdAt).toISODate()!).sort((a, b) => a.name.localeCompare(b.name)),
    points: group(rows, (r) => r.latitude.toFixed(3) + ', ' + r.longitude.toFixed(3)),
  };
}
export async function activity(req: Request, raw: unknown, paged = true, target?: string) {
  const { f, where, period } = cohort(req, raw, true);
  const { actor, event } = z.object({ actor: id, event: id }).parse(raw);
  const date = where.createdAt as Prisma.DateTimeFilter;
  const union = Prisma.sql`WITH logs AS (
SELECT id,"createdAt" dt,"actorId" actor,event,"targetId" target,previous,updated,reason,success FROM "AuthEvent"
UNION ALL SELECT id,"changedAt","changedBy",'STATUS_'||"newStatus"::text,"complaintId",to_jsonb("oldStatus"),to_jsonb("newStatus"),remarks,true FROM "ComplaintStatusLog"
UNION ALL SELECT id,"changedAt","changedBy",method::text,"complaintId",jsonb_build_array("previousMunicipalityId","previousWardId","previousOfficerId"),jsonb_build_array("newMunicipalityId","newWardId","newOfficerId"),reason,true FROM "ComplaintAssignmentHistory"
UNION ALL SELECT id,"createdAt","officerId",'VERIFY_'||status::text,"complaintId",null,null,null,true FROM "ComplaintVerification"
UNION ALL SELECT e.id,e."createdAt",e."officerId",e.action,w."complaintId",null,null,e.remarks,true FROM "WorkOrderEvent" e JOIN "WorkOrder" w ON e."workOrderId"=w.id
) SELECT l.*,coalesce(a.name,o.name,l.actor,'System') AS name,count(*) over()::int AS total FROM logs l LEFT JOIN "Admin" a ON l.actor=a.id LEFT JOIN "Officer" o ON l.actor=o.id
WHERE dt<(${date.lt}::timestamptz AT TIME ZONE 'UTC') ${date.gte ? Prisma.sql`AND dt>=(${date.gte}::timestamptz AT TIME ZONE 'UTC')` : Prisma.empty}
${target ? Prisma.sql`AND target=${target}` : Prisma.empty}
${event ? Prisma.sql`AND event ILIKE ${'%' + event + '%'}` : Prisma.empty}
${actor ? Prisma.sql`AND concat_ws(' ',actor,a.name,o.name) ILIKE ${'%' + actor + '%'}` : Prisma.empty}
${f.q ? Prisma.sql`AND concat_ws(' ',l.id,event,target,reason,actor,a.name,o.name) ILIKE ${'%' + f.q + '%'}` : Prisma.empty}
ORDER BY dt DESC,l.id ${paged ? Prisma.sql`LIMIT ${f.size} OFFSET ${(f.page - 1) * f.size}` : Prisma.empty}`;
  const rows = await db.$queryRaw<
    {
      id: string;
      dt: Date;
      name: string;
      event: string;
      target: string;
      previous: unknown;
      updated: unknown;
      reason: string;
      success: boolean;
      total: number;
    }[]
  >(union);
  return { rows, total: rows[0]?.total ?? 0, period };
}

export async function dashboard(req: Request, raw: unknown) {
  const parsed = extra.parse(raw);
  if (
    parsed.orders ||
    parsed.review ||
    parsed.engineerId ||
    parsed.contractorId ||
    parsed.aiStatus ||
    parsed.routingStatus
  )
    return analyse((await registry(req, raw)).rows);
  return (await aggregate(req, raw, true)).summary;
}
