import { createServer } from 'node:http';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { TrackComplaintSchema, CreateComplaintSchema, displaySeverity, PredictionSchema } from '@repo/shared';
import { app } from '../src/index';
import { prisma } from '../src/services/complaint.service';
import { storage } from '../src/middlewares/upload.middleware';

const valid = {
  locationConfirmed: 'true',
  locationCapturedAt: new Date().toISOString(),
  locationSource: 'MANUAL_MAP_SELECTION',
  citizenName: 'Test Citizen',
  latitude: '0',
  longitude: '180',
};
// Simulate separate clients for validation and persistence without weakening rate limits.
app.set('trust proxy', 'loopback');
const server = app.listen(0, '127.0.0.1');
after(async () => {
  server.close();
  await prisma.$disconnect();
});
function url(path: string) {
  const address = server.address();
  if (!address || typeof address === 'string') throw Error('No test server');
  return 'http://127.0.0.1:' + address.port + '/api/citizen/' + path;
}
function track(complaintCode?: string) {
  return fetch(url('track'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ complaintCode }),
  });
}
async function post(bytes: Buffer, description = '', type = 'image/png', latitude = '0', clientIP?: string) {
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...valid, description, latitude })) body.set(k, v);
  if (bytes.length) body.set('image', new Blob([bytes], { type }), 'test.png');
  const headers = { 'X-Forwarded-For': clientIP ?? (description ? '192.0.2.1' : '192.0.2.2') };
  return fetch(url('report'), { method: 'POST', body, headers });
}
const photo = sharp({ create: { width: 8, height: 8, channels: 3, background: 'blue' } });

test('coordinates and names', () => {
  for (const latitude of ['', ' ', '1x', '0x1', 'NaN', 'Infinity', null, true, 91, -91, Infinity, NaN])
    assert.equal(CreateComplaintSchema.safeParse({ ...valid, latitude }).success, false);
  for (const fields of [{ longitude: '-181' }, { citizenName: '  ' }])
    assert.equal(CreateComplaintSchema.safeParse({ ...valid, ...fields }).success, false);
  assert.equal(CreateComplaintSchema.parse({ ...valid, latitude: '-90' }).latitude, -90);
});

test('reject malformed requests before cloud storage', async () => {
  const png = await photo.png().toBuffer();
  assert.equal((await post(png, '', 'image/png', '')).status, 400);
  assert.equal((await post(Buffer.alloc(0))).status, 400);
  assert.equal((await post(Buffer.from('invalid'))).status, 415);
  assert.equal((await post(png, '', 'image/jpeg')).status, 415);
  assert.equal((await post(Buffer.alloc(5242881))).status, 413);
  assert.equal((await fetch(url('track/RD2026000001'))).status, 404);
  assert.equal((await track('invalid')).status, 400);
  assert.equal((await track(undefined)).status, 400);
  assert.equal((await track('bad')).status, 400);
});

