const { chromium } = require('../.cache/acceptance/node_modules/playwright-core'),
  assert = require('assert/strict'),
  { open, dir } = require('./local.cjs');
const v = open(),
  site = process.env.DEMO_SITE || 'http://127.0.0.1:5191';
assert.equal(site, 'http://127.0.0.1:5191');
let browser;
async function login(role, email) {
  const page = await browser.newPage();
  page.setDefaultTimeout(8500);
  await page.route('**/*', (route) =>
    route.request().url().startsWith(site) ? route.continue() : route.abort(),
  );
  await page.goto(site + '/' + role + '/login');
  await page.fill('[name=email]', email);
  await page.fill('[name=password]', v.accounts[email]);
  let t,
    requests = [];
  page.on('request', (r) => {
    if (r.url().includes('/api/')) requests.push([r.url().split('/api/')[1].split('?')[0], Date.now() - t]);
  });
  page.on('response', (r) => {
    if (r.url().includes('/api/')) requests.push([r.status(), Date.now() - t]);
  });
  await page.evaluate(() => {
    const btn = document.querySelector('[type=submit]');
    btn.addEventListener('click', () => {
      window.t = performance.now();
      requestAnimationFrame(() => (window.feedback = performance.now() - window.t));
    });
  });
  t = Date.now();
  await page.click('[type=submit]');
  await page.waitForURL('**/' + role + '/dashboard');
  const navigation = Date.now() - t;
  await page
    .getByText(role === 'admin' ? /Submissions \// : /No assigned complaints|Total assigned/)
    .first()
    .waitFor();
  console.log(
    JSON.stringify({
      role,
      navigation,
      usable: Date.now() - t,
      feedback: await page.evaluate(() => window.feedback),
      requests,
    }),
  );
  return page;
}
async function main() {
  browser = await chromium.launch({ channel: 'msedge', headless: true });
  if (process.argv.includes('benchmark')) {
    for (let i = 0; i < 8; i++) {
      for (const [role, email] of [
        ['admin', 'admin.civic@example.com'],
        ['officer', 'divya@civicroads.com'],
      ]) {
        const p = await login(role, email);
        await p.getByText('Sign out', { exact: true }).click();
        await p.waitForURL('**/' + role + '/login');
        await p.close();
      }
    }
    return;
  }
  const admin = await login('admin', 'admin.civic@example.com');
  const one = await login('officer', 'divya@civicroads.com');
  if (process.argv.includes('sample') || process.argv.includes('flows') || process.argv.includes('portals'))
    await require('./flows.cjs')({ browser, login, admin, one, site, dir });
}
main()
  .catch((e) => {
    console.log(
      e.name,
      e.stack
        .split('\n')
        .filter((x) => x.includes('.cjs:'))
        .slice(0, 3),
    );
    process.exitCode = 1;
  })
  .finally(() => browser?.close());
