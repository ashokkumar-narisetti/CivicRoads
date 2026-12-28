import { Prisma, type BoundaryVersion } from '@repo/database';
import { boundaryTarget, draft } from '@repo/shared';
import { z } from 'zod';
import { prisma } from './complaint.service';
import { WorkflowError } from './workflow.service';
import { validGeometry } from './boundary.service';
import { digest } from './auth.service';
import { resolveMatches } from './jurisdiction.service';
import { candidates } from './assignment.service';
type Tx = Prisma.TransactionClient;
type Target = z.infer<typeof boundaryTarget>;
type Projection = {
  area: number;
  perimeter: number;
  added: number;
  removed: number;
  inside: number;
  unresolved: number;
  orders: number;
  changed: number;
  previous: unknown;
  prior: string | null;
};
export function spatial<T>(fn: (tx: Tx) => Promise<T>, write = false) {
  return prisma.$transaction(
    async (tx) => {
      if (write)
        await tx.$executeRaw`LOCK TABLE "Municipality","Ward","BoundaryVersion" IN SHARE ROW EXCLUSIVE MODE`;
      else await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      const [extension] = await tx.$queryRaw<
        unknown[]
      >`SELECT set_config('search_path','pg_catalog,'||extnamespace::regnamespace::text||',public',true) FROM pg_extension WHERE extname='postgis' AND EXISTS(SELECT FROM pg_attribute WHERE attrelid='public."BoundaryVersion"'::regclass AND attname='shape' AND NOT attisdropped)`;
      if (!extension)
        throw new WorkflowError('Enable PostGIS and spatial columns for boundary management.', 503);
      return fn(tx);
    },
    { timeout: 30000, isolationLevel: write ? 'ReadCommitted' : 'RepeatableRead' },
  );
}
const scope = (demo: boolean) => (demo ? Prisma.sql`category='DEMO'` : Prisma.sql`category<>'DEMO'`);
export async function inspect(tx: Tx, input: Target, remove = false, compare?: string) {
  const { municipalityId: m, wardId, geometry, category } = input,
    w = wardId ?? null,
    demo = category === 'DEMO';
  if (
    !(await tx.municipality.count({ where: { id: m, isActive: true } })) ||
    (w && !(await tx.ward.count({ where: { id: w, municipalityId: m, isActive: true } })))
  )
    throw new WorkflowError('Select an active municipality and its own active ward.', 400);
  try {
    validGeometry(geometry);
  } catch {
    throw new WorkflowError(
      'Invalid topology. Check crossings, repeated points, holes and polygon parts.',
      400,
    );
  }
  const shape = Prisma.sql`ST_SetSRID(ST_GeomFromGeoJSON(${JSON.stringify(geometry)}::text),4326)`;
  const [check] = await tx.$queryRaw<
    { ok: boolean }[]
  >`SELECT ST_IsValid(g) AND NOT ST_IsEmpty(g) AND ST_Area(g::geography)>0 ok FROM (SELECT ${shape} g)t`;
  if (!check.ok) throw new WorkflowError('Invalid polygon or zero area. Check vertices and holes.', 400);
  const active = Prisma.sql`status='ACTIVE' AND ${scope(demo)}`;
  if (compare && !(await tx.boundaryVersion.count({ where: { id: compare, municipalityId: m, wardId: w } })))
    throw new WorkflowError('Compare versions of the same jurisdiction.', 400);
  const peer = w
    ? Prisma.sql`b."municipalityId"=${m} AND b."wardId" IS NOT NULL AND b."wardId"<>${w}`
    : Prisma.sql`b."wardId" IS NULL AND b."municipalityId"<>${m}`;
  const conflicts = await tx.$queryRaw<
    { message: string; geometry: unknown }[]
  >`WITH target AS (SELECT ${shape} g)
SELECT (CASE WHEN ${peer} THEN CASE WHEN ST_Equals(b.shape,g) THEN 'Duplicate of ' ELSE 'Interior overlaps ' END
ELSE CASE WHEN ${!!w} THEN 'Outside parent ' ELSE 'Would exclude ward ' END END)||coalesce(a."wardName",c.name) message,b.geometry
FROM (SELECT * FROM "BoundaryVersion" WHERE ${active}) b CROSS JOIN target
JOIN "Municipality" c ON c.id=b."municipalityId" LEFT JOIN "Ward" a ON a.id=b."wardId"
WHERE (NOT ${remove} AND (${peer}) AND b.shape && g AND ST_Relate(b.shape,g,'2********')) OR
(b."municipalityId"=${m} AND ${w ? Prisma.sql`b."wardId" IS NULL AND NOT ${remove} AND NOT ST_CoveredBy(g,b.shape)` : Prisma.sql`b."wardId" IS NOT NULL AND (${remove} OR NOT ST_CoveredBy(b.shape,g))`}) LIMIT 25`;
  if (
    w &&
    !remove &&
    !(await tx.boundaryVersion.count({
      where: { municipalityId: m, wardId: null, status: 'ACTIVE', category: demo ? 'DEMO' : { not: 'DEMO' } },
    }))
  )
    conflicts.push({
      message: 'Activate the parent municipality in this environment first.',
      geometry: null,
    });
  const [stats] = await tx.$queryRaw<Projection[]>`WITH target AS (SELECT ${shape} g), pair AS (
SELECT g,CASE WHEN ${remove} THEN ST_SetSRID('POLYGON EMPTY'::geometry,4326) ELSE g END next,
coalesce(shape,ST_SetSRID('POLYGON EMPTY'::geometry,4326)) old,geometry AS previous,id prior FROM target LEFT JOIN "BoundaryVersion"
ON "municipalityId"=${m} AND "wardId" IS NOT DISTINCT FROM ${w}::text AND ${compare ? Prisma.sql`id=${compare}` : active})
SELECT ST_Area(g::geography)/1e6 area,ST_Perimeter(g::geography)/1000 perimeter,
ST_Area(ST_Difference(next,old)::geography)/1e6 added, ST_Area(ST_Difference(old,next)::geography)/1e6 removed,previous,prior,counts.*
FROM pair CROSS JOIN LATERAL (SELECT count(*) FILTER(WHERE ST_Covers(g,p))::int inside,
count(*) FILTER(WHERE status NOT IN ('COMPLETED','REJECTED'))::int unresolved,
count(*) FILTER(WHERE EXISTS(SELECT FROM "WorkOrder" o WHERE o."complaintId"=points.id AND o."completedAt" IS NULL))::int orders,
count(*) FILTER(WHERE ST_Covers(next,p)<>ST_Covers(old,p))::int changed FROM
(SELECT id,status,ST_SetSRID(ST_MakePoint(longitude,latitude),4326) p FROM "Complaint" WHERE "locationConfirmed")points WHERE ST_Covers(g,p) OR ST_Covers(old,p))counts`;
  const staff = await tx.officer.findMany({
    select: { name: true, employeeId: true },
    orderBy: { id: 'asc' },
    where: { municipalityId: m, role: 'OFFICER', ...(w ? { OR: [{ wardId: w }, { wardId: null }] } : {}) },
  });
  const districts = await tx.ward.findMany({
    select: { wardName: true },
    orderBy: { id: 'asc' },
    where: { municipalityId: m, id: w ?? undefined, isActive: true },
  });
  if (!remove && !compare && stats.prior && stats.added === 0 && stats.removed === 0)
    conflicts.push({
      message: 'Duplicate of current active coverage. Change the proposed geometry.',
      geometry: stats.previous,
    });
  return {
    ...stats,
    officers: staff.length,
    wards: districts.length,
    officerNames: staff.map((s) => s.name + ' / ' + s.employeeId),
    wardNames: districts.map((d) => d.wardName),
    conflicts,
  };
}
export async function version(tx: Tx, id: string) {
  const v = await tx.boundaryVersion.findUnique({ where: { id } });
  if (!v) throw new WorkflowError('Boundary version unavailable.', 404);
  return v;
}
function log(tx: Tx, actorId: string, targetId: string, event: string, reason: string) {
  return tx.authEvent.create({
    data: { actorId, targetId, event: 'BOUNDARY_' + event, actorRole: 'ADMIN', success: true, reason },
  });
}
export async function save(tx: Tx, actor: string, data: z.infer<typeof draft>) {
  const { municipalityId, wardId = null, documentDate, basedOnId } = data;
  const where = { municipalityId, wardId };
  if (basedOnId && !(await tx.boundaryVersion.count({ where: { ...where, id: basedOnId } })))
    throw new WorkflowError('Choose a version of the same jurisdiction.');
  await inspect(tx, data);
  const last = await tx.boundaryVersion.aggregate({ where, _max: { version: true } });
  const v = await tx.boundaryVersion.create({
    data: {
      ...data,
      version: (last._max.version ?? 0) + 1,
      documentDate: documentDate ? new Date(documentDate) : null,
      createdBy: actor,
      updatedBy: actor,
    },
  });
  await log(tx, actor, v.id, 'DRAFT', data.reason);
  return v;
}
export async function impact(tx: Tx, v: BoundaryVersion) {
  const result = await inspect(tx, boundaryTarget.parse(v), v.status === 'ACTIVE');
  return { ...result, confirmation: digest(JSON.stringify([v.id, v.updatedAt, result])) };
}
export const transition = z.object({
  action: z.enum(['SUBMIT', 'VERIFY', 'ACTIVATE', 'DEACTIVATE', 'ARCHIVE']),
  remarks: z.string().trim().min(3).max(500),
  confirmation: z.string().optional(),
  confirmed: z.literal(true).optional(),
});
export async function change(tx: Tx, id: string, actor: string, input: z.infer<typeof transition>) {
  const v = await version(tx, id),
    { action, remarks } = input;
  const states = {
    SUBMIT: ['DRAFT'],
    VERIFY: ['PENDING_VERIFICATION'],
    ACTIVATE: ['VERIFIED'],
    DEACTIVATE: ['ACTIVE'],
    ARCHIVE: ['DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'INACTIVE'],
  };
  if (!states[action].includes(v.status))
    throw new WorkflowError('Refresh version history and check the current status.');
  const status = (
    {
      SUBMIT: 'PENDING_VERIFICATION',
      VERIFY: 'VERIFIED',
      ACTIVATE: 'ACTIVE',
      DEACTIVATE: 'INACTIVE',
      ARCHIVE: 'ARCHIVED',
    } as const
  )[action];
  if (action !== 'ARCHIVE') {
    if (v.category === 'OFFICIAL' && (!v.reference || !v.documentDate) && action !== 'DEACTIVATE')
      throw new WorkflowError('Add an authoritative reference and document date.');
    const result = await impact(tx, v);
    if (result.conflicts.length) throw new WorkflowError(result.conflicts[0].message);
    if (action === 'ACTIVATE' || action === 'DEACTIVATE') {
      if (!input.confirmed || result.confirmation !== input.confirmation)
        throw new WorkflowError('Review the latest impact and confirm again.');
      const activate = action === 'ACTIVATE';
      if (activate && result.prior) {
        await tx.boundaryVersion.update({
          where: { id: result.prior },
          data: { status: 'INACTIVE', updatedBy: actor },
        });
        await log(tx, actor, result.prior, 'SUPERSEDED', 'Replaced by ' + id);
      }
      if (v.category !== 'DEMO') {
        const data = activate
          ? {
              boundaryVerified: true,
              boundaryVersion: id,
              boundarySource: v.category + ' / ' + v.description,
              boundaryData: v.geometry as Prisma.InputJsonValue,
            }
          : {
              boundaryVerified: false,
              boundaryVersion: null,
              boundarySource: null,
              boundaryData: Prisma.DbNull,
            };
        if (v.wardId) await tx.ward.update({ where: { id: v.wardId }, data });
        else await tx.municipality.update({ where: { id: v.municipalityId }, data });
      }
    }
  }
  await log(tx, actor, id, action, remarks);
  return tx.boundaryVersion.update({
    where: { id },
    data: {
      status,
      updatedBy: actor,
      ...(action === 'VERIFY'
        ? { verifiedBy: actor, verifiedAt: new Date(), verificationRemarks: remarks }
        : {}),
      ...(action === 'ACTIVATE' ? { activatedBy: actor, activatedAt: new Date() } : {}),
    },
  });
}

export const scenario = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000),
  demo: z.boolean(),
  ids: z.array(z.string().max(120)).max(25),
});
type Hit = {
  kind: string;
  id: string;
  boundaryVersion: string;
  name: string;
  version: number;
  category: string;
  covers: boolean;
  near: boolean;
};
export async function simulate(tx: Tx, s: z.infer<typeof scenario>) {
  const ids = [...new Set(s.ids)];
  const selected = !ids.length ? [] : await tx.boundaryVersion.findMany({
    where: { id: { in: ids } },
    select: { status: true, category: true },
  });
  if (
    selected.length !== ids.length ||
    selected.some((v) => (v.category === 'DEMO') !== s.demo || ['ARCHIVED', 'INACTIVE'].includes(v.status))
  )
    throw new WorkflowError('Choose current or draft versions in the same environment.', 400);
  const matches: Hit[] = [];
  const chosen = ids.length ? Prisma.sql`id IN (${Prisma.join(ids)})` : Prisma.sql`false`;
  const result = await resolveMatches(async (parent) => {
    const hits = await tx.$queryRaw<
      Hit[]
    >`WITH point AS (SELECT ST_SetSRID(ST_MakePoint(${s.longitude}::float8,${s.latitude}::float8),4326) p),
picked AS (SELECT "municipalityId","wardId" FROM "BoundaryVersion" WHERE ${chosen})
SELECT CASE WHEN w.id IS NULL THEN 'Municipality' ELSE 'Ward' END kind,coalesce(w.id,m.id) id,coalesce(w."wardName",m.name) name,b.id "boundaryVersion",b.category::text,b.version,ST_Covers(b.shape,p) covers,
(${s.accuracy}::float8>0 AND ST_DWithin(ST_Boundary(b.shape)::geography,p::geography,${s.accuracy}::float8)) near
FROM (SELECT * FROM "BoundaryVersion" x WHERE ${scope(s.demo)} AND (${chosen} OR (status='ACTIVE' AND NOT EXISTS(SELECT FROM picked d WHERE d."municipalityId"=x."municipalityId" AND d."wardId" IS NOT DISTINCT FROM x."wardId")))) b
JOIN "Municipality" m ON b."municipalityId"=m.id LEFT JOIN "Ward" w ON b."wardId"=w.id CROSS JOIN point
WHERE m."isActive" AND ${parent ? Prisma.sql`w."isActive" AND m.id=${parent}` : Prisma.sql`b."wardId" IS NULL`}
AND (ST_Covers(b.shape,p) OR (${s.accuracy}::float8>0 AND ST_DWithin(b.shape::geography,p::geography,${s.accuracy}::float8)))`;
    matches.push(...hits);
    return hits;
  });
  const eligible =
    result.municipalityId && !result.review ? await candidates(tx, result.municipalityId, result.wardId) : [];
  return {
    ...result,
    matches,
    eligible,
    proposed: eligible[0]?.name ?? null,
    reason:
      result.reason ??
      (eligible.length
        ? 'Lowest active workload, then least recently assigned and officer ID.'
        : 'No eligible officer. Administrative review required.'),
  };
}

