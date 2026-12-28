import { z } from 'zod';

export const VisualSeverity = z.enum(['LOW', 'MODERATE', 'SEVERE']);
export function displaySeverity(level: string | null) {
  if (level === 'MEDIUM') return 'MODERATE';
  if (level === 'HIGH') return 'SEVERE';
  return level;
}
const percent = z.number().min(0).max(100);
const money = z
  .number()
  .finite()
  .nonnegative()
  .max(1e12)
  .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 0.01);
const version = z.string().min(1).max(80);
export const AssessmentSchema = z.object({
  label: z.literal('Preliminary Visual Severity Assessment'),
  assessmentMethod: z.literal('RELATIVE_BOX_AREA'),
  methodVersion: version,
  configVersion: version,
  assessedAt: z.string().datetime({ offset: true }),
  overallSeverity: VisualSeverity.nullable(),
  lowCount: z.number().int().nonnegative(),
  moderateCount: z.number().int().nonnegative(),
  severeCount: z.number().int().nonnegative(),
  largestRelativeAreaPercentage: percent.nullable(),
  combinedCoveragePercentage: percent,
  averageConfidence: z.number().min(0).max(1).nullable(),
  requiresVerification: z.literal(true),
  requiresManualReview: z.boolean(),
  thresholds: z.object({
    confidence: z.number().positive().max(1),
    reviewConfidence: z.number().min(0).max(1),
    moderateFrom: percent,
    severeFrom: percent,
    tinyBelow: percent,
    closeupFrom: percent,
  }),
});
export const RepairCostSchema = z.object({
  method: z.literal('CATEGORY_BASED'),
  currency: z.literal('INR'),
  costStatus: z.enum(['ESTIMATED', 'AWAITING_RATE_CONFIGURATION', 'NO_DETECTIONS']),
  minimum: money.nullable(),
  maximum: money.nullable(),
  fixedCharges: money,
  unitRate: z.null(),
  rateSource: z.string().min(1).max(200).nullable(),
  rateVersion: version.nullable(),
  configVersion: version,
  effectiveDate: z.string().date().nullable(),
  assumptions: z.string().max(500),
  isDemonstration: z.boolean(),
  verificationStatus: z.literal('PENDING'),
});
const unit = z.number().min(0).max(1);
const positive = z.number().finite().positive();
const duration = z.number().finite().nonnegative();
export const PredictionSchema = z
  .object({
    assessment: AssessmentSchema,
    repairCost: RepairCostSchema,
    success: z.literal(true),
    model: z.literal('YOLO11'),
    modelVersion: z.string().min(1).max(100),
    imageWidth: positive.int(),
    imageHeight: positive.int(),
    inferenceTimeMs: duration,
    processingTimeMs: duration,
    potholeCount: z.number().int().nonnegative(),
    potholeDetected: z.boolean(),
    detections: z
      .array(
        z.object({
          id: positive.int(),
          severity: VisualSeverity,
          severityExplanation: z.string().max(400),
          reviewReasons: z.array(z.string().max(100)).max(4),
          estimatedCostMin: money.nullable(),
          estimatedCostMax: money.nullable(),
          label: z.literal('pothole'),
          confidence: unit,
          boundingBox: z.object({ x1: unit, y1: unit, x2: unit, y2: unit }),
          widthPx: positive,
          heightPx: positive,
          areaPx: positive,
          relativeAreaPercentage: positive.max(100),
        }),
      )
      .max(300),
  })
  .refine(
    (r) =>
      r.processingTimeMs >= r.inferenceTimeMs &&
      r.potholeCount === r.detections.length &&
      r.potholeDetected === r.potholeCount > 0 &&
      r.detections.every((d, i) => {
        const b = d.boundingBox;
        const dx = b.x2 - b.x1,
          dy = b.y2 - b.y1;
        return (
          d.id === i + 1 &&
          dx > 0 &&
          dy > 0 &&
          Math.abs(d.widthPx - dx * r.imageWidth) < 0.01 &&
          Math.abs(d.heightPx - dy * r.imageHeight) < 0.01 &&
          Math.abs(d.areaPx - d.widthPx * d.heightPx) < 0.01 &&
          Math.abs(d.relativeAreaPercentage - dx * dy * 100) < 0.001
        );
      }),
  )
  .refine((r) => {
    const a = r.assessment,
      c = r.repairCost,
      t = a.thresholds;
    if (
      !(t.tinyBelow < t.moderateFrom && t.moderateFrom < t.severeFrom && t.severeFrom <= t.closeupFrom) ||
      a.configVersion !== c.configVersion
    )
      return false;
    const count = (level: string) => r.detections.filter((d) => d.severity === level).length;
    if (
      a.lowCount !== count('LOW') ||
      a.moderateCount !== count('MODERATE') ||
      a.severeCount !== count('SEVERE')
    )
      return false;
    const severity = a.severeCount ? 'SEVERE' : a.moderateCount ? 'MODERATE' : a.lowCount ? 'LOW' : null;
    if (
      a.overallSeverity !== severity ||
      a.requiresManualReview !== (!r.potholeCount || r.detections.some((d) => d.reviewReasons.length))
    )
      return false;
    if (!r.potholeCount)
      return (
        a.averageConfidence === null &&
        a.largestRelativeAreaPercentage === null &&
        a.combinedCoveragePercentage === 0 &&
        c.costStatus === 'NO_DETECTIONS' &&
        c.minimum === null &&
        c.maximum === null &&
        c.fixedCharges === 0
      );
    const largest = Math.max(...r.detections.map((d) => d.relativeAreaPercentage));
    if (
      a.largestRelativeAreaPercentage !== largest ||
      a.combinedCoveragePercentage + 1e-8 < largest ||
      a.averageConfidence === null ||
      Math.abs(
        a.averageConfidence - r.detections.reduce((sum, d) => sum + d.confidence, 0) / r.potholeCount,
      ) > 1e-8
    )
      return false;
    const priced = c.costStatus === 'ESTIMATED';
    let low = Math.round(c.fixedCharges * 100),
      high = low;
    for (const d of r.detections) {
      if (
        d.confidence < t.confidence ||
        d.severity !==
          (d.relativeAreaPercentage < t.moderateFrom
            ? 'LOW'
            : d.relativeAreaPercentage < t.severeFrom
              ? 'MODERATE'
              : 'SEVERE')
      )
        return false;
      if (!priced) {
        if (d.estimatedCostMin !== null || d.estimatedCostMax !== null) return false;
      } else {
        if (
          d.estimatedCostMin === null ||
          d.estimatedCostMax === null ||
          d.estimatedCostMin > d.estimatedCostMax
        )
          return false;
        low += Math.round(d.estimatedCostMin * 100);
        high += Math.round(d.estimatedCostMax * 100);
      }
    }
    if (!priced)
      return (
        c.costStatus === 'AWAITING_RATE_CONFIGURATION' &&
        c.minimum === null &&
        c.maximum === null &&
        c.fixedCharges === 0
      );
    return (
      !!c.rateSource &&
      !!c.rateVersion &&
      !!c.effectiveDate &&
      c.minimum !== null &&
      c.maximum !== null &&
      Math.round(c.minimum * 100) === low &&
      Math.round(c.maximum * 100) === high
    );
  }, 'Inconsistent assessment');
export type Prediction = z.infer<typeof PredictionSchema>;
