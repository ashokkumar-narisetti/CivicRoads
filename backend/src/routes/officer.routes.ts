import { changes } from '../services/updates';
import { Router } from 'express';
import { authenticate, requireRole } from '../middlewares/auth.middleware';
import { prisma as db } from '../services/complaint.service';
import { sendSuccess, sendError } from '../utils/response';
import { handle } from './auth.routes';
import { details, listing, scope, overview, orderView } from '../services/portal.service';
import { processAction, evidence } from '../services/workflow.service';
import { upload } from '../middlewares/upload.middleware';
import { notificationScope, reminders } from '../services/notification.service';
import { generate } from '../services/export.service';

const router = Router();
router.use(authenticate, requireRole(['OFFICER']));
router.get('/changes', changes);
router.get(
  '/coverage',
  handle(async (req, res) => {
    const pins = await db.postalVersion.findMany({
      where: { municipalityId: req.user!.municipalityId!, effectiveTo: null },
      select: { postalCode: true },
      orderBy: { postalCode: 'asc' },
    });
    sendSuccess(
      res,
      pins.map((p) => p.postalCode),
    );
  }),
);
router.get(
  ['/dashboard', '/analytics'],
  handle(async (req, res) => {
    const { summary, period } = await overview(req, req.query);
    return sendSuccess(res, { ...summary, period });
  }),
);
router.get(
  '/complaints',
  handle(async (req, res) => sendSuccess(res, await listing(req))),
);
router.get(
  ['/complaints/:id', '/complaints/:id/assessment'],
  handle(async (req, res) => {
    const row = await db.complaint.findFirst({
      where: { ...scope(req), OR: [{ id: req.params.id }, { complaintCode: req.params.id }] },
      select: details,
    });
    if (!row || (row.workOrder && row.workOrder.municipalityId !== req.user!.municipalityId))
      return sendError(res, null, 404, 'Complaint unavailable.');
    return sendSuccess(res, row);
  }),
);
for (const action of ['review', 'verify', 'inspection', 'work-orders']) {
  router.post(
    '/complaints/:id/' + action,
    handle(async (req, res) =>
      sendSuccess(
        res,
        await processAction(req, action === 'work-orders' ? 'create' : action),
        action === 'work-orders' ? 201 : 200,
      ),
    ),
  );
}
router.patch(
  '/complaints/:id/status',
  handle(async (req, res) => sendSuccess(res, await processAction(req, 'status'))),
);
router.get(
  ['/work-orders', '/work-orders/:id'],
  handle(async (req, res) => {
    const rows = await db.workOrder.findMany({
      where: { id: req.params.id, municipalityId: req.user!.municipalityId, complaint: scope(req) },
      include: {
        ...orderView.include,
        complaint: { select: { status: true, complaintCode: true, workflowRevision: true } },
      },
      orderBy: { expectedAt: 'asc' },
    });
    if (req.params.id && !rows.length) return sendError(res, null, 404, 'Order unavailable.');
    return sendSuccess(res, req.params.id ? rows[0] : rows);
  }),
);
router.patch(
  '/work-orders/:id',
  handle(async (req, res) => sendSuccess(res, await processAction(req, 'edit'))),
);
for (const action of ['complete', 'progress'])
  router.post(
    '/work-orders/:id/' + action,
    handle(async (req, res) => sendSuccess(res, await processAction(req, action))),
  );
router.post(
  '/work-orders/:id/evidence',
  upload.single('image'),
  handle(async (req, res) => sendSuccess(res, await evidence(req), 201)),
);
router.get(
  ['/engineers', '/contractors'],
  handle(async (req, res) => {
    const where = { municipalityId: req.user!.municipalityId, isActive: true, isAvailable: true };
    const active = { completedAt: null, municipalityId: where.municipalityId };
    if (req.path === '/engineers') {
      const ward = req.officerWardId || String(req.query.wardId || '');
      const rows = await db.officer.findMany({
        where: {
          ...where,
          role: 'FIELD_ENGINEER',
          onLeave: false,
          suspended: false,
          OR: [{ wardId: null }, { wardId: ward }],
        },
        select: {
          id: true,
          name: true,
          employeeId: true,
          phone: true,
          municipalityId: true,
          isAvailable: true,
          _count: { select: { engineeringOrders: { where: active } } },
        },
      });
      return sendSuccess(
        res,
        rows.map((r) => ({ ...r, active: r._count.engineeringOrders })),
      );
    }
    const rows = await db.contractor.findMany({
      where: {
        isActive: true,
        isAvailable: true,
        OR: [
          { municipalityId: where.municipalityId },
          { areas: { some: { municipalityId: where.municipalityId } } },
        ],
      },
      select: {
        id: true,
        name: true,
        vendorId: true,
        phone: true,
        municipalityId: true,
        isAvailable: true,
        _count: { select: { orders: { where: active } } },
      },
    });
    return sendSuccess(
      res,
      rows.map((r) => ({ ...r, active: r._count.orders })),
    );
  }),
);
router.get(
  '/notifications',
  handle(async (req, res) => {
    if (req.query.summary === 'true')
      return sendSuccess(res, {
        unread: await db.notification.count({ where: { ...notificationScope(req), readAt: null } }),
        items: [],
      });
    await reminders(scope(req));
    const items = await db.notification.findMany({
      where: notificationScope(req),
      orderBy: { createdAt: 'desc' },
      select: { id: true, message: true, readAt: true, createdAt: true, complaintId: true },
    });
    return sendSuccess(res, { items, unread: items.filter((x) => !x.readAt).length });
  }),
);
router.patch(
  ['/notifications/read-all', '/notifications/:id/read'],
  handle(async (req, res) => {
    const where = { ...notificationScope(req), id: req.params.id };
    const result = await db.notification.updateMany({
      where: { ...where, readAt: null },
      data: { readAt: new Date() },
    });
    if (req.params.id && !result.count && !(await db.notification.count({ where })))
      return sendError(res, null, 404, 'Unavailable');
    return sendSuccess(res, {});
  }),
);
router.post('/reports/generate', handle(generate));
export default router;
