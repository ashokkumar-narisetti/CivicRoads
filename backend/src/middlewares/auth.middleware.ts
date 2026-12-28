import { start } from '../performance';
import type { RequestHandler } from 'express';
import { prisma } from '../services/complaint.service';
import { Prisma } from '@repo/database';
import { Account } from '../services/auth.service';
import { verifyToken, JwtPayload } from '../utils/jwt';
import { sendError } from '../utils/response';
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
      staff?: Account;
      officerWardId?: string;
    }
  }
}
export const authenticate: RequestHandler = async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const end = start('auth');
  let a: JwtPayload;
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw Error();
    a = verifyToken(header.slice(7));
  } catch {
    return sendError(res, null, 401, 'Sign in again.');
  }
  try {
    // Verify session and current account/jurisdiction in the same database snapshot.
    const staffQuery =
      a.role === 'ADMIN'
        ? Prisma.sql`SELECT u.*,'ADMIN' AS role FROM "Admin" u WHERE u.id=s."userId" AND u."isActive"`
        : Prisma.sql`SELECT u.*, json_build_object('name',m.name) municipality, CASE WHEN w.id IS NOT NULL THEN json_build_object('wardName',w."wardName",'municipalityId',w."municipalityId",'isActive',w."isActive") END ward FROM "Officer" u JOIN "Municipality" m ON m.id=u."municipalityId" AND m."isActive" LEFT JOIN "Ward" w ON w.id=u."wardId" WHERE u.id=s."userId" AND u.role='OFFICER' AND u."isActive" AND NOT u.suspended AND (u."wardId" IS NULL OR (w."isActive" AND w."municipalityId"=m.id))`;
    const [row] = await prisma.$queryRaw<
      Account[]
    >`SELECT staff.* FROM "AuthSession" s LEFT JOIN LATERAL (${staffQuery}) staff ON true WHERE s.id=${a.sid} AND s."userId"=${a.userId} AND s.role=${a.role}::"StaffRole" AND s."revokedAt" IS NULL AND s."expiresAt">(${new Date()}::timestamptz AT TIME ZONE 'UTC')`;
    if (!row) return sendError(res, null, 401, 'Session expired.');
    const staff = row;
    if (!staff.id) return sendError(res, null, 403, 'Access denied.');
    if ('municipalityId' in staff) {
      a.municipalityId = staff.municipalityId;
      req.officerWardId = staff.wardId ?? undefined;
    }
    req.staff = staff;
    req.user = a;
    end();
    next();
  } catch (e) {
    next(e);
  }
};
export const requireRole =
  (roles: string[]): RequestHandler =>
  (req, res, next) => {
    const finish = start('role');
    if (!req.user || !roles.includes(req.user.role)) return sendError(res, null, 403, 'Access denied.');
    finish();
    next();
  };
