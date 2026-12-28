import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@repo/database';
import { prisma as db } from '../services/complaint.service';
import { audit, encode, person, password, revoke, Tx, opaque } from '../services/auth.service';
import { recover, mailReady } from '../services/recovery.service';
import { sendError, sendSuccess } from '../utils/response';
import { handle } from './auth.routes';
const scope = z.object({ municipalityId: z.string().min(1), wardId: z.string().min(1).nullish() }).strict();
const create = scope.extend({
  ...person,
  employeeId: z
    .string()
    .trim()
    .regex(/^[a-z0-9_-]{2,50}$/i)
    .toUpperCase(),
  designation: z.string().trim().min(2).max(120),
  joinedAt: z.coerce.date().optional(),
  role: z.literal('OFFICER').optional(),
  password: password.optional(),
});
export async function valid(tx: Tx, input: z.infer<typeof scope>) {
  const { municipalityId, wardId } = input;
  return (
    !!(await tx.municipality.findUnique({
      where: { id: municipalityId, isActive: true },
      select: { id: true },
    })) &&
    (!wardId ||
      !!(await tx.ward.findUnique({
        where: { id: wardId, municipalityId, isActive: true },
        select: { id: true },
      })))
  );
}
const router = Router();
router.post(
  '/',
  handle(async (req, res) => {
    const { password: initial, ...data } = create.parse(req.body);
    if (!initial && !mailReady())
      return sendError(res, null, 400, 'Configure email delivery or supply a strong initial password.');
    const passwordHash = await encode(initial || opaque());
    const officer = await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`LOCK TABLE "Municipality","Ward" IN SHARE MODE`;
        if (!(await valid(tx, data))) return null;
        if (
          await tx.admin.findFirst({
            where: { email: { equals: data.email, mode: 'insensitive' } },
            select: { id: true },
          })
        )
          return 'duplicate';
        const row = await tx.officer.create({
          data: { ...data, passwordHash },
          select: { id: true, employeeId: true },
        });
        await audit(tx, 'OFFICER_CREATED', req.user, row.id);
        return row;
      },
      { timeout: 15000 },
    );
    if (officer === 'duplicate') return sendError(res, null, 409, 'Account details already registered.');
    if (!officer) return sendError(res, null, 400, 'Invalid jurisdiction.');
    const invitationSent = initial ? undefined : await recover(data.email, req.user).catch(() => false);
    return sendSuccess(res, { ...officer, invitationSent }, 201);
  }),
);
for (const field of ['status', 'availability', 'jurisdiction']) {
  router.patch(
    '/:id/' + field,
    handle(async (req, res) => {
      const id = req.params.id;
      const result = await db.$transaction(
        async (tx) => {
          await tx.$executeRaw`LOCK TABLE "Municipality","Ward" IN SHARE MODE`;
          await tx.$queryRaw`SELECT id FROM "Officer" WHERE id=${id} FOR UPDATE`;
          const previous = await tx.officer.findUnique({
            where: { id },
            select: {
              municipalityId: true,
              wardId: true,
              isActive: true,
              suspended: true,
              onLeave: true,
              isAvailable: true,
              updatedAt: true,
            },
          });
          if (!previous) return 404;
          if (req.headers['if-match'] && req.headers['if-match'] !== previous.updatedAt.toISOString())
            return 409;
          let data: Prisma.OfficerUncheckedUpdateInput;
          let event: string;
          if (field === 'jurisdiction') {
            const input = scope.parse(req.body);
            if (!(await valid(tx, input))) return 400;
            data = { municipalityId: input.municipalityId, wardId: input.wardId ?? null };
            event = 'JURISDICTION_CHANGED';
          } else if (field === 'status') {
            const { status } = z
              .object({ status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']) })
              .strict()
              .parse(req.body);
            data = { isActive: status === 'ACTIVE', suspended: status === 'SUSPENDED' };
            event = 'ACCOUNT_' + status;
          } else {
            const { availability } = z
              .object({ availability: z.enum(['AVAILABLE', 'ON_LEAVE', 'UNAVAILABLE']) })
              .strict()
              .parse(req.body);
            data = { onLeave: availability === 'ON_LEAVE', isAvailable: availability === 'AVAILABLE' };
            event = 'AVAILABILITY_' + availability;
          }
          if (
            (field === 'jurisdiction' || data.isActive === false) &&
            (await tx.complaint.count({
              where: { assignedOfficerId: id, status: { notIn: ['COMPLETED', 'REJECTED'] } },
            }))
          )
            return 409;
          if (data.isActive === true && !(await valid(tx, previous))) return 400;
          const updated = await tx.officer.updateMany({ where: { id, role: 'OFFICER' }, data });
          if (!updated.count) return 404;
          if (field !== 'availability') await revoke(tx, { role: 'OFFICER', userId: id });
          await tx.authEvent.create({
            data: {
              event,
              actorId: req.user!.userId,
              actorRole: 'ADMIN',
              targetId: id,
              success: true,
              previous: JSON.parse(JSON.stringify(previous)),
              updated: JSON.parse(JSON.stringify(data)),
            },
          });
          return 200;
        },
        { timeout: 15000 },
      );
      return result === 200
        ? sendSuccess(res, { id })
        : sendError(
            res,
            null,
            result,
            result === 409
              ? 'Refresh this account and reassign open complaints first.'
              : result === 404
                ? 'Officer unavailable.'
                : 'Invalid jurisdiction.',
          );
    }),
  );
}
router.post(
  '/:id/reset-password',
  handle(async (req, res) => {
    const officer = await db.officer.findUnique({
      where: { id: req.params.id, role: 'OFFICER', isActive: true, suspended: false },
      select: { email: true },
    });
    if (!officer) return sendError(res, null, 404, 'Officer unavailable.');
    if (!(await recover(officer.email, req.user)))
      return sendError(res, null, 503, 'Email delivery unavailable.');
    return sendSuccess(res, {});
  }),
);
export default router;
