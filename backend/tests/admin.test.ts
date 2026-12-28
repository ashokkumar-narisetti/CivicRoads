import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';

test('administration integration', { skip: !process.env.TEST_ADMIN_DATABASE_URL }, async (t) => {
  const local = process.env.TEST_ADMIN_DATABASE_URL!;
  assert.equal(new URL(local).hostname, '127.0.0.1');
  assert.notEqual(local, process.env.TEST_DATABASE_URL);
  process.env.DATABASE_URL = local;
  process.env.DIRECT_URL = local;
  process.env.JWT_SECRET = randomUUID();
  process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
  const { app } = await import('../src/index');
  const { prisma: db } = await import('../src/services/complaint.service');
  const { encode } = await import('../src/services/auth.service');
  const { processComplaint } = await import('../src/services/ml.service');
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  t.after(async () => {
    server.close();
    await db.$disconnect();
  });
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const url = 'http://127.0.0.1:' + addr.port + '/api/';
  const password = randomUUID(),
    email = () => randomUUID() + '@example.invalid';
  const root = await db.admin.create({
    data: { name: 'Admin test', email: email(), passwordHash: await encode(password) },
  });
  let token = '';
  const call = (path: string, body?: unknown, method = body ? 'POST' : 'GET', key = token) =>
    fetch(url + path, {
      method,
      headers: {
        'content-type': 'application/json',
        'X-CivicRoads': 'staff',
        ...(key ? { Authorization: 'Bearer ' + key } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  async function request(path: string, body?: unknown, status = 200, method?: string, key = token) {
    const response = await call('admin/' + path, body, method, key);
    const json = await response.json();
    assert.equal(response.status, status, path + ' ' + json.message + ' ' + response.status);
    assert.doesNotMatch(JSON.stringify(json), /passwordHash|citizenName|citizenMobile|Private Reporter/);
    return json.data;
  }
  token = (await request('auth/login', { email: root.email, password })).accessToken;
  await t.test('migration and row protection', async () => {
    const [r] = await db.$queryRaw<
      { n: number; m: number }[]
    >`SELECT count(*)::int n,(SELECT count(*)::int FROM _prisma_migrations WHERE finished_at IS NOT NULL) m FROM pg_class WHERE relnamespace='public'::regnamespace AND relrowsecurity AND relname IN ('SystemSetting','AdministrativeNote','ContractorArea','NotificationBroadcast')`;
    assert.equal(r.n, 4);
    assert.ok(r.m >= 10);
  });
  const reason = 'Local test review',
    phone = '+919000000000';
  const city = {
    name: 'Synthetic authority',
    district: 'Isolated',
    state: 'Local',
    administrativeType: 'City',
    code: randomUUID(),
    reason,
  };
  const m = await request('municipalities', city, 201);
  const municipalityId = m.id;
  await t.test('unique municipal records and optimistic editing', async () => {
    assert.equal(m.boundaryVerified, false);
    await request('municipalities', { ...city, code: city.code.toUpperCase() }, 409);
    const patch = { ...city, name: 'Updated authority', updatedAt: m.updatedAt };
    await request('municipalities/' + m.id, patch, 200, 'PATCH');
    await request('municipalities/' + m.id, patch, 409, 'PATCH');
  });
  const ward = { municipalityId, wardName: 'New Test Ward', wardNumber: 'A', reason };
  const w = await request('wards', ward, 201);
  await t.test('ward number uniqueness within municipality', async () => {
    await request('wards', ward, 409);
    assert.equal(w.municipalityId, m.id);
  });
  const employee = () => ({
    municipalityId,
    name: 'Staff tester',
    designation: 'Supervisor',
    phone,
    email: email(),
    employeeId: randomUUID(),
  });
  const info = employee();
  const a = await request('officers', { ...info, password }, 201);
  const b = await request('officers', { ...employee(), password }, 201);
  const login = async () =>
    (await (await call('officer/auth/login', { email: info.email, password })).json()).data.accessToken;
  await t.test('suspension invalidates officer sessions, activation restores login', async () => {
    const old = await login();
    await request('officers/' + a.id + '/status', { status: 'SUSPENDED' }, 200, 'PATCH');
    assert.equal((await call('officer/dashboard', undefined, 'GET', old)).status, 401);
    await request('officers/' + a.id + '/status', { status: 'ACTIVE' }, 200, 'PATCH');
  });
  const officer = await login();
  await t.test('administrator resources deny anonymous and officer access', async () => {
    for (const path of [
      'audit-logs',
      'dashboard',
      'settings',
      'notifications',
      'contractors',
      'work-orders',
      'reports/generate',
      'engineers',
      'officers',
      'ai/metrics',
      'analytics',
      'complaints',
    ]) {
      const body = path === 'reports/generate' ? {} : undefined;
      await request(path, body, 401, undefined, '');
      await request(path, body, 403, undefined, officer);
    }
  });
  const eng = { ...employee(), reason };
  const engineer = await request('engineers', eng, 201);
  const vendor = {
    municipalityId,
    vendorId: randomUUID(),
    name: 'Test vendor',
    contactPerson: 'Contact',
    address: 'Local test area',
    phone,
    email: email(),
    reason,
  };
  const contractor = await request('contractors', vendor, 201);
  await t.test('directory changes and municipal impact restriction', async () => {
    const current = (await request('municipalities/' + m.id)).record;
    await request(
      'municipalities/' + m.id,
      { ...city, updatedAt: current.updatedAt, isActive: false },
      409,
      'PATCH',
    );
    await request(
      'contractors/' + contractor.id,
      { ...vendor, isAvailable: false, updatedAt: contractor.updatedAt },
      200,
      'PATCH',
    );
    await request(
      'engineers/' + engineer.id,
      { ...eng, isAvailable: false, updatedAt: engineer.updatedAt },
      200,
      'PATCH',
    );
    assert.ok(
      !(await (await call('officer/engineers', undefined, 'GET', officer)).json()).data.some(
        (x: { id: string }) => x.id === engineer.id,
      ),
    );
  });
  await t.test('additional authorized municipality appears in the officer provider list', async () => {
    const other = await request('municipalities', { ...city, code: randomUUID() }, 201);
    const data = { ...vendor, municipalityId: other.id, areaIds: [m.id], vendorId: randomUUID() };
    const provider = await request('contractors', data, 201);
    const visible = async () =>
      (await (await call('officer/contractors', undefined, 'GET', officer)).json()).data.some(
        (x: { id: string }) => x.id === provider.id,
      );
    assert.ok(await visible());
    await request(
      'contractors/' + provider.id,
      { ...data, areaIds: [], updatedAt: provider.updatedAt },
      200,
      'PATCH',
    );
    assert.equal(await visible(), false);
    await request(
      'municipalities/' + other.id,
      { ...city, code: other.code, updatedAt: other.updatedAt, isActive: false },
      200,
      'PATCH',
    );
  });
  await t.test('profile update requires password and cannot elevate privileges', async () => {
    const profile = { name: 'Updated test', email: root.email, phone, currentPassword: password };
    await request('profile', { ...profile, currentPassword: 'Invalid' }, 403, 'PATCH');
    await request('profile', { ...profile, role: 'ADMIN' }, 400, 'PATCH');
    await request('profile', profile, 200, 'PATCH');
  });
  const create = () =>
    db.complaint.create({
      data: {
        complaintCode: randomUUID(),
        imageUrl: 'https://example.invalid/test',
        latitude: 1,
        longitude: 2,
        citizenName: 'Private Reporter',
        routingStatus: 'UNMATCHED',
      },
    });
  const c = await create(),
    q = '?q=' + c.complaintCode;
  const path = 'complaints/' + c.complaintCode;
  await t.test('global and unassigned search and empty dashboard', async () => {
    assert.equal((await request('complaints/unassigned' + q)).total, 1);
    assert.equal((await request('complaints' + q + '&page=1&routingStatus=ASSIGNED')).total, 0);
    assert.equal((await request('dashboard?q=' + randomUUID())).total, 0);
  });
  const decision = { reason, municipalityId, officerId: a.id, revision: 0 };
  await t.test('assignment eligibility, ownership and reassignment guard', async () => {
    await request(path + '/assignment', { ...decision, officerId: engineer.id }, 409);
    await request(path + '/assignment', decision);
    await request('officers/' + a.id + '/status', { status: 'INACTIVE' }, 409, 'PATCH');
    await request('officers/' + a.id + '/jurisdiction', { municipalityId, wardId: w.id }, 409, 'PATCH');
  });
  const order = await db.workOrder.create({
    data: {
      complaintId: c.id,
      code: randomUUID(),
      municipalityId,
      createdById: a.id,
      engineerId: engineer.id,
      expectedAt: new Date(Date.now() - 3600000),
      instructions: 'Synthetic repair',
      priority: 'HIGH',
      startedAt: new Date(),
    },
  });
  await t.test('active order preservation and previous officer loses access', async () => {
    const transfer = { ...decision, officerId: b.id, revision: 1 };
    await request(path + '/assignment', transfer, 409);
    await request(path + '/assignment', { ...transfer, preserveOrder: true });
    await request(path + '/assignment', { ...transfer, preserveOrder: true }, 409);
    assert.equal((await call('officer/complaints/' + c.id, undefined, 'GET', officer)).status, 404);
    await request(path + '/notes', { text: 'Internal note' }, 201);
    const result = await request(path);
    assert.equal(result.workOrder.id, order.id);
    assert.equal(result.assignmentHistory.length, 2);
    assert.equal(result.notes.length, 1);
    assert.equal((await request('work-orders' + q + '&orders=overdue')).total, 1);
    assert.ok(
      await db.notification.count({ where: { officerId: a.id, eventKey: { endsWith: 'released' } } }),
    );
  });
  await t.test('analytics and separate financial values exclude demo pricing', async () => {
    await db.complaint.update({
      where: { id: c.id },
      data: {
        status: 'COMPLETED',
        aiRepairCost: { minimum: 200, maximum: 400, isDemonstration: true },
        workOrder: { update: { completedAt: new Date(), actualCost: '250.32' } },
      },
    });
    const result = await request('analytics' + q);
    assert.equal(result.actual, 250.32);
    assert.equal(result.low, null);
    assert.equal(result.high, null);
    assert.equal(result.resolution, 100);
    assert.equal(result.cities[0].completed, 1);
  });
  await t.test('broadcast preview, role targeting, idempotency and audit filters', async () => {
    const message = {
      audience: 'MUNICIPALITY',
      targetId: m.id,
      requestId: randomUUID(),
      priority: 'URGENT',
      title: 'Local test',
      message: randomUUID(),
    };
    const { preview, count } = await request('notifications/broadcast', message);
    assert.equal(count, 2);
    await request('notifications/broadcast', { ...message, preview });
    await request('notifications/broadcast', { ...message, preview }, 409);
    assert.equal(
      await db.notification.count({
        where: { officerId: engineer.id, message: { contains: message.message } },
      }),
      0,
    );
    assert.equal((await request('audit-logs?actor=' + root.id + '&event=BROADCAST_SENT')).total, 1);
  });
  await t.test(
    'configuration validation, concurrent versions, real prediction and retained history',
    async () => {
      const settings = await request('settings');
      const config = {
        ...settings.config,
        manualReview: true,
        moderateFrom: 4,
        severeFrom: 12,
        rates: { LOW: [100, 120], MODERATE: [100, 120], SEVERE: [100, 120] },
        rateSource: 'Test fixture',
        effectiveDate: '2020-01-01',
        areaRate: 100,
        multiplier: 2,
        mobilisation: 25,
        verified: true,
        demonstration: false,
      };
      const change = { version: settings.version, reason, config };
      for (const bad of [
        { confidence: 2 },
        { severeFrom: 2 },
        { rates: { ...config.rates, LOW: [101, 1] } },
        { areaRate: -1 },
        { effectiveDate: '2026-02-30' },
      ])
        await request('settings', { ...change, config: { ...config, ...bad } }, 400, 'PATCH');
      const results = await Promise.all([1, 2].map(() => call('admin/settings', change, 'PATCH')));
      assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
      const row = await create();
      await processComplaint(db, row.complaintCode, {
        buffer: readFileSync('../.cache/roads/3.jpg'),
        mimetype: 'image/jpeg',
      } as Express.Multer.File);
      const saved = await request('complaints/' + row.complaintCode);
      assert.equal(saved.aiStatus, 'COMPLETED');
      assert.equal(saved.aiRepairCost.minimum, saved.potholeCount * 100 + 25);
      assert.equal(saved.aiAssessment.configVersion, 'admin-' + (change.version + 1));
      assert.equal(saved.aiAssessment.requiresManualReview, true);
      const stats = await request('ai/metrics?q=' + row.complaintCode);
      assert.equal(stats.ai.successful, 1);
      assert.equal(stats.ready, true);
      await request(
        'settings',
        { ...change, version: change.version + 1, config: { ...config, moderateFrom: 5 } },
        200,
        'PATCH',
      );
      assert.deepEqual((await request('complaints/' + row.complaintCode)).aiAssessment, saved.aiAssessment);
    },
  );
  await t.test(
    'automatic measurement pricing, effective dates and development-only demonstration',
    async () => {
      const { version, config } = await request('settings');
      const report = await create();
      await db.complaint.update({
        where: { id: report.id },
        data: { assignedOfficerId: a.id, municipalityId, status: 'UNDER_REVIEW' },
      });
      const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' });
      const inspection = await call(
        'officer/complaints/' + report.id + '/inspection',
        { remarks: 'Field test area', areaSqM: 2, date, revision: 0 },
        'POST',
        officer,
      );
      assert.equal(inspection.status, 200);
      const measured = await db.fieldInspection.findFirstOrThrow({ where: { complaintId: report.id } });
      assert.equal(Number(measured.estimate), 425);
      const demo = { ...config, demonstration: true, verified: false };
      await request('settings', { config: demo, version, reason }, 400, 'PATCH');
      process.env.ML_SERVICE_URL = 'http://127.0.0.1:8001/predict';
      try {
        await request('settings', { config: demo, version, reason }, 200, 'PATCH');
        const test = await create();
        await processComplaint(db, test.complaintCode, {
          buffer: readFileSync('../.cache/roads/3.jpg'),
          mimetype: 'image/jpeg',
        } as Express.Multer.File);
        assert.equal((await request('complaints/' + test.complaintCode)).aiRepairCost.isDemonstration, true);
        assert.equal((await request('dashboard?q=' + test.complaintCode)).high, null);
      } finally {
        process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
      }
      await request(
        'settings',
        { version: version + 1, reason, config: { ...config, effectiveDate: '2099-01-01' } },
        200,
        'PATCH',
      );
      const { current } = await import('../src/services/settings.service');
      assert.equal((await current(db))?.rates, undefined);
    },
  );
  await t.test('specialized report families return readable CSV', async () => {
    for (const type of [
      'Daily',
      'Weekly',
      'Custom',
      'Municipality',
      'Ward',
      'Officer',
      'Contractor',
      'Work orders',
      'Expenditure',
      'AI monitoring',
      'Severity',
      'Unassigned',
      'Rejected',
      'Audit',
    ]) {
      const response = await call('admin/reports/generate', {
        type,
        format: 'csv',
        from: '2020-01-01',
        to: '2099-01-01',
        municipalityId,
      });
      assert.equal(response.status, 200, type);
      assert.ok((await response.text()).includes('CivicRoads | ' + type));
    }
  });
  for (const format of ['csv', 'pdf', 'xlsx'])
    await t.test(format + ' filtered export', async () => {
      const response = await call('admin/reports/generate', { type: 'Monthly', format, q: c.complaintCode });
      assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (format === 'pdf') assert.equal(bytes.subarray(0, 4).toString(), '%PDF');
      if (format === 'csv') assert.ok(bytes.toString().includes(c.complaintCode));
      if (format === 'xlsx') {
        const book = new ExcelJS.Workbook();
        await book.xlsx.load(bytes);
        assert.equal(book.worksheets[0].lastRow!.getCell(1).value, c.complaintCode);
      }
    });
});
