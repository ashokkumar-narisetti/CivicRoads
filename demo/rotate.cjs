const { open, save, random } = require('./local.cjs'),
  assert = require('assert/strict');
const v = open(),
  email = process.argv[2];
async function main() {
  assert(
    Object.hasOwn(v.accounts, email) &&
      (email === 'admin.civic@example.com' || email.endsWith('@civicroads.com')),
  );
  const { prisma: db } = require('../backend/src/services/complaint.service');
  const { lock, setPassword, encode, audit } = require('../backend/src/services/auth.service');
  try {
    const role = email === 'admin.civic@example.com' ? 'ADMIN' : 'OFFICER';
    const table = role === 'ADMIN' ? db.admin : db.officer;
    const row = await table.findUniqueOrThrow({ where: { email } });
    assert(
      row.isActive && (role === 'ADMIN' || (row.role === 'OFFICER' && row.employeeId?.startsWith('CR-'))),
    );
    const a = { userId: row.id, role };
    v.pending = { email, password: random() };
    save(v);
    const hash = await encode(v.pending.password);
    await db.$transaction(async (tx) => {
      await lock(tx, a);
      await setPassword(tx, a, hash);
      await audit(tx, 'DEMO_PASSWORD_ROTATION', a);
    });
    v.accounts[email] = v.pending.password;
    delete v.pending;
    save(v);
    console.log('Rotated demo account and revoked sessions.');
    process.argv[2] = 'setup';
    require('./setup.cjs');
  } finally {
    await db.$disconnect();
  }
}
main().catch((e) => {
  console.error('Rotation stopped', e.code || e.name);
  process.exitCode = 1;
});
