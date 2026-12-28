// Only a dedicated project may opt into the hosted academic runtime.
export function demoDatabaseName() {
  const name = process.env.DEMO_DATABASE_NAME ?? 'civic_demo';
  if (name !== 'civic_demo' && name !== 'postgres') throw Error('Unsupported demo database');
  return name;
}

export function hostedAcademic() {
  const e = process.env;
  if (e.CIVIC_HOSTED !== '1' || e.CIVIC_ENV !== 'academic') return false;
  const ref = e.DEMO_PROJECT_REF;
  if (!ref || !/^[a-z]{20}$/.test(ref) || !/^[a-z]{20}$/.test(e.PROTECTED_PROJECT_REF || '') ||
      ref === e.PROTECTED_PROJECT_REF || e.SMTP_HOST || e.CIVIC_LOCAL || e.NODE_ENV !== 'production')
    throw Error('Academic project isolation required');
  const database = demoDatabaseName();
  for (const value of [e.DATABASE_URL, e.DIRECT_URL]) {
    const url = new URL(value || '');
    const direct = url.hostname === 'db.' + ref + '.supabase.co';
    const pooled = url.hostname.endsWith('.pooler.supabase.com') && url.username.endsWith('.' + ref);
    if (!(direct || pooled) || url.pathname !== '/' + database || url.searchParams.getAll('sslmode').length !== 1 ||
        ['host', 'hostaddr', 'dbname', 'user', 'port', 'service', 'options'].some(k => url.searchParams.has(k)) || url.searchParams.get('sslmode') !== 'require' ||
        !['postgres:', 'postgresql:'].includes(url.protocol))
      throw Error('Invalid academic database target');
  }
  return true;
}


export async function verifyDemoIdentity(db: Pick<import('@repo/database').PrismaClient, '$queryRaw'>) {
  if (!hostedAcademic() || demoDatabaseName() !== 'postgres') return;
  const markers = await db.$queryRaw<{ project_ref: string; db: string }[]>`
    SELECT project_ref, current_database() AS db FROM academic.demo_identity
  `;
  if (markers.length !== 1 || markers[0].db !== 'postgres' ||
      markers[0].project_ref !== process.env.DEMO_PROJECT_REF)
    throw Error('Default database identity mismatch');
}
