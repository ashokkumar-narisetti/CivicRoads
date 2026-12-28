import { instrument, timed } from '../performance';
import { Prisma, PrismaClient, ComplaintStatus } from '@repo/database';
import { AssessmentSchema, RepairCostSchema, displaySeverity, CreateComplaintDTO } from '@repo/shared';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { storage } from '../middlewares/upload.middleware';

export const prisma = new PrismaClient({
  log:
    process.env.NODE_ENV === 'test' && process.env.TEST_POSTAL_DATABASE_URL
      ? [{ emit: 'event', level: 'query' }]
      : [],
});
instrument(prisma);
const receiptFields = { complaintCode: true, createdAt: true } as const;

function newTrackingId() {
  return 'CR-' + String(randomInt(100_000_000)).padStart(8, '0');
}

export class ComplaintService {
  static async createComplaint(data: CreateComplaintDTO, file: Express.Multer.File) {
    const submissionHash = createHash('sha256')
      .update(JSON.stringify(data, ['citizenName', 'latitude', 'longitude', 'description', 'address']))
      .update(file.buffer)
      .digest('hex');
    const existing = await prisma.complaint.findUnique({ where: { submissionHash }, select: receiptFields });
    if (existing) return existing;

    const imagePublicId = 'road-defects/' + randomUUID();
    try {
      await timed('storage', () => storage.save(file, imagePublicId));
    } catch {
      await this.cleanup(imagePublicId);
      throw new Error('Upload failed');
    }
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          return await prisma.complaint.create({
            data: {
              ...data,
              submissionHash,
              imagePublicId,
              imageUrl: file.path,
              complaintCode: newTrackingId(),
              statusLogs: {
                create: {
                  newStatus: ComplaintStatus.SUBMITTED,
                  changedBy: 'System',
                  remarks: 'Citizen submission',
                },
              },
            },
            select: receiptFields,
          });
        } catch (error) {
          // Nested create atomically writes the complaint and initial log.
          // Retry only a random ID collision, never a duplicate submission.
          if (
            attempt >= 5 ||
            !(error instanceof Prisma.PrismaClientKnownRequestError) ||
            error.code !== 'P2002' ||
            !String(error.meta?.target).includes('complaintCode')
          )
            throw error;
        }
      }
    } catch (error) {
      // Resolve a concurrent retry or ambiguous commit before removing its image.
      const saved = await prisma.complaint
        .findUnique({
          where: { submissionHash },
          select: { ...receiptFields, imagePublicId: true },
        })
        .catch(() => {
          console.error('Check pending Cloudinary asset', imagePublicId);
          throw error;
        });
      if (saved?.imagePublicId !== imagePublicId) await this.cleanup(imagePublicId);
      if (saved) return { complaintCode: saved.complaintCode, createdAt: saved.createdAt };
      throw error;
    }
  }

  private static async cleanup(id: string) {
    try {
      await storage.remove(id);
    } catch {
      console.error('Cloudinary cleanup pending', id);
    }
  }

  static async trackComplaint(complaintCode: string) {
    const records = await prisma.complaint.findMany({
      where: { complaintCode },
      select: {
        complaintCode: true,
        status: true,
        aiStatus: true,
        potholeCount: true,
        severity: true,
        aiAssessment: true,
        aiRepairCost: true,
        estimatedCost: true,
        createdAt: true,
        updatedAt: true,
        routingStatus: true,
        verifications: { take: 1, orderBy: { createdAt: 'desc' }, select: { severity: true, status: true } },
        workOrder: {
          select: {
            expectedAt: true,
            publishDeadline: true,
            completedAt: true,
            evidence: { where: { approved: true }, select: { url: true } },
          },
        },
        ward: { select: { wardName: true } },
        municipality: { select: { name: true } },
        statusLogs: {
          orderBy: { changedAt: 'asc' },
          select: { newStatus: true, oldStatus: true, changedAt: true, publicMessage: true },
        },
      },
    });
    return records.map(({ aiAssessment, aiRepairCost, verifications, workOrder, ...row }) => {
      const a = AssessmentSchema.safeParse(aiAssessment);
      const c = RepairCostSchema.safeParse(aiRepairCost);
      return {
        ...row,
        verifiedSeverity: verifications[0]?.severity ?? null,
        expectedAt: workOrder?.publishDeadline ? workOrder.expectedAt : null,
        completedAt: workOrder?.completedAt ?? null,
        evidence: row.status === 'COMPLETED' ? (workOrder?.evidence.map((e) => e.url) ?? []) : [],
        severity:
          row.severity === 'CRITICAL'
            ? 'CRITICAL'
            : (a.data?.overallSeverity ?? displaySeverity(row.severity)),
        estimatedCost: row.estimatedCost?.toNumber() ?? null,
        assessment: a.success
          ? {
              requiresManualReview: a.data.requiresManualReview,
              requiresVerification: a.data.requiresVerification,
            }
          : null,
        repairCost: c.success
          ? {
              minimum: c.data.minimum,
              maximum: c.data.maximum,
              isDemonstration: c.data.isDemonstration,
              costStatus: c.data.costStatus,
              verificationStatus: c.data.verificationStatus,
            }
          : null,
      };
    });
  }
}
