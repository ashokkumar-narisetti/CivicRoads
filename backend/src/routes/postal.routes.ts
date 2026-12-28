import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { handle } from './auth.routes';
import { sendSuccess } from '../utils/response';
import { installed } from '../services/routing-worker';
import { WorkflowError } from '../services/workflow.service';
import { lookup } from '../services/geocoder';
import {
  configure,
  savePostal,
  mappings,
  overview,
  simulatePostal,
  review,
  retry,
} from '../services/postal.service';
const router = Router();
router.use(rateLimit({ windowMs: 60000, limit: 100, keyGenerator: (req) => req.user!.userId }));
router.use(async (_req, _res, next) => {
  try {
    if (!(await installed()))
      throw new WorkflowError('Postal management requires approved migration 0013.', 503);
    next();
  } catch (e) {
    next(e);
  }
});
router.post(
  '/search',
  handle(async (req, res) => {
    const geo = await lookup(z.string().trim().min(2).max(150).parse(req.body.q));
    if (geo.status !== 'FOUND')
      throw new WorkflowError('Place search unavailable. Enter latitude, longitude.', 503);
    const [lat, lon] = geo.address.formatted!.split(',').map(Number);
    return sendSuccess(res, { lat, lon });
  }),
);
router.get(
  '/',
  handle(async (req, res) => sendSuccess(res, await mappings(req.query))),
);
router.get(
  '/overview',
  handle(async (_, res) => sendSuccess(res, await overview())),
);
router.get(
  '/review',
  handle(async (req, res) => sendSuccess(res, await review(req.query))),
);
router.post(
  '/mappings',
  handle(async (req, res) => sendSuccess(res, await savePostal(req.user!.userId, req.body))),
);
router.post(
  '/config',
  handle(async (req, res) => sendSuccess(res, await configure(req.user!.userId, req.body))),
);
router.post(
  '/retry',
  handle(async (req, res) => sendSuccess(res, await retry(req.user!.userId, req.body))),
);
router.post(
  '/simulate',
  handle(async (req, res) => sendSuccess(res, await simulatePostal(req.body))),
);
export default router;
