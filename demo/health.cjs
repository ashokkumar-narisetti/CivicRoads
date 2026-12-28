const assert = require('assert/strict');
const { open } = require('./local.cjs');
const site = 'http://127.0.0.1:5191';
async function main() {
  const v = open();
  for (const path of ['/', '/report', '/track', '/admin/login', '/officer/login', '/health'])
    assert((await fetch(site + path)).ok, path);
  const health = await (await fetch('http://127.0.0.1:8091/health')).json();
  assert(health.modelLoaded && health.classes.join() === 'pothole');
  for (const role of ['admin', 'officer'])
    assert.equal((await fetch(site + '/api/' + role + '/dashboard')).status, 401);
  console.log('Browser entry points, protected routes and CPU model checked');
  if (!process.argv.includes('accounts')) return;
  let n = 0;
  for (const [email, password] of Object.entries(v.accounts)) {
    const role = email.startsWith('admin.') ? 'admin' : 'officer';
    const base = site + '/api/' + role + '/auth/';
    const headers = { 'Content-Type': 'application/json', 'X-CivicRoads': 'staff', Origin: site };
    const response = await fetch(base + 'login', {
      headers,
      method: 'POST',
      redirect: 'error',
      body: JSON.stringify({ email, password }),
    });
    assert.equal(response.status, 200);
    const { data } = await response.json();
    assert(data.user.email === email && data.user.role === role.toUpperCase());
    const result = await fetch(base + 'logout', {
      headers: { ...headers, Authorization: 'Bearer ' + data.accessToken },
      method: 'POST',
      redirect: 'error',
    });
    assert.equal(result.status, 200);
    n++;
  }
  console.log(n, 'provisioned accounts authenticated and signed out');
}
main().catch((e) => {
  console.error(e.code || e.name, e.actual && typeof e.actual === 'number' ? e.actual : '');
  process.exitCode = 1;
});
