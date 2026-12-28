// Called after environment loading. Only a dedicated database on a different project can opt in.
export function hostedAcademic() {
  const e = process.env;
  if (e.CIVIC_HOSTED !== '1' || e.CIVIC_ENV !== 'academic') return false;
  const ref = e.DEMO_PROJECT_REF;
  if (!ref || !/^[a-z]{20}$/.test(ref) || !/^[a-z]{20}$/.test(e.PROTECTED_PROJECT_REF || '') ||
      ref === e.PROTECTED_PROJECT_REF || e.SMTP_HOST || e.CIVIC_LOCAL || e.NODE_ENV !== 'production')
    throw Error('Academic project isolation required');
  for (const value of [e.DATABASE_URL, e.DIRECT_URL]) {
    const url = new URL(value || '');
    const direct = url.hostname === 'db.' + ref + '.supabase.co';
    const pooled = url.hostname.endsWith('.pooler.supabase.com') && url.username.endsWith('.' + ref);
    if (!(direct || pooled) || url.pathname !== '/civic_demo' || url.searchParams.get('sslmode') !== 'require' ||
        !['postgres:', 'postgresql:'].includes(url.protocol))
      throw Error('Invalid academic database target');
  }
  return true;
}
