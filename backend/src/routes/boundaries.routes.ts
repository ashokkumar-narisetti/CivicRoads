import { rateLimit } from 'express-rate-limit';
import { Router } from 'express';
import { z } from 'zod';
import { boundaryTarget, draft } from '@repo/shared';
import { handle } from './auth.routes';
import { sendSuccess } from '../utils/response';
import { prisma as db } from '../services/complaint.service';
import { WorkflowError } from '../services/workflow.service';
import {
  spatial,
  previewFile,
  version,
  inspect,
  save,
  change,
  impact,
  simulate,
  scenario,
  transition,
} from '../services/coverage.service';
const router = Router();
router.use(
  rateLimit({
    windowMs: 60000,
    limit: 180,
    keyGenerator: (req) => req.user!.userId,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: 'Too many boundary requests. Retry in one minute.' },
  }),
);
let migrated = false;
router.use(async (_req, res, next) => {
  try {
    if (!migrated)
      migrated = (
        await db.$queryRaw<
          { ready: boolean }[]
        >`SELECT to_regclass('public."BoundaryVersion"') IS NOT NULL ready`
      )[0].ready;
    if (!migrated) throw new WorkflowError('Boundary management requires approved migration 0012.', 503);
    next();
  } catch (error) {
    next(error);
  }
});
const id = z.string().min(1).max(120);
router.get(
  '/',
  handle(async (req, res) => {
    const { municipalityId, wardId, offset } = z
      .object({
        municipalityId: id.optional(),
        wardId: id.optional(),
        offset: z.coerce.number().int().min(0).default(0),
      })
      .parse(req.query);
    return sendSuccess(
      res,
      await db.boundaryVersion.findMany({
        where: { municipalityId, wardId: wardId ?? (municipalityId ? null : undefined) },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 15,
        skip: offset,
        select: {
          id: true,
          version: true,
          status: true,
          category: true,
          createdAt: true,
          reason: true,
          municipality: { select: { name: true } },
          ward: { select: { wardName: true } },
        },
      }),
    );
  }),
);
router.get(
  '/map',
  handle(async (req, res) => {
    const n = z.coerce.number().finite();
    const { west, south, east, north, tolerance } = z
      .object({ west: n, south: n, east: n, north: n, tolerance: n.min(0).max(0.05) })
      .parse(req.query);
    return sendSuccess(
      res,
      await spatial(
        (
          tx,
        ) => tx.$queryRaw`SELECT b.id,b.category::text,b."wardId",b."municipalityId",coalesce(w."wardName",m.name) name,b.version,
ST_AsGeoJSON(ST_SimplifyPreserveTopology(b.shape,${tolerance}::float8))::json geometry
FROM "BoundaryVersion" b JOIN "Municipality" m ON m.id=b."municipalityId" LEFT JOIN "Ward" w ON w.id=b."wardId"
WHERE b.status='ACTIVE' AND b.shape && ST_MakeEnvelope(${west}::float8,${south}::float8,${east}::float8,${north}::float8,4326) ORDER BY b.id LIMIT 101`,
      ),
    );
  }),
);
router.post(
  '/preview',
  handle(async (req, res) => {
    const data = boundaryTarget.extend({ compare: id.optional() }).parse(req.body);
    return sendSuccess(res, await spatial((tx) => inspect(tx, data, false, data.compare)));
  }),
);
function limitPositions(rows: z.infer<typeof boundaryTarget>[]) {
  if (
    rows.reduce(
      (n, { geometry: g }) =>
        n + (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()).reduce((a, b) => a + b.length, 0),
      0,
    ) > 10000
  )
    throw new WorkflowError('Split files above 10000 positions.', 400);
}
router.post(
  '/import-preview',
  handle(async (req, res) => {
    const items = z.array(boundaryTarget).min(1).max(25).parse(req.body.items);
    limitPositions(items);
    if (items.some((item) => item.category !== items[0].category))
      throw new WorkflowError('Choose one source per file.', 400);
    return sendSuccess(res, await spatial((tx) => previewFile(tx, items)));
  }),
);
router.post(
  '/drafts',
  handle(async (req, res) => {
    const rows = z.array(draft).min(1).max(25).parse(req.body.items);
    limitPositions(rows);
    return sendSuccess(
      res,
      await spatial(async (tx) => {
        const out = [];
        for (const row of rows) out.push(await save(tx, req.user!.userId, row));
        return out;
      }, true),
      201,
    );
  }),
);
router.post(
  '/simulate',
  handle(async (req, res) => sendSuccess(res, await spatial((tx) => simulate(tx, scenario.parse(req.body))))),
);
router.post(
  '/export',
  handle(async (req, res) => {
    const ids = z.array(id).min(1).max(25).parse(req.body.ids);
    const rows = await db.boundaryVersion.findMany({
      where: { id: { in: ids } },
      select: {
        geometry: true,
        version: true,
        category: true,
        status: true,
        description: true,
        reference: true,
        documentDate: true,
        municipality: { select: { name: true, code: true } },
        ward: { select: { wardName: true, wardNumber: true } },
      },
    });
    return sendSuccess(res, {
      type: 'FeatureCollection',
      features: rows.map(({ geometry, ...properties }) => ({ type: 'Feature', properties, geometry })),
    });
  }),
);
router.get(
  '/:id',
  handle(async (req, res) =>
    sendSuccess(
      res,
      await spatial(async (tx) => ({
        ...(await version(tx, req.params.id)),
        events: await tx.authEvent.findMany({
          where: { targetId: req.params.id, event: { startsWith: 'BOUNDARY_' } },
          orderBy: { createdAt: 'desc' },
          select: { actorId: true, event: true, reason: true, createdAt: true },
        }),
      })),
    ),
  ),
);
router.get(
  '/:id/impact',
  handle(async (req, res) =>
    sendSuccess(res, await spatial(async (tx) => impact(tx, await version(tx, req.params.id)))),
  ),
);
router.post(
  '/:id/transition',
  handle(async (req, res) =>
    sendSuccess(
      res,
      await spatial((tx) => change(tx, req.params.id, req.user!.userId, transition.parse(req.body)), true),
    ),
  ),
);
export default router;
