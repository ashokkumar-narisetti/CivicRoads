import { current } from './settings.service';
import { Prisma, ComplaintStatus } from '@repo/database';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { z } from 'zod';
import axios from 'axios';
import type { Request } from 'express';
import { prisma as db } from './complaint.service';
import { scope, day, zone, local } from './portal.service';
import { storage, validateImage } from '../middlewares/upload.middleware';

export class WorkflowError extends Error {
  constructor(
    message: string,
    public code = 409,
  ) {
    super(message);
  }
}
const text = z
  .string()
  .trim()
  .min(5)
  .max(1500)
  .refine((v) => /\p{L}/u.test(v) && new Set(v.toLowerCase()).size >= 3);
const note = z.string().trim().min(2).max(200);
const money = z.number().finite().nonnegative().max(999999999.99).multipleOf(0.01);
const dimension = z.number().finite().positive().lt(1000000).multipleOf(0.000001).optional();
const base = z.object({ revision: z.number().int().nonnegative(), remarks: text }).strict();
const verification = base.extend({
  status: z.enum(['CONFIRMED', 'MODIFIED', 'INCORRECT_DETECTION', 'FIELD_INSPECTION_REQUIRED']),
  severity: z.enum(['LOW', 'MODERATE', 'SEVERE']).optional(),
  potholeCount: z.number().int().min(0).max(10000).optional(),
  cost: money.optional(),
  costConfirmed: z.boolean().default(false),
  observations: text.optional(),
});
const inspection = base.extend({
  date: day,
  lengthM: dimension,
  widthM: dimension,
  averageDepthM: dimension,
  areaSqM: dimension,
  rate: money.positive().optional(),
  charges: money.optional(),
  rateSource: note.optional(),
  material: note.optional(),
  method: note.optional(),
});
const order = base.extend({
  engineerId: z.string().min(1).optional(),
  contractorId: z.string().min(1).optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
  instructions: text,
  estimatedCost: money.optional(),
  expected: day,
  publishDeadline: z.boolean().default(false),
});
const finished = base.extend({
  actualCost: money.optional(),
  repairDescription: text,
  completedAt: z.string().datetime({ offset: true }).optional(),
  publicEvidence: z.array(z.string()).max(50).default([]),
});
type Tx = Prisma.TransactionClient;
async function measure(v: z.infer<typeof inspection>) {
  if (v.date > local(new Date()).toISODate()!)
    throw new WorkflowError('Inspection date cannot be in the future.', 400);
  let multiplier = 1;
  if (!v.rate && (v.areaSqM || (v.lengthM && v.widthM && v.averageDepthM))) {
    const c = await current(db, v.date);
    const rate = v.areaSqM ? c?.areaRate : c?.volumeRate;
    if (c && rate && !c.demonstration) {
      v = { ...v, rate, rateSource: c.rateSource + ' / ' + c.version, charges: v.charges ?? c.mobilisation };
      multiplier = c.multiplier;
    }
  }
  if (!v.rate) {
    if (v.charges != null) throw new WorkflowError('Enter a rate before adding charges.', 400);
    return {};
  }
  if (!v.rateSource || (!v.areaSqM && !(v.lengthM && v.widthM && v.averageDepthM)))
    throw new WorkflowError('Provide the rate source and area or all three dimensions.', 400);
  const measurement = v.areaSqM
    ? { areaSqM: v.areaSqM, multiplier }
    : { lengthM: v.lengthM, widthM: v.widthM, averageDepthM: v.averageDepthM };
  const url = new URL('/measurement-cost', process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000');
  const response = await axios
    .post(
      url.href,
      { measurement, unitRate: v.rate, charges: v.charges ?? 0, source: v.rateSource, inspected: v.date },
      { timeout: 6000, proxy: false, maxRedirects: 0, headers: process.env.AI_SERVICE_TOKEN ? {Authorization: "Bearer " + process.env.AI_SERVICE_TOKEN} : undefined },
    )
    .catch(() => {
      throw new WorkflowError('Measurement service unavailable. Check the measurements or retry.', 503);
    });
  const estimate = z.coerce.number().nonnegative().lt(1e12).parse(response.data.minimum);
  return {
    rate: v.rate,
    charges: v.charges,
    rateSource: v.rateSource,
    estimate,
    basis: response.data.assumptions as string,
  };
}
async function lockComplaint(tx: Tx, req: Request, orderId = false) {
  const filter = {
    ...scope(req),
    ...(orderId
      ? { workOrder: { id: req.params.id, municipalityId: req.user!.municipalityId } }
      : { id: req.params.id }),
  };
  const match = await tx.complaint.findFirst({ where: filter, select: { id: true } });
  if (!match) throw new WorkflowError('Complaint unavailable.', 404);
  await tx.$queryRaw`SELECT id FROM "Complaint" WHERE id=${match.id} FOR UPDATE`;
  const row = await tx.complaint.findFirst({
    where: filter,
    select: {
      id: true,
      status: true,
      workflowRevision: true,
      wardId: true,
      createdAt: true,
      aiAssessment: true,
      aiRepairCost: true,
      aiStatus: true,
      potholeCount: true,
      aiProcessedAt: true,
      modelVersion: true,
      boundingBoxes: true,
      workOrder: true,
    },
  });
  if (!row) throw new WorkflowError('Complaint unavailable.', 404);
  if (row.status === 'COMPLETED' || row.status === 'REJECTED')
    throw new WorkflowError('This complaint is closed.');
  if (row.workflowRevision !== z.number().int().nonnegative().parse(req.body.revision))
    throw new WorkflowError('Complaint changed. Reload before continuing.');
  return row;
}
async function assignee(tx: Tx, d: z.infer<typeof order>, municipalityId: string, wardId: string | null) {
  if (!!d.engineerId === !!d.contractorId) throw new WorkflowError('Choose one repair assignee.', 400);
  const target = d.engineerId
    ? await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM "Officer" WHERE id=${d.engineerId} AND "municipalityId"=${municipalityId} AND role='FIELD_ENGINEER' AND "isActive" AND "isAvailable" AND NOT "onLeave" AND NOT suspended AND ("wardId" IS NULL OR "wardId"=${wardId}::text) FOR SHARE`
    : await tx.$queryRaw<
        unknown[]
      >`SELECT id FROM "Contractor" WHERE id=${d.contractorId!} AND ("municipalityId"=${municipalityId} OR EXISTS (SELECT 1 FROM "ContractorArea" WHERE "contractorId"=${d.contractorId!} AND "municipalityId"=${municipalityId})) AND "isActive" AND "isAvailable" FOR SHARE`;
  if (!target.length) throw new WorkflowError('Assignee unavailable in this jurisdiction.', 400);
}
export async function processAction(req: Request, action: string) {
  const officerId = req.user!.userId,
    municipalityId = req.user!.municipalityId!;
  const input = req.body;
  if (
    action === 'inspection' &&
    !(await db.complaint.findFirst({ where: { id: req.params.id, ...scope(req) }, select: { id: true } }))
  )
    throw new WorkflowError('Complaint unavailable.', 404);
  const measurements = action === 'inspection' ? await measure(inspection.parse(input)) : null;
  return db.$transaction(
    async (tx) => {
      const c = await lockComplaint(tx, req, ['edit', 'complete', 'progress'].includes(action));
      const complaintId = c.id,
        w = c.workOrder;
      let next: ComplaintStatus | undefined;
      let rejectionReason: string | undefined, publicMessage: string | undefined;
      const only = (...allowed: ComplaintStatus[]) => {
        if (!allowed.includes(c.status)) throw new WorkflowError('Invalid complaint transition.');
      };
      const record = async (workOrderId: string, event: string, snapshot: unknown) =>
        tx.workOrderEvent.create({
          data: {
            officerId,
            workOrderId,
            action: event,
            remarks: input.remarks.trim(),
            snapshot: JSON.parse(JSON.stringify(snapshot)),
          },
        });
      if (action === 'review' || action === 'status') {
        const d = base
          .extend({
            status: z.enum(['UNDER_REVIEW', 'REJECTED', 'IN_PROGRESS']),
            rejectionReason: text.optional(),
            publicMessage: text.optional(),
          })
          .parse(action === 'review' ? { ...input, status: 'UNDER_REVIEW' } : input);
        next = d.status;
        if (next === 'UNDER_REVIEW') only('SUBMITTED');
        else if (next === 'REJECTED') {
          only('UNDER_REVIEW');
          rejectionReason = text.parse(d.rejectionReason);
          publicMessage = text.parse(d.publicMessage);
        } else {
          only('ASSIGNED');
          if (!w || w.municipalityId !== municipalityId)
            throw new WorkflowError('A repair assignment is required.');
          await tx.workOrder.update({ where: { id: w.id }, data: { startedAt: new Date() } });
        }
      } else if (action === 'verify') {
        only('UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS');
        const d = verification.parse(input);
        const ai = c.aiAssessment as { overallSeverity?: string } | null;
        const pricing = c.aiRepairCost as {
          minimum?: number;
          maximum?: number;
          isDemonstration?: boolean;
        } | null;
        if (
          d.status === 'CONFIRMED' &&
          (c.aiStatus !== 'COMPLETED' || !ai || d.cost != null || d.severity || d.potholeCount != null)
        )
          throw new WorkflowError('Confirm original results only. Use Modified for corrections.', 400);
        if (d.status === 'MODIFIED' && !d.severity && d.cost == null && d.potholeCount == null)
          throw new WorkflowError('Enter a correction.', 400);
        if (
          d.costConfirmed &&
          (pricing?.minimum == null || pricing.maximum == null || pricing.isDemonstration || d.cost != null)
        )
          throw new WorkflowError('Only a genuine preliminary range can be confirmed.', 400);
        if (
          ['INCORRECT_DETECTION', 'FIELD_INSPECTION_REQUIRED'].includes(d.status) &&
          (d.costConfirmed || d.cost != null || d.severity || d.potholeCount != null)
        )
          throw new WorkflowError('Use Modified when entering revised figures.', 400);
        const confirmed = d.status === 'CONFIRMED';
        await tx.complaintVerification.create({
          data: {
            complaintId,
            officerId,
            status: d.status,
            severity: confirmed ? ai?.overallSeverity : d.severity,
            potholeCount: confirmed ? c.potholeCount : d.potholeCount,
            cost:
              d.cost ??
              (d.costConfirmed && pricing?.minimum === pricing?.maximum ? pricing?.minimum : undefined),
            costConfirmed: d.costConfirmed,
            observations: d.observations,
            remarks: d.remarks,
            originalAssessment: {
              assessment: c.aiAssessment,
              repairCost: c.aiRepairCost,
              detections: c.boundingBoxes,
              count: c.potholeCount,
              processed: c.aiProcessedAt?.toISOString() ?? null,
              model: c.modelVersion,
            },
          },
        });
        await tx.complaint.update({ where: { id: c.id }, data: { verificationStatus: d.status } });
      } else if (action === 'inspection') {
        only('UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS');
        const { date, revision:_revision, ...fields } = inspection.parse(input);
        if (date < local(c.createdAt).toISODate()!)
          throw new WorkflowError('Inspection predates submission.', 400);
        await tx.fieldInspection.create({
          data: {
            ...fields,
            ...measurements,
            complaintId,
            officerId,
            inspectedAt: DateTime.fromISO(date, { zone }).toJSDate(),
          },
        });
      } else if (action === 'create' || action === 'edit') {
        if (action === 'create') {
          only('UNDER_REVIEW');
          if (w) throw new WorkflowError('Order already exists.');
          next = 'ASSIGNED';
        } else only('ASSIGNED', 'IN_PROGRESS');
        const { expected, remarks, revision, ...d } = order.parse(input);
        const expectedAt = DateTime.fromISO(expected, { zone }).endOf('day').toJSDate();
        if (expectedAt < new Date()) throw new WorkflowError('Choose today or a future deadline.', 400);
        await assignee(tx, { ...d, expected, remarks, revision }, municipalityId, c.wardId);
        const changed =
          w && (w.engineerId !== (d.engineerId ?? null) || w.contractorId !== (d.contractorId ?? null));
        const data = {
          ...d,
          estimatedCost: d.estimatedCost ?? null,
          expectedAt,
          engineerId: d.engineerId ?? null,
          contractorId: d.contractorId ?? null,
        };
        const saved = w
          ? await tx.workOrder.update({
              where: { id: w.id },
              data: { ...data, assignedAt: changed ? new Date() : w.assignedAt },
            })
          : await tx.workOrder.create({
              data: {
                ...data,
                code: 'WO-' + randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase(),
                complaintId,
                municipalityId,
                createdById: officerId,
              },
            });
        await record(saved.id, w ? (changed ? 'REASSIGNED' : 'UPDATED') : 'ASSIGNED', saved);
      } else if (action === 'progress' && w) {
        only('IN_PROGRESS');
        base.parse(input);
        await record(w.id, 'PROGRESS', {});
      } else if (action === 'complete' && w) {
        only('IN_PROGRESS');
        const d = finished.parse(input);
        const completedAt = d.completedAt ? new Date(d.completedAt) : new Date();
        if (!w.startedAt || completedAt < w.startedAt || completedAt > new Date())
          throw new WorkflowError('Completion must be between work start and now.', 400);
        const evidence = await tx.repairEvidence.findMany({
          where: { workOrderId: w.id },
          select: { id: true },
        });
        if (!evidence.length || d.publicEvidence.some((id) => !evidence.some((e) => e.id === id)))
          throw new WorkflowError('Valid completion evidence is required.');
        await tx.repairEvidence.updateMany({
          where: { workOrderId: w.id, id: { in: d.publicEvidence } },
          data: { approved: true },
        });
        await tx.workOrder.update({
          where: { id: w.id },
          data: { completedAt, actualCost: d.actualCost, repairDescription: d.repairDescription },
        });
        next = 'COMPLETED';
        publicMessage = 'Repair completed.';
      } else throw new WorkflowError('Unknown operation.', 400);
      await tx.complaint.update({
        where: { id: c.id },
        data: {
          workflowRevision: { increment: 1 },
          status: next,
          statusLogs: next
            ? {
                create: {
                  oldStatus: c.status,
                  newStatus: next,
                  changedBy: officerId,
                  remarks: input.remarks.trim(),
                  rejectionReason,
                  publicMessage,
                },
              }
            : undefined,
        },
      });
      return { status: next ?? c.status, revision: c.workflowRevision + 1 };
    },
    { timeout: 20000 },
  );
}
export async function evidence(req: Request) {
  const file = req.file;
  const where = { id: req.params.id, municipalityId: req.user!.municipalityId, complaint: scope(req) };
  if (!(await db.workOrder.findFirst({ where, select: { id: true } })))
    throw new WorkflowError('Work order unavailable.', 404);
  if (!file || !(await validateImage(file)))
    throw new WorkflowError('A valid JPEG, PNG or WebP photo is required.', 415);
  req.body = z
    .object({ revision: z.string().regex(/^\d+$/).transform(Number) })
    .strict()
    .parse(req.body);
  const publicId = 'repairs/' + randomUUID();
  try {
    await storage.save(file, publicId);
    return await db.$transaction(
      async (tx) => {
        const c = await lockComplaint(tx, req, true);
        if (c.status !== 'IN_PROGRESS') throw new WorkflowError('Start work before uploading evidence.');
        await tx.complaint.update({ where: { id: c.id }, data: { workflowRevision: { increment: 1 } } });
        return tx.repairEvidence.create({
          data: { officerId: req.user!.userId, workOrderId: req.params.id, publicId, url: file.path },
          select: { id: true },
        });
      },
      { timeout: 15000 },
    );
  } catch (e) {
    const saved = await db.repairEvidence
      .findUnique({ where: { publicId }, select: { id: true } })
      .catch(() => undefined);
    if (saved) return saved;
    if (saved === null)
      await storage.remove(publicId).catch(() => console.error('Evidence cleanup pending', publicId));
    else console.error('Verify evidence commit', publicId);
    if (e instanceof WorkflowError) throw e;
    throw new WorkflowError('Unable to store evidence. Retry.', 502);
  }
}
