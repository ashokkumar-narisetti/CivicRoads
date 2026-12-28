import { aggregate } from './dashboard.service';
import { historyFields } from './assignment.service';
import { ComplaintStatus, Prisma, VerificationStatus } from '@repo/database';
import { DateTime } from 'luxon';
import { z } from 'zod';
import type { Request } from 'express';
import { prisma as db } from './complaint.service';
import { displaySeverity } from '@repo/shared';

export const zone = process.env.REPORT_TIMEZONE || 'Asia/Kolkata';
export const local = (date: Date) => DateTime.fromJSDate(date, { zone });
export const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => DateTime.fromISO(v, { zone }).isValid);
export function scope(req: Request) {
  return {
    municipalityId: req.user!.municipalityId!,
    assignedOfficerId: req.user!.userId,
    wardId: req.officerWardId,
    NOT: { workOrder: { is: { municipalityId: { not: req.user!.municipalityId! } } } },
  };
}
export const orderView = {
  include: {
    engineer: { select: { id: true, name: true, employeeId: true, phone: true } },
    contractor: { select: { id: true, name: true, vendorId: true, phone: true } },
    events: { orderBy: { createdAt: 'asc' } },
    evidence: { orderBy: { createdAt: 'asc' } },
  },
} as const;
export const summaryFields = {
  id: true,
  complaintCode: true,
  createdAt: true,
  status: true,
  aiStatus: true,
  address: true,
  latitude: true,
  longitude: true,
  severity: true,
  estimatedCost: true,
  potholeCount: true,
  aiAssessment: true,
  aiRepairCost: true,
  verificationStatus: true,
  wardId: true,
  ward: { select: { wardName: true } },
  workflowRevision: true,
  verifications: {
    take: 1,
    orderBy: { createdAt: 'desc' },
    select: { cost: true, severity: true, potholeCount: true, costConfirmed: true },
  },
  workOrder: {
    select: {
      id: true,
      code: true,
      assignedAt: true,
      startedAt: true,
      completedAt: true,
      actualCost: true,
      expectedAt: true,
      estimatedCost: true,
      priority: true,
      engineer: { select: { name: true } },
      contractor: { select: { name: true } },
    },
  },
  statusLogs: {
    where: { newStatus: 'COMPLETED' },
    take: 1,
    orderBy: { changedAt: 'desc' },
    select: { changedAt: true },
  },
} as const;
export const details = {
  ...summaryFields,
  description: true,
  routingStatus: true,
  locationAccuracyMeters: true,
  imageUrl: true,
  aiConfidence: true,
  aiProcessedAt: true,
  modelVersion: true,
  boundingBoxes: true,
  municipality: { select: { name: true } },
  assignedOfficer: { select: { name: true } },
  assignmentHistory: { select: historyFields, orderBy: { revision: 'asc' } },
  inspections: { orderBy: { createdAt: 'desc' } },
  verifications: { orderBy: { createdAt: 'desc' } },
  statusLogs: { orderBy: { changedAt: 'asc' } },
  workOrder: orderView,
} as const;
export type Row = Prisma.ComplaintGetPayload<{ select: typeof summaryFields }>;
export function line(r: Row) {
  const a = r.aiAssessment as { overallSeverity?: string } | null;
  const c = r.aiRepairCost as { minimum?: number; maximum?: number; isDemonstration?: boolean } | null;
  const w = r.workOrder,
    verified = r.verifications[0];
  return {
    id: r.id,
    code: r.complaintCode,
    createdAt: r.createdAt,
    location: r.address || r.latitude + ', ' + r.longitude,
    ward: r.ward?.wardName,
    count: r.potholeCount,
    severity: a?.overallSeverity ?? (r.severity ? displaySeverity(r.severity) : null),
    status: r.status,
    verification: r.verificationStatus,
    ai: r.aiStatus,
    low: c?.minimum ?? r.estimatedCost?.toNumber() ?? null,
    high: c?.maximum ?? r.estimatedCost?.toNumber() ?? null,
    demo: !!c?.isDemonstration,
    verified: verified?.cost?.toNumber() ?? null,
    verifiedSeverity: verified?.severity,
    actual: w?.actualCost?.toNumber() ?? null,
    completedAt: w?.completedAt ?? r.statusLogs[0]?.changedAt,
    order: w?.code,
    priority: w?.priority,
    assignee: w?.engineer?.name || w?.contractor?.name,
    expectedAt: w?.expectedAt,
    overdue: !!w && !w.completedAt && w.expectedAt < new Date(),
  };
}
export const filters = z.object({
  period: z.enum(['all', 'today', '7', '30', 'month', 'year', 'custom']).default('all'),
  from: day.optional(),
  to: day.optional(),
  status: z.nativeEnum(ComplaintStatus).optional(),
  verification: z.nativeEnum(VerificationStatus).optional(),
  wardId: z.string().optional(),
  severity: z.enum(['LOW', 'MODERATE', 'SEVERE', 'CRITICAL']).optional(),
  q: z.string().trim().max(120).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().positive().max(1000000).default(1),
  size: z.coerce.number().int().min(1).max(100).default(10),
  sort: z.enum(['createdAt', 'complaintCode', 'status', 'potholeCount', 'expectedAt']).default('createdAt'),
  direction: z.enum(['asc', 'desc']).default('desc'),
});
export function cohort(req: Request, raw: unknown, admin = false) {
  const f = filters.parse(raw);
  const today = local(new Date()).startOf('day');
  const start =
    f.period === 'custom'
      ? DateTime.fromISO(day.parse(f.from), { zone })
      : f.period === 'month'
        ? today.startOf('month')
        : f.period === 'year'
          ? today.startOf('year')
          : f.period === 'all'
            ? null
            : today.minus({ days: f.period === 'today' ? 0 : Number(f.period) - 1 });
  const end = f.period === 'custom' ? DateTime.fromISO(day.parse(f.to), { zone }) : today;
  if (start && end < start)
    throw new z.ZodError([{ code: 'custom', path: ['to'], message: 'Invalid dates' }]);
  const where: Prisma.ComplaintWhereInput = {
    ...(admin ? {} : scope(req)),
    status: f.status,
    verificationStatus: f.verification,
    createdAt: { gte: start?.toJSDate(), lt: end.plus({ days: 1 }).toJSDate() },
  };
  if (f.wardId) where.AND = [{ wardId: f.wardId }];
  if (f.q)
    where.OR = [
      { address: { contains: f.q, mode: 'insensitive' } },
      { complaintCode: { contains: f.q, mode: 'insensitive' } },
    ];
  if (f.overdue === 'true') where.workOrder = { expectedAt: { lt: new Date() }, completedAt: null };
  if (f.severity) {
    const legacy = { LOW: 'LOW', MODERATE: 'MEDIUM', SEVERE: 'HIGH', CRITICAL: 'CRITICAL' } as const;
    where.AND = [
      ...(Array.isArray(where.AND) ? where.AND : []),
      {
        OR: [
          { aiAssessment: { path: ['overallSeverity'], equals: f.severity } },
          { aiAssessment: { equals: Prisma.DbNull }, severity: legacy[f.severity] },
        ],
      },
    ];
  }
  const orderBy: Prisma.ComplaintOrderByWithRelationInput =
    f.sort === 'expectedAt' ? { workOrder: { expectedAt: f.direction } } : { [f.sort]: f.direction };
  return {
    f,
    where,
    orderBy: [orderBy, { id: 'asc' as const }],
    period: (start?.toISODate() || 'All submissions') + ' to ' + end.toISODate() + ' (' + zone + ')',
  };
}
export async function listing(req: Request) {
  const { where, orderBy, f } = cohort(req, req.query);
  const [records, total, wards] = await Promise.all([
    db.complaint.findMany({
      where,
      orderBy,
      skip: (f.page - 1) * f.size,
      take: f.size,
      select: summaryFields,
    }),
    db.complaint.count({ where }),
    db.ward.findMany({
      where: { municipalityId: req.user!.municipalityId, id: req.officerWardId },
      select: { id: true, wardName: true },
    }),
  ]);
  return { rows: records.map(line), total, wards };
}
type Item = ReturnType<typeof line>;
function distribution(rows: Item[], name: (v: Item) => string) {
  const map = new Map<string, number>();
  for (const r of rows) {
    const key = name(r);
    map.set(key, (map.get(key) || 0) + 1);
  }
  return Array.from(map, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}
export function metrics(rows: Item[]) {
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const total = rows.length,
    completed = count('COMPLETED'),
    rejected = count('REJECTED');
  const resolved = rows.filter((r) => r.status === 'COMPLETED' && r.completedAt);
  const hours = resolved
    .map((r) => (r.completedAt!.getTime() - r.createdAt.getTime()) / 3600000)
    .filter((h) => h >= 0);
  const money = (key: 'verified' | 'actual' | 'low' | 'high') => {
    const values = rows.filter((r) => r[key] != null && (!['low', 'high'].includes(key) || !r.demo));
    return values.length ? values.reduce((sum, r) => sum + Math.round(r[key]! * 100), 0) / 100 : null;
  };
  const monthly = new Map<
    string,
    {
      name: string;
      submitted: number;
      resolved: number;
      estimated: number | null;
      verified: number | null;
      actual: number | null;
    }
  >();
  const month = (date: Date) => {
    const name = local(date).toFormat('yyyy-MM');
    if (!monthly.has(name))
      monthly.set(name, { name, submitted: 0, resolved: 0, estimated: null, verified: null, actual: null });
    return monthly.get(name)!;
  };
  for (const r of rows) {
    const p = month(r.createdAt);
    p.submitted++;
    if (!r.demo && r.high != null) p.estimated = Math.round(((p.estimated ?? 0) + r.high) * 100) / 100;
    if (r.verified != null) p.verified = Math.round(((p.verified ?? 0) + r.verified) * 100) / 100;
    if (r.completedAt) {
      const m = month(r.completedAt);
      m.resolved++;
      if (r.actual != null) m.actual = Math.round(((m.actual ?? 0) + r.actual) * 100) / 100;
    }
  }
  return {
    total,
    submitted: count('SUBMITTED'),
    review: count('UNDER_REVIEW'),
    assigned: count('ASSIGNED'),
    progress: count('IN_PROGRESS'),
    completed,
    rejected,
    pending: total - completed - rejected,
    severe: rows.filter((r) => ['SEVERE', 'CRITICAL'].includes(r.severity || '')).length,
    verification: rows.filter(
      (r) =>
        ['PENDING', 'FIELD_INSPECTION_REQUIRED'].includes(r.verification) &&
        !['COMPLETED', 'REJECTED'].includes(r.status),
    ).length,
    overdue: rows.filter((r) => r.overdue).length,
    orders: rows.filter((r) => r.order).length,
    ordersDone: resolved.filter((r) => r.order).length,
    low: money('low'),
    high: money('high'),
    verified: money('verified'),
    actual: money('actual'),
    demoCount: rows.filter((r) => r.demo).length,
    resolution: total ? +((completed * 100) / total).toFixed(1) : 0,
    hours: hours.length ? +(hours.reduce((s, x) => s + x, 0) / hours.length).toFixed(1) : null,
    statuses: distribution(rows, (r) => r.status),
    severities: distribution(rows, (r) => r.severity || 'Unassessed'),
    wards: distribution(rows, (r) => r.ward || 'No ward'),
    hotspots: distribution(rows, (r) => r.location.trim().toLowerCase())
      .filter((x) => x.value > 1)
      .slice(0, 10),
    months: [...monthly.values()].sort((a, b) => a.name.localeCompare(b.name)),
    daily: distribution(rows, (r) => local(r.createdAt).toISODate()!).sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  };
}
export async function snapshot(req: Request, raw: unknown) {
  const { period, where, orderBy } = cohort(req, raw);
  const rows = (await db.complaint.findMany({ where, orderBy, select: summaryFields })).map(line);
  return { rows, period, summary: metrics(rows) };
}

export async function overview(req: Request, raw: unknown) {
  return aggregate(req, raw, false);
}
