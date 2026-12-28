import './env';
import { input, password as masked } from '@inquirer/prompts';
import { z } from 'zod';
import { prisma as db } from './services/complaint.service';
import { person, password, encode, audit } from './services/auth.service';

export async function provision(input: unknown) {
  const { password: secret, ...data } = z
    .object({ ...person, password })
    .strict()
    .parse(input);
  const passwordHash = await encode(secret);
  return db.$transaction(
    async (tx) => {
      await tx.$executeRaw`LOCK TABLE "Admin","Officer" IN SHARE ROW EXCLUSIVE MODE`;
      if (await tx.admin.count()) return false;
      if (await tx.officer.count({ where: { email: { equals: data.email, mode: 'insensitive' } } }))
        throw Error();
      const user = await tx.admin.create({ data: { ...data, passwordHash }, select: { id: true } });
      await audit(tx, 'ADMIN_PROVISIONED', undefined, user.id);
      return true;
    },
    { timeout: 15000 },
  );
}
async function main() {
  if (await db.admin.count()) return console.log('Administrator already exists. No changes made.');
  const name = await input({ message: 'Administrator name' });
  const email = await input({ message: 'Email' });
  const phone = await input({ message: 'Phone including country code' });
  const password = await masked({ message: 'Unique passphrase (15 to 128 characters)', mask: true });
  if (password !== (await masked({ message: 'Confirm passphrase', mask: true }))) throw Error();
  console.log(
    (await provision({ name, email, phone, password }))
      ? 'Administrator created.'
      : 'Administrator already exists.',
  );
}
if (require.main === module)
  main()
    .catch(() => {
      console.error('Setup failed. Check account details, password policy and database connectivity.');
      process.exitCode = 1;
    })
    .finally(() => db.$disconnect());
