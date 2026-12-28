// Only aggregate checks. No application credentials or citizen columns are selected.
const { PrismaClient } = require('@prisma/client');
const assert = require('assert/strict');
const hosted = process.argv.includes('--hosted');
if (hosted) {
  require('../backend/src/env');
  assert(new URL(process.env.DATABASE_URL).hostname.endsWith('.pooler.supabase.com'));
} else require('./local.cjs').open();
const db = new PrismaClient();
async function check() {
  const [row] = await db.$queryRawUnsafe(`SELECT
 (select count(*)::int from "_prisma_migrations" where finished_at is not null and rolled_back_at is null) migrations,
 (select count(*)::int from pg_tables where schemaname='public') tables,
 (select count(*)::int from pg_tables where schemaname='public' and rowsecurity) rls,
 (select count(*)::int from pg_indexes where schemaname='public') indexes,
 (select count(*)::int from pg_constraint where connamespace='public'::regnamespace) constraints,
 (select count(*)::int from "Complaint") complaints,
 (select count(*)::int from "ComplaintStatusLog") logs,
 (select count(*)::int from "Admin") admins,
 (select count(*)::int from "Officer") staff,
 (select count(*)::int from "Municipality") cities,
 (select count(*)::int from "PostalVersion" where "effectiveTo" is null) pins,
 (select count(*)::int from "RoutingJob" where "nextAt" is not null) jobs,
 (select count(*)::int from "AuthSession") sessions,
 (select count(*)::int from "RefreshToken") tokens,
 (select count(*)::int from "WorkOrder") orders,
 (select count(*)::int from "Contractor") contractors,
 (select count(*)::int from "RepairEvidence") evidence,
 (select count(*)::int from "Notification") notifications,
 (select count(*)::int from "AuthEvent") events,
 (select mode::text from "RoutingConfig" order by version desc limit 1) mode`);
  console.log(row);
  assert(row.migrations === 13 && row.tables === 29 && row.rls === 28);
  if (hosted)
    assert(
      row.mode === 'BOUNDARY_BASED' &&
        !row.staff &&
        !row.cities &&
        !row.pins &&
        row.admins === 1 &&
        row.complaints === 7,
    );
  else assert(row.mode === 'PIN_CODE_BASED' && row.pins === row.cities && row.staff >= 2 * row.pins);
}
check()
  .catch((e) => {
    console.error(e.code || e.name);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
