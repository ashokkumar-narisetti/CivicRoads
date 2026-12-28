const { PrismaClient } = require('@prisma/client');
const fs = require('fs'),
  { randomUUID } = require('crypto');
const url = new URL(process.env.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.pathname !== '/perf7' || url.port !== '55472')
  throw Error('Dedicated local perf7 required');
const password = randomUUID();
async function seed(db, n, encode) {
  const hash = await encode(password);
  const people = ['admin', 'officer'].map((role) => ({
    id: 'perf-' + role,
    email: 'perf-' + role + '@example.invalid',
    name: 'Performance ' + role,
    passwordHash: hash,
  }));
  await db.municipality.upsert({
    where: { id: 'local' },
    create: { id: 'local', name: 'Local', district: 'Fixture' },
    update: {},
  });
  for (const [i, p] of people.entries())
    await db[i ? 'officer' : 'admin'].upsert({
      where: { id: p.id },
      create: { ...p, ...(i ? { municipalityId: 'local' } : {}) },
      update: { passwordHash: hash },
    });
  await db.contractor.upsert({
    where: { id: 'vendor' },
    create: {
      id: 'vendor',
      name: 'Local fixture',
      phone: '9999999999',
      vendorId: 'local',
      municipalityId: 'local',
    },
    update: {},
  });
  const count = await db.complaint.count();
  if (count === n) return;
  if (count) throw Error('Use a fresh dedicated fixture');
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`INSERT INTO "Complaint"(id,"complaintCode","citizenName","imageUrl",latitude,longitude,"assignedOfficerId","municipalityId","routingStatus","createdAt","updatedAt","aiStatus","potholeCount",severity)
 SELECT 'r'||i,'CR-'||(10000000+i),'Synthetic','/favicon.svg',17.4,78.4,case when i%5<>0 then 'perf-officer' end,'local',(case when i%5<>0 then 'ASSIGNED' else 'UNMATCHED' end)::"RoutingStatus",now()-i*interval '1 minute',now(),'COMPLETED',1,'LOW' FROM generate_series(1,${n}::int) i`;
      await tx.$executeRaw`INSERT INTO "ComplaintStatusLog"(id,"complaintId","newStatus","changedBy") SELECT id,id,'SUBMITTED','System' FROM "Complaint"`;
      await tx.$executeRaw`INSERT INTO "AuthEvent"(id,event,success) SELECT id,'LOCAL',true FROM "Complaint"`;
      await tx.$executeRaw`INSERT INTO "WorkOrder"(id,code,"complaintId","municipalityId","createdById","contractorId",priority,instructions,"expectedAt","updatedAt") SELECT id,'WO-'||id,id,'local','perf-officer','vendor','NORMAL','Fixture',now()+interval '7 days',now() FROM "Complaint" WHERE "assignedOfficerId" IS NOT NULL AND substring(id,2)::int%4=0`;
      await tx.$executeRaw`INSERT INTO "Notification"(id,"officerId","complaintId","eventKey",message) SELECT id,'perf-officer',id,id||'/0/assignment','Fixture' FROM "Complaint" WHERE "assignedOfficerId" IS NOT NULL`;
    },
    { timeout: 30000 },
  );
  await db.$executeRaw`ANALYZE "Complaint"`;
}
async function prepare(n) {
  const u = new URL(url);
  u.pathname = '/perf7_' + n;
  const root = new PrismaClient();
  if (!(await root.$queryRaw`SELECT 1 FROM pg_database WHERE datname=${u.pathname.slice(1)}`).length)
    await root.$executeRawUnsafe('CREATE DATABASE perf7_' + Number(n));
  await root.$disconnect();
  process.env.DATABASE_URL = process.env.DIRECT_URL = u.href;
  const x = require('child_process').spawnSync(
    process.execPath,
    [
      'node_modules/prisma/build/index.js',
      'migrate',
      'deploy',
      '--schema',
      'packages/database/prisma/schema.prisma',
    ],
    { encoding: 'utf8' },
  );
  if (x.status !== 0) throw Error('Fixture migration failed');
}
module.exports = { prepare, seed, password };
