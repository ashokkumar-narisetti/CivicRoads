import './env';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@repo/database';
import { importBoundaries } from './services/boundary.service';

async function main() {
  const [, , flag, path] = process.argv;
  if (flag !== '--verified' || !path) throw Error('Use --verified with a reviewed GeoJSON file');
  const db = new PrismaClient();
  try {
    await importBoundaries(db, JSON.parse(readFileSync(path, 'utf8')));
    console.log('Verified boundary import completed.');
  } finally {
    await db.$disconnect();
  }
}
main().catch(() => {
  console.error(
    'Direct import is for isolated local tests only. Use Boundary management > Import for administrator-reviewed drafts.',
  );
  process.exitCode = 1;
});
