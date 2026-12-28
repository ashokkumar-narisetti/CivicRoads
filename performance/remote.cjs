require('../backend/dist/env');
const { PrismaClient } = require('@prisma/client'),
  fs = require('fs');
const u = new URL(process.env.DATABASE_URL);
if (
  !u.hostname.endsWith('.pooler.supabase.com') ||
  u.searchParams.get('sslmode') !== 'require' ||
  !u.searchParams.has('sslcert')
)
  throw Error('Expected configured TLS pooler');
const session = process.argv.includes('--session') || u.port === '5432';
if (session) {
  u.port = '5432';
  u.searchParams.delete('pgbouncer');
  u.searchParams.set('connection_limit', '3');
  process.env.DATABASE_URL = u.href;
}
const db = new PrismaClient();
async function time(fn) {
  let t = performance.now();
  await fn();
  return +(performance.now() - t).toFixed(2);
}
(async () => {
  const info = {
    region: u.hostname.match(/aws-\d+-(.*?)\.pooler/)?.[1],
    port: u.port,
    limit: u.searchParams.get('connection_limit'),
    connect: await time(() => db.$connect()),
    select: [],
  };
  for (let i = 0; i < 7; i++) info.select.push(await time(() => db.$queryRaw`SELECT 1`));
  const p =
    await db.$queryRaw`EXPLAIN (ANALYZE,FORMAT JSON) SELECT id FROM "Complaint" ORDER BY "createdAt" DESC,id LIMIT 10`;
  info.server = p[0]['QUERY PLAN'][0]['Execution Time'];
  fs.writeFileSync(
    session ? 'performance/session.json' : 'performance/remote.json',
    JSON.stringify(info, null, 2),
  );
  console.log(info);
})()
  .catch((e) => {
    console.log(e.code || e.name);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