test(
  'database persistence, concurrency, cleanup, timeline and privacy',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    assert.equal(new URL(process.env.TEST_DATABASE_URL!).hostname, '127.0.0.1');
    assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
    const assets = new Set<string>();
    storage.save = async (file, id) => {
      assets.add(id);
      file.path = 'https://example.invalid/' + id;
    };
    storage.remove = async (id) => {
      assets.delete(id);
    };
    const batch = randomUUID();
    const png = await sharp('../frontend/public/hero-bg.jpg').resize(640).png().toBuffer();
    process.env.ML_SERVICE_URL = 'http://127.0.0.1:1/predict';
    const responses = await Promise.all([
      post(png, batch),
      post(png, batch),
      post(await photo.jpeg().toBuffer(), batch + '2', 'image/jpeg'),
      post(await photo.webp().toBuffer(), batch + '3', 'image/webp'),
    ]);
    const codes = await Promise.all(
      responses.map(async (r) => {
        assert.equal(r.status, 201);
        const { complaintCode: code, createdAt } = (await r.json()).data;
        assert.ok(Number.isFinite(Date.parse(createdAt)));
        assert.match(code, /^CR-[0-9]{8}$/);
        return code;
      }),
    );
    assert.equal(codes[0], codes[1]);
    assert.equal(new Set(codes).size, 3);
    assert.equal(assets.size, 3);
    const where = { complaintCode: codes[0] };
    const record = await prisma.complaint.findUniqueOrThrow({ where });
    assert.equal(record.municipalityId, null);
    assert.ok(!('legacyContact' in record));
    assert.ok(!('citizenMobile' in record));
    const contact = await prisma.$queryRaw<
      { absent: boolean }[]
    >`SELECT "citizenMobile" IS NULL AS absent FROM "Complaint" WHERE id = ${record.id}`;
    assert.equal(contact[0].absent, true);
    assert.equal(record.latitude, 0);
    assert.equal(record.routingStatus, 'UNMATCHED');
    assert.equal(record.aiStatus, 'FAILED');
    assert.equal(record.aiFailureReason, 'SERVICE_UNAVAILABLE');
    assert.equal(record.potholeCount, null);
    const stalled = createServer((_req, res) => setTimeout(() => res.end(), 500));
    await new Promise<void>((resolve) => stalled.listen(0, '127.0.0.1', resolve));
    try {
      const addr = stalled.address();
      assert.ok(addr && typeof addr !== 'string');
      process.env.ML_SERVICE_URL = 'http://127.0.0.1:' + addr.port + '/predict';
      process.env.ML_TIMEOUT_MS = '100';
      assert.equal((await (await post(png, batch)).json()).data.complaintCode, codes[0]);
      assert.equal((await prisma.complaint.findUniqueOrThrow({ where })).aiFailureReason, 'TIMEOUT');
    } finally {
      stalled.close();
    }
    if (process.env.TEST_LIVE_AI === '1') {
      process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
      process.env.ML_TIMEOUT_MS = '12000';
      assert.equal((await (await post(png, batch)).json()).data.complaintCode, codes[0]);
      const retry = await prisma.complaint.findUniqueOrThrow({ where });
      assert.equal(retry.aiStatus, 'COMPLETED');
      assert.equal(retry.potholeCount, 0);
      assert.equal(retry.potholeDetected, false);
      assert.deepEqual(retry.boundingBoxes, []);
      assert.equal(retry.aiConfidence, null);
      assert.equal((retry.aiAssessment as any).overallSeverity, null);
      assert.equal((retry.aiAssessment as any).requiresManualReview, true);
      assert.equal((retry.aiRepairCost as any).costStatus, 'NO_DETECTIONS');
      assert.equal(retry.status, 'SUBMITTED');
      assert.equal(assets.size, 3);
    }
    assert.ok(assets.has(record.imagePublicId!));
    await prisma.complaint.update({
      where,
      data: {
        status: 'UNDER_REVIEW',
        statusLogs: {
          create: {
            oldStatus: 'SUBMITTED',
            newStatus: 'UNDER_REVIEW',
            changedBy: 'private',
            remarks: 'private',
          },
        },
      },
    });
    const response = await track(codes[0].toLowerCase().replaceAll('-', ''));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const result = await response.json();
    assert.equal(result.data[0].complaintCode, codes[0]);
    assert.deepEqual(Object.keys(result.data[0]).sort(), [
      'aiStatus',
      'assessment',
      'complaintCode',
      'completedAt',
      'createdAt',
      'estimatedCost',
      'evidence',
      'expectedAt',
      'municipality',
      'potholeCount',
      'repairCost',
      'routingStatus',
      'severity',
      'status',
      'statusLogs',
      'updatedAt',
      'verifiedSeverity',
      'ward',
    ]);
    assert.deepEqual(
      result.data[0].statusLogs.map((l: any) => l.newStatus),
      ['SUBMITTED', 'UNDER_REVIEW'],
    );
    assert.ok(!JSON.stringify(result).includes('private'));
    const unknown = await track('RD0000000000');
    assert.equal(unknown.status, 404);
    const legacy = 'RD' + String(Math.floor(Math.random() * 1e10)).padStart(10, '0');
    await prisma.complaint.update({
      where: { complaintCode: codes[1] },
      data: { complaintCode: legacy },
    });
    assert.equal((await track(legacy)).status, 200);
    // Force a failed write after a successful upload.
    const create = prisma.complaint.create;
    try {
      prisma.complaint.create = async () => {
        throw new Error('write failed');
      };
      assert.equal((await post(png, batch + '5')).status, 500);
      assert.equal(assets.size, 3);
    } finally {
      prisma.complaint.create = create;
    }
    storage.save = async (_, id) => {
      assets.add(id);
      throw Error('private');
    };
    assert.equal((await post(png, batch + '4')).status, 502);
    assert.equal(assets.size, 3);
  },
);

