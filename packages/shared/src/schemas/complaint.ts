import { z } from 'zod';

export const SeverityEnum = z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
export const ComplaintStatusEnum = z.enum([
  'SUBMITTED',
  'UNDER_REVIEW',
  'ASSIGNED',
  'IN_PROGRESS',
  'COMPLETED',
  'REJECTED',
]);

// Used for API response validation
export const ComplaintSchema = z.object({
  id: z.string().uuid(),
  complaintCode: z.string(),
  citizenName: z.string(),
  imageUrl: z.string().url(),
  latitude: z.number(),
  longitude: z.number(),
  village: z.string().nullable(),
  municipalityId: z.string().uuid().nullable(),
  defectType: z.string().nullable().optional(),
  severity: SeverityEnum.nullable().optional(),
  estimatedAreaSqM: z.number().nullable().optional(),
  estimatedCost: z.number().nullable().optional(),
  status: ComplaintStatusEnum,
  assignedOfficerId: z.string().uuid().nullable().optional(),
  description: z.string().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Complaint = z.infer<typeof ComplaintSchema>;

const coordinate = (limit: number) =>
  z
    .union([
      z.number(),
      z
        .string()
        .trim()
        .regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/)
        .transform(Number),
    ])
    .pipe(z.number().finite().min(-limit).max(limit));

export const TrackComplaintSchema = z.object({
  complaintCode: z
    .string()
    .trim()
    .max(40)
    .toUpperCase()
    .transform((code) => code.replace(/[ -]/g, ''))
    .pipe(z.string().regex(/^(?:CR[0-9]{8}|CR[A-HJ-NP-Z2-9]{16}|RD[0-9]{10})$/, 'Enter a valid tracking ID.'))
    .transform((code) => {
      if (!code.startsWith('CR')) return code;
      const suffix = code.slice(2);
      return 'CR-' + (suffix.length === 8 ? suffix : suffix.match(/.{4}/g)!.join('-'));
    }),
});

export const CreateComplaintSchema = z.object({
  citizenName: z.string().trim().min(2).max(100).regex(/\p{L}/u, 'Enter a valid name'),
  locationAccuracyMeters: coordinate(Number.MAX_VALUE).pipe(z.number().nonnegative()).optional(),
  locationSource: z.enum(['DEVICE_GPS', 'MANUAL_MAP_SELECTION']),
  locationConfirmed: z.union([z.literal(true), z.literal('true')]).transform(() => true),
  locationCapturedAt: z
    .string()
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .pipe(z.date()),
  latitude: coordinate(90),
  longitude: coordinate(180),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().max(300).optional(),
});

export type CreateComplaintDTO = z.infer<typeof CreateComplaintSchema>;

// Used when an officer updates a complaint
export const UpdateComplaintStatusSchema = z.object({
  status: ComplaintStatusEnum,
  remarks: z.string().trim().min(1).max(1000),
  assignedOfficerId: z.never().optional(),
});

export type UpdateComplaintStatusDTO = z.infer<typeof UpdateComplaintStatusSchema>;
