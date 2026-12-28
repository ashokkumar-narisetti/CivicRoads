require('./local.cjs').open();
require('../backend/src/env');
const { prisma: d, ComplaintService } = require('../backend/src/services/complaint.service');
const { dashboard, registry } = require('../backend/src/services/oversight.service');
const { spatial, simulate } = require('../backend/src/services/coverage.service');
const { mappings, overview, review } = require('../backend/src/services/postal.service');
const assert = require('assert/strict'),
  fs = require('fs');
const env = new URL(process.env.DATABASE_URL);
const live = env.hostname.endsWith('.pooler.supabase.com');
assert(!live && env.hostname === '127.0.0.1' && env.port === '55491');
let ops = 0;
d.$use(async (p, next) => {
  assert(
    [
      'findFirst',
      'findMany',
      'findUnique',
      'findFirstOrThrow',
      'queryRaw',
      'aggregate',
      'groupBy',
      'count',
      'executeRaw',
    ].includes(p.action),
  );
  if (p.action === 'executeRaw') assert(JSON.stringify(p.args).includes('SET TRANSACTION READ ONLY'));
  ops++;
  return next(p);
});
const active = { status: { notIn: ['COMPLETED', 'REJECTED'] } };
const tests = {
  dashboard: () =>
    Promise.all([
      dashboard({}, {}),
      d.$queryRaw`SELECT (SELECT count(*)::int FROM "Municipality" WHERE "isActive") municipalities,(SELECT count(*)::int FROM "Ward" w JOIN "Municipality" m ON m.id=w."municipalityId" WHERE w."isActive" AND m."isActive") wards,count(*) filter(where role='OFFICER')::int officers,count(*) filter(where role='FIELD_ENGINEER' and "isAvailable" and not "onLeave")::int engineers,(SELECT count(*)::int FROM "Contractor") contractors FROM "Officer" WHERE "isActive"`,
    ]),
  complaints: () => registry({}, { page: 1 }, true),
  municipalities: () =>
    d.municipality.findMany({
      select: {
        id: true,
        name: true,
        code: true,
        state: true,
        district: true,
        administrativeType: true,
        contactPhone: true,
        contactEmail: true,
        isActive: true,
        boundaryVerified: true,
        updatedAt: true,
        createdAt: true,
        _count: {
          select: {
            complaints: { where: active },
            officers: { where: { isActive: true } },
            wards: true,
            orders: { where: { completedAt: null } },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
  boundaries: () =>
    Promise.all([
      d.boundaryVersion.findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 15,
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
      spatial(
        (tx) =>
          tx.$queryRaw`SELECT b.id,b.category::text,b."wardId",b."municipalityId",coalesce(w."wardName",m.name) name,b.version,ST_AsGeoJSON(ST_SimplifyPreserveTopology(b.shape,0.0003))::json geometry FROM "BoundaryVersion" b JOIN "Municipality" m ON m.id=b."municipalityId" LEFT JOIN "Ward" w ON w.id=b."wardId" WHERE b.status='ACTIVE' AND b.shape && ST_MakeEnvelope(78,17,79,18,4326) ORDER BY b.id LIMIT 101`,
      ),
    ]),
  postal: () => mappings({}),
  simulator: () =>
    spatial((tx) =>
      simulate(tx, { latitude: 17.59697, longitude: 78.486203, accuracy: 5, ids: [], demo: false }),
    ),
  settings: () => overview(),
  review: () => review({}),
};
let stage = 'connect';
(async () => {
  const start = performance.now();
  await d.$queryRaw`select 1`;
  console.log('connection ms', Math.round(performance.now() - start));
  for (const [name, read] of Object.entries(tests)) {
    stage = name;
    if (process.argv[2] === 'resume' && ['dashboard', 'complaints', 'municipalities'].includes(name))
      continue;
    const times = [];
    for (let i = 0; i < 5; i++) {
      ops = 0;
      const t = performance.now();
      const result = await read();
      times.push(Math.round(performance.now() - t));
    }
    console.log(name, JSON.stringify(times), 'ops', ops);
  }
})()
  .catch((e) => {
    console.log('stopped at', stage, e.code || e.name, e.meta?.code);
    process.exitCode = 1;
  })
  .finally(() => d.$disconnect());
