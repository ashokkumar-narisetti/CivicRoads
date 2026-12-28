import { z } from 'zod';
export const indianPin = z.string().regex(/^[1-9][0-9]{5}$/, 'Enter six digits without a leading zero.');
export const locationPoint = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
  accuracy: z.number().finite().min(0).max(100000).nullish(),
});
const text = z.string().trim().min(1).max(120);
export const postalChange = z
  .object({
    postalCode: indianPin,
    municipalityId: text,
    district: text,
    state: text,
    displayName: text,
    reason: z.string().trim().min(3).max(500),
    confirmed: z.literal(true),
    previousId: text.optional(),
    action: z.enum(['REGISTER', 'EDIT', 'DEACTIVATE', 'ACTIVATE', 'TRANSFER']),
  })
  .strict();
export const modeChange = z
  .object({
    mode: z.enum(['PIN_CODE_BASED', 'BOUNDARY_BASED']),
    version: z.number().int().positive(),
    reason: z.string().trim().min(3).max(500),
    confirmed: z.literal(true),
  })
  .strict();
