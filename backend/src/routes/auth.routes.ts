import { Router, Request, Response, RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { StaffRole } from '@repo/database';
import { prisma as db } from '../services/complaint.service';
import {
  account,
  audit,
  check,
  cookie,
  cookieOptions,
  digest,
  email,
  encode,
  grant,
  lock,
  login,
  password,
  profile,
  revoke,
  rotate,
  setPassword,
} from '../services/auth.service';
import { recover } from '../services/recovery.service';
import { authenticate, requireRole } from '../middlewares/auth.middleware';
import { sendError, sendSuccess } from '../utils/response';

export const handle =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res).catch(next);
  };
const limited = (limit: number, keyGenerator?: (r: Request) => string) =>
  rateLimit({
    windowMs: 900000,
    limit,
    keyGenerator,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => sendError(res, null, 429, 'Too many attempts. Try again later.'),
  });
const ip = limited(30);
const loginAccount = limited(15, (r) =>
  digest(typeof r.body?.email === 'string' ? r.body.email.trim().toLowerCase() : ''),
);
const changeLimit = limited(8);
const recoverLimit = limited(10);
const byEmail = limited(5, (r) =>
  digest(
    String(r.body?.email || '')
      .trim()
      .toLowerCase(),
  ),
);
const attempts = new Map<string, { count: number; next: number; until: number }>();
setInterval(() => {
  for (const [key, v] of attempts) if (v.until < Date.now()) attempts.delete(key);
}, 60000).unref();
const credentials = z.object({ email, password: z.string().min(1).max(512) }).strict();
const nextPassword = z.object({ newPassword: password, confirmPassword: z.string() });
const matches = (v: { newPassword: string; confirmPassword: string }) => v.newPassword === v.confirmPassword;
export const auth = Router();
auth.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
const browser: RequestHandler = (req, res, next) => {
  if (req.get('X-CivicRoads') !== 'staff') return sendError(res, null, 403, 'Request verification required.');
  next();
};
for (const role of ['ADMIN', 'OFFICER'] as StaffRole[]) {
  const path = '/' + role.toLowerCase() + '/auth';
  const guard = [authenticate, requireRole([role])];
  auth.post(
    path + '/login',
    browser,
    ip,
    loginAccount,
    handle(async (req, res) => {
      const input = credentials.parse(req.body);
      const key = digest(input.email);
      if ((attempts.get(key)?.until ?? Infinity) <= Date.now()) attempts.delete(key);
      const old = attempts.get(key);
      if (old && old.next > Date.now())
        return sendError(res, null, 429, 'Too many attempts. Try again later.');
      const result = await login(role, input.email, input.password);
      if (!result) {
        const count = (attempts.get(key)?.count || 0) + 1;
        attempts.set(key, {
          count,
          next: Date.now() + (count >= 4 ? Math.min(300000, 2000 * 2 ** (count - 4)) : 0),
          until: Date.now() + 900000,
        });
        await audit(db, 'LOGIN', undefined, undefined, false);
        return sendError(res, null, 401, 'Invalid email or password.');
      }
      attempts.delete(key);
      return grant(res, result.session, result.raw, result.user);
    }),
  );
  auth.get(path + '/me', ...guard, (_req, res) => sendSuccess(res, profile(_req.staff!)));
  auth.post(
    path + '/logout',
    ...guard,
    handle(async (req, res) => {
      const a = req.user!;
      await db.$transaction([
        db.authSession.update({ where: { id: a.sid }, data: { revokedAt: new Date() } }),
        audit(db, 'LOGOUT', a),
      ]);
      res.clearCookie(cookie, cookieOptions);
      return sendSuccess(res, {});
    }),
  );
  auth.patch(
    path + '/change-password',
    ...guard,
    changeLimit,
    handle(async (req, res) => {
      const data = nextPassword
        .extend({ currentPassword: z.string().min(1).max(512) })
        .strict()
        .refine(matches)
        .parse(req.body);
      const a = req.user!;
      if (
        data.currentPassword === data.newPassword ||
        !(await check(req.staff!.passwordHash, data.currentPassword))
      ) {
        await audit(db, 'PASSWORD_CHANGE', a, a.userId, false);
        return sendError(res, null, 400, 'Check your current password and choose a different new password.');
      }
      const hash = await encode(data.newPassword);
      const changed = await db.$transaction(
        async (tx) => {
          await lock(tx, a);
          const user = await account(tx, role, { id: a.userId });
          if (!user || user.passwordHash !== req.staff!.passwordHash) return false;
          await setPassword(tx, a, hash);
          await audit(tx, 'PASSWORD_CHANGE', a, a.userId);
          return true;
        },
        { timeout: 15000 },
      );
      if (!changed) return sendError(res, null, 401, 'Sign in again.');
      res.clearCookie(cookie, cookieOptions);
      return sendSuccess(res, {});
    }),
  );
}
auth.post(
  '/auth/refresh',
  browser,
  limited(120),
  handle(async (req, res) => {
    const raw = req.cookies?.[cookie];
    const result = typeof raw === 'string' && raw.length === 43 ? await rotate(raw) : null;
    if (!result) {
      res.clearCookie(cookie, cookieOptions);
      return sendError(res, null, 401, 'Session expired.');
    }
    return grant(res, result.session, result.raw, result.user);
  }),
);
auth.post(
  '/auth/logout-all',
  authenticate,
  handle(async (req, res) => {
    const a = req.user!;
    await db.$transaction(
      async (tx) => {
        await lock(tx, a);
        await revoke(tx, a);
        await audit(tx, 'LOGOUT_ALL', a);
      },
      { timeout: 15000 },
    );
    res.clearCookie(cookie, cookieOptions);
    return sendSuccess(res, {});
  }),
);
auth.post(
  '/auth/forgot-password',
  recoverLimit,
  byEmail,
  handle(async (req, res) => {
    const input = z.object({ email }).strict().parse(req.body);
    void recover(input.email).catch(() => console.error('Password recovery delivery failed'));
    return sendSuccess(res, {}, 200, 'If eligible, you will receive an email shortly.');
  }),
);
auth.post(
  '/auth/reset-password',
  limited(15),
  handle(async (req, res) => {
    const data = nextPassword
      .extend({ token: z.string().regex(/^[\w-]{43}$/) })
      .strict()
      .refine(matches)
      .parse(req.body);
    const where = { digest: digest(data.token) };
    const row = await db.passwordReset.findUnique({ where });
    const invalid = () => sendError(res, null, 400, 'Invalid or expired link.');
    if (!row || row.usedAt || row.expiresAt <= new Date()) return invalid();
    const a = { role: row.role, userId: row.userId };
    const hash = await encode(data.newPassword);
    const ok = await db.$transaction(
      async (tx) => {
        await lock(tx, a);
        if (!(await account(tx, a.role, { id: a.userId }))) return false;
        const claimed = await tx.passwordReset.updateMany({
          where: { ...where, usedAt: null, expiresAt: { gt: new Date() } },
          data: { usedAt: new Date() },
        });
        if (!claimed.count) return false;
        await setPassword(tx, a, hash);
        await audit(tx, 'PASSWORD_RESET', a, a.userId);
        return true;
      },
      { timeout: 15000 },
    );
    if (!ok) return invalid();
    res.clearCookie(cookie, cookieOptions);
    return sendSuccess(res, {});
  }),
);