test('tracking ID compatibility and leading zeros', () => {
  for (const complaintCode of ['CR-00000042', 'CR-7KMP-4YHT-Q8AV-X2NE', 'RD2026000001']) {
    const pair = TrackComplaintSchema.parse({
      complaintCode: complaintCode.toLowerCase().replaceAll('-', ''),
    });
    assert.equal(pair.complaintCode, complaintCode);
  }
  for (const complaintCode of ['CR-1234567', 'CR-123456789', 'CR-ABCD1234']) {
    assert.equal(TrackComplaintSchema.safeParse({ complaintCode }).success, false);
  }
});

test('legacy severity preserves critical values', () => {
  assert.deepEqual(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL', null].map(displaySeverity), [
    'LOW',
    'MODERATE',
    'SEVERE',
    'CRITICAL',
    null,
  ]);
});

test(
  'live assessment contract and inconsistent totals',
  { skip: process.env.TEST_DEMO_AI !== '1' },
  async () => {
    const bytes = await sharp('../.cache/roads/3.jpg').png().toBuffer();
    const body = new FormData();
    body.append('image', new Blob([new Uint8Array(bytes)], { type: 'image/png' }), 'sample.png');
    const response = await fetch('http://127.0.0.1:8001/predict', { method: 'POST', body });
    const payload = PredictionSchema.parse(await response.json());
    assert.equal(payload.assessment.overallSeverity, 'MODERATE');
    assert.equal(payload.repairCost.minimum, 2000);
    assert.equal(payload.repairCost.maximum, 5000);
    assert.equal(payload.repairCost.isDemonstration, true);
    payload.repairCost.minimum = 1;
    assert.equal(PredictionSchema.safeParse(payload).success, false);
  },
);

test('tracking throttle', async () => {
  let response;
  for (let i = 0; i < 11; i++) response = await track('invalid');
  assert.equal(response?.status, 429);
});


test('five simultaneous citizen reports plus a retry retain unique assignments and predictions',
  { skip: !process.env.TEST_DATABASE_URL || process.env.TEST_LIVE_AI !== '1' }, async () => {
    assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, '127.0.0.1');
    process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
    storage.save = async (file, id) => { file.path = 'https://example.invalid/' + id; };
    storage.remove = async () => {};
    const reports = Array.from({length: 5}, () => randomUUID());
    const samples = await Promise.all(['../.cache/roads/3.jpg', '../frontend/public/hero-bg.jpg'].map(
      path => sharp(path).png().toBuffer()));
    const submit = async (n: number) => {
      const r = await post(samples[n % 2], reports[n], 'image/png', '0', '192.0.2.' + (20 + n));
      assert.ok(r.ok, String(r.status));
      return (await r.json()).data.complaintCode as string;
    };
    const codes = await Promise.all([0, 1, 2, 3, 4, 0].map(submit));
    assert.equal(new Set(codes).size, 5);
    assert.equal(codes[0], codes[5]);
    const rows = await prisma.complaint.findMany({ where: { complaintCode: { in: codes } },
      include: { assignmentHistory: true } });
    assert.equal(rows.length, 5);
    for (const row of rows) {
      assert.equal(row.aiStatus, 'COMPLETED', row.aiFailureReason || '');
      assert.equal(row.potholeCount, codes.indexOf(row.complaintCode) % 2 ? 0 : 2);
      assert.ok(row.assignmentHistory.length <= 1);
    }
  });
