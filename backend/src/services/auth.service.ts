import { hostedAcademic } from '../academic';
import { timed, start } from '../performance';
import { Prisma, StaffRole } from '@repo/database';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { hash, verify, Algorithm } from '@node-rs/argon2';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import type { Response } from 'express';
import { generateToken, seconds } from '../utils/jwt';
import { sendSuccess } from '../utils/response';
import { prisma as db } from './complaint.service';

export type Tx = Prisma.TransactionClient;
export type Actor = { userId: string; role: StaffRole };
export const email = z.string().trim().email().max(254).toLowerCase();
const phone = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{9,14}$/);
export const person = {
  email,
  name: z.string().trim().min(2).max(120),
  phone: (process.env.CIVIC_LOCAL === '1' || hostedAcademic()) ? z.union([phone, z.literal('NON-DIALABLE')]) : phone,
};
export const password = z
  .string()
  .min(15)
  .max(128)
  .refine(
    (s) =>
      s.trim().length >= 15 &&
      new Set(s.toLowerCase()).size >= 6 &&
      !/^(?:password|qwerty|letmein|welcome|administrator|iloveyou|civicroads|123456|abcdef|changeme|correcthorsebatterystaple)|^(.{1,12})\1+$/i.test(
        s.replace(/\s/g, ''),
      ),
  );
