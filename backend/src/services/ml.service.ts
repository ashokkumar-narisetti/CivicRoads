import { hostedAcademic } from '../academic';
import { timed } from '../performance';
import { current } from './settings.service';
import axios from 'axios';
import { z } from 'zod';
import { PrismaClient } from '@repo/database';
import sharp from 'sharp';

import { PredictionSchema } from '@repo/shared';

export async function predict(file: Express.Multer.File, db?: PrismaClient) {
  const timeout = z.coerce
    .number()
    .int()
    .min(50)
    .max(30000)
    .parse(process.env.ML_TIMEOUT_MS ?? 12000);
  const url = new URL(process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000/predict');
  if (!['http:', 'https:'].includes(url.protocol) || file.buffer.length > 5242880)
    throw Error('invalid input');
  const { width, height } = await sharp(file.buffer).metadata();
  const form = new FormData();
  const settings = db && (await current(db));
  if (settings) {
    const { multiplier:_multiplier, ...config } = settings;
    form.append('configuration', JSON.stringify(config));
  }
  form.append(
    'image',
    new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
    'road.' + file.mimetype.split('/')[1],
  );
  const response = await timed('inferenceHttp', () =>
    axios.post(url.href, form, {
      timeout,
      signal: AbortSignal.timeout(timeout),
      maxRedirects: 0, headers: process.env.AI_SERVICE_TOKEN ? {Authorization: "Bearer " + process.env.AI_SERVICE_TOKEN} : undefined,
      maxContentLength: 1024 * 1024,
      proxy: false,
      ...(url.hostname === 'localhost' ? { family: 4 } : {}),
    }),
  );
  const r = PredictionSchema.parse(response.data);
  if (settings && r.assessment.configVersion !== settings.version) throw Error('configuration mismatch');
  if (process.env.NODE_ENV === 'production' && !hostedAcademic() && r.repairCost.isDemonstration)
    throw Error('Sample rates disabled in production');
  if (r.imageWidth !== width || r.imageHeight !== height) throw Error('wrong image dimensions');
  return r;
}

function reason(error: unknown) {
  if (error instanceof Error && error.name.startsWith('Prisma')) return 'PERSISTENCE_FAILED';
  if (!axios.isAxiosError(error)) return 'INVALID_RESULT';
  return ['ECONNABORTED', 'ETIMEDOUT', 'ERR_CANCELED'].includes(error.code ?? '')
    ? 'TIMEOUT'
    : 'SERVICE_UNAVAILABLE';
}

// An identical resubmission is a retry. A conditional claim prevents simultaneous inference.
export async function processComplaint(db: PrismaClient, complaintCode: string, file: Express.Multer.File) {
  const claimedAt = new Date();
  const filter = { complaintCode, aiStatus: 'PROCESSING' as const, aiClaimedAt: claimedAt };
  try {
    const claim = await db.complaint.updateMany({
      where: {
        complaintCode,
        OR: [
          { aiStatus: { in: ['PENDING', 'FAILED'] } },
          {
            aiStatus: 'PROCESSING',
            OR: [{ aiClaimedAt: null }, { aiClaimedAt: { lt: new Date(Date.now() - 120000) } }],
          },
        ],
      },
      data: { aiStatus: 'PROCESSING', aiFailureReason: null, aiClaimedAt: claimedAt },
    });
    if (!claim.count) return;
    try {
      const r = await predict(file, db);
      await db.complaint.updateMany({
        where: filter,
        data: {
          aiStatus: 'COMPLETED',
          aiSource: r.model,
          modelVersion: r.modelVersion,
          aiProcessedAt: new Date(),
          potholeCount: r.potholeCount,
          potholeDetected: r.potholeDetected,
          aiConfidence: r.assessment.averageConfidence,
          aiAssessment: r.assessment,
          aiRepairCost: r.repairCost,
          boundingBoxes: r.detections,
          imageWidth: r.imageWidth,
          imageHeight: r.imageHeight,
          inferenceTimeMs: r.inferenceTimeMs,
          processingTimeMs: r.processingTimeMs,
          defectType: r.potholeDetected ? 'pothole' : null,
        },
      });
    } catch (error) {
      const failure = reason(error);
      console.warn(JSON.stringify({ event: 'inference_failed', reason: failure }));
      await db.complaint.updateMany({
        where: filter,
        data: { aiStatus: 'FAILED', aiFailureReason: failure, aiProcessedAt: new Date() },
      });
    }
  } catch {
    // The citizen's complaint has already committed. Never roll it back on an AI write failure.
    console.error(JSON.stringify({ event: 'ai_persistence_failed' }));
  }
}
