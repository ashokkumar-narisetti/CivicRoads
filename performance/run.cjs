const fs = require('fs'),
  { randomUUID } = require('crypto'),
  { monitorEventLoopDelay } = require('perf_hooks');
const { prepare, seed, password } = require('./fixture.cjs');
const label = process.argv[2] || 'after';
const log = console.log;
const path = require('path'),
  root = path.resolve('frontend');
const out = path.resolve('.cache/perf-web');
const port = 3117;
Object.assign(process.env, {
  PERF_LOG: '1',
  VITE_PERF: '1',
  JWT_SECRET: randomUUID(),
  ML_SERVICE_URL: 'http://127.0.0.1:8000/predict',
  VITE_API_URL: 'http://127.0.0.1:3117/api',
  FRONTEND_URL: 'http://127.0.0.1:4177',
  FRONTEND_ORIGINS: 'http://127.0.0.1:4178',
});
const delay = monitorEventLoopDelay({ resolution: 10 });
const data = { external:process.env.PERF_ALLOW_NETWORK==='1',samples: [], requests: [], sql: {}, scale: {}, browser: [] };
let step = '',
  db,
  phase = 'local',
  iteration = 0;
const dest = path.resolve('performance/' + label + '.json');
const save = () => fs.writeFileSync(dest, JSON.stringify(data));
console.log = (...args) => {
  if (String(args[0]).startsWith('{"perf":')) {
    const { id, route, ...r } = JSON.parse(args[0]);
    data.requests.push({ phase, step, iteration, ...r });
  } else log(...args);
};
const elapsed = async (fn) => {
  const t = performance.now();
  await fn();
  return +(performance.now() - t).toFixed(2);
};
async function measure(n) {
  await prepare(n);
  const { PrismaClient } = require('@prisma/client');
  const { encode } = require('../backend/dist/services/auth.service');
  const url = process.env.DATABASE_URL;
  const client = new PrismaClient({ datasources: { db: { url } }, log: [{ emit: 'event', level: 'query' }] });
  const s = (data.scale[n] = {});
  s.connect = await elapsed(() => client.$connect());
  s.select = [];
  for (let i = 0; i < 7; i++) s.select.push(await elapsed(() => client.$queryRaw`SELECT 1`));
  await seed(client, n, encode);
  const plan =
    await client.$queryRaw`EXPLAIN (ANALYZE,FORMAT JSON) SELECT id,"createdAt" FROM "Complaint" ORDER BY "createdAt" DESC,id LIMIT 10`;
  const q = plan[0]['QUERY PLAN'][0];
  s.plan = [q.Plan['Node Type'], q.Plan.Plans[0]['Node Type'], q['Execution Time']];
  const { registry, analyse } = require('../backend/dist/services/oversight.service');
  const { listing, snapshot } = require('../backend/dist/services/portal.service');
  const req = { user: { userId: 'perf-officer', municipalityId: 'local' }, query: {} };
  const shared = require('../backend/dist/services/complaint.service');
  const original = shared.prisma;
  shared.prisma = client;
  if (shared.prisma !== client) throw Error('use compiled backend');
  client.$on('query', (e) => {
    const key = e.query.match(/FROM "(?:public"\.")?(\w+)/)?.[1] || 'other';
    const item = (data.sql[n + ' ' + step + ' ' + key] ??= { calls: 0, max: 0, total: 0 });
    item.calls++;
    item.max = Math.max(item.max, e.duration);
    item.total += e.duration;
  });
  for (const [key, fn] of Object.entries({
    list: () => registry(req, {}, true),
    lastPage: () => registry(req, { page: n / 10 }, true),
    officerList: () => listing(req),
    dashboard: async () => {
      const service = require('../backend/dist/services/oversight.service');
      const m = service.dashboard
        ? await service.dashboard(req, {})
        : analyse((await registry(req, {})).rows);
      if (m.total !== n) throw Error('wrong total');
    },
    officerDashboard: async () => {
      const p = require('../backend/dist/services/portal.service');
      const m = await (p.overview || snapshot)(req, {});
      if (m.summary.total !== n * 0.8) throw Error('wrong scope');
    },
  })) {
    step = key;
    s[key] = [];
    for (let i = 0; i < 6; i++) {
      const v = await elapsed(fn);
      if (i) s[key].push(v);
    }
  }
  shared.prisma = original;
  await client.$disconnect();
  log(n, s);
  save();
}
(async () => {
  if (process.env.RESUME) {
    const prev = JSON.parse(fs.readFileSync(dest));
    data.sql = prev.sql;
    data.scale = prev.scale;
    await prepare(100);
  } else for (const n of [100, 1000, 10000]) await measure(n);
  if (process.env.SCALE_ONLY) process.exit(0);
  process.env.DATABASE_URL = process.env.DIRECT_URL = process.env.DATABASE_URL.replace(
    '/perf7_10000',
    '/perf7_100',
  );
  const { app } = require('../backend/dist/index');
  db = require('../backend/dist/services/complaint.service').prisma;
  await seed(db, 100, require('../backend/dist/services/auth.service').encode);
  if ((await db.complaint.count()) !== 100) throw Error('wrong browser fixture');
  const api = app.listen(port, '127.0.0.1');
  const vite = await import('vite');
  process.chdir(root);
  await vite.build({ root, logLevel: 'error', build: { outDir: out, emptyOutDir: false } });
  process.env.NODE_ENV='development';const dev = await vite.createServer({
    root,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 4177, strictPort: true },
  });
  await dev.listen();
  const prod = await vite.preview({
    root,
    build: { outDir: out },
    preview: { host: '127.0.0.1', port: 4178, strictPort: true },
  });
  const { chromium } = require(
    require.resolve('playwright-core', { paths: [path.resolve(root, '../.cache/acceptance')] }),
  );
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  delay.enable();
  const start = performance.now(),
    cpu = process.cpuUsage();
  for (const mode of ['production', 'development']) {
    phase = mode;
    for (iteration = 0; iteration < 3; iteration++) {
      await require('./journeys.cjs')({ browser, mode, iteration, data, password, step: (x) => (step = x) });
      save();
      log(mode, iteration, 'passed');
    }
  }
  data.process = {
    rss: process.memoryUsage().rss,
    cpu: process.cpuUsage(cpu),
    elapsed: performance.now() - start,
    eventLoopP95: delay.percentile(95) / 1e6,
  };
  save();
  await browser.close();
  await dev.close();
  prod.httpServer.close();
  api.close();
  await db.$disconnect();
  process.exit(0);
})().catch((e) => {
  save();
  console.error(
    step,
    e.name,
    e.code,
    e.meta?.code,
    e.meta?.message?.slice(0, 110),
    e.message.slice(0, 290),
    e.stack
      .split('\n')
      .filter((x) => x.includes('performance\\'))
      .slice(-2),
  );
  process.exit(1);
});
