import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { CreateComplaintSchema } from '@repo/shared';
import { validGeometry, importBoundaries } from '../src/services/boundary.service';
import { routeComplaint } from '../src/services/assignment.service';

const rect = (x: number, y: number, w = 1) => [
  [x, y],
  [x + w, y],
  [x + w, y + w],
  [x, y + w],
  [x, y],
];
const polygon = (...rings: number[][][]) => ({ type: 'Polygon', coordinates: rings });
const point = {
  latitude: 6,
  longitude: 11,
  locationSource: 'DEVICE_GPS' as const,
  locationConfirmed: true,
  locationCapturedAt: new Date(),
};
test('GPS metadata, confirmation, jurisdiction injection and geometry validation', () => {
  const input = {
    ...point,
    locationCapturedAt: point.locationCapturedAt.toISOString(),
    citizenName: 'Synthetic',
  };
  for (const locationAccuracyMeters of [-1, NaN, Infinity, '', null, '-5', 'wrong'])
    assert.equal(CreateComplaintSchema.safeParse({ ...input, locationAccuracyMeters }).success, false);
  for (const change of [
    { locationConfirmed: false },
    { longitude: '' },
    { longitude: 181 },
    { locationSource: 'EXIF' },
    { locationCapturedAt: 'invalid' },
  ])
    assert.equal(CreateComplaintSchema.safeParse({ ...input, ...change }).success, false);
  const data = CreateComplaintSchema.parse({
    ...input,
    locationAccuracyMeters: '0',
    municipalityId: 'invalid',
    assignedOfficerId: 'invalid',
  });
  assert.equal(data.locationAccuracyMeters, 0);
  assert.ok(!('assignedOfficerId' in data || 'municipalityId' in data));
  for (const g of [
    polygon(rect(180, 0)),
    polygon(rect(1, 1).slice(1)),
    polygon([
      [0, 0],
      [1, 1],
      [1, 0],
      [0, 1],
      [0, 0],
    ]),
    polygon(rect(1, 1), rect(4, 4)),
    { type: 'Point', coordinates: [1, 2] },
  ])
    assert.throws(() => validGeometry(g));
});

