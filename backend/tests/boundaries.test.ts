import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

test('PostGIS boundary lifecycle', { skip: !process.env.TEST_SPATIAL_DATABASE_URL }, async (t) => {
  const local = process.env.TEST_SPATIAL_DATABASE_URL!;
  assert.equal(new URL(local).hostname, '127.0.0.1');
  assert.equal(new URL(local).port, '55482');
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
  const x = -160 + 4 * Math.ceil((await db.boundaryVersion.count()) / 8);
  const rect = (left = x, bottom = 0, width = 1) => [
    [left, bottom],
    [left + width, bottom],
    [left + width, bottom + width],
    [left, bottom + width],
    [left, bottom],
  ];
  const poly = (...coordinates: number[][][]) => ({ type: 'Polygon', coordinates });
  const base = {
    municipalityId,
    geometry: poly(rect()),
    description: 'Synthetic',
    category: 'ADMIN_DEFINED',
    reason,
  };
  const api = (path: string, body?: unknown, status = 200) => request('boundaries' + path, body, status);
  const save = async (item: any = base) => (await api('/drafts', { items: [item] }, 201))[0];
  const step = (row: any, action: string, confirmation?: string, status = 200) =>
    api('/' + row.id + '/transition', { action, remarks: reason, confirmed: true, confirmation }, status);
  const impact = (v: any) => api('/' + v.id + '/impact');
  const verify = async (v: any) => {
    await step(v, 'SUBMIT');
    await step(v, 'VERIFY');
    return (await impact(v)).confirmation;
  };
  const activate = async (v: any) => step(v, 'ACTIVATE', await verify(v));
  const sim = (longitude = x + 0.25, accuracy = 0, ids: string[] = [], demo = false) =>
    api('/simulate', { latitude: 0.25, longitude, accuracy, ids, demo });
  await t.test('anonymous and officer blocked', async () => {
    await request('boundaries/drafts', {}, 401, 'POST', '');
    await request('boundaries/drafts', {}, 403, 'POST', await login());
  });
  await t.test(
    'invalid points, zero area, self intersection, closure, holes, invalid multipolygon',
    async () => {
      for (const geometry of [
        poly(),
        poly([
          [0, 0],
          [1, 1],
        ]),
        poly(rect(200)),
        poly(rect(10, 91)),
        poly(rect().slice(0, 4)),
        poly([
          [0, 0],
          [1, 1],
          [2, 2],
          [0, 0],
        ]),
        poly([
          [0, 0],
          [1, 1],
          [0, 1],
          [1, 0],
          [0, 0],
        ]),
        poly(rect(), rect(x + 2)),
        { type: 'MultiPolygon', coordinates: [[rect()], [rect()]] },
      ])
        await api('/preview', { ...base, geometry }, 400);
    },
  );
  const { parseGeoJSON } = await import('@repo/shared');
  const multi = { type: 'MultiPolygon', coordinates: [[rect(), rect(x + 0.2, 0.2, 0.2)], [rect(x + 2)]] };
  const [feature] = parseGeoJSON({
    type: 'FeatureCollection',
    features: [{ type: 'Feature', geometry: multi, properties: { label: '<img>' } }],
  });
  assert.deepEqual(feature.fields, ['label']);
  await t.test('file preview detects internal conflicts and reports a bad feature', async () => {
    const results = await api('/import-preview', {
      items: [
        base,
        { ...base, municipalityId: n, geometry: poly(rect(x + 0.2)) },
        { ...base, geometry: poly(rect(), rect(x + 3)) },
      ],
    });
    assert.match(results[0].review.conflicts[0].message, /feature 2/);
    assert.match(results[1].review.conflicts[0].message, /feature 1/);
    assert.match(results[2].error, /topology/);
  });
  const demo = await save({ ...base, geometry: feature.geometry, category: 'DEMO' });
  assert.equal(demo.status, 'DRAFT');
  await activate(demo);
  await t.test('demonstration isolation and hole exclusion', async () => {
    assert.equal((await sim(x + 0.1)).review, 'UNMATCHED');
    assert.equal((await sim(x + 0.25, 0, [], true)).review, 'UNMATCHED');
    assert.equal((await sim(x + 2.25, 0, [], true)).municipalityId, m.id);
    assert.equal((await db.municipality.findUniqueOrThrow({ where: { id: m.id } })).boundaryVerified, false);
  });
  const v = await save();
  await step(v, 'ACTIVATE', undefined, 409);
  await activate(v);
  await t.test('duplicate and overlap rejected, drafts simulate ambiguity', async () => {
    for (const geometry of [poly(rect()), poly(rect(x + 0.1))]) {
      const conflict = await save({ ...base, municipalityId: n, geometry });
      assert.ok((await impact(conflict)).conflicts.length);
      await step(conflict, 'SUBMIT', undefined, 409);
      assert.equal((await sim(x + 0.25, 0, [conflict.id])).review, 'AMBIGUOUS');
    }
  });
  await t.test('adjacent edge, accuracy and concurrent activation', async () => {
    const left = await save({ ...base, municipalityId: n, geometry: poly(rect(x + 1)) });
    const right = await save({ ...base, municipalityId: o, geometry: poly(rect(x + 1)) });
    const tokens = await Promise.all([verify(left), verify(right)]);
    const replies = await Promise.all(
      [left, right].map((r, i) =>
        call('admin/boundaries/' + r.id + '/transition', {
          action: 'ACTIVATE',
          remarks: reason,
          confirmed: true,
          confirmation: tokens[i],
        }),
      ),
    );
    assert.deepEqual(replies.map((r) => r.status).sort(), [200, 409]);
    assert.equal((await sim(x + 1)).review, 'AMBIGUOUS');
    assert.equal((await sim(x + 0.99999, 10)).review, 'MANUAL_REVIEW');
  });
  const wardItem = { ...base, wardId: w.id, geometry: poly(rect(x + 0.1, 0.1, 0.5)) };
  await t.test('ward containment', async () =>
    assert.ok((await api('/preview', { ...wardItem, geometry: poly(rect(x + 0.1)) })).conflicts.length),
  );
  const wardV = await save(wardItem);
  await activate(wardV);
  await step(v, 'DEACTIVATE', (await impact(v)).confirmation, 409);
  const { routeComplaint } = await import('../src/services/assignment.service');
  const complaint = await db.complaint.create({
    data: {
      citizenName: 'Private Reporter',
      imageUrl: 'isolated',
      complaintCode: randomUUID(),
      locationConfirmed: true,
      locationSource: 'DEVICE_GPS',
      locationCapturedAt: new Date(),
      latitude: 0.25,
      longitude: x + 0.25,
    },
  });
  assert.ok(await routeComplaint(db, complaint.complaintCode));
  const snapshot = () =>
    db.complaint.findUniqueOrThrow({ where: { id: complaint.id }, include: { assignmentHistory: true } });
  const original = await snapshot();
  assert.equal(original.assignmentHistory[0].wardBoundaryVersion, wardV.id);
  await t.test('read only simulator and eligibility', async () => {
    await db.officer.update({ where: { id: b.id }, data: { suspended: true } });
    const state = async () =>
      Promise.all([
        db.officer.findMany({ orderBy: { id: 'asc' } }),
        db.complaint.count(),
        db.notification.count(),
        db.boundaryVersion.count(),
        db.complaintAssignmentHistory.count(),
      ]);
    const before = await state();
    const r = await sim();
    assert.equal(r.wardId, w.id);
    assert.deepEqual(
      r.eligible.map((e: any) => e.id),
      [a.id],
    );
    assert.deepEqual(await state(), before);
    await db.officer.update({ where: { id: a.id }, data: { onLeave: true } });
    assert.equal((await sim()).proposed, null);
  });
  await t.test('deactivation, replacement, history, rollback and preservation', async () => {
    await step(wardV, 'DEACTIVATE', (await impact(wardV)).confirmation);
    const next = await save({ ...base, basedOnId: v.id, geometry: poly(rect(x, 0, 0.5)) });
    await activate(next);
    const restored = await save({ ...base, basedOnId: v.id });
    await activate(restored);
    assert.equal((await api('/' + v.id)).status, 'INACTIVE');
    assert.equal((await api('/' + restored.id)).basedOnId, v.id);
    assert.ok((await api('?municipalityId=' + m.id)).length >= 4);
    assert.deepEqual(await snapshot(), original);
    const exported = await api('/export', { ids: [v.id, wardV.id] });
    assert.equal(parseGeoJSON(exported).length, 2);
  });
  await t.test('explicit impact confirmation and cross-version comparison', async () => {
    const reduced = await save({ ...base, geometry: poly(rect(x, 0, 0.6)) });
    const token = await verify(reduced);
    await step(reduced, 'ACTIVATE', 'invalid', 409);
    const comparison = await api('/preview', { ...base, geometry: reduced.geometry, compare: v.id });
    assert.ok(comparison.removed > 0 && comparison.previous);
    assert.ok((await api('/preview', base)).conflicts.length);
    await step(reduced, 'ACTIVATE', token);
  });
  await t.test('official evidence and malformed import protection', async () => {
    const pending = await save({ ...base, category: 'OFFICIAL' });
    await step(pending, 'SUBMIT', undefined, 409);
    await step(pending, 'ARCHIVE');
    assert.throws(() => parseGeoJSON({ type: 'Point', coordinates: [0, 1] }));
    assert.throws(() => parseGeoJSON({ ...base.geometry, crs: {} }));
    assert.throws(() =>
      parseGeoJSON({
        type: 'FeatureCollection',
        features: Array(26).fill({ type: 'Feature', geometry: base.geometry }),
      }),
    );
    await api('/drafts', { items: [base, { ...base, geometry: poly(rect(200)) }] }, 400);
    assert.equal(
      (await db.boundaryVersion.findUniqueOrThrow({ where: { id: pending.id } })).status,
      'ARCHIVED',
    );
  });
  await t.test('viewport and simulation latency', async () => {
    const start = performance.now();
    for (let i = 0; i < 5; i++) {
      assert.ok(
        (await api('/map?west=' + (x - 0.1) + '&east=' + (x + 1) + '&north=2&south=-1&tolerance=0.001'))
          .length <= 101,
      );
      await sim();
    }
    console.log('five map and simulation pairs ms', performance.now() - start);
    assert.ok(performance.now() - start < 5000);
  });
});
