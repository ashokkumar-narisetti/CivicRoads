import nodemailer from 'nodemailer';
import { prisma as db } from './complaint.service';
import { account, audit, digest, lock, opaque, Actor } from './auth.service';

export const frontend = process.env.FRONTEND_URL || 'http://localhost:5173';
export const mailReady = () => !!(process.env.SMTP_HOST && process.env.EMAIL_FROM);
export async function recover(email: string, actor?: Actor) {
  if (!mailReady()) return false;
  const admin = await account(db, 'ADMIN', { email });
  const user = admin || (await account(db, 'OFFICER', { email }));
  if (!user) return false;
  const a: Actor = { userId: user.id, role: admin ? 'ADMIN' : 'OFFICER' };
  const token = opaque();
  const created = await db.$transaction(
    async (tx) => {
      await lock(tx, a);
      const current = await account(tx, a.role, { id: user.id });
      if (!current || current.passwordHash !== user.passwordHash) return false;
      await tx.passwordReset.updateMany({ where: { ...a, usedAt: null }, data: { usedAt: new Date() } });
      await tx.passwordReset.create({
        data: { ...a, digest: digest(token), expiresAt: new Date(Date.now() + 900000) },
      });
      return true;
    },
    { timeout: 15000 },
  );
  if (!created) return false;
  const port = Number(process.env.SMTP_PORT || 587);
  const host = process.env.SMTP_HOST!;
  const local = process.env.NODE_ENV !== 'production' && ['localhost', '127.0.0.1', '::1'].includes(host);
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: !local && port !== 465,
    connectionTimeout: 10000,
    socketTimeout: 15000,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  try {
    const url = new URL('/' + a.role.toLowerCase() + '/reset-password', frontend);
    if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') throw Error();
    url.hash = token;
    await transport.sendMail({
      from: process.env.EMAIL_FROM,
      to: user.email,
      subject: 'CivicRoads password reset',
      text:
        'Set your CivicRoads password within 15 minutes. Ignore this email if you did not request it.\n' +
        url.href,
    });
  } catch {
    await db.passwordReset.update({ where: { digest: digest(token) }, data: { usedAt: new Date() } });
    await audit(db, 'RESET_DELIVERY', actor, user.id, false);
    return false;
  }
  await audit(db, 'RESET_DELIVERY', actor, user.id);
  return true;
}