test('isolated synthetic jurisdictions', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
  assert.equal(new URL(process.env.TEST_DATABASE_URL!).hostname, '127.0.0.1');
  process.env.JWT_SECRET = randomUUID();
  const { app } = await import('../src/index');
  const { generateToken } = await import('../src/utils/jwt');
  const { prisma: db } = await import('../src/services/complaint.service');
  const server = app.listen(0, '127.0.0.1');
  const code = randomUUID();
  const second = randomUUID();
  t.after(async () => {
    server.close();
    await db.municipality.updateMany({ where: { code: { in: [code, second] } }, data: { isActive: false } });
    await db.$disconnect();
  });
  const feature = (geometry: unknown, ward = false, key = code) => ({
    type: 'Feature',
    geometry,
    properties: {
      kind: ward ? 'ward' : 'municipality',
      code: key,
      wardName: 'Fictional East',
      wardNumber: '1',
      name: 'Synthetic ' + key,
      state: 'Test',
      district: 'Test',
      boundarySource: 'Synthetic test only',
      boundaryVersion: 'v1',
    },
  });
  const load = (...features: unknown[]) => importBoundaries(db, { type: 'FeatureCollection', features });
  await load(
    feature({ type: 'MultiPolygon', coordinates: [[rect(10, 5, 4), rect(12, 7, 1)], [rect(20, 10)]] }),
  );
  const city = await db.municipality.findUniqueOrThrow({ where: { code } });
  const municipalityId = city.id;
  const create = (longitude = 11, latitude = 6, accuracy = 0) =>
    db.complaint.create({
      data: {
        ...point,
        longitude,
        latitude,
        locationAccuracyMeters: accuracy,
        citizenName: 'Synthetic',
        imageUrl: 'https://example.invalid/test',
        complaintCode: 'test-' + randomUUID(),
      },
    });
  const get = (id: string) =>
    db.complaint.findUniqueOrThrow({ where: { id }, include: { assignmentHistory: true } });
  const submit = async (x = 11, y = 6, a = 0) => {
    const c = await create(x, y, a);
    await routeComplaint(db, c.complaintCode);
    return get(c.id);
  };
  const officer = (id: string, extra = {}) =>
    db.officer.create({
      data: {
        id: code + id,
        email: randomUUID() + '@example.invalid',
        passwordHash: '!',
        name: 'Synthetic',
        municipalityId,
        ...extra,
      },
    });
  await t.test('interior, exterior, exact edge, hole, second region and uncertain GPS', async () => {
    const c = await submit();
    assert.equal(c.municipalityId, city.id);
    assert.equal(c.wardId, null);
    assert.equal(c.routingStatus, 'NO_OFFICER_AVAILABLE');
    assert.equal((await submit(9)).routingStatus, 'UNMATCHED');
    assert.equal((await submit(10)).municipalityId, city.id);
    assert.equal((await submit(12.5, 7.5)).routingStatus, 'UNMATCHED');
    assert.equal((await submit(20.5, 10.5)).municipalityId, city.id);
    assert.equal((await submit(10.00001, 6, 10)).routingStatus, 'MANUAL_REVIEW');
  });
  await load(feature(polygon(rect(10.5, 5.5, 1)), true), feature(polygon(rect(13, 5)), false, second));
  const ward = await db.ward.findFirstOrThrow({ where: { municipalityId } });
  const other = await db.municipality.findUniqueOrThrow({ where: { code: second } });
  await t.test('overlap, ward detection and ineligible accounts', async () => {
    assert.equal((await submit(13.5, 5.5)).routingStatus, 'AMBIGUOUS');
    for (const [i, extra] of [
      { onLeave: true },
      { suspended: true },
      { isActive: false },
      { isAvailable: false },
      { role: 'FIELD_ENGINEER' },
      { municipalityId: other.id },
    ].entries())
      await officer('0' + i, extra);
    const c = await submit();
    assert.equal(c.wardId, ward.id);
    assert.equal(c.assignedOfficerId, null);
    assert.equal((await submit(10.50001, 6, 20)).routingStatus, 'MANUAL_REVIEW');
  });
  const a = await officer('a', { wardId: ward.id });
  const first = await submit();
  assert.equal(first.assignedOfficerId, a.id);
  assert.equal(first.status, 'SUBMITTED');
  const unresolved = await submit(11.8);
  assert.equal(unresolved.routingStatus, 'NO_OFFICER_AVAILABLE');
  const b = await officer('b');
  await t.test('workload, never assigned, oldest assignment, stable ID and closed complaints', async () => {
    const next = await submit();
    assert.equal(next.assignedOfficerId, b.id);
    await db.complaint.update({ where: { id: first.id }, data: { status: 'COMPLETED' } });
    await db.complaint.update({ where: { id: next.id }, data: { status: 'REJECTED' } });
    await db.officer.update({ where: { id: b.id }, data: { lastAssignedAt: null } });
    const tie = await submit();
    assert.equal(tie.assignedOfficerId, b.id);
    assert.equal((await submit()).assignedOfficerId, a.id);
    await db.officer.updateMany({
      where: { id: { in: [a.id, b.id] } },
      data: { lastAssignedAt: new Date(0) },
    });
    assert.equal((await submit()).assignedOfficerId, a.id);
    assert.equal((await submit()).assignedOfficerId, b.id);
    await db.officer.update({ where: { id: b.id }, data: { lastAssignedAt: new Date(0) } });
    assert.equal((await submit()).assignedOfficerId, b.id);
    assert.equal((await submit()).assignedOfficerId, a.id);
  });
  await t.test('concurrent submissions and duplicate routing', async () => {
    const batch = await Promise.all(Array.from({ length: 8 }, () => create()));
    await Promise.all([...batch, batch[0], batch[0]].map((c) => routeComplaint(db, c.complaintCode)));
    const saved = await Promise.all(batch.map((c) => get(c.id)));
    assert.equal(saved.filter((c) => c.assignedOfficerId === a.id).length, 4);
    assert.equal(saved.filter((c) => c.assignedOfficerId === b.id).length, 4);
    assert.ok(saved.every((c) => c.assignmentHistory.length === 1 && c.routingStatus === 'ASSIGNED'));
  });
  await t.test(
    'multipart submission still assigns during AI outage and public tracking hides internals',
    async () => {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      const api = 'http://127.0.0.1:' + addr.port + '/api/citizen/';
      const { storage } = await import('../src/middlewares/upload.middleware');
      const sharp = (await import('sharp')).default;
      const png = await sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } })
        .png()
        .toBuffer();
      storage.save = async (file, id) => {
        file.path = 'https://example.invalid/' + id;
      };
      storage.remove = async () => {};
      process.env.ML_SERVICE_URL = 'http://127.0.0.1:1/predict';
      const body = new FormData();
      for (const [key, value] of Object.entries({
        ...point,
        locationCapturedAt: new Date().toISOString(),
        citizenName: 'Test citizen',
        description: code,
        address: 'Synthetic road',
        locationAccuracyMeters: 12,
        municipalityId: other.id,
        assignedOfficerId: 'forged',
      }))
        body.set(key, String(value));
      body.set('image', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'road.png');
      const report = await fetch(api + 'report', { method: 'POST', body });
      assert.equal(report.status, 201);
      const { complaintCode } = (await report.json()).data;
      const saved = await db.complaint.findUniqueOrThrow({ where: { complaintCode } });
      assert.equal(saved.status, 'SUBMITTED');
      assert.equal(saved.aiStatus, 'FAILED');
      assert.equal(saved.routingStatus, 'ASSIGNED');
      assert.equal(saved.municipalityId, city.id);
      assert.equal(saved.wardId, ward.id);
      const result = await fetch(api + 'track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaintCode }),
      });
      const [row] = (await result.json()).data;
      assert.deepEqual(row.ward, { wardName: ward.wardName });
      assert.deepEqual(row.municipality, { name: city.name });
      assert.equal(row.routingStatus, 'ASSIGNED');
      for (const key of [
        'assignedOfficerId',
        'routingReason',
        'citizenName',
        'assignmentHistory',
        'latitude',
        'imageUrl',
      ])
        assert.ok(!(key in row));
      console.log('Local synthetic routing', complaintCode, row.routingStatus, row.ward.wardName);
    },
  );
  await t.test('routing failure retains the complaint and AI state', async () => {
    const c = await create();
    const broken = new Proxy(db, {
      get(target, key) {
        return key === '$transaction'
          ? async () => {
              throw Error('test failure');
            }
          : Reflect.get(target, key);
      },
    });
    await routeComplaint(broken, c.complaintCode);
    const row = await get(c.id);
    assert.equal(row.routingStatus, 'FAILED');
    assert.equal(row.aiStatus, 'PENDING');
    assert.equal(row.status, 'SUBMITTED');
  });
  await t.test(
    'officer isolation, admin review, manual reassignment history and replay protection',
    async () => {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      const call = (path: string, token = '', data?: unknown, method = 'POST') =>
        fetch('http://127.0.0.1:' + addr.port + '/api/' + path, {
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          method: data ? method : 'GET',
          body: JSON.stringify(data),
        });
      const session = async (userId: string, role: 'ADMIN' | 'OFFICER') => {
        const { id: sid } = await db.authSession.create({
          data: { userId, role, expiresAt: new Date(Date.now() + 60000) },
        });
        return generateToken({ userId, role, sid });
      };
      const tokens = new Map<string, string>();
      for (const id of [a.id, b.id, code + '05', code + '04']) tokens.set(id, await session(id, 'OFFICER'));
      const token = (id: string) => tokens.get(id)!;
      const detail = 'officer/complaints/' + first.id + '/assessment';
      const admin = await db.admin.create({
        data: { email: code + '@example.invalid', name: 'Test admin', passwordHash: '!' },
      });
      const root = await session(admin.id, 'ADMIN');
      assert.equal((await call(detail, token(a.id))).status, 200);
      const newWard = await db.ward.create({
        data: { municipalityId, wardNumber: '2', wardName: 'Synthetic West' },
      });
      await db.officer.update({ where: { id: a.id }, data: { wardId: newWard.id } });
      assert.equal((await call(detail, token(a.id))).status, 404);
      assert.equal((await (await call('officer/dashboard', token(a.id))).json()).data.total, 0);
      await db.officer.update({ where: { id: a.id }, data: { wardId: ward.id } });
      assert.equal((await call(detail, token(b.id))).status, 404);
      assert.equal((await call(detail, token(code + '05'))).status, 404);
      assert.equal((await call(detail, token(a.id) + 'invalid')).status, 401);
      assert.equal((await call(detail, token(code + '04'))).status, 403);
      assert.equal(
        (
          await call(
            'officer/complaints/' + first.id + '/status',
            token(b.id),
            { status: 'IN_PROGRESS', remarks: 'test' },
            'PATCH',
          )
        ).status,
        404,
      );
      assert.equal((await call('admin/complaints')).status, 401);
      assert.equal((await call('admin/complaints', token(b.id))).status, 403);
      const queue = await (await call('admin/complaints?review=true', root)).json();
      assert.ok(queue.data.some((row: any) => row.complaintCode === unresolved.complaintCode));
      const path = 'admin/complaints/' + unresolved.complaintCode + '/assignment';
      const decision = { municipalityId, officerId: b.id, revision: 1, reason: 'Reviewed' };
      assert.equal((await call(path, root, decision)).status, 200);
      assert.equal((await call(path, root, decision)).status, 409);
      const row = await get(unresolved.id);
      assert.equal(row.assignmentHistory.length, 2);
      assert.equal(row.assignedOfficerId, b.id);
      assert.equal(row.routingMethod, 'MANUAL_ADMIN_ASSIGNMENT');
    },
  );
});
