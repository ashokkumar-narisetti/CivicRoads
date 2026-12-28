import { hostedAcademic } from './academic';
import { config } from 'dotenv';
import { resolve } from 'node:path';

if (process.env.CIVIC_LOCAL === '1') {
  const target = new URL(process.env.DATABASE_URL || '');
  if (
    target.hostname !== '127.0.0.1' ||
    target.port !== '55491' ||
    target.pathname !== '/civic_demo' ||
    target.username !== 'academic' ||
    process.env.DIRECT_URL !== target.href ||
    process.env.NODE_ENV !== 'development'
  )
    throw Error('Invalid local demonstration target');
} else {
  config({ path: resolve(__dirname, '../.env') });
  config({ path: resolve(__dirname, '../../.env') });
}

// The persistent local API can reuse session-mode prepared statements. Keep hosted and explicitly configured transaction pooling intact.
if (process.env.DATABASE_URL) {
  const url = new URL(process.env.DATABASE_URL);
  if (url.hostname.endsWith('.pooler.supabase.com') && url.port === '6543') {
    const direct = process.env.DIRECT_URL && new URL(process.env.DIRECT_URL);
    if (
      process.env.NODE_ENV !== 'production' &&
      process.env.DB_POOL_MODE !== 'transaction' &&
      direct &&
      direct.hostname === url.hostname &&
      direct.port === '5432'
    ) {
      url.port = '5432';
      url.searchParams.delete('pgbouncer');
      if (!url.searchParams.has('connection_limit')) url.searchParams.set('connection_limit', '3');
    } else url.searchParams.set('pgbouncer', 'true');
    url.searchParams.set('sslmode', 'require');
    url.searchParams.set('sslcert', process.env.SUPABASE_CA_PATH || resolve(__dirname, '../../packages/database/prisma/supabase-ca.crt'));
    url.searchParams.set('connect_timeout', '25');
    process.env.DATABASE_URL = url.href;
  }
}


if (process.env.CIVIC_HOSTED === '1') {
  hostedAcademic();
  const env = process.env;
  if (env.NODE_ENV !== 'production' || env.CIVIC_LOCAL || env.COOKIE_SECURE !== 'true' ||
      !env.FRONTEND_URL?.startsWith('https://') || !env.ML_SERVICE_URL?.startsWith('https://') ||
      !env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET ||
      !env.DATABASE_URL || !env.JWT_SECRET || env.JWT_SECRET.length < 32 ||
      !env.AI_SERVICE_TOKEN || env.AI_SERVICE_TOKEN.length < 32 || env.JWT_SECRET === env.AI_SERVICE_TOKEN)
    throw Error('Invalid hosted configuration');
}
