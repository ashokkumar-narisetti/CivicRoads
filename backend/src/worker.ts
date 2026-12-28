import './env';
import { verifyDemoIdentity } from './academic';
import { startWorker } from './services/routing-worker';
import { prisma } from './services/complaint.service';

async function start() {
  await verifyDemoIdentity(prisma);
  const timer = startWorker();
  timer.ref();
  const shutdown = () => {
    clearInterval(timer);
    void prisma.$disconnect();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

start().catch(async () => {
  console.error(JSON.stringify({ event: 'startup_failed' }));
  process.exitCode = 1;
  await prisma.$disconnect();
});
