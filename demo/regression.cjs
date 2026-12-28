// This runner never consumes an application database URL.
const { pg, random } = require('./local.cjs'),
  fs = require('fs'),
  path = require('path'),
  cp = require('child_process'),
  assert = require('assert/strict');
const { Client } = require('../.cache/acceptance/node_modules/pg');
async function run() {
  const tmp = fs.mkdtempSync(path.resolve('.cache/qa-')),
    pw = random(),
    file = path.join(tmp, 'init'),
    data = path.join(tmp, 'data');
  fs.writeFileSync(file, pw, { flag: 'wx' });
  try {
    pg('initdb', [
      '-D',
      data,
      '-U',
      'postgres',
      '-A',
      'scram-sha-256',
      '--pwfile=' + file,
      '-E',
      'UTF8',
      '--locale=C',
    ]);
  } finally {
    fs.unlinkSync(file);
  }
  pg('pg_ctl', [
    'start',
    '-D',
    data,
    '-o',
    '-h 127.0.0.1 -p 55482',
    '-l',
    path.join(tmp, 'postgres.log'),
    '-w',
  ]);
  process.env.OMP_NUM_THREADS = '2';
  process.env.MKL_NUM_THREADS = '2';
  const defaultAI = await fetch('http://127.0.0.1:8000/health')
    .then(() => null)
    .catch(() =>
      cp.spawn(
        path.resolve('ai-service/.venv/Scripts/python.exe'),
        ['-m', 'uvicorn', 'app.main:app', '--port', '8000', '--host', '127.0.0.1'],
        { cwd: 'ai-service', windowsHide: true, stdio: 'ignore' },
      ),
    );
  const ai = cp.spawn(
    path.resolve('ai-service/.venv/Scripts/python.exe'),
    ['-m', 'uvicorn', 'app.main:app', '--port', '8001', '--host', '127.0.0.1'],
    {
      cwd: 'ai-service',
      env: { ...process.env, AI_ENV: 'development', AI_ASSESSMENT_CONFIG: 'demo.json' },
      windowsHide: true,
      stdio: 'ignore',
    },
  );
  try {
    const prefix = 'postgresql://postgres:' + pw + '@127.0.0.1:55482/';
    const c = new Client({ connectionString: prefix + 'postgres' });
    await c.connect();
    const env = {
      ...process.env,
      NODE_ENV: 'test',
      JWT_SECRET: random() + random(),
      TEST_LIVE_AI: '1',
      TEST_DEMO_AI: '1',
      SMTP_HOST: '',
      CIVIC_LOCAL: '',
      FRONTEND_URL: 'http://localhost:5173',
    };
    try {
      for (const [key, name] of Object.entries({
        TEST_DATABASE_URL: 'normalqa',
        TEST_ADMIN_DATABASE_URL: 'adminqa',
        TEST_SPATIAL_DATABASE_URL: 'gisqa',
        TEST_POSTAL_DATABASE_URL: 'postal8b',
      })) {
        await c.query('CREATE DATABASE ' + name);
        const url = (env[key] = prefix + name);
        const r = cp.spawnSync(
          process.execPath,
          [
            'node_modules/prisma/build/index.js',
            'migrate',
            'deploy',
            '--schema',
            'packages/database/prisma/schema.prisma',
          ],
          { env: { ...env, DATABASE_URL: url, DIRECT_URL: url }, windowsHide: true },
        );
        assert.equal(r.status, 0);
      }
    } finally {
      await c.end();
    }
    env.DATABASE_URL = env.DIRECT_URL = env.TEST_DATABASE_URL;
    for (const port of [8000, 8001]) {
      let ready = false;
      for (let i = 0; i < 60 && !ready; i++) {
        ready = await fetch('http://127.0.0.1:' + port + '/health')
          .then(async (r) => r.ok && (await r.json()).modelLoaded === true)
          .catch(() => false);
        if (!ready) await new Promise((r) => setTimeout(r, 1000));
      }
      assert(ready);
    }
    const command = process.argv.includes('--parallel')
      ? 'npm.cmd exec -w @repo/api -- ' + require('../backend/package.json').scripts.test.replace('--test-concurrency=1', '--test-concurrency=4')
      : 'npm.cmd test -w @repo/api';
    const t = cp.spawnSync(command, {
      shell: true,
      env,
      windowsHide: true,
      encoding: 'utf8',
      maxBuffer: 5000000,
    });
    const summary = (t.stdout + t.stderr)
      .replaceAll(pw, '[masked]')
      .split('\n')
      .filter((x) => /^(# (tests|pass|fail|skipped|duration)|\s*not ok)/.test(x));
    if (t.status)
      fs.writeFileSync(
        '.cache/qa-errors.txt',
        t.stdout
          .replaceAll(pw, '[masked]')
          .split('\n')
          .filter((s) => /not ok|error:|expected:|actual:|test.ts:/.test(s) && s.length < 130)
          .join('\n'),
      );
    console.log(summary.join('\n'));
    if (t.status || !summary.some((s) => s.startsWith('# skipped 0'))) throw Error('Suite incomplete');
  } finally {
    defaultAI?.kill();
    ai.kill();
    pg('pg_ctl', ['stop', '-D', data, '-m', 'fast', '-w']);
  }
}
run().catch((e) => {
  console.error(
    e.code || e.name,
    e.stack
      .split('\n')
      .filter((x) => x.includes('regression.cjs:'))
      .at(0),
  );
  process.exitCode = 1;
});
