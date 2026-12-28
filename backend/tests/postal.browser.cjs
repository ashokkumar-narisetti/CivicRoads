const { chromium } = require(
    require.resolve('playwright-core', { paths: [require('path').resolve('.cache/acceptance')] }),
  ),
  assert = require('node:assert/strict'),
  { randomUUID } = require('crypto');
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/postalwebb[0-9]*$/);
assert.equal(url.port, '55482');
Object.assign(process.env, {
  NODE_ENV: 'test',
  CIVIC_ENV: 'academic',
  GEOCODER_AGENT: 'CivicRoads Edge fixture',
  GEOCODER_TIMEOUT_MS: '1000',
});
let calls = 0;
const fixture = require('http')
  .createServer((req, res) => {
    calls++;
    const lat = Number(new URL(req.url, 'http://localhost').searchParams.get('lat'));
    res.setHeader('Content-Type', 'application/json');
    if (lat === 13 && calls === 3) {
      res.writeHead(503);
      res.end();
      return;
    }
    res.end(
      JSON.stringify({
        address: { country_code: 'in', postcode: lat === 12 ? '909090' : '501401', village: 'Test Village' },
      }),
    );
  })
  .listen(0, '127.0.0.1');

process.env.JWT_SECRET = randomUUID();
process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
process.env.FRONTEND_URL = 'http://localhost:4174';
const { app } = require('../../backend/dist/index');
const { prisma: db } = require('../../backend/dist/services/complaint.service');
const { storage } = require('../../backend/dist/middlewares/upload.middleware');
const { encode } = require('../../backend/dist/services/auth.service');
const images = new Map();
storage.save = async (file, id) => {
  images.set(id, file.buffer);
  file.path = 'https://images.example.invalid/' + id;
};
storage.remove = async (id) => images.delete(id);
const server = app.listen(3000);
let browser, city, p;
const site = 'http://localhost:4174';
const express = require('express');
const web = express()
  .use(express.static('.cache/web6'))
  .get('*', (_, res) => res.sendFile(require('path').resolve('.cache/web6/index.html')))
  .listen(4174);
