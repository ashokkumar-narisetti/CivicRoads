// Only the isolated, provisioned additional test officer in 500090.
const { chromium } = require('../.cache/acceptance/node_modules/playwright-core'),
  assert = require('assert/strict');
const { open, save, random } = require('./local.cjs'),
  v = open();
const site = 'http://127.0.0.1:5191',
  email = 'riya@civicroads.com';
async function main() {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const p = await b.newPage(),
      admin = await b.newPage();
    for (const t of [p, admin]) {
      t.setDefaultTimeout(8000);
      await t.route('**/*', (r) => (r.request().url().startsWith(site) ? r.continue() : r.abort()));
    }
    async function sign(t, role, address, password, expected = 200) {
      await t.goto(site + '/' + role + '/login');
      await t.fill('[name=email]', address);
      await t.getByText('Show password', { exact: true }).click();
      assert.equal(await t.locator('[name=password]').getAttribute('type'), 'text');
      await t.getByText('Hide password', { exact: true }).click();
      await t.fill('[name=password]', password);
      const r = t.waitForResponse((r) => r.url().endsWith('/auth/login'));
      await t.click('[type=submit]');
      assert.equal((await r).status(), expected);
      if (expected === 200) await t.waitForURL('**/' + role + '/dashboard');
    }
    await p.goto(site + '/officer/complaints');
    await p.waitForURL('**/officer/login');
    await sign(p, 'officer', email, random(), 401);
    const old = v.accounts[email];
    await sign(p, 'officer', email, old);
    await p.goto(site + '/officer/profile');
    await p.getByText(/Registered PINs: 500090/).waitFor();
    v.pending = { email, password: random() };
    save(v);
    await p.fill('[name=currentPassword]', old);
    for (const k of ['newPassword', 'confirmPassword']) await p.fill('[name=' + k + ']', v.pending.password);
    await p.getByText('Update password', { exact: true }).click();
    await p.waitForURL('**/officer/login');
    v.accounts[email] = v.pending.password;
    delete v.pending;
    save(v);
    await sign(p, 'officer', email, old, 401);
    await sign(p, 'officer', email, v.accounts[email]);
    console.log('protected route, visibility, invalid login, PIN and password rotation verified');
    const a = 'admin.civic@example.com';
    await sign(admin, 'admin', a, v.accounts[a]);
    admin.on('dialog', (d) => d.accept());
    await admin.goto(site + '/admin/municipalities');
    await admin.locator('input[placeholder*="village"]').fill('Kandlakoya');
    await admin
      .getByText(/Kandlakoya \(Medchal\)/)
      .first()
      .waitFor();
    await admin.goto(site + '/admin/officers');
    await admin.locator('input[placeholder="Search officers"]').fill('CR-500090-02');
    await admin.getByText('View / edit', { exact: true }).click();
    async function status(value) {
      await admin.selectOption('select[name=status]', value);
      const res = admin.waitForResponse(
        (r) => r.url().endsWith('/status') && r.request().method() === 'PATCH',
      );
      await admin.getByText('Change status', { exact: true }).click();
      assert((await res).ok());
      await admin.waitForTimeout(450);
    }
    await status('SUSPENDED');
    try {
      await p.reload();
      await p.waitForURL('**/officer/login');
      await sign(p, 'officer', email, v.accounts[email], 401);
      console.log('suspended officer denied, session revoked');
    } finally {
      await status('ACTIVE');
    }
    await sign(p, 'officer', email, v.accounts[email]);
    console.log('reactivated');
  } finally {
    await b.close();
  }
}
main().catch((e) => {
  console.error(
    e.name,
    e.stack.split('\n').filter((x) => x.includes('account-check.cjs:')),
  );
  process.exitCode = 1;
});
