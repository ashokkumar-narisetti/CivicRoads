// Explicit, isolated provisioning only. Never load the local demonstration vault.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { hostedAcademic, demoDatabaseName } = require('../backend/src/academic');
assert(hostedAcademic(), 'Missing academic guard');
assert(/^https:\/\//.test(process.env.FRONTEND_URL || '') && new URL(process.env.FRONTEND_URL).origin === process.env.FRONTEND_URL, 'Verified HTTPS origin required');
const ref = process.env.DEMO_PROJECT_REF;
const dir = path.join(process.env.LOCALAPPDATA, 'CivicRoads', 'Cloud', ref, 'Private');
const random = () => randomBytes(32).toString('base64url');
function secure(action, input = '') {
  const result = cp.spawnSync('powershell.exe', ['-NoProfile', '-File', path.join(__dirname, 'secure.ps1'), action, ref],
    { input, encoding:'utf8', windowsHide:true });
  assert(result.status === 0, 'Cloud vault unavailable');
  return result.stdout;
}
function save(v) { secure('save', JSON.stringify(v)); }
function open(setup) {
  if (!fs.existsSync(path.join(dir, 'demo.dpapi'))) {
    assert(setup, 'Missing cloud vault');
    save({pdf:random(), accounts:{}});
  }
  return JSON.parse(secure('load'));
}
async function database() {
  const { Client } = require('../.cache/acceptance/node_modules/pg');
  const url = new URL(process.env.DIRECT_URL);
  url.search = '';
  const client = new Client({ connectionString:url.href, ssl:{ rejectUnauthorized:true,
    ca:fs.readFileSync(process.env.SUPABASE_CA_PATH, 'utf8') } });
  await client.connect();
  try {
    const check = await client.query("SELECT current_database() AS db, to_regclass('academic.directory') AS marker, to_regclass('public.\"Complaint\"') AS complaints");
    const row = check.rows[0];
    assert.equal(row.db, demoDatabaseName());
    if (row.db === 'postgres') {
      // This marker must be installed out of band in a verified, empty demo project.
      const marker = await client.query('SELECT project_ref FROM academic.demo_identity');
      assert(marker.rowCount === 1 && marker.rows[0].project_ref === ref, 'Unverified default database');
    }
    if (row.complaints && !row.marker) {
      for (const table of ['Complaint','Officer','Admin','Municipality']) {
        const rows = await client.query('SELECT 1 FROM public."' + table + '" LIMIT 1');
        assert.equal(rows.rowCount, 0, 'Refusing existing application data');
      }
    }
  } finally { await client.end(); }
}
module.exports = { open, dir, save, random, database };
