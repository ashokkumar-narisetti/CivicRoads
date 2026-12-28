const { chromium } = require(
    require.resolve('playwright-core', { paths: [require('path').resolve('.cache/acceptance')] }),
  ),
  assert = require('node:assert/strict'),
  { randomUUID } = require('crypto');
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.pathname, '/gisweb');
assert.equal(url.port, '55482');
let geocoder;
process.env.JWT_SECRET = randomUUID();
process.env.ML_SERVICE_URL = 'http://127.0.0.1:8000/predict';
process.env.FRONTEND_URL = 'http://localhost:4174';
const { app } = require('../../backend/dist/index');
const { prisma: db } = require('../../backend/dist/services/complaint.service');
const { encode } = require('../../backend/dist/services/auth.service');
const server = app.listen(3000);
let browser, p;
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

  browser = await chromium.launch({ channel: 'msedge', headless: true });
  p = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.name));

  p.on('dialog', (d) => d.accept());
  const fs = require('fs');
  const click = (name) => p.getByRole('button', { name, exact: true }).click();
  const label = (name) => p.getByLabel(name, { exact: true });
  const wait = (text) => p.getByText(text, { exact: true }).first().waitFor();
  const tiles = new Set();
  p.on('response', (r) => {
    if (r.url().includes('tile.openstreetmap.org') && r.ok()) tiles.add(r.url());
  });
  const create = (name) =>
    db.municipality.create({ data: { name, state: 'Synthetic', district: 'Local', code: randomUUID() } });
  const first = await create('Test area A'),
    second = await create('Test area B');
  await p.goto(site + '/admin/boundaries');
  await p.waitForURL('**/admin/login');
  await p.fill('[name=email]', admin.email);
  await p.fill('[name=password]', secret);
  await p.click('[type=submit]');
  await wait('Total Complaints');
  assert.equal(
    await p.evaluate(() =>
      performance.getEntriesByType('resource').some((e) => e.name.includes('Boundaries-')),
    ),
    false,
  );
  const start = Date.now();
  await p.getByRole('link', { name: 'Boundary management', exact: true }).first().click();
  const map = p.locator('.leaflet-container');
  await map.waitFor();
  console.log('navigation ms', Date.now() - start);
  await label('Municipality').selectOption(first.id);
  await click('Full screen');
  await click('Exit full screen');
  const center = -115 + (await db.boundaryVersion.count());
  await p.context().grantPermissions(['geolocation']);
  await p.context().setGeolocation({ latitude: 0, longitude: center });
  await click('Locate me');
  geocoder = require('node:http')
    .createServer((_, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify([{ lat: '0', lon: String(center) }]));
    })
    .listen(0, '127.0.0.1');
  await require('events').once(geocoder, 'listening');
  Object.assign(process.env, {
    NODE_ENV: 'test',
    GEOCODER_AGENT: 'CivicRoads Edge fixture',
    GEOCODER_URL: 'http://127.0.0.1:' + geocoder.address().port,
  });
  await label('Place or coordinates').fill('Isolated point');
  await Promise.all([p.waitForResponse((r) => r.url().includes('/api/admin/postal/search')), click('Find')]);
  await label('Place or coordinates').fill('0, ' + center);
  await click('Find');
  await p.waitForTimeout(500);
  const box = await map.boundingBox(),
    x = box.width / 2,
    y = box.height / 2;
  const add = (dx, dy) => map.click({ position: { x: x + dx, y: y + dy } });
  await add(-95, -70);
  await add(95, 70);
  await add(95, -70);
  await add(-95, 70);
  await click('Validate and preview');
  await p.getByText(/Invalid topology/).waitFor();
  await click('Cancel editing');
  await add(-95, -70);
  await add(95, -70);
  await add(95, 70);
  await add(-95, 70);
  const v = p.locator('.vertex').first(),
    before = await v.boundingBox();
  await p.mouse.move(before.x + 8, before.y + 8);
  await p.mouse.down();
  await p.mouse.move(before.x - 14, before.y - 12, { steps: 6 });
  await p.mouse.up();
  assert.ok(Math.abs((await v.boundingBox()).x - before.x) > 10);
  await p.locator('.midpoint').first().click();
  assert.equal(await p.locator('.vertex').count(), 5);
  await click('Undo');
  await click('Redo');
  await click('Remove vertex');
  await p.locator('.vertex').nth(1).click();
  await click('Finish removal');
  await click('Validate and preview');
  await wait('No active conflicts detected');
  await label('Source description').fill('Isolated test');
  await label('Modification reason').fill('Draw test');
  await p.screenshot({ path: 'performance/phase8a-editor.png' });
  await click('Save as draft');
  for (const action of ['SUBMIT', 'VERIFY', 'ACTIVATE']) {
    await label('Review remarks').fill('Reviewed test coverage');
    await click(action);
  }
  await wait('v1 / ACTIVE / ADMIN_DEFINED');
  await label('Select v1').check();
  const downloading = p.waitForEvent('download');
  await click('Export selected (1)');
  const file = JSON.parse(fs.readFileSync(await (await downloading).path(), 'utf8'));
  assert.equal(file.features.length, 1);
  await click('Simulator');
  await label('Latitude').fill('0');
  await label('Longitude').fill(String(center));
  await click('Run simulation');
  await wait('Matched / No assignment');
  await click('History');
  await p.getByRole('button', { name: 'v1 / ACTIVE / ADMIN_DEFINED' }).click();
  await click('Edit or restore as new draft');
  await click('Add hole');
  await add(-25, -25);
  await add(25, -25);
  await add(25, 25);
  await add(-25, 25);
  await click('Validate and preview');
  await wait('No active conflicts detected');
  await label('Modification reason').fill('Test hole');
  await click('Save as draft');
  await wait('v2 / DRAFT / ADMIN_DEFINED');
  await click('Compare with checked version');
  await wait('Reload impact');
  await click('Reload impact');
  await wait('Impact refreshed');
  await click('Simulator');
  await click('Run simulation');
  await wait('Matched / No assignment');
  await click('History');
  await label('Select v1').uncheck();
  await label('Select v2').check();
  await click('Simulator');
  await p.getByLabel(/Use selected versions/).check();
  await add(0, 0);
  await click('Run simulation');
  await wait('UNMATCHED / No assignment');
  await p.setViewportSize({ width: 820, height: 1024 });
  await p.waitForTimeout(300);
  assert.ok(
    await p.evaluate(
      () => document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth + 1,
    ),
  );
  await p.screenshot({ path: 'performance/phase8a-tablet.png' });
  await label('Municipality').selectOption(second.id);
  await click('Import');
  await p.locator('input[type=file]').setInputFiles({
    name: 'test.geojson',
    mimeType: 'application/geo+json',
    buffer: Buffer.from(JSON.stringify(file)),
  });
  await click('Validate features');
  await p.getByText(/Duplicate of Test area A/).waitFor();
  await label('Source description').fill('Local import');
  await label('Modification reason').fill('Test conflict');
  await click('Save as draft');
  await wait('v1 / DRAFT / ADMIN_DEFINED');
  assert.ok(await p.getByRole('button', { name: 'SUBMIT', exact: true }).isDisabled());
  await p.screenshot({ path: 'performance/phase8a-conflict.png' });
  await p.route('https://tile.openstreetmap.org/**', (r) => r.abort());
  await label('Place or coordinates').fill('1, 1');
  await click('Find');
  await p.getByText(/Some tiles unavailable/).waitFor();
  assert.deepEqual(errors, []);
  console.log('Edge passed, real OSM responses', tiles.size);
})()
  .catch(async (e) => {
    console.log(
      'FAILED',
      e.message.slice(0, 350),
      e.stack
        .split('\n')
        .filter((s) => s.includes('boundaries.browser'))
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
      await p.screenshot({ path: '.cache/gis8/failure.png' });
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    if (browser) await browser.close();
    server.close();
    web.close();
    geocoder?.close();
    await db.$disconnect();
  });
