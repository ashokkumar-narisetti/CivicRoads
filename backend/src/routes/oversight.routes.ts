import { Router } from 'express';
import axios from 'axios';
import { z } from 'zod';
import { prisma as db } from '../services/complaint.service';
import { WorkflowError } from '../services/workflow.service';
import { audit, digest } from '../services/auth.service';
import { sendSuccess } from '../utils/response';
import { handle } from './auth.routes';
import { registry, analyse, activity, dashboard } from '../services/oversight.service';
import { details, local, cohort } from '../services/portal.service';
import { configuration, defaults } from '../services/settings.service';
import { render } from '../services/export.service';
const router = Router();
const admin = { select: { name: true } };
router.get(['/complaints', '/complaints/unassigned', '/work-orders'], (req, res, next) => {
  if (
    req.path === '/complaints' &&
    !req.query.page &&
    (!Object.keys(req.query).length || req.query.review || req.query.offset)
  )
    return next();
  return handle(async (req, res) =>
    sendSuccess(
      res,
      await registry(
        req,
        {
          ...req.query,
          ...(req.path === '/work-orders'
            ? { orders: req.query.orders || 'all' }
            : req.path.endsWith('unassigned')
              ? { review: 'true' }
              : {}),
        },
        true,
      ),
    ),
  )(req, res, next);
});
router.get(
  '/complaints/:code',
  handle(async (req, res) => {
    const record = await db.complaint.findUnique({
      where: { complaintCode: req.params.code },
      select: {
        ...details,
        municipalityId: true,
        assignedOfficerId: true,
        routingRevision: true,
        routingReason: true,
        notes: { include: { admin }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!record) throw new WorkflowError('Complaint unavailable.', 404);
    sendSuccess(res, { ...record, audit: (await activity(req, {}, false, record.id)).rows });
  }),
);
router.post(
  '/complaints/:code/notes',
  handle(async (req, res) => {
    const { text } = z
      .object({ text: z.string().trim().min(3).max(1500) })
      .strict()
      .parse(req.body);
    await db.$transaction(async (tx) => {
      const note = await tx.administrativeNote.create({
        data: {
          admin: { connect: { id: req.user!.userId } },
          complaint: { connect: { complaintCode: req.params.code } },
          text,
        },
      });
      await audit(tx, 'ADMIN_NOTE', req.user, note.complaintId);
    });
    sendSuccess(res, {}, 201);
  }),
);
router.get(
  ['/dashboard', '/analytics', '/ai/metrics'],
  handle(async (req, res) => {
    const { period } = cohort(req, req.query, true);
    const summary = dashboard(req, req.query);
    if (req.path === '/ai/metrics') {
      const health = axios
        .get(new URL('/health', process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').href, {
          proxy: false,
          timeout: 3000,
          maxRedirects: 0,
        })
        .then((x) => x.data.modelLoaded === true)
        .catch(() => false);
      const [info, ready] = await Promise.all([summary, health]);
      return sendSuccess(res, { ...info, period, ready });
    }
    const [info, [directory]] = await Promise.all([
      summary,
      db.$queryRaw<object[]>`
SELECT (SELECT count(*)::int FROM "Municipality" WHERE "isActive") municipalities,
(SELECT count(*)::int FROM "Ward" w JOIN "Municipality" m ON m.id=w."municipalityId" WHERE w."isActive" AND m."isActive") wards,
count(*) filter(where role='OFFICER')::int officers,count(*) filter(where role='FIELD_ENGINEER' and "isAvailable" and not "onLeave")::int engineers,
(SELECT count(*)::int FROM "Contractor") contractors FROM "Officer" WHERE "isActive" AND NOT suspended`,
    ]);
    sendSuccess(res, { ...info, period, directory });
  }),
);
router.get(
  '/audit-logs',
  handle(async (req, res) => sendSuccess(res, await activity(req, req.query))),
);
router.get(
  '/settings',
  handle(async (req, res) => {
    const history = await db.systemSetting.findMany({ orderBy: { version: 'desc' }, include: { admin } });
    sendSuccess(res, { version: history[0]?.version ?? 0, config: history[0]?.config ?? defaults, history });
  }),
);
router.patch(
  '/settings',
  handle(async (req, res) => {
    const { version, config, reason } = z
      .object({
        version: z.number().int().nonnegative(),
        config: configuration,
        reason: z.string().trim().min(5).max(500),
      })
      .strict()
      .parse(req.body);
    if (config.demonstration) {
      const allowed = await axios
        .get(new URL('/health', process.env.ML_SERVICE_URL || 'http://127.0.0.1:8000').href, {
          timeout: 3000,
          proxy: false,
          maxRedirects: 0,
        })
        .then((x) => x.data.demonstrationAllowed === true)
        .catch(() => false);
      if (!allowed)
        throw new WorkflowError('Demonstration pricing requires a development inference service.', 400);
    }
    await db.$transaction(async (tx) => {
      const latest = await tx.systemSetting.findFirst({ orderBy: { version: 'desc' } });
      if ((latest?.version ?? 0) !== version)
        throw new WorkflowError('Settings changed. Refresh before saving.');
      const adminId = req.user!.userId;
      await tx.systemSetting.create({ data: { version: version + 1, config, reason, adminId } });
      await tx.authEvent.create({
        data: {
          event: 'SETTINGS_UPDATED',
          success: true,
          actorId: adminId,
          actorRole: 'ADMIN',
          targetId: String(version + 1),
          previous: latest?.config ?? defaults,
          updated: config,
          reason,
        },
      });
    });
    sendSuccess(res, { version: version + 1 });
  }),
);
router.get(
  '/notifications',
  handle(async (req, res) => {
    const data = await db.notificationBroadcast.findMany({
      include: { admin, notifications: { select: { readAt: true } } },
      orderBy: { createdAt: 'desc' },
    });
    sendSuccess(
      res,
      data.map(({ notifications, ...b }) => ({
        ...b,
        recipients: notifications.length,
        read: notifications.filter((n) => n.readAt).length,
      })),
    );
  }),
);
router.post(
  '/notifications/broadcast',
  handle(async (req, res) => {
    const { requestId, preview, ...data } = z
      .object({
        title: z.string().trim().min(3).max(100),
        message: z.string().trim().min(3).max(1500),
        priority: z.enum(['NORMAL', 'HIGH', 'URGENT']),
        audience: z.enum(['ALL', 'MUNICIPALITY', 'OFFICER', 'OVERDUE']),
        targetId: z.string().min(1).optional(),
        requestId: z.string().uuid(),
        preview: z.string().optional(),
      })
      .strict()
      .parse(req.body);
    const { audience, targetId } = data;
    if (['OFFICER', 'MUNICIPALITY'].includes(audience) !== !!targetId)
      throw new WorkflowError('Check the target audience.', 400);
    const result = await db.$transaction(async (tx) => {
      const people = await tx.officer.findMany({
        where: {
          role: 'OFFICER',
          isActive: true,
          suspended: false,
          municipality: { isActive: true },
          id: audience === 'OFFICER' ? targetId : undefined,
          municipalityId: audience === 'MUNICIPALITY' ? targetId : undefined,
          complaints:
            audience === 'OVERDUE'
              ? { some: { workOrder: { completedAt: null, expectedAt: { lt: new Date() } } } }
              : undefined,
        },
        select: { id: true },
        orderBy: { id: 'asc' },
      });
      const key = digest(JSON.stringify([requestId, data, people]));
      if (!preview) return { preview: key, count: people.length };
      if (preview !== key || !people.length)
        throw new WorkflowError('Recipients changed or unavailable. Preview again.');
      const adminId = req.user!.userId;
      const b = await tx.notificationBroadcast.create({ data: { ...data, requestId, adminId } });
      await tx.notification.createMany({
        data: people.map((p) => ({
          officerId: p.id,
          broadcastId: b.id,
          eventKey: 'announcement/' + b.id,
          message: '[' + data.priority + '] ' + data.title + ' / ' + data.message,
        })),
      });
      await audit(tx, 'BROADCAST_SENT', req.user, b.id);
      return { count: people.length };
    });
    sendSuccess(res, result);
  }),
);
router.post(
  '/reports/generate',
  handle(async (req, res) => {
    const { type, format } = z
      .object({
        type: z.enum([
          'Daily',
          'Weekly',
          'Monthly',
          'Custom',
          'Municipality',
          'Ward',
          'Officer',
          'Contractor',
          'Work orders',
          'Expenditure',
          'AI monitoring',
          'Severity',
          'Unassigned',
          'Rejected',
          'Audit',
        ]),
        format: z.enum(['pdf', 'xlsx', 'csv']),
      })
      .parse(req.body);
    const params = {
      ...req.body,
      ...(
        {
          Daily: { period: 'today' },
          Weekly: { period: '7' },
          Monthly: { period: 'month' },
          Custom: { period: 'custom' },
          Rejected: { status: 'REJECTED' },
          Unassigned: { review: 'true' },
          'Work orders': { orders: req.body.orders || 'all' },
          Contractor: { orders: 'all' },
        } as Record<string, object>
      )[type],
    };
    const subtitle = [
      req.staff!.name + ' / Generated ' + local(new Date()).toFormat('yyyy-MM-dd HH:mm ZZZZ'),
      Object.entries(params)
        .filter(([k]) =>
          [
            'q',
            'municipalityId',
            'wardId',
            'officerId',
            'severity',
            'status',
            'verification',
            'routingStatus',
            'aiStatus',
            'actor',
            'event',
            'orders',
            'contractorId',
            'engineerId',
            'overdue',
            'review',
          ].includes(k),
        )
        .map(([k, v]) => k + '=' + String(v).slice(0, 120))
        .join(', ') || 'All matching records',
    ];
    const title = 'CivicRoads | ' + type + ' report';
    const send = async (period: string, summary: string[], headers: string[], values: unknown[][]) => {
      await audit(db, 'REPORT_EXPORTED', req.user, type + ' / ' + format);
      return render(
        res,
        type,
        format,
        title,
        [period, ...subtitle],
        summary,
        headers,
        values.map((row) =>
          row.map((v) =>
            v instanceof Date
              ? local(v).toFormat('yyyy-MM-dd HH:mm')
              : typeof v === 'number'
                ? v
                : String(v ?? ''),
          ),
        ),
      );
    };
    if (type === 'Audit') {
      const a = await activity(req, params, false);
      return send(
        a.period,
        [a.total + ' events'],
        ['Date', 'Actor', 'Action', 'Target', 'Reason', 'Result'],
        a.rows.map((x) => [x.dt, x.name, x.event, x.target, x.reason, x.success ? 'OK' : 'Denied']),
      );
    }
    const { rows, period } = await registry(req, params);
    const s = analyse(rows);
    const summary = [
      s.total +
        ' complaints / ' +
        s.completed +
        ' completed / ' +
        s.overdue +
        ' overdue / ' +
        s.ai.potholes +
        ' potholes',
      'INR preliminary ' +
        (s.low ?? '-') +
        ' to ' +
        (s.high ?? '-') +
        ' / verified ' +
        (s.verifiedMin ?? '-') +
        ' to ' +
        (s.verifiedMax ?? '-') +
        ' / recorded ' +
        (s.actual ?? '-') +
        ' / demo estimates excluded ' +
        s.demoCount,
    ];
    const groups = { Municipality: s.cities, Ward: s.wards, Officer: s.officers, Contractor: s.contractors };
    if (type in groups)
      return send(
        period,
        summary,
        [type, 'Total', 'Open', 'Completed', 'Overdue', 'Resolved %', 'Actual INR'],
        groups[type as keyof typeof groups].map((g) => [
          g.name,
          g.total,
          g.open,
          g.completed,
          g.overdue,
          g.resolution,
          g.actual,
        ]),
      );
    if (type === 'Severity')
      return send(
        period,
        summary,
        ['Preliminary severity', 'Complaints'],
        s.severities.map((x) => [x.name, x.value]),
      );
    if (type === 'AI monitoring')
      return send(
        period,
        summary,
        ['Complaint', 'Inference', 'Model', 'Count', 'Confidence', 'Latency ms', 'Verification'],
        rows.map((x) => [x.code, x.ai, x.model, x.count, x.confidence, x.inference, x.verification]),
      );
    if (type === 'Expenditure')
      return send(
        period,
        summary,
        ['Complaint', 'Min INR', 'Max INR', 'Verified min INR', 'Verified max INR', 'Actual INR', 'Pricing'],
        rows.map((x) => [
          x.code,
          x.low,
          x.high,
          x.verifiedMin,
          x.verifiedMax,
          x.actual,
          x.demo ? 'Demo' : 'Standard',
        ]),
      );
    if (type === 'Work orders')
      return send(
        period,
        summary,
        ['Order', 'Complaint', 'Assigned', 'Provider', 'Expected', 'Status', 'Actual INR'],
        rows.map((x) => [x.order, x.code, x.assignedAt, x.assignee, x.expectedAt, x.work, x.actual]),
      );
    return send(
      period,
      summary,
      ['Complaint', 'Submitted', 'Municipality', 'Officer', 'Severity', 'Status', 'Routing'],
      rows.map((x) => [x.code, x.createdAt, x.municipality, x.officer, x.severity, x.status, x.routing]),
    );
  }),
);
export default router;
