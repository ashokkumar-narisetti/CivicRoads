const fs = require('fs'),
  path = require('path'),
  cp = require('child_process'),
  assert = require('assert/strict'),
  crypto = require('crypto');
const root = path.resolve(__dirname, '..'),
  dir = path.join(process.env.LOCALAPPDATA, 'CivicRoads', 'Private'),
  bin = path.resolve(root, '.cache/gis8/node_modules/@embedded-postgres/windows-x64/native/bin'),
  data = path.join(dir, 'pg17');
const random = () => crypto.randomBytes(24).toString('base64url');
function secure(action, input = '') {
  const r = cp.spawnSync(
    'powershell.exe',
    ['-NoProfile', '-File', path.join(__dirname, 'secure.ps1'), action],
    { input, encoding: 'utf8', windowsHide: true },
  );
  assert(r.status === 0, 'Windows secure storage unavailable');
  return r.stdout;
}
const save = (v) => secure('save', JSON.stringify(v));
function open(setup = false) {
  if (!fs.existsSync(path.join(dir, 'demo.dpapi'))) {
    assert(setup && !fs.existsSync(data), 'Missing vault. Preserve existing database.');
    save({ pdf: random(), db: random(), jwt: random() + random(), accounts: {} });
  }
  const v = JSON.parse(secure('load'));
  const url = 'postgresql://academic:' + v.db + '@127.0.0.1:55491/civic_demo';
  Object.assign(process.env, {
    DATABASE_URL: url,
    DIRECT_URL: url,
    JWT_SECRET: v.jwt,
    NODE_ENV: 'development',
    CIVIC_ENV: 'academic',
    CIVIC_LOCAL: '1',
    SMTP_HOST: '',
    EMAIL_FROM: '',
    PORT: '3091',
    FRONTEND_URL: 'http://127.0.0.1:5191',
    FRONTEND_ORIGINS: '',
    ML_SERVICE_URL: 'http://127.0.0.1:8091/predict',
    AI_ENV: 'development',
    AI_ASSESSMENT_CONFIG: 'demo.json',
    VITE_API_URL: '/api',
    VITE_ACADEMIC: '1',
    GEOCODER_URL: 'https://nominatim.openstreetmap.org/',
    GEOCODER_AGENT: 'CivicRoadsAcademic/1.0 (Medchal local presentation)',
    PUBLIC_OSM_POLICY_ACCEPTED: 'true',
  });
  return v;
}
function pg(exe, args, input) {
  const r = cp.spawnSync(path.join(bin, exe + '.exe'), args, {
    stdio: exe === 'pg_ctl' ? 'ignore' : 'pipe',
    input,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 65000,
  });
  if (r.status !== 0) throw Error(exe + ' failed ' + (r.error?.code || r.stderr?.slice(-300)));
}
async function database(v) {
  if (!fs.existsSync(path.join(data, 'PG_VERSION'))) {
    const tmp = path.join(dir, random());
    fs.writeFileSync(tmp, v.db, { flag: 'wx' });
    try {
      pg('initdb', [
        '-D',
        data,
        '-U',
        'academic',
        '-A',
        'scram-sha-256',
        '--pwfile=' + tmp,
        '-E',
        'UTF8',
        '--locale=C',
      ]);
    } finally {
      fs.unlinkSync(tmp);
    }
  }
  if (
    cp.spawnSync(path.join(bin, 'pg_ctl.exe'), ['status', '-D', data], { windowsHide: true, stdio: 'ignore' })
      .status !== 0
  )
    pg('pg_ctl', [
      'start',
      '-D',
      data,
      '-o',
      '-h 127.0.0.1 -p 55491',
      '-l',
      path.join(dir, 'postgres.log'),
      '-w',
    ]);
  const { Client } = require('../.cache/acceptance/node_modules/pg');
  const c = new Client({ connectionString: process.env.DATABASE_URL.replace('/civic_demo', '/postgres') });
  await c.connect();
  try {
    const d = (await c.query('show data_directory')).rows[0].data_directory;
    assert.equal(path.resolve(d).toLowerCase(), data.toLowerCase());
    if (!(await c.query("select from pg_database where datname='civic_demo'")).rowCount)
      await c.query('CREATE DATABASE civic_demo');
  } finally {
    await c.end();
  }
  const demo = new Client({ connectionString: process.env.DATABASE_URL });
  await demo.connect();
  try {
    await demo.query('BEGIN');
    await demo.query(
      'CREATE SCHEMA IF NOT EXISTS extensions; CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions',
    );
    const existing = await demo.query(
      "select to_regclass('public.\"BoundaryVersion\"') b, (select count(*) from information_schema.columns where table_schema='public' and column_name='shape') n",
    );
    if (existing.rows[0].b) assert.equal(Number(existing.rows[0].n), 3);
    await demo.query('COMMIT');
  } finally {
    await demo.end();
  }
}
module.exports = { open, dir, save, random, root, database, pg, data };
