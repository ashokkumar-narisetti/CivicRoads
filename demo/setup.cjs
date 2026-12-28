const cloud = process.argv.includes('--cloud');
const { open, dir, save, random, database } = require(cloud ? './cloud.cjs' : './local.cjs'),
  assert = require('assert/strict'),
  cp = require('child_process');
const src = require('./district.json');
const setup = process.argv[2] === 'setup',
  vault = open(setup);
const pins = [...new Set(src.rows.flatMap((r) => r.offices.map((x) => x.pin)))].sort();
const accounts = {},
  zones = [];
const first =
  'Ananya Nikhil Kavya Arjun Meghana Rohan Varsha Kiran Deepak Riya Avinash Sahana Rahul Charan Isha Divya Teja Sneha Ajay'.split(
    ' ',
  );
function add(email, name, role, employeeId, pin) {
  const a = (accounts[email] = { email, name, role, employeeId, pin });
  if (!vault.accounts[email] && setup)
    vault.accounts[email] = role === 'OFFICER' && vault.officerDefault ? vault.officerDefault : random();
  assert(vault.accounts[email]);
  return a;
}
const admin = add('admin.civic@example.com', 'Aditi Rao', 'ADMIN', 'DEMO-ADMIN', 'All');
let n = 0;
for (const pin of pins) {
  const rows = src.rows.filter((r) => r.offices.some((x) => x.pin === pin));
  const zone = {
    pin,
    rows,
    code: 'DZ-' + pin,
    name: pin === '501401' ? 'Medchal Demo Zone' : 'Postal Zone ' + pin,
    staff: [],
  };
  for (let i = 1; i <= (['501401', '501301', '500090'].includes(pin) ? 2 : 1); i++)
    zone.staff.push(
      add(
        first[n % first.length].toLowerCase() + '@civicroads.com',
        first[n++ % first.length] + ' ' + ['Rao', 'Sharma', 'Reddy', 'Nair', 'Patel'][n % 5],
        'OFFICER',
        'CR-' + pin + '-0' + i,
        pin,
      ),
    );
  zones.push(zone);
}
async function main() {
  assert(
    pins.includes('501401') &&
      new Set(src.rows.map((r) => r.mandal + '/' + r.village)).size === src.rows.length,
  );
  for (const r of src.rows) {
    assert(
      r.village.trim() &&
        r.mandal.trim() &&
        r.offices.every((o) => /^[1-9][0-9]{5}$/.test(o.pin) && o.name && o.delivery),
    );
    assert.equal(r.verification === 'REVIEW', !r.offices.length);
  }
  assert.equal(Object.keys(accounts).length, n + 1);
  for (const zone of zones)
    for (const a of zone.staff) {
      assert(a.email.endsWith('@civicroads.com'));
      assert(vault.accounts[a.email] !== vault.accounts[admin.email]);
    }
  if (cloud && !setup) await database();
  if (setup) {
    save(vault);
    await database(vault);
    const r = cp.spawnSync(
      process.execPath,
      [
        'node_modules/prisma/build/index.js',
        'migrate',
        'deploy',
        '--schema',
        'packages/database/prisma/schema.prisma',
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (r.status) throw Error('Migration ' + (r.stderr.match(/P\d{4}.*/) || ['failed'])[0]);
  }
  const { prisma: db } = require('../backend/src/services/complaint.service'),
    { encode, check } = require('../backend/src/services/auth.service');
  try {
    assert.equal((await db.$queryRawUnsafe('select current_database() d'))[0].d, cloud ? require('../backend/src/academic').demoDatabaseName() : 'civic_demo');
    assert.equal(
      (
        await db.$queryRawUnsafe(
          "select count(*)::int n from pg_indexes where schemaname='public' and indexname like '%shape_gist'",
        )
      )[0].n,
      3,
    );
    async function account(a, municipalityId) {
      const table = a === admin ? db.admin : db.officer;
      const { email, name, employeeId } = a;
      let row = await table.findUnique({ where: { email } });
      if (!row && setup)
        row = await table.create({
          data: {
            email,
            name,
            phone: 'NON-DIALABLE',
            passwordHash: await encode(vault.accounts[email]),
            ...(municipalityId
              ? { municipalityId, employeeId, designation: 'Municipal Officer (Demo)' }
              : {}),
          },
        });
      assert(row && row.municipalityId === municipalityId && row.isActive && !row.suspended);
      if (municipalityId)
        assert(row.employeeId === employeeId && row.isAvailable && !row.onLeave && row.role === 'OFFICER');
      if (vault.pending?.email === email && (await check(row.passwordHash, vault.pending.password))) {
        vault.accounts[email] = vault.pending.password;
        delete vault.pending;
        save(vault);
      }
      a.name = row.name;
      a.password = (await check(row.passwordHash, vault.accounts[email])) ? vault.accounts[email] : null;
      if (!a.password && !row.passwordChangedAt) throw Error('Account ownership mismatch');
      return row.id;
    }
    const id = await account(admin);
    for (const [i, z] of zones.entries()) {
      const { code, name, pin, rows } = z,
        geo = { district: src.district, state: src.state };
      let m = await db.municipality.findUnique({ where: { code } });
      if (!m && setup)
        m = await db.municipality.create({
          data: { code, name, ...geo, administrativeType: 'ACADEMIC_DEMO', boundarySource: null },
        });
      assert(m?.isActive && m.administrativeType === 'ACADEMIC_DEMO');
      z.name = m.name;
      const municipalityId = m.id;
      const versions = await db.postalVersion.findMany({ where: { postalCode: pin } });
      if (!versions.length && setup)
        await db.postalVersion.create({
          data: {
            postalCode: pin,
            municipalityId,
            ...geo,
            displayName: name,
            createdBy: id,
            reason: 'Academic directory / India Post 2020',
          },
        });
      else assert.equal(versions.filter((v) => !v.effectiveTo && v.municipalityId === m.id).length, 1);
      for (const a of z.staff) await account(a, m.id);
      const email = 'engineer.' + pin + '@example.com',
        vendorId = 'PV-' + pin;
      if (setup) {
        await db.officer.upsert({
          where: { email },
          update: {},
          create: {
            municipalityId,
            email,
            phone: 'NON-DIALABLE',
            name: first[(i + 3) % first.length] + ' Kumar',
            employeeId: 'EN-' + pin,
            role: 'FIELD_ENGINEER',
            designation: 'Pavement repair engineer',
            passwordHash: await encode(random()),
          },
        });
        await db.officer.updateMany({
          where: { municipalityId, phone: null, email: { endsWith: '@example.com' } },
          data: { phone: 'NON-DIALABLE' },
        });
        await db.contractor.updateMany({
          where: { vendorId, municipalityId, email: null },
          data: {
            contactPerson: 'Demo Service Desk',
            address: 'Service area ' + pin,
            email: 'vendor.' + pin + '@example.com',
          },
        });
        await db.contractor.upsert({
          where: { vendorId },
          update: {},
          create: {
            municipalityId,
            vendorId,
            email: 'vendor.' + pin + '@example.com',
            contactPerson: 'Demo Service Desk',
            address: 'Service area ' + pin,
            name: 'Demo Asphalt Works ' + pin,
            phone: 'NON-DIALABLE',
            areas: { create: { municipalityId } },
          },
        });
      }
      assert(
        (await db.officer.count({
          where: { municipalityId, role: 'FIELD_ENGINEER', isActive: true, isAvailable: true },
        })) &&
          (await db.contractor.count({
            where: { vendorId, municipalityId, isActive: true, isAvailable: true },
          })),
      );
    }
    const configs = await db.routingConfig.findMany({ orderBy: { version: 'desc' } });
    if (setup && configs.length === 1 && !configs[0].createdBy)
      await db.routingConfig.create({
        data: { mode: 'PIN_CODE_BASED', reason: 'Isolated academic postal routing', createdBy: id },
      });
    else assert.equal(configs[0].mode, 'PIN_CODE_BASED');
    if (setup) {
      await db.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS academic');
      await db.$executeRawUnsafe(
        'CREATE TABLE IF NOT EXISTS academic.directory (id int PRIMARY KEY, dataset jsonb NOT NULL)',
      );
      await db.$executeRawUnsafe(
        'INSERT INTO academic.directory VALUES (1,$1::jsonb) ON CONFLICT(id) DO UPDATE SET dataset=excluded.dataset',
        JSON.stringify(src),
      );
    }
    assert.deepEqual(
      (await db.$queryRawUnsafe('SELECT dataset FROM academic.directory WHERE id=1'))[0].dataset,
      src,
    );
    console.log({
      zones: pins.length,
      officers: n,
      engineers: pins.length,
      contractors: pins.length,
      mapped: src.rows.filter((r) => r.offices.length).length,
      complaints: await db.complaint.count(),
      changed: Object.values(accounts).filter((a) => !a.password).length,
    });
    const r = cp.spawnSync('python', ['demo/documents.py', setup ? 'write' : 'verify'], {
      input: JSON.stringify({ zones, admin, key: vault.pdf, dir, origin: cloud ? process.env.FRONTEND_URL : undefined }),
      encoding: 'utf8',
      windowsHide: true,
    });
    console.log(r.stdout);
    if (r.status)
      throw Error('Document check failed ' + r.stderr.split('\n').slice(-5).join(' ').slice(0, 185));
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error(
    cloud ? "Cloud setup failed" : e.code || e.message.split('\n')[0].slice(0, 140),
    e.stack
      .split('\n')
      .filter((s) => s.includes('setup.cjs:'))
      .at(-1),
  );
  process.exitCode = 1;
});
