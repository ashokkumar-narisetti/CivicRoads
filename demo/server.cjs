const { open, dir, root, database, pg, data } = require('./local.cjs');
const fs = require('fs'),
  path = require('path'),
  cp = require('child_process'),
  express = require('express');
const signal = path.join(dir, 'stop'),
  port = 5191;
async function main() {
  const v = open();
  if (process.argv.includes('stop')) {
    fs.writeFileSync(signal, 'stop');
    return;
  }
  await database(v);
  if (fs.existsSync(signal)) fs.unlinkSync(signal);
  const phone = process.argv.includes('phone');
  if (phone) {
    const ip = process.env.DEMO_IP;
    if (
      !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ||
      !Object.values(require('os').networkInterfaces())
        .flat()
        .some((a) => a.address === ip)
    )
      throw Error('Private network IP required');
    process.env.FRONTEND_ORIGINS = 'https://' + ip + ':5192';
    require('child_process').execFileSync('python', ['demo/cert.py', ip, dir]);
  }
  process.env.PERF_LOG = process.env.DEMO_PERF || '0';
  const { app } = require('../backend/src/index'),
    { prisma: db } = require('../backend/src/services/complaint.service'),
    { storage } = require('../backend/src/middlewares/upload.middleware');
  const media = path.join(dir, 'media');
  fs.mkdirSync(media, { recursive: true });
  const filename = (id) => require('crypto').createHash('sha256').update(id).digest('hex');
  storage.save = async (file, id) => {
    const key = filename(id);
    await fs.promises.writeFile(
      path.join(media, key),
      await require(require.resolve('sharp', { paths: [__dirname + '/../backend'] }))(file.buffer).jpeg({ quality: 91 }).toBuffer(),
      { flag: 'wx' },
    );
    file.path = '/media/' + key;
  };
  storage.remove = async (id) => fs.promises.rm(path.join(media, filename(id)), { force: true });
  const web = express();
  web.disable('x-powered-by');
  web.use((req, res, next) => {
    if (
      ![process.env.FRONTEND_URL, process.env.FRONTEND_ORIGINS].includes(
        req.protocol + '://' + req.headers.host,
      )
    )
      return res.sendStatus(403);
    next();
  });
  web.use(
    '/media',
    express.static(media, {
      index: false,
      fallthrough: false,
      setHeaders: (r) => r.type('jpeg').set('Cache-Control', 'private, no-store'),
    }),
  );
  web.use((req, res, next) =>
    req.path.startsWith('/api/') || req.path === '/health' ? app(req, res, next) : next(),
  );
  const dist = path.join(root, '.cache/demo-web');
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw Error('Run npm run demo:setup');
  let vite;
  if (process.argv.includes('dev') && !phone) {
    process.chdir(path.join(root, 'frontend'));
    vite = await (
      await import('vite')
    ).createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false }, appType: 'spa' });
    web.use(vite.middlewares);
  } else web.use(express.static(dist)).get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')));
  await db.$connect();
  const servers = [web.listen(port, '127.0.0.1')];
  if (phone)
    servers.push(
      require('https')
        .createServer(
          {
            key: fs.readFileSync(path.join(dir, 'server.key')),
            cert: fs.readFileSync(path.join(dir, 'server.pem')),
          },
          web,
        )
        .listen(5192, process.env.DEMO_IP),
    );
  const worker = require('../backend/src/services/routing-worker').startWorker();
  const ai = cp.spawn(
    path.resolve(root, 'ai-service/.venv/Scripts/python.exe'),
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8091', '--no-access-log'],
    {
      cwd: path.join(root, 'ai-service'),
      stdio: 'inherit',
      windowsHide: true,
      env: { ...process.env, JWT_SECRET: '', DATABASE_URL: '', DIRECT_URL: '' },
    },
  );
  console.log('Academic demo', process.env.FRONTEND_URL, process.env.FRONTEND_ORIGINS);
  let stopping = false;
  ai.once('error', () => console.error('AI launch failed. Check the Python environment.'));
  const timer = setInterval(() => {
    if (fs.existsSync(signal)) stop();
  }, 750);
  async function stop() {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    clearInterval(worker);
    await Promise.all(servers.map((s) => new Promise((resolve) => s.close(resolve))));
    await vite?.close();
    ai.kill();
    await db.$disconnect();
    pg('pg_ctl', ['stop', '-D', data, '-m', 'fast', '-w']);
    process.exit(0);
  }
  process.once('SIGINT', stop);
}
main().catch((e) => {
  console.error('Demo service failed', e.code || e.name);
  process.exit(1);
});
