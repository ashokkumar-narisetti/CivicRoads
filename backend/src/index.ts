import './env';
import { verifyDemoIdentity } from './academic';
import { prisma } from './services/complaint.service';
import { startWorker } from './services/routing-worker';
import { monitor, parsed, profiling } from './performance';
import cookieParser from 'cookie-parser';
import { auth } from './routes/auth.routes';
import { frontend } from './services/recovery.service';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';

import adminRoutes from './routes/admin.routes';
import citizenRoutes from './routes/citizen.routes';
import officerRoutes from './routes/officer.routes';
import { errorHandler } from './middlewares/error.middleware';

export const app = express();
const PORT = process.env.PORT || 3000;

if (process.env.TRUST_PROXY_HOPS === '1') app.set('trust proxy', 1);
// Middleware
app.use(helmet());
const allowed = [frontend, ...(process.env.FRONTEND_ORIGINS || '').split(',')]
  .map((v) => v.trim())
  .filter(Boolean);
if (
  allowed.some(
    (v) => new URL(v).origin !== v || (process.env.NODE_ENV === 'production' && !v.startsWith('https://')),
  )
)
  throw Error('Invalid frontend origin');
app.use(cors({ origin: allowed, credentials: true, exposedHeaders:['X-Tracking'] }));
app.use(cookieParser());
app.use((req, res, next) => {
  const origin = req.get('Origin');
  if (origin && !allowed.includes(origin) && !req.path.startsWith('/api/citizen/'))
    return res.status(403).json({ success: false, data: null, error: null, message: 'Origin denied.' });
  next();
});
if (profiling) app.use(monitor);
app.use('/api/admin/boundaries', express.json({ limit: '2mb' }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
if (profiling) app.use(parsed);
else app.use(morgan('{"method":":method","status":":status","ms":":response-time"}'));

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', timestamp: new Date() });
});

let draining = false;
app.get('/ready', async (_req, res) => {
  if (draining) return res.sendStatus(503);
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ready: true });
  } catch {
    res.status(503).json({ ready: false });
  }
});

// Routes
app.use('/api/citizen', citizenRoutes);
app.use('/api', auth);
app.use('/api/officer', officerRoutes);
app.use('/api/admin', adminRoutes);

// Error Handling (Must be last)
app.use(errorHandler);

async function start() {
  await verifyDemoIdentity(prisma);
  const server = app.listen(PORT, () => console.log(JSON.stringify({event:'api_started',port:PORT})));
  const timer = process.env.ROUTING_WORKER === 'external' ? undefined : startWorker();
  const stop = () => {
    if (draining) return;
    draining = true;
    clearInterval(timer);
    server.close(() => void prisma.$disconnect());
    setTimeout(() => process.exit(1), 30000).unref();
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
}

if (require.main === module) start().catch(async () => {
  console.error(JSON.stringify({ event: 'startup_failed' }));
  process.exitCode = 1;
  await prisma.$disconnect();
});
