import { Prisma, PrismaClient, RoutingStatus } from '@repo/database';
import { resolveJurisdiction } from './jurisdiction.service';

// Keep pre-0012 portal reads working while live migration approval is pending.
export const historyFields = {
  id: true,
  complaintId: true,
  revision: true,
  previousMunicipalityId: true,
  newMunicipalityId: true,
  previousWardId: true,
  newWardId: true,
  previousOfficerId: true,
  newOfficerId: true,
  method: true,
  reason: true,
  changedBy: true,
  changedAt: true,
} as const;
type Decision = {
  preserveOrder?: boolean;
  adminId: string;
  officerId: string;
  municipalityId: string;
  wardId?: string;
  revision: number;
  reason: string;
};

async function chooseOfficer(
  tx: Prisma.TransactionClient,
  municipalityId: string,
  wardId?: string,
  requested?: string,
) {
  // At READ COMMITTED the workload query gets a fresh snapshot after this lock.
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Municipality"
    WHERE id=${municipalityId} AND "isActive" FOR UPDATE`;
  if (!rows.length) return null;
  return (await candidates(tx, municipalityId, wardId, requested, true))[0]?.id ?? null;
}
export function candidates(
  tx: Prisma.TransactionClient,
  municipalityId: string,
  wardId?: string,
  requested?: string,
  lock = false,
) {
  return tx.$queryRaw<{ id: string; name: string; workload: number }[]>`
 SELECT o.id,o.name, (SELECT count(*)::int FROM "Complaint" c WHERE c."assignedOfficerId"=o.id
      AND c.status IN ('SUBMITTED','UNDER_REVIEW','ASSIGNED','IN_PROGRESS')) AS workload FROM "Officer" o
    WHERE o."municipalityId"=${municipalityId} AND o.role='OFFICER'
      AND o."isActive" AND o."isAvailable" AND NOT o."onLeave" AND NOT o.suspended
      AND (o."wardId" IS NULL OR o."wardId"=${wardId ?? null}::text)
      ${requested ? Prisma.sql`AND o.id=${requested}` : Prisma.empty}
    ORDER BY workload, o."lastAssignedAt" ASC NULLS FIRST, o.id ASC ${lock ? Prisma.sql`LIMIT 1 FOR UPDATE OF o` : Prisma.empty}`;
}

export type RouteStrategy = {
  postal: boolean;
  resolve: (tx: Prisma.TransactionClient) => ReturnType<typeof resolveJurisdiction>;
  finish: (tx: Prisma.TransactionClient, status: RoutingStatus, officerId: string | null) => Promise<void>;
};
export async function routeComplaint(
  db: PrismaClient,
  code: string,
  manual?: Decision,
  strategy?: RouteStrategy,
) {
  try {
    return await db.$transaction(
      async (tx) => {
        const [schema] = await tx.$queryRaw<
          { versioned: boolean; queued: boolean }[]
        >`SELECT id,to_regclass('public."RoutingJob"') IS NOT NULL queued,to_regclass('public."BoundaryVersion"') IS NOT NULL versioned FROM "Complaint" WHERE "complaintCode"=${code} FOR UPDATE`;
        const c = await tx.complaint.findUniqueOrThrow({ where: { complaintCode: code } });
        if (
          manual
            ? c.routingRevision !== manual.revision
            : c.routingStatus !== 'PENDING' || c.assignedOfficerId || !c.locationConfirmed
        )
          return false;
        if (!manual && ['COMPLETED', 'REJECTED'].includes(c.status)) return false;
        if (
          !manual &&
          !strategy &&
          schema?.queued &&
          (await tx.routingJob.count({ where: { complaintId: c.id, config: { mode: 'PIN_CODE_BASED' } } }))
        )
          return false;
        let resolution: Awaited<ReturnType<typeof resolveJurisdiction>>;
        if (manual) {
          if (['REJECTED', 'COMPLETED'].includes(c.status)) return false;
          const order = await tx.workOrder.findUnique({ where: { complaintId: c.id } });
          if (
            order &&
            (!manual.preserveOrder ||
              order.municipalityId !== manual.municipalityId ||
              (manual.wardId ?? null) !== c.wardId)
          )
            return false;
          await tx.$executeRaw`LOCK TABLE "Municipality","Ward" IN SHARE MODE`;
          const city = await tx.municipality.findUnique({
            where: { id: manual.municipalityId, isActive: true },
          });
          if (!city) return false;
          const ward = manual.wardId
            ? await tx.ward.findUnique({
                where: { id: manual.wardId, municipalityId: city.id, isActive: true },
              })
            : null;
          if (manual.wardId && !ward) return false;
          resolution = {
            municipalityId: city.id,
            wardId: ward?.id,
            boundaryVersion: city.boundaryVersion ?? undefined,
            wardBoundaryVersion: ward?.boundaryVersion ?? undefined,
          };
        } else resolution = strategy?.postal ? await strategy.resolve(tx) : await resolveJurisdiction(tx, c);
        const { municipalityId, wardId, review } = resolution;
        const officerId =
          municipalityId && !review
            ? await chooseOfficer(tx, municipalityId, wardId, manual?.officerId)
            : null;
        if (manual && !officerId) return false;
        const status: RoutingStatus = review ?? (officerId ? 'ASSIGNED' : 'NO_OFFICER_AVAILABLE');
        const method = manual
          ? 'MANUAL_ADMIN_ASSIGNMENT'
          : strategy?.postal
            ? 'PIN_CODE_BASED'
            : 'POINT_IN_POLYGON';
        const reason =
          manual?.reason ??
          resolution.reason ??
          (officerId ? 'Lowest active workload' : 'No eligible officer');
        const revision = c.routingRevision + 1;
        const now = new Date();
        if (officerId) await tx.officer.update({ where: { id: officerId }, data: { lastAssignedAt: now } });
        await tx.complaint.update({
          where: { id: c.id },
          data: {
            municipalityId: municipalityId ?? null,
            wardId: wardId ?? null,
            assignedOfficerId: officerId,
            assignedAt: officerId ? now : null,
            routingStatus: status,
            routingReason: reason,
            routingMethod: method,
            routingRevision: revision,
            boundaryVersion: resolution.boundaryVersion ?? null,
            wardBoundaryVersion: resolution.wardBoundaryVersion ?? null,
            assignmentHistory: {
              create: {
                revision,
                method,
                reason,
                changedBy: manual?.adminId ?? 'SYSTEM',
                changedAt: now,
                previousMunicipalityId: c.municipalityId,
                previousWardId: c.wardId,
                ...(schema?.versioned
                  ? {
                      boundaryVersion: resolution.boundaryVersion,
                      wardBoundaryVersion: resolution.wardBoundaryVersion,
                    }
                  : {}),
                previousOfficerId: c.assignedOfficerId,
                newMunicipalityId: municipalityId,
                newWardId: wardId,
                newOfficerId: officerId,
              },
            },
          },
        });
        if (manual)
          await tx.authEvent.create({
            data: {
              actorRole: 'ADMIN',
              actorId: manual.adminId,
              event: 'MANUAL_ASSIGNMENT',
              success: true,
              targetId: c.id,
              reason: manual.reason,
            },
          });
        if (strategy) await strategy.finish(tx, status, officerId);
        else if (schema?.queued)
          await tx.routingJob.updateMany({
            where: { complaintId: c.id },
            data: { nextAt: null, lease: null, outcome: manual ? 'MANUAL' : status },
          });
        if ((manual || strategy?.postal) && officerId) {
          await tx.notification.create({
            data: {
              officerId,
              complaintId: c.id,
              eventKey: c.id + '/' + revision + '/assignment',
              message:
                code +
                ' / ' +
                (c.assignedOfficerId ? 'Complaint reassigned to you' : 'New complaint assigned'),
            },
          });
          if (c.assignedOfficerId && c.assignedOfficerId !== officerId)
            await tx.notification.create({
              data: {
                officerId: c.assignedOfficerId,
                eventKey: c.id + '/' + revision + '/released',
                message: code + ' / Responsibility transferred by administrator',
              },
            });
        }
        return true;
      },
      { isolationLevel: 'ReadCommitted', maxWait: 5000, timeout: 15000 },
    );
  } catch (error) {
    if (manual || strategy) throw error;
    console.error(
      'Automatic complaint routing failed',
      error instanceof Prisma.PrismaClientKnownRequestError ? error.code : 'processing error',
    );
    await db.complaint
      .updateMany({
        where: { complaintCode: code, routingStatus: 'PENDING', assignedOfficerId: null },
        data: { routingStatus: 'FAILED', routingReason: 'Routing failed. Review required.' },
      })
      .catch(() => console.error('Routing pending database recovery'));
    return false;
  }
}
