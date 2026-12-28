const { chromium } = require(
    require.resolve('playwright-core', { paths: [require('path').resolve('.cache/acceptance')] }),
  ),
  assert = require('node:assert/strict'),
  { randomUUID } = require('crypto');
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/adminphase7');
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
    await p.fill('[name=latitude]', '10.5');
    await p.fill('[name=longitude]', '30.5');
    await p.fill('[name=description]', run + n);
    await p.fill('[name=address]', '=TEST LANE');
    await p.check('[type=checkbox]');
    await p.click('[type=submit]');
    await p.getByText('Report submitted', { exact: true }).waitFor();
    const code = await p.getByText(/^CR-[0-9]{8}$/).innerText();
    const row = await db.complaint.findUniqueOrThrow({ where: { complaintCode: code } });
    assert.equal(row.assignedOfficerId, null);
    assert.equal(row.routingStatus, 'UNMATCHED');
    assert.equal(row.aiStatus, 'COMPLETED');
    console.log('routed', code, 'detections', row.potholeCount);
    return row;
  }
  async function login(user) {
    await p.goto(site + '/officer/login');
    await p.fill('[name=email]', user.email);
    await p.fill('[name=password]', secret);
    await p.click('[type=submit]');
    await p.waitForURL('**/officer/dashboard');
  }
  async function act(name, extra = {}) {
    const form = p
      .locator('details')
      .filter({ has: p.locator('summary').filter({ hasText: name }) })
      .first();
    await form.locator('summary').click();
    if (name !== 'Upload evidence') await form.locator('[name=remarks]').fill('Private workflow remarks');
    for (const [key, value] of Object.entries(extra)) {
      const input = form.locator('[name=' + key + ']');
      if (key === 'image') await input.setInputFiles(value);
      else if (value === true) await input.check();
      else if (await input.evaluate((e) => e.tagName === 'SELECT')) await input.selectOption(value);
      else await input.fill(value);
    }
    const response = p.waitForResponse(
      (r) => r.url().includes('/api/officer/') && ['PATCH', 'POST'].includes(r.request().method()),
    );
    await form.locator('button').filter({ hasText: name }).click();
    const result = await response;
    if (!result.ok()) throw Error(name + ' ' + result.status() + ' ' + (await result.json()).message);
    await p.waitForTimeout(400);
    console.log(name, 'passed');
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
      wardId: ward.id,
      password: secret,
    });
    const saved = await save('Save officer', 'officers');
    await p.getByText(n, { exact: true }).first().waitFor();
    if (n === 'First') a = { ...saved, email };
    else b = { ...saved, email };
  }
  await button('Engineers');
  await button('Add engineer');
  await fill({
    name: 'Test engineer',
    employeeId: run + 'eng',
    phone,
    designation: 'Engineer',
    municipalityId: city.id,
    reason,
  });
  engineer = await save('Save engineer', 'engineers');
  await button('Contractors');
  await button('Add contractor');
  await fill({
    vendorId: run,
    name,
    contactPerson: 'Contact Person',
    phone,
    email: run + 'company@example.invalid',
    address: 'Local street',
    reason,
    municipalityId: city.id,
  });
  await save('Save contractor', 'contractors');
  await p.getByText(name, { exact: true }).first().waitFor();
  console.log('1 directories passed');
  const first = await report(1);
  async function assign(officer) {
    await goto('admin/' + (officer === a ? 'reassignment' : 'complaints'));
    await p.getByText(first.complaintCode, { exact: false }).first().click();
    await p.getByAltText('Original road report').waitFor();
    await p.getByLabel('Municipality', { exact: true }).selectOption(city.id);
    await p.locator('select').filter({ hasText: 'No ward' }).selectOption(ward.id);
    await fill({ officerId: officer.id, reason: 'Reviewed for local coverage' });
    await save('Preview assignment', 'complaints');
  }
  await assign(a);
  await goto('track');
  await fill({ complaintCode: first.complaintCode });
  await p.click('[type=submit]');
  await p.getByText(/A municipal officer has been assigned/).waitFor();
  await logoutFromAdmin();
  async function logoutFromAdmin() {
    await goto('admin/dashboard');
    await logout();
  }
  await login(a);
  await goto('officer/notifications');
  await p.getByText(first.complaintCode, { exact: false }).first().waitFor();
  await goto('officer/complaints/' + first.id);
  await p.getByAltText('Original road report').waitFor();
  console.log('2 manual assignment passed');
  await logout();
  await root();
  await assign(b);
  assert.equal(
    await db.complaintAssignmentHistory.count({
      where: { complaintId: first.id, method: 'MANUAL_ADMIN_ASSIGNMENT' },
    }),
    2,
  );
  await logout();
  await login(a);
  await goto('officer/complaints/' + first.id);
  await p.getByText(/Complaint unavailable/).waitFor();
  await logout();
  await login(b);
  await goto('officer/notifications');
  await p.getByText(first.complaintCode, { exact: false }).first().waitFor();
  console.log('3 transfer passed');
  await logout();
  await root();
  await goto('admin/settings');
  const previous = await db.systemSetting.findFirst({ orderBy: { version: 'desc' } });
  const moderateFrom = previous?.config.moderateFrom === 4 ? '3' : '4';
  await fill({ moderateFrom, reason: 'Coverage threshold acceptance' });
  const setting = await save('Save configuration', 'settings');
  const second = await report(2);
  assert.equal(second.aiAssessment.configVersion, 'admin-' + setting.version);
  assert.equal(second.aiAssessment.thresholds.moderateFrom, +moderateFrom);
  assert.deepEqual(
    (await db.complaint.findUnique({ where: { id: first.id } })).aiAssessment,
    first.aiAssessment,
  );
  await goto('admin/audit-logs');
  await p.getByText('SETTINGS_UPDATED', { exact: false }).first().waitFor();
  console.log('4 future-only settings passed');
  await logout();
  await login(b);
  await goto('officer/complaints/' + first.id);
  await act('Begin review');
  await act('Verify assessment', { status: 'CONFIRMED' });
  await act('Record inspection', {
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }),
    areaSqM: '2',
    rate: '150',
    rateSource: 'Test rate',
    charges: '20',
  });
  await p.getByText(/Measurement estimate ₹ 320/).waitFor();
  await act('Create work order', {
    assignee: 'engineerId/' + engineer.id,
    expected: '2032-05-01',
    instructions: 'Repair and inspect surface',
    publishDeadline: true,
  });
  await act('Start work');
  await act('Record progress');
  await act('Upload evidence', { image: '.cache/roads/2.jpg' });
  await act('Complete repair', {
    repairDescription: 'Surface restored after paving',
    actualCost: '340',
    publicEvidence: true,
  });
  await p.getByText('Actual expenditure ₹ 340').waitFor();
  await goto('track');
  await fill({ complaintCode: first.complaintCode });
  await p.click('[type=submit]');
  await p.getByText(/Repair completed on/).waitFor();
  await p.getByAltText('Approved repair evidence').waitFor();
  await goto('officer/dashboard');
  await logout();
  await root();
  await p.getByLabel('Q', { exact: true }).fill(first.complaintCode);
  await p
    .locator('section')
    .filter({ has: p.getByText('Completed', { exact: true }) })
    .getByText('1', { exact: true })
    .waitFor();
  console.log('5 full completion passed');
  await goto('admin/ai-monitoring');
  await p.getByText(/Inference service ready/).waitFor();
  await goto('admin/analytics');
  await p.getByText(/Repeated locations/).waitFor();
  await goto('admin/profile');
  await p.getByText(/Account created/).waitFor();
  await goto('admin/work-orders');
  await p.getByText(first.complaintCode, { exact: false }).first().click();
  await p.getByAltText('Before repair').waitFor();
  await p.getByAltText('Repair evidence').first().waitFor();
  await fill({ text: 'Administrator review complete' });
  await save('Add note', 'complaints');
  await p
    .getByText(/Administrator review complete/)
    .first()
    .waitFor();
  console.log('AI, analytics, profile, evidence and internal note checks passed');
  await goto('admin/reports');
  await p.getByLabel('Report', { exact: true }).selectOption('Monthly');
  await p.getByLabel('Q', { exact: true }).fill(first.complaintCode);
  for (const [title, ext] of [
    ['Download PDF', 'pdf'],
    ['Download Excel', 'xlsx'],
    ['Download CSV', 'csv'],
  ]) {
    const d = p.waitForEvent('download');
    await button(title);
    await (await d).saveAs('.cache/phase7.' + ext);
  }
  await goto('admin/notifications');
  await fill({
    audience: 'OFFICER',
    targetId: b.id,
    priority: 'URGENT',
    title: 'Road alert',
    message: 'Maintenance notice ' + run,
  });
  await button('Preview recipients');
  await p.getByText('Notification sent').waitFor();
  await logout();
  await login(b);
  await goto('officer/notifications');
  await p
    .getByText('Maintenance notice ' + run, { exact: false })
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log('6 exports and broadcast passed');
})()
  .catch(async (e) => {
    console.log(
      e.name,
      e.message.split('\n')[0].slice(0, 130),
      e.stack
        .split('\n')
        .filter((s) => s.includes('admin.browser.cjs'))
        .slice(-2),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    server.close();
    web.close();
    await db.$disconnect();
  });
