import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostedAcademic, verifyDemoIdentity } from '../src/academic';

test('hosted academic access requires an isolated pair of connections', async () => {
  const original = process.env;
  const ref = 'a'.repeat(20);
  const url = 'postgresql://db.' + ref + '.supabase.co/civic_demo?sslmode=require';
  try {
    process.env = { NODE_ENV: 'production', CIVIC_HOSTED: '1', CIVIC_ENV: 'academic',
      DEMO_PROJECT_REF: ref, PROTECTED_PROJECT_REF: 'b'.repeat(20), DATABASE_URL: url, DIRECT_URL: url };
    assert.equal(hostedAcademic(), true);
    for (const invalid of [url.replace('civic_demo', 'postgres'), url.replace('require', 'disable'),
      url.replace(ref, 'b'.repeat(20)), url.replace('supabase.co', 'supabase.co.invalid')]) {
      process.env.DIRECT_URL = invalid;
      assert.throws(hostedAcademic);
    }
    process.env.DIRECT_URL = url;
    process.env.DEMO_DATABASE_NAME = 'postgres';
    assert.throws(hostedAcademic);
    process.env.DIRECT_URL = process.env.DATABASE_URL = url.replace('civic_demo', 'postgres');
    assert.equal(hostedAcademic(), true);
    const probe = (value: string) => ({
      $queryRaw: async () => [{ project_ref: value, db: 'postgres' }],
    }) as unknown as Parameters<typeof verifyDemoIdentity>[0];
    await verifyDemoIdentity(probe(ref));
    await assert.rejects(verifyDemoIdentity(probe('b'.repeat(20))));
    const approved = process.env.DIRECT_URL;
    process.env.DIRECT_URL = approved + '&sslmode=disable';
    assert.throws(hostedAcademic);
    process.env.DIRECT_URL = approved + '&host=localhost';
    assert.throws(hostedAcademic);
    process.env.DIRECT_URL = approved;
    process.env.PROTECTED_PROJECT_REF = ref;
    assert.throws(hostedAcademic);
    process.env.CIVIC_ENV = 'operational';
    assert.equal(hostedAcademic(), false);
  } finally {
    process.env = original;
  }
});
