import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('Postal integration', { skip: !process.env.TEST_POSTAL_DATABASE_URL }, async (t) => {
  const local = process.env.TEST_POSTAL_DATABASE_URL!;
  assert.equal(new URL(local).hostname, '127.0.0.1');
  assert.equal(new URL(local).port, '55482');
  assert.equal(new URL(local).pathname, '/postal8b');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    CIVIC_ENV: 'academic',
    GEOCODER_AGENT: 'CivicRoads isolated',
    GEOCODER_CACHE_VERSION: randomUUID(),
    GEOCODER_TIMEOUT_MS: '300',
  });
  process.env.DATABASE_URL = local;
  process.env.DIRECT_URL = local;
  process.env.JWT_SECRET = randomUUID();
  process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
  const { app } = await import('../src/index');
  const { prisma: db } = await import('../src/services/complaint.service');
  const { encode } = await import('../src/services/auth.service');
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
  const ward = { municipalityId, wardName: 'New Test Ward', wardNumber: 'A', reason };
  const w = await request('wards', ward, 201);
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

  const other = async () => (await request('municipalities', { ...city, code: randomUUID() }, 201)).id;
  const n = await other(),
    o = await other();

  const { indianPin } = await import('@repo/shared');
  const { createServer } = await import('node:http');
  const { lookup, extract } = await import('../src/services/geocoder');
  const { runJob, postalOwner } = await import('../src/services/routing-worker');
  const { routeComplaint } = await import('../src/services/assignment.service');
  const pin = String(600001 + (await db.postalVersion.count()) * 5);
  let calls = 0;
  const fixture = createServer((req, res) => {
    calls++;
    const params = new URL(req.url!, 'http://localhost').searchParams;
    assert.deepEqual([...params.keys()].sort(), ['addressdetails', 'format', 'lat', 'lon']);
    const x = Number(params.get('lat'));
    if (x === 4) return;
    if (x === 5) {
      res.writeHead(429, { 'Retry-After': '2' });
      res.end();
      return;
    }
    if (x === 6) {
      res.writeHead(503);
      res.end();
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        address: { country_code: 'in', postcode: x === 3 ? String(+pin + 2) : pin, village: 'Fixture' },
      }),
    );
  }).listen(0, '127.0.0.1');
  await new Promise<void>((done) => fixture.once('listening', done));
  const addr2 = fixture.address() as { port: number };
  process.env.GEOCODER_URL = 'http://127.0.0.1:' + addr2.port;
  t.after(() => {
    fixture.closeAllConnections();
    fixture.close();
  });
  const free = () =>
    db.geoEntry.updateMany({ where: { key: 'provider-slot' }, data: { expires: new Date(0) } });
  const point = (latitude = 1) => ({ latitude, longitude: 2 });
  const api = (path: string, body?: unknown, status = 200) => request('postal' + path, body, status);
  const data = {
    postalCode: pin,
    municipalityId,
    displayName: 'Test',
    district: 'District',
    state: 'State',
    reason,
    confirmed: true,
    action: 'REGISTER',
  };
  await t.test('PIN and country validation', () => {
    assert.ok(indianPin.safeParse(pin).success);
    for (const p of [123456, '012345', '1AA345', '12345', '', undefined, '1234567'])
      assert.ok(!indianPin.safeParse(p).success);
    assert.equal(extract(null).status, 'INVALID_RESPONSE');
    assert.equal(extract({ address: { country_code: 'US', postcode: pin } }).status, 'UNSUPPORTED_COUNTRY');
    assert.equal(extract({ address: { country_code: 'in' } }).status, 'MISSING_PIN');
    assert.equal(
      extract({ address: { country_code: 'in', postcode: '501401,501402' } }).status,
      'INVALID_PIN',
    );
  });
  await t.test('RBAC and operational lock', async () => {
    await request('postal/mappings', data, 401, 'POST', '');
    await request('postal/mappings', data, 403, 'POST', await login());
    process.env.NODE_ENV = 'production';
    await api('/mappings', data, 403);
    await api('/config', { mode: 'PIN_CODE_BASED', reason, confirmed: true, version: 1 }, 403);
    process.env.NODE_ENV = 'test';
  });
  await free();
  await t.test('deduplication, expiry, accuracy, timeout, 429 and outage', async () => {
    assert.equal((await lookup({ ...point(), accuracy: 400 })).status, 'LOCATION_UNCERTAIN');
    const [a, b] = await Promise.all([lookup(point()), lookup(point())]);
    assert.equal(a.address.postalCode, pin);
    assert.deepEqual(a, b);
    assert.equal(calls, 1);
    assert.ok((await lookup(point())).cacheHit);
    assert.equal((await lookup(point(2))).status, 'BUSY');
    await db.geoEntry.updateMany({ data: { expires: new Date(0) } });
    assert.equal((await lookup(point())).cacheHit, false);
    for (const [x, status] of [
      [4, 'TIMEOUT'],
      [5, 'RATE_LIMITED'],
      [6, 'UNAVAILABLE'],
    ] as const) {
      await free();
      const r = await lookup(point(x));
      assert.equal(r.status, status);
      if (x === 5) assert.equal(r.retryMs, 2000);
    }
  });
  const config = (await api('/overview')).config;
  const competing = await Promise.all([1, 2].map(() => call('admin/postal/mappings', data)));
  assert.deepEqual(competing.map((x) => x.status).sort(), [200, 409]);
  const v = (await api('?q=' + pin))[0];
  await api('/mappings', { ...data, postalCode: String(+pin + 1) });
  await api('/mappings', { ...data, municipalityId: n }, 409);
  if (config.mode !== 'PIN_CODE_BASED')
    await api('/config', { version: config.version, mode: 'PIN_CODE_BASED', reason, confirmed: true });
  const make = (latitude = 1) =>
    db.complaint.create({
      data: {
        ...point(latitude),
        complaintCode: randomUUID(),
        citizenName: 'Private Reporter',
        imageUrl: 'local',
        locationConfirmed: true,
        locationSource: 'DEVICE_GPS',
        locationCapturedAt: new Date(),
        aiStatus: 'FAILED',
      },
    });
  const saved = await make();
  const read = () =>
    db.complaint.findUniqueOrThrow({ where: { id: saved.id }, include: { assignmentHistory: true } });
  await t.test('least load, exactly once, notification and AI independence', async () => {
    await Promise.all([runJob(saved.complaintCode), runJob(saved.complaintCode)]);
    const row = await read();
    assert.ok(row.assignedOfficerId);
    assert.equal(row.routingMethod, 'PIN_CODE_BASED');
    assert.equal(row.assignmentHistory.length, 1);
    assert.equal(
      await db.notification.count({
        where: { complaintId: saved.id, eventKey: { endsWith: '/assignment' } },
      }),
      1,
    );
    assert.equal(row.aiStatus, 'FAILED');
    const before = await db.routingAttempt.count();
    const r = await api('/simulate', { postalCode: pin });
    assert.notEqual(r.eligible[0].id, row.assignedOfficerId);
    await db.officer.update({ where: { id: r.eligible[0].id }, data: { suspended: true } });
    assert.equal((await api('/simulate', { postalCode: pin })).eligible.length, 1);
    assert.equal(await db.routingAttempt.count(), before);
    assert.deepEqual(await read(), row);
    await api('/retry', { ids: [row.id], reason }, 409);
  });
  await t.test('transfer, historical ownership, inactive and no candidates', async () => {
    const snapshot = await read();
    const next = await api('/mappings', { ...data, action: 'TRANSFER', previousId: v.id, municipalityId: n });
    assert.equal((await api('/simulate', { postalCode: pin })).reason, 'NO_OFFICER_AVAILABLE');
    assert.equal((await api('?status=history&q=' + pin)).length, 2);
    assert.deepEqual(await read(), snapshot);
    await db.municipality.update({ where: { id: n }, data: { isActive: false } });
    assert.equal((await api('/simulate', { postalCode: pin })).reason, 'INACTIVE_MUNICIPALITY');
    await api('/mappings', { ...data, municipalityId: n, previousId: next.id, action: 'DEACTIVATE' });
    assert.equal((await api('/simulate', { postalCode: pin })).reason, 'UNREGISTERED');
    await db.municipality.update({ where: { id: n }, data: { isActive: true } });
    await api('/mappings', { ...data, municipalityId: n, previousId: next.id, action: 'ACTIVATE' });
  });
  await t.test('recovery, retry exhaustion, admin retry and manual assignment', async () => {
    const bad = await make(6);
    for (let i = 0; i < 4; i++) {
      await free();
      await db.routingJob.update({
        where: { complaintId: bad.id },
        data: { lease: 'stopped', nextAt: new Date(0) },
      });
      await runJob(bad.complaintCode);
    }
    const job = await db.routingJob.findUniqueOrThrow({ where: { complaintId: bad.id } });
    assert.equal(job.nextAt, null);
    assert.equal(job.attempts, 4);
    assert.equal(
      (await api('/review?outcome=UNAVAILABLE')).some((j: any) => j.complaintId === bad.id),
      true,
    );
    await api('/retry', { ids: [bad.id], reason });
    const officer = await db.officer.findFirstOrThrow({ where: { municipalityId, suspended: false } });
    assert.ok(
      await routeComplaint(db, bad.complaintCode, {
        adminId: root.id,
        municipalityId,
        reason,
        officerId: officer.id,
        revision: 1,
      }),
    );
    assert.equal(await runJob(bad.complaintCode), false);
  });
  await t.test('registration never reroutes implicitly and only selected pending reports retry', async () => {
    await free();
    const unknown = await make(3),
      other = await make(3);
    for (const row of [unknown, other]) await runJob(row.complaintCode);
    const postalCode = String(+pin + 2);
    assert.equal((await api('/review?pin=' + postalCode)).length, 2);
    const mapping = await api('/mappings', { ...data, postalCode });
    const edit = await api('/mappings', {
      ...data,
      postalCode,
      action: 'EDIT',
      previousId: mapping.id,
      displayName: 'New description',
    });
    assert.equal((await api('?q=' + postalCode))[0].retryable, 2);
    assert.equal(await runJob(unknown.complaintCode), false);
    await api('/retry', { ids: [unknown.id], reason });
    const total = calls;
    await runJob(unknown.complaintCode);
    assert.equal(calls, total);
    assert.equal(
      (await db.routingAttempt.findFirstOrThrow({ where: { complaintId: unknown.id, outcome: 'ASSIGNED' } }))
        .mappingId,
      edit.id,
    );
    assert.equal(
      (await db.complaint.findUniqueOrThrow({ where: { id: other.id } })).routingStatus,
      'UNMATCHED',
    );
    await db.complaint.update({ where: { id: other.id }, data: { status: 'REJECTED' } });
    await api('/retry', { ids: [other.id], reason }, 409);
  });
  await t.test('RLS, malformed simulation, citizen preview and no disclosure', async () => {
    const [r] = await db.$queryRaw<
      { n: number }[]
    >`SELECT count(*)::int n FROM pg_class WHERE relrowsecurity AND relname IN ('PostalVersion','RoutingJob','RoutingConfig','RoutingAttempt','GeoEntry')`;
    assert.equal(r.n, 5);
    await api('/simulate', { postalCode: pin, municipalityId }, 400);
    await api('/simulate', { postalCode: '012345' }, 400);
    const preview = await (await call('citizen/area', { ...point(), confirmed: true })).json();
    assert.deepEqual(Object.keys(preview.data).sort(), ['locality', 'postalCode']);
    assert.equal((await call('citizen/area', { ...point(), confirmed: true, postalCode: pin })).status, 400);
    const stale = await make();
    await db.routingJob.update({
      where: { complaintId: stale.id },
      data: { attempts: 4, nextAt: new Date(0) },
    });
    await runJob(stale.complaintCode);
    assert.equal(
      (await db.routingJob.findUniqueOrThrow({ where: { complaintId: stale.id } })).outcome,
      'EXHAUSTED',
    );
  });
  await t.test('indexed lookup and cache measurements', async () => {
    let sql = 0;
    db.$on('query', () => {
      sql++;
    });
    const stats: Record<string, number[]> = {
      lookup: [],
      provider: [],
      total: [],
      cached: [],
      uncached: [],
      registration: [],
      routing: [],
    };
    async function time(k: string, fn: () => Promise<unknown>) {
      const t = performance.now();
      const count = sql;
      await fn();
      counts[k] = sql - count;
      stats[k].push(performance.now() - t);
    }
    const initial = calls;
    const counts: Record<string, number> = {};
    for (let i = 0; i < 20; i++) {
      await time('lookup', () => postalOwner(db, pin));
      await time('cached', () => lookup(point()));
      await free();
      await time('uncached', async () => {
        const r = await lookup(point(10 + i));
        assert.equal(r.status, 'RESOLVED');
        stats.provider.push(r.providerMs!);
      });
      const start = performance.now();
      let code = '';
      await time('registration', async () => {
        code = (await make()).complaintCode;
      });
      await time('routing', () => runJob(code));
      stats.total.push(performance.now() - start);
    }
    console.log('SQL counts', JSON.stringify(counts));
    console.log(
      'postal bench',
      JSON.stringify(
        Object.fromEntries(
          Object.entries(stats).map(([k, list]) => {
            list.sort((a, b) => a - b);
            return [k, [list[9], list[18]]];
          }),
        ),
      ),
      calls - initial,
    );
    assert.ok(stats.lookup[18] < 250);
    assert.equal(calls - initial, 20);
  });
});
