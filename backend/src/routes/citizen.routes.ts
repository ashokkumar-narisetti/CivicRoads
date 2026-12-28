import { randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { locationPoint } from '@repo/shared';
import { sendSuccess } from '../utils/response';
import { handle } from './auth.routes';
import { installed } from '../services/routing-worker';
import { prisma } from '../services/complaint.service';
import { lookup, demoAllowed } from '../services/geocoder';
import { z } from 'zod';
import { Router } from 'express';
import { submitComplaint, trackComplaint } from '../controllers/complaint.controller';
import { upload } from '../middlewares/upload.middleware';

import { rateLimit } from 'express-rate-limit';
import { sendError } from '../utils/response';

const router = Router();
const limit = (max: number) =>
  rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, null, 429, 'Too many requests. Try again in a minute.'),
  });

router.post('/report', limit(10), upload.single('image'), submitComplaint);
const watchKey = randomBytes(32);
router.post(
  '/track',
  limit(10),
  (req, res, next) => {
    res.locals.watchKey = watchKey;
    next();
  },
  trackComplaint,
);
router.post(
  '/watch',
  limit(100),
  (req, res, next) => {
    try {
      const value = jwt.verify(req.get('X-Tracking') || '', watchKey, { algorithms: ['HS256'] });
      if (typeof value === 'string' || !value.sub) return sendError(res, null, 401, 'Track again.');
      req.body = { complaintCode: value.sub };
      next();
    } catch {
      return sendError(res, null, 401, 'Track again.');
    }
  },
  trackComplaint,
);

router.post(
  '/area',
  limit(6),
  handle(async (req, res) => {
    const point = locationPoint
      .extend({ confirmed: z.literal(true) })
      .strict()
      .parse(req.body);
    if (
      !demoAllowed() ||
      !(await installed()) ||
      (await prisma.routingConfig.findFirst({ orderBy: { version: 'desc' } }))?.mode !== 'PIN_CODE_BASED'
    )
      return sendSuccess(res, {});
    const { address } = await lookup(point);
    return sendSuccess(res, {
      postalCode: address.postalCode,
      locality: address.locality || address.district,
    });
  }),
);
export default router;
