import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { DateTime } from 'luxon';

test(
  'municipal workflow with genuine inference',
  { skip: !process.env.TEST_DATABASE_URL || process.env.TEST_LIVE_AI !== '1' },
  async (t) => {
    assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, '127.0.0.1');
    process.env.JWT_SECRET = randomUUID();
    process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
    const { app } = await import('../src/index');
    const { prisma: db } = await import('../src/services/complaint.service');
    const { processComplaint } = await import('../src/services/ml.service');
    const { storage } = await import('../src/middlewares/upload.middleware');
    const { encode } = await import('../src/services/auth.service');
    const server = app.listen(0, '127.0.0.1');
    await new Promise<void>((done) => server.once('listening', done));
    t.after(async () => {
      server.close();
      await db.$disconnect();
    });
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const url = 'http://127.0.0.1:' + addr.port + '/api/';
    const password = randomUUID(),
      passwordHash = await encode(password);
    const city = () =>
      db.municipality.create({ data: { name: 'Synthetic ' + randomUUID(), district: 'Local only' } });
    const [a, b] = await Promise.all([city(), city()]);
    const person = (municipalityId: string, role: 'FIELD_ENGINEER' | 'OFFICER' = 'OFFICER') =>
      db.officer.create({
        data: {
          municipalityId,
          role,
          name: 'Test officer',
          email: randomUUID() + '@example.invalid',
          passwordHash,
          employeeId: randomUUID(),
        },
      });
    const owner = await person(a.id),
      other = await person(a.id),
      outside = await person(b.id),
      engineer = await person(a.id, 'FIELD_ENGINEER'),
      foreign = await person(b.id, 'FIELD_ENGINEER');
    const contractor = await db.contractor.create({
      data: { municipalityId: a.id, vendorId: randomUUID(), name: 'Test provider', phone: '+919000000000' },
    });
    const ward = await db.ward.create({
      data: { wardName: 'Fictional ward', wardNumber: '1', municipalityId: a.id },
    });
    const report = (officer = owner) =>
      db.complaint.create({
        data: {
          citizenName: 'Private person',
          complaintCode: 'CR-' + randomInt(10000000, 99999999),
          imageUrl: 'https://example.invalid/test',
          address: '=HiddenFormula',
          latitude: 1,
          longitude: 2,
          assignedOfficerId: officer.id,
          municipalityId: officer.municipalityId,
          wardId: officer.id === owner.id ? ward.id : null,
          routingStatus: 'ASSIGNED',
          routingRevision: 1,
        },
      });
    const c = await report(),
      reject = await report(),
      excluded = await report(other);
    const photo = readFileSync('../.cache/roads/3.jpg');
    await processComplaint(db, c.complaintCode, {
      buffer: photo,
      mimetype: 'image/jpeg',
    } as Express.Multer.File);
    const saved = () => db.complaint.findUniqueOrThrow({ where: { id: c.id } });
    const original = await saved();
    assert.equal(original.aiStatus, 'COMPLETED');
    const login = async (email: string) =>
      (
        await (
          await fetch(url + 'officer/auth/login', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'X-CivicRoads': 'staff' },
            body: JSON.stringify({ email, password }),
          })
        ).json()
      ).data.accessToken;
    const token = await login(owner.email);
    const denied = [await login(other.email), await login(outside.email)];
    const call = (path: string, data?: unknown, method = data ? 'POST' : 'GET', auth = token) =>
      fetch(url + 'officer/' + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + auth,
          ...(data instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        },
        body: data instanceof FormData ? data : JSON.stringify(data),
      });
    const read = async (path: string) => {
      const r = await call(path);
      assert.equal(r.status, 200);
      return (await r.json()).data;
    };
    const track = async (complaintCode: string) =>
      (
        await (
          await fetch(url + 'citizen/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ complaintCode }),
          })
        ).json()
      ).data[0];
    const path = 'complaints/' + c.id;
    const remarks = 'Private remarks';
    const today = DateTime.now().setZone('Asia/Kolkata');
    const date = today.toISODate()!;
    const expected = today.plus({ days: 1 }).toISODate();
    const action = (suffix: string, revision: number, data: object = {}, method = 'POST') =>
      call(path + '/' + suffix, { revision, remarks, ...data }, method);
    const job = {
      engineerId: engineer.id,
      priority: 'HIGH',
      instructions: 'Repair surface',
      estimatedCost: 450,
      expected,
      publishDeadline: true,
    };
    await t.test('dashboard, filters, search and pagination', async () => {
      const summary = await read('dashboard?period=today');
      assert.equal(summary.total, 2);
      assert.equal(summary.submitted, 2);
      const result = await read(
        'complaints?q=HiddenFormula&wardId=' +
          ward.id +
          '&period=custom&from=' +
          date +
          '&to=' +
          date +
          '&size=1&page=2',
      );
      assert.equal(result.rows.length, 1);
      assert.equal(result.total, 2);
      const page = await read('complaints?q=' + c.complaintCode);
      assert.equal(page.total, 1);
      assert.ok(page.rows[0].severity);
      assert.equal((await read('complaints?severity=' + page.rows[0].severity)).total, 1);
      assert.equal((await read('complaints?period=custom&from=2000-01-01&to=2000-01-02')).total, 0);
      const detail = await read(path);
      assert.ok(!('citizenName' in detail));
      assert.equal(detail.potholeCount, original.potholeCount);
    });
    await t.test('authorization and notification deduplication', async () => {
      for (const bad of denied) {
        assert.equal((await call(path, undefined, 'GET', bad)).status, 404);
        assert.equal((await call(path + '/review', { remarks, revision: 0 }, 'POST', bad)).status, 404);
      }
      const inbox = await read('notifications');
      assert.ok(inbox.unread >= 4);
      assert.equal((await read('notifications')).unread, inbox.unread);
      const mark = 'notifications/' + inbox.items[0].id + '/read';
      assert.equal((await call(mark, {}, 'PATCH', denied[0])).status, 404);
      assert.equal((await call(mark, {}, 'PATCH')).status, 200);
      assert.equal((await read('notifications')).unread, inbox.unread - 1);
      await call('notifications/read-all', {}, 'PATCH');
      assert.equal((await read('notifications')).unread, 0);
    });
    await t.test(
      'invalid transitions, required remarks, concurrent review and public rejection',
      async () => {
        assert.equal((await action('work-orders', 0, job)).status, 409);
        assert.equal((await action('review', 0, { remarks: ' ' })).status, 400);
        const both = await Promise.all([action('review', 0), action('review', 0)]);
        assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
        const rejectPath = 'complaints/' + reject.id;
        await call(rejectPath + '/review', { revision: 0, remarks });
        assert.equal(
          (
            await call(
              rejectPath + '/status',
              {
                revision: 1,
                remarks,
                status: 'REJECTED',
                publicMessage: 'Already repaired.',
                rejectionReason: 'Internal rejection',
              },
              'PATCH',
            )
          ).status,
          200,
        );
        const pub = await track(reject.complaintCode);
        assert.equal(pub.status, 'REJECTED');
        assert.equal(pub.statusLogs.at(-1).publicMessage, 'Already repaired.');
        assert.ok(!/Internal rejection|Private remarks/.test(JSON.stringify(pub)));
      },
    );
    await t.test('verification history, correction and field measurement through Phase 3', async () => {
      assert.equal((await action('verify', 1, { status: 'CONFIRMED' })).status, 200);
      assert.equal((await action('verify', 2, { status: 'MODIFIED', cost: -1 })).status, 400);
      assert.equal(
        (await action('verify', 2, { status: 'MODIFIED', severity: 'LOW', potholeCount: 3, cost: 400 }))
          .status,
        200,
      );
      const inspection = { areaSqM: 2, date, rate: 150, charges: 20, rateSource: 'Isolated test' };
      assert.equal((await action('inspection', 3, { ...inspection, areaSqM: -1 })).status, 400);
      assert.equal((await action('inspection', 3, inspection)).status, 200);
      const detail = await read(path);
      assert.equal(+detail.inspections[0].estimate, 320);
      assert.equal(detail.verifications.length, 2);
      assert.equal(+detail.verifications[0].cost, 400);
      const row = await saved();
      assert.deepEqual(row.aiAssessment, original.aiAssessment);
      assert.deepEqual(row.boundingBoxes, original.boundingBoxes);
      assert.deepEqual(row.aiRepairCost, original.aiRepairCost);
    });
    let work = '';
    await t.test('engineer scope, assignment, duplicate prevention and contractor reassignment', async () => {
      assert.equal((await read('engineers')).length, 1);
      assert.equal((await read('contractors')).length, 1);
      assert.equal((await action('work-orders', 4, { ...job, engineerId: foreign.id })).status, 400);
      assert.equal((await action('work-orders', 4, job)).status, 201);
      assert.equal((await action('work-orders', 4, job)).status, 409);
      const row = (await read('work-orders'))[0];
      work = 'work-orders/' + row.id;
      assert.equal(row.engineer.id, engineer.id);
      assert.equal(
        (
          await call(
            work,
            { ...job, engineerId: undefined, contractorId: contractor.id, remarks, revision: 5 },
            'PATCH',
          )
        ).status,
        200,
      );
      assert.equal((await read(work)).events.length, 2);
      for (const bad of denied) assert.equal((await call(work, undefined, 'GET', bad)).status, 404);
      const previous = (await read(work)).expectedAt;
      await db.workOrder.update({
        where: { id: row.id },
        data: { expectedAt: new Date(Date.now() - 86400000) },
      });
      assert.equal((await read('complaints?overdue=true')).total, 1);
      const notifications = await read('notifications');
      assert.ok(notifications.items.some((n: any) => n.message.includes('overdue')));
      assert.equal((await read('notifications')).items.length, notifications.items.length);
      await db.workOrder.update({ where: { id: row.id }, data: { expectedAt: new Date(previous) } });
      assert.equal((await action('status', 6, { status: 'IN_PROGRESS' }, 'PATCH')).status, 200);
      assert.equal((await call(work + '/progress', { revision: 7, remarks })).status, 200);
      const pub = await track(c.complaintCode);
      assert.ok(pub.expectedAt);
      assert.equal(pub.verifiedSeverity, 'LOW');
    });
    await t.test('private evidence, orphan cleanup, approval, completion and public tracking', async () => {
      const assets = new Set<string>();
      storage.save = async (file, id) => {
        assets.add(id);
        file.path = 'https://example.invalid/' + id;
      };
      storage.remove = async (id) => {
        assets.delete(id);
      };
      const complete = { revision: 8, remarks, repairDescription: 'Repaired patch', actualCost: 420 };
      assert.equal((await call(work + '/complete', complete)).status, 409);
      const send = (revision: number, bytes = photo, auth = token) => {
        const form = new FormData();
        form.set('revision', String(revision));
        form.set('image', new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' }), 'image.jpg');
        return call(work + '/evidence', form, 'POST', auth);
      };
      assert.equal((await send(8, photo, denied[0])).status, 404);
      assert.equal((await send(8, Buffer.from('bad'))).status, 415);
      assert.equal((await send(7)).status, 409);
      assert.equal(assets.size, 0);
      const evidence = await send(8);
      assert.equal(evidence.status, 201);
      const id = (await evidence.json()).data.id;
      assert.equal((await send(9)).status, 201);
      assert.equal((await saved()).status, 'IN_PROGRESS');
      assert.equal(
        (await call(work + '/complete', { ...complete, revision: 10, publicEvidence: [id] })).status,
        200,
      );
      const pub = await track(c.complaintCode);
      assert.equal(pub.status, 'COMPLETED');
      assert.equal(pub.evidence.length, 1);
      assert.ok(!/Private|actualCost|officerId|contractor|engineerId/.test(JSON.stringify(pub)));
      assert.equal((await read(path)).workOrder.evidence.length, 2);
    });
    await t.test('resolution performance, distinct financial amounts and protected files', async () => {
      const analytics = await read('analytics');
      assert.equal(analytics.resolution, 50);
      assert.equal(analytics.actual, 420);
      assert.equal(analytics.verified, 400);
      assert.equal(analytics.ordersDone, 1);
      for (const format of ['pdf', 'xlsx']) {
        const file = await call('reports/generate', { type: 'Complaint summary', period: 'all', format });
        assert.equal(file.status, 200);
        const buffer = Buffer.from(await file.arrayBuffer());
        if (format === 'pdf') {
          assert.equal(buffer.subarray(0, 4).toString(), '%PDF');
          assert.ok(buffer.includes(Buffer.from('%%EOF')));
        } else {
          const book = new ExcelJS.Workbook();
          await book.xlsx.load(buffer);
          const sheet = book.worksheets[0];
          const data = JSON.stringify(sheet.getSheetValues());
          assert.ok(data.includes(c.complaintCode));
          assert.ok(!data.includes(excluded.complaintCode));
          assert.ok(!data.includes('Private person'));
          sheet.eachRow((row) => row.eachCell((cell) => assert.ok(!cell.formula)));
        }
      }
    });
  },
);