export const encode = (p: string) =>
  hash(p, { algorithm: Algorithm.Argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
export const opaque = () => randomBytes(32).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const dummy = encode(opaque());
export async function check(stored: string | undefined, value: string) {
  if (stored?.startsWith('$2') && Buffer.byteLength(value) <= 72)
    return bcrypt.compare(value, stored.replace(/^\$2y\$/, '$2b$'));
  const valid = stored?.startsWith('$argon2id$');
  const ok = await verify(valid ? stored! : await dummy, value).catch(() => false);
  return !!valid && ok;
}
export const audit = (tx: Tx, event: string, actor?: Actor, targetId?: string, success = true) =>
  tx.authEvent.create({ data: { event, actorId: actor?.userId, actorRole: actor?.role, targetId, success } });
export async function lock(tx: Tx, a: Actor) {
  if (a.role === 'ADMIN') await tx.$queryRaw`SELECT id FROM "Admin" WHERE id=${a.userId} FOR UPDATE`;
  else await tx.$queryRaw`SELECT id FROM "Officer" WHERE id=${a.userId} FOR UPDATE`;
}
export async function account(tx: Tx, role: StaffRole, where: { id: string } | { email: string }) {
  const filter = 'email' in where ? { email: { equals: where.email, mode: 'insensitive' as const } } : where;
  if (role === 'ADMIN') {
    const admin = await tx.admin.findFirst({ where: { ...filter, isActive: true } });
    return admin ? { ...admin, role: 'ADMIN' as const } : null;
  }
  const officer = await tx.officer.findFirst({
    where: { ...filter, role: 'OFFICER', isActive: true, suspended: false, municipality: { isActive: true } },
    include: {
      municipality: { select: { name: true } },
      ward: { select: { wardName: true, municipalityId: true, isActive: true } },
    },
  });
  if (officer?.ward && (!officer.ward.isActive || officer.ward.municipalityId !== officer.municipalityId))
    return null;
  return officer;
}
export type Account = NonNullable<Awaited<ReturnType<typeof account>>>;
export function profile(u: Account) {
  const common = {
    createdAt: u.createdAt,
    name: u.name,
    email: u.email,
    phone: u.phone,
    lastLoginAt: u.lastLoginAt,
    status: 'ACTIVE',
  };
  return 'municipality' in u
    ? {
        ...common,
        role: 'OFFICER',
        employeeId: u.employeeId,
        designation: u.designation,
        municipality: u.municipality.name,
        ward: u.ward?.wardName,
        availability: u.onLeave ? 'ON_LEAVE' : u.isAvailable ? 'AVAILABLE' : 'UNAVAILABLE',
      }
    : { ...common, role: 'ADMIN' };
}
export async function revoke(tx: Tx, a: Actor) {
  const where = { userId: a.userId, role: a.role };
  await tx.authSession.updateMany({ where: { ...where, revokedAt: null }, data: { revokedAt: new Date() } });
  await tx.passwordReset.updateMany({ where: { ...where, usedAt: null }, data: { usedAt: new Date() } });
}
export async function setPassword(tx: Tx, a: Actor, passwordHash: string) {
  const data = { passwordHash, passwordChangedAt: new Date() };
  const where = { id: a.userId };
  if (a.role === 'ADMIN') await tx.admin.update({ where, data });
  else await tx.officer.update({ where, data });
  await revoke(tx, a);
}
const days = z.coerce
  .number()
  .int()
  .min(1)
  .max(30)
  .parse(process.env.REFRESH_SESSION_DAYS || 7);
export const cookie = (process.env.CIVIC_LOCAL === '1' || hostedAcademic()) ? 'cr_demo_refresh' : 'cr_refresh';
export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true',
  sameSite: 'strict' as const,
  path: '/api/auth/refresh',
};
export function grant(res: Response, a: Actor & { id: string; expiresAt: Date }, raw: string, u: Account) {
  const signed = start('jwt');
  const accessToken = generateToken({ sid: a.id, userId: a.userId, role: a.role });
  signed();
  res.cookie(cookie, raw, {
    ...cookieOptions,
    secure: cookieOptions.secure || res.req.secure,
    expires: a.expiresAt,
  });
  return sendSuccess(
    res,
    { accessToken, expiresIn: seconds, user: profile(u) },
    200,
    'Authentication successful',
  );
}
export async function login(role: StaffRole, identifier: string, value: string) {
  const u = await timed('lookup', () => account(db, role, { email: identifier }));
  const ok = await timed('verify', () => check(u?.passwordHash, value));
  if (!u || !ok) return null;
  const a = { role, userId: u.id };
  const data = {
    lastLoginAt: new Date(),
    passwordHash: u.passwordHash.startsWith('$2') ? await encode(value) : undefined,
  };
  const raw = opaque();
  const acquired = start('transactionStart');
  return db.$transaction(
    async (tx) => {
      acquired();
      await lock(tx, a);
      const current = await account(tx, role, { id: u.id });
      if (!current || current.passwordHash !== u.passwordHash) return null;
      // Retain the locked account recheck. Commit session, refresh digest and audit together in one round trip.
      const session = { ...a, id: randomUUID(), expiresAt: new Date(Date.now() + days * 86400000) };
      const table = role === 'ADMIN' ? Prisma.sql`"Admin"` : Prisma.sql`"Officer"`;
      await timed(
        'persistLogin',
        () => tx.$executeRaw`
        WITH staff AS (
          UPDATE ${table} SET "lastLoginAt"=${data.lastLoginAt}, "updatedAt"=${data.lastLoginAt},
          "passwordHash"=COALESCE(${data.passwordHash ?? null}::text,"passwordHash") WHERE id=${u.id} RETURNING id
        ), created AS (
          INSERT INTO "AuthSession"(id,"userId",role,"expiresAt") SELECT ${session.id},id,${role}::"StaffRole",${session.expiresAt} FROM staff RETURNING id
        ), token AS (
          INSERT INTO "RefreshToken"(digest,"sessionId") SELECT ${digest(raw)},id FROM created
        )
        INSERT INTO "AuthEvent"(id,"actorId","actorRole",event,success) SELECT ${randomUUID()},id,${role}::"StaffRole",'LOGIN',true FROM staff`,
      );

      return { session, raw, user: { ...current, lastLoginAt: data.lastLoginAt } };
    },
    { timeout: 15000 },
  );
}
export async function rotate(value: string) {
  const raw = opaque();
  return db.$transaction(
    async (tx) => {
      const where = { digest: digest(value) };
      const token = await tx.refreshToken.findUnique({ where });
      if (!token) return null;
      const id = token.sessionId;
      await tx.$queryRaw`SELECT id FROM "AuthSession" WHERE id=${id} FOR UPDATE`;
      const session = await tx.authSession.findUniqueOrThrow({ where: { id } });
      if (session.revokedAt || session.expiresAt <= new Date()) return null;
      const used = await tx.refreshToken.updateMany({
        where: { ...where, usedAt: null },
        data: { usedAt: new Date() },
      });
      const user = used.count ? await account(tx, session.role, { id: session.userId }) : null;
      if (!user) {
        await tx.authSession.update({ where: { id }, data: { revokedAt: new Date() } });
        await audit(tx, used.count ? 'SESSION_REVOKED' : 'REFRESH_REUSE', session, undefined, false);
        return null;
      }
      await tx.refreshToken.create({ data: { sessionId: id, digest: digest(raw) } });
      return { session, raw, user };
    },
    { timeout: 15000 },
  );
}
