import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { prisma } from './complaint.service';
import { scope } from './portal.service';
import { notificationScope } from './notification.service';
import { sendSuccess } from '../utils/response';

// Only a scoped change marker crosses the wire. Actual reads still run all resource guards.
export const changes: RequestHandler = async (req, res, next) => {
  try {
    const officer = req.user!.role === 'OFFICER';
    const where = officer ? scope(req) : {};
    const snapshot = await Promise.all([
      prisma.complaint.aggregate({ where, _count: true, _max: { updatedAt: true } }),
      prisma.workOrder.aggregate({
        where: officer ? { complaint: where } : {},
        _count: true,
        _max: { updatedAt: true },
      }),
      officer
        ? prisma.notification.aggregate({
            where: notificationScope(req),
            _count: true,
            _max: { createdAt: true, readAt: true },
          })
        : null,
    ]);
    res.set('Cache-Control', 'no-store');
    sendSuccess(res, createHash('sha256').update(JSON.stringify(snapshot)).digest('hex'));
  } catch (e) {
    next(e);
  }
};