(async () => {
  await require('events').once(fixture, 'listening');
  process.env.GEOCODER_URL = 'http://127.0.0.1:' + fixture.address().port;
  const run = randomUUID(),
    secret = randomUUID(),
    passwordHash = await encode(secret);
  const admin = await db.admin.create({
    data: { email: run + '@example.invalid', name: 'Test Administrator', passwordHash },
  });
  let a, b, engineer;
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(14000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.name));
  p.on('dialog', (d) => {
    console.log('dialog', d.message().slice(0, 60));
    d.accept();
  });
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await p.route('https://images.example.invalid/**', (r) =>
    r.fulfill({ contentType: 'image/jpeg', body: images.get(new URL(r.request().url()).pathname.slice(1)) }),
  );
  async function report(n) {
    await p.goto(site + '/report');
    await p.fill('[name=citizenName]', 'Private Citizen');
    await p.setInputFiles('input[type=file]', '.cache/roads/3.jpg');
    await p.getByAltText('Selected pothole photo').waitFor();
    await p.context().grantPermissions(['geolocation']);
    await p.context().setGeolocation({ latitude: n, longitude: 30.5, accuracy: 6 });
    await button('Get Current Location');
    await p.getByRole('button', { name: 'Retry GPS' }).waitFor();
    await p.fill('[name=description]', run + n);
    await p.fill('[name=address]', '=TEST LANE');
    const preview = p.waitForResponse(
      (r) => r.url().endsWith('/citizen/area') && r.request().method() === 'POST',
    );
    await p.check('[type=checkbox]');
    await preview;
    const started = Date.now();
    await p.click('[type=submit]');
    await p.getByText('Report submitted', { exact: true }).waitFor();
    const code = await p.getByText(/^CR-[0-9]{8}$/).innerText();
    const row = await db.complaint.findUniqueOrThrow({ where: { complaintCode: code } });
    console.log('receipt ms', Date.now() - started);
    assert.equal(row.aiStatus, 'COMPLETED');
    return row;
  }
  async function login(user) {
    await p.goto(site + '/officer/login');
    await p.fill('[name=email]', user.email);
    await p.fill('[name=password]', secret);
    await p.click('[type=submit]');
    await p.waitForURL('**/officer/dashboard');
  }
  const goto = (path) => p.goto(site + '/' + path);
  const button = (name) => p.getByRole('button', { name, exact: true }).click();
  async function fill(values) {
    for (const [k, v] of Object.entries(values)) {
      const x = p.locator('[name="' + k + '"]');
      if (await x.evaluate((n) => n.tagName === 'SELECT')) await x.selectOption(v);
      else await x.fill(v);
    }
  }
  async function save(name, part) {
    const response = p.waitForResponse(
      (r) => r.url().includes('/api/admin/' + part) && ['PATCH', 'POST'].includes(r.request().method()),
    );
    await button(name);
    const res = await response;
    const json = await res.json();
    assert.ok(res.ok(), part + ' ' + res.status() + ' ' + json.message);
    await p.waitForTimeout(400);
    return json.data;
  }
  async function root() {
    await goto('admin/login');
    await fill({ email: admin.email, password: secret });
    await p.click('[type=submit]');
    await p.waitForURL('**/admin/dashboard');
    await p.getByText('Total Complaints', { exact: true }).waitFor();
  }
  async function logout() {
    await button('Sign out');
    await p.waitForURL('**/login');
  }
  await root();
  const name = 'Local ' + run.slice(0, 6),
    phone = '+919000000000',
    reason = 'Acceptance only';
  await goto('admin/municipalities');
  await button('Add municipality');
  await fill({
    name,
    code: run,
    state: 'Synthetic',
    district: 'Test',
    administrativeType: 'Test town',
    reason,
  });
  city = await save('Save municipality', 'municipalities');
  await p.getByText('Configuration pending').first().waitFor();
  await button('Wards');
  await button('Add ward');
  await fill({ municipalityId: city.id, wardNumber: '1', wardName: 'Test ward', reason });
  const ward = await save('Save ward', 'wards');
  await goto('admin/officers');
  for (const n of ['First', 'Second']) {
    await button('Add officer');
    const email = run + n + '@example.invalid';
    await fill({
      name: n,
      employeeId: run + n,
      email,
      phone,
      designation: 'Inspector',
      municipalityId: city.id,

      password: secret,
    });
    const saved = await save('Save officer', 'officers');
    await p.getByText(n, { exact: true }).first().waitFor();
    if (n === 'First') a = { ...saved, email };
    else b = { ...saved, email };
  }

  const { startWorker } = require('../dist/services/routing-worker');
  const worker = startWorker();
  let bearer;
  p.on('request', (r) => {
    if (r.url().includes('/api/admin/') && r.headers().authorization) bearer = r.headers().authorization;
  });
  const second = await db.municipality.create({
    data: { name: 'Transfer target', state: 'Test', district: 'Test', code: randomUUID() },
  });
  const start = Date.now();
  await p.getByRole('link', { name: 'Postal codes', exact: true }).first().click();
  await p.getByText('No matching postal codes').waitFor();
  console.log('postal page ms', Date.now() - start);
  const mapping = async (id) => {
    await button('Register PIN');
    await fill({
      postalCode: '501401',
      displayName: 'Academic test',
      state: 'Test',
      district: 'Test',
      municipalityId: id,
      reason,
    });
    await button('Confirm mapping');
  };
  await mapping(city.id);
  await p.getByText(/2 eligible officers/).waitFor();
  await p.screenshot({ path: 'performance/phase8b-mapping.png' });
  await button('Settings');
  await fill({ reason });
  await button('Switch to PIN_CODE_BASED');
  await p
    .getByText(/PIN_CODE_BASED/)
    .first()
    .waitFor();
  await p.getByText('Routing configuration updated').waitFor();
  console.log('1 registration passed');
  const first = await report(11);
  assert.equal(first.routingMethod, 'PIN_CODE_BASED');
  assert.equal(calls, 1);
  assert.equal(first.assignedOfficerId, [a.id, b.id].sort()[0]);
  assert.equal(await db.complaintAssignmentHistory.count({ where: { complaintId: first.id } }), 1);
  await goto('track');
  await fill({ complaintCode: first.complaintCode });
  await p.click('[type=submit]');
  await p.getByText(/A municipal officer has been assigned/).waitFor();
  await p.getByText(name, { exact: true }).first().waitFor();
  await goto('admin/dashboard');
  await p.getByText('Total Complaints', { exact: true }).waitFor();
  await goto('admin/complaints');
  await p.getByText(first.complaintCode, { exact: false }).first().waitFor();
  await logout();
  await login(first.assignedOfficerId === a.id ? a : b);
  await p.getByText('Total assigned', { exact: true }).first().waitFor();
  await goto('officer/complaints/' + first.id);
  await p.getByText(first.complaintCode, { exact: false }).first().waitFor();
  await logout();
  await root();
  console.log('2 citizen and staff passed');
  await p.waitForTimeout(1250);
  const unknown = await report(12);
  assert.equal(unknown.routingStatus, 'UNMATCHED');
  await goto('admin/postal?tab=Review');
  await p
    .getByText(/UNREGISTERED/)
    .filter({ hasText: unknown.complaintCode })
    .first()
    .waitFor();
  await p.screenshot({ path: 'performance/phase8b-review.png' });
  console.log('3 unregistered passed');
  await p.waitForTimeout(1250);
  const failed = await report(13);
  for (let i = 0; i < 20; i++) {
    if (await db.routingAttempt.count({ where: { complaintId: failed.id, outcome: 'ASSIGNED' } })) break;
    await p.waitForTimeout(600);
  }
  const attempts = await db.routingAttempt.findMany({
    where: { complaintId: failed.id },
    orderBy: { createdAt: 'asc' },
  });
  assert.deepEqual(
    attempts.map((r) => r.outcome),
    ['UNAVAILABLE', 'ASSIGNED'],
  );
  assert.notEqual(attempts[1].officerId, first.assignedOfficerId);
  console.log('4 retry and least workload passed');
  await goto('admin/postal');
  await mapping(second.id);
  await p.getByText(/PIN already registered/).waitFor();
  await button('Cancel');
  console.log('5 duplicate passed');
  await button('TRANSFER');
  await fill({ municipalityId: second.id, reason });
  await button('Confirm mapping');
  await p.getByText('501401 / Transfer target').waitFor();
  assert.deepEqual(await db.complaint.findUnique({ where: { id: first.id } }), first);
  console.log('6 transfer passed');
  await goto('admin/boundaries?postal=1');
  await p.getByPlaceholder('Six-digit PIN').fill('501401');
  await button('Simulate PIN routing');
  await p.getByText('NO_OFFICER_AVAILABLE').waitFor();
  await p.screenshot({ path: 'performance/phase8b-simulator.png' });
  console.log('postal simulation passed');
  await goto('admin/postal?tab=Settings');
  await p.getByText('Jurisdiction routing settings').waitFor();
  await p.screenshot({ path: 'performance/phase8b-settings.png' });
  assert.deepEqual(errors, []);
  const { spatial, save: makeVersion, change, impact } = require('../dist/services/coverage.service');
  const base = {
    municipalityId: city.id,
    description: 'Isolated test',
    reason,
    category: 'ADMIN_DEFINED',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [30, 14],
          [31, 14],
          [31, 15],
          [30, 15],
          [30, 14],
        ],
      ],
    },
  };
  await spatial(async (tx) => {
    const draft = await makeVersion(tx, admin.id, base);
    await change(tx, draft.id, admin.id, { action: 'SUBMIT', remarks: reason });
    const verified = await change(tx, draft.id, admin.id, { action: 'VERIFY', remarks: reason });
    await change(tx, draft.id, admin.id, {
      action: 'ACTIVATE',
      remarks: reason,
      confirmed: true,
      confirmation: (await impact(tx, verified)).confirmation,
    });
  }, true);
  await fill({ reason });
  await button('Switch to BOUNDARY_BASED');
  await p.getByText('Routing configuration updated').waitFor();
  const previous = calls;
  const bounded = await report(14.5);
  assert.equal(bounded.routingMethod, 'POINT_IN_POLYGON');
  assert.equal(bounded.municipalityId, city.id);
  assert.equal(calls, previous);
  console.log('7 boundary mode passed');
  process.env.NODE_ENV = 'production';
  await goto('admin/postal?tab=Settings');
  const blocked = p.getByRole('button', { name: 'Switch to PIN_CODE_BASED' });
  await blocked.waitFor();
  assert.ok(await blocked.isDisabled());
  assert.ok(bearer);
  const status = await p.evaluate(
    async (key) =>
      (
        await fetch('http://localhost:3000/api/admin/postal/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: key, 'X-CivicRoads': 'staff' },
          body: JSON.stringify({
            mode: 'PIN_CODE_BASED',
            reason: 'Production test',
            version: 3,
            confirmed: true,
          }),
        })
      ).status,
    bearer,
  );
  assert.equal(status, 403);
  assert.equal((await db.routingConfig.findFirst({ orderBy: { version: 'desc' } })).mode, 'BOUNDARY_BASED');
  console.log('8 production lock passed');
  console.log('Edge postal passed, calls', calls);
  clearInterval(worker);
})()
  .catch(async (e) => {
    console.log(
      'FAILED',
      e.message.slice(0, 350),
      e.stack
        .split('\n')
        .filter((s) => s.includes('postal.browser'))
        .slice(-2),
    );
    if (p) {
      console.log(
        (
          await p
            .locator('main')
            .innerText({ timeout: 1000 })
            .catch(() => '')
        ).slice(0, 450),
      );
      await p.screenshot({ path: '.cache/gis8/postal-failure.png' });
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    server.close();
    web.close();
    fixture.close();
    await db.$disconnect();
  });
