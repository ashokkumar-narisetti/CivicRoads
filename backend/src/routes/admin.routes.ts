import {changes} from '../services/updates';
import postal from './postal.routes';
import boundaries from './boundaries.routes';
import directory from './directory.routes';
import oversight from './oversight.routes';
import { reminders } from '../services/notification.service';
import accounts from './accounts.routes';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middlewares/auth.middleware';
import { prisma } from '../services/complaint.service';
import { routeComplaint, historyFields } from '../services/assignment.service';
import { sendSuccess, sendError } from '../utils/response';

const router = Router();
router.use(authenticate, requireRole(['ADMIN']));
router.get('/changes',changes);
router.use('/postal', postal);
router.use('/boundaries', boundaries);
router.use('/officers', accounts);
router.use(directory, oversight);
router.get('/complaints', async (req, res, next) => {
  try {
    const { offset, review } = z
      .object({
        offset: z.coerce.number().int().nonnegative().default(0),
        review: z.enum(['true', 'false']).optional(),
      })
      .parse(req.query);
    return sendSuccess(
      res,
      await prisma.complaint.findMany({
        where:
          review === 'true'
            ? { OR: [{ routingStatus: { not: 'ASSIGNED' } }, { assignedOfficerId: null }] }
            : {},
        select: {
          complaintCode: true,
          createdAt: true,
          latitude: true,
          longitude: true,
          address: true,
          status: true,
          locationConfirmed: true,
          locationSource: true,
          locationAccuracyMeters: true,
          locationCapturedAt: true,
          routingReason: true,
          routingStatus: true,
          routingRevision: true,
          municipalityId: true,
          wardId: true,
          assignedOfficerId: true,
          assignmentHistory: { select: historyFields, orderBy: { revision: 'desc' } },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
        skip: offset,
      }),
    );
  } catch (error) {
    next(error);
  }
});
router.post('/complaints/:code/assignment', async (req, res, next) => {
  try {
    const input = z
      .object({
        municipalityId: z.string().min(1),
        officerId: z.string().min(1),
        wardId: z.string().min(1).optional(),
        reason: z.string().trim().min(1).max(1000),
        preserveOrder: z.boolean().optional(),
        revision: z.number().int().nonnegative(),
      })
      .strict()
      .parse(req.body);
    const changed = await routeComplaint(prisma, req.params.code, { ...input, adminId: req.user!.userId });
    if (changed)
      void reminders({ complaintCode: req.params.code }).catch(() =>
        console.warn('Notification refresh pending'),
      );
    return changed
      ? sendSuccess(res, { assigned: true })
      : sendError(res, null, 409, 'Refresh the complaint and check eligibility.');
  } catch (error) {
    next(error);
  }
});
export default router;
