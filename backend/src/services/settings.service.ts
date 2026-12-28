import { hostedAcademic } from '../academic';
import { z } from 'zod';
import { day, local } from './portal.service';
import type { Tx } from './auth.service';
const price = z.number().finite().nonnegative().max(99999999).multipleOf(0.01);
const pair = z.tuple([price, price]).refine(([a, b]) => a <= b && b > 0);
const confidence = z.number().positive().max(1);
export const configuration = z
  .object({
    confidence,
    reviewConfidence: confidence,
    moderateFrom: z.number().gt(0.1),
    severeFrom: z.number().max(60),
    manualReview: z.boolean(),
    rates: z.object({ LOW: pair, MODERATE: pair, SEVERE: pair }).strict().nullable(),
    areaRate: price.positive().nullable(),
    volumeRate: price.positive().nullable(),
    mobilisation: price,
    multiplier: z.number().positive().max(100).multipleOf(0.01),
    rateSource: z.string().trim().max(150),
    effectiveDate: day.nullable(),
    verified: z.boolean(),
    demonstration: z.boolean(),
    currency: z.literal('INR'),
  })
  .strict()
  .refine((c) => c.moderateFrom < c.severeFrom && c.confidence <= c.reviewConfidence)
  .refine((c) => !(c.demonstration && (c.verified || (process.env.NODE_ENV === 'production' && !hostedAcademic()))))
  .refine(
    (c) =>
      !(c.verified || c.demonstration || c.rates || c.areaRate || c.volumeRate || c.mobilisation) ||
      !!(c.rateSource && c.effectiveDate && (c.rates || c.areaRate || c.volumeRate)),
  );
export const defaults = {
  confidence: 0.25,
  reviewConfidence: 0.5,
  moderateFrom: 3,
  severeFrom: 10,
  manualReview: false,
  rates: null,
  areaRate: null,
  volumeRate: null,
  mobilisation: 0,
  multiplier: 1,
  rateSource: '',
  effectiveDate: null,
  verified: false,
  demonstration: false,
  currency: 'INR',
};
export async function current(tx: Tx, date = local(new Date()).toISODate()!) {
  const row = await tx.systemSetting.findFirst({ orderBy: { version: 'desc' } });
  if (!row) return;
  const c = configuration.parse(row.config);
  const { confidence, reviewConfidence, moderateFrom, severeFrom, manualReview } = c;
  const version = 'admin-' + row.version;
  const enabled =
    (c.verified || c.demonstration) &&
    c.effectiveDate &&
    c.effectiveDate <= date &&
    c.effectiveDate <= local(new Date()).toISODate()!;
  return {
    version,
    confidence,
    reviewConfidence,
    moderateFrom,
    severeFrom,
    manualReview,
    ...(enabled
      ? {
          rates: c.rates,
          mobilisation: c.mobilisation,
          rateSource: c.rateSource,
          effectiveDate: c.effectiveDate,
          rateVersion: version,
          demonstration: c.demonstration,
          areaRate: c.areaRate,
          volumeRate: c.volumeRate,
        }
      : {}),
    multiplier: c.multiplier,
  };
}
