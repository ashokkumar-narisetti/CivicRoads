import axios from 'axios';
import type { PrismaClient } from '@repo/database';
import { processComplaint } from './ml.service';

// Only fetch our own upload IDs. Never dereference URLs stored in complaint rows.
export async function recoverAI(db: PrismaClient) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud || !/^[a-z0-9_-]+$/i.test(cloud)) return;
  const cutoff = new Date(Date.now() - 150000);
  const stale = await db.complaint.findMany({
    where: {
      imagePublicId: { startsWith: 'road-defects/' },
      OR: [
        { aiStatus: 'PENDING', createdAt: { lt: cutoff } },
        { aiStatus: 'PROCESSING', aiClaimedAt: { lt: cutoff } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: { complaintCode: true, imagePublicId: true },
    take: 5,
  });
  for (const row of stale) {
    if (!row.imagePublicId || !/^road-defects\/[a-f0-9-]{36}$/.test(row.imagePublicId)) continue;
    try {
      const result = await axios.get('https://res.cloudinary.com/' + cloud + '/image/upload/' + row.imagePublicId, {
        timeout: 8000, maxRedirects: 0, maxContentLength: 5242880, responseType: 'arraybuffer', proxy: false,
      });
      const mimetype = result.headers['content-type'];
      if (typeof mimetype !== 'string' || !['image/jpeg', 'image/png', 'image/webp'].includes(mimetype)) continue;
      await processComplaint(db, row.complaintCode, { buffer: result.data, mimetype } as Express.Multer.File);
    } catch {
      console.warn(JSON.stringify({ event: 'ai_asset_retry_pending' }));
    }
  }
}