// Preview each feature against the same active snapshot and check the valid rows in pairs.
export async function previewFile(tx: Tx, items: Target[]) {
  const results: { review?: Awaited<ReturnType<typeof inspect>>; error?: string }[] = [];
  for (const item of items) {
    try {
      results.push({ review: await inspect(tx, item) });
    } catch (e) {
      if (!(e instanceof WorkflowError)) throw e;
      results.push({ error: e.message });
    }
  }
  const valid = items.map((item, i) => ({ ...item, i })).filter((item) => results[item.i].review);
  if (valid.length > 1) {
    const pairs = await tx.$queryRaw<{ a: number; b: number }[]>`WITH features AS MATERIALIZED (
SELECT i,"municipalityId" m,"wardId" w,ST_SetSRID(ST_GeomFromGeoJSON(geometry::text),4326) g
FROM jsonb_to_recordset(${JSON.stringify(valid)}::jsonb) AS f(i int,"municipalityId" text,"wardId" text,geometry jsonb))
SELECT a.i a,b.i b FROM features a JOIN features b ON a.i<b.i
WHERE ((a.w IS NULL AND b.w IS NULL) OR (a.w IS NOT NULL AND b.w IS NOT NULL AND a.m=b.m))
AND a.g && b.g AND ST_Relate(a.g,b.g,'2********')`;
    for (const { a, b } of pairs)
      for (const [i, j] of [
        [a, b],
        [b, a],
      ])
        results[i].review!.conflicts.push({
          message: 'Interior overlaps file feature ' + (j + 1),
          geometry: items[j].geometry,
        });
  }
  return results;
}
