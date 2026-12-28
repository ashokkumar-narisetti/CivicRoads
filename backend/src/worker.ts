import './env';
import { startWorker } from './services/routing-worker';
import { prisma } from './services/complaint.service';

const timer = startWorker();
timer.ref();
const shutdown = () => {
  clearInterval(timer);
  void prisma.$disconnect();
};
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
