import jwt from 'jsonwebtoken';
import { z } from 'zod';
const claims = z.object({
  userId: z.string().min(1),
  role: z.enum(['ADMIN', 'OFFICER']),
  sid: z.string().uuid(),
  kind: z.literal('access'),
  exp: z.number(),
});
export type JwtPayload = Pick<z.infer<typeof claims>, 'userId' | 'role' | 'sid'> & {
  municipalityId?: string;
};
const options = { issuer: 'civicroads-api', audience: 'civicroads-staff' };
function key() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 32) throw Error('Signing key not configured');
  return secret;
}
export const seconds = z.coerce
  .number()
  .int()
  .min(30)
  .max(3600)
  .parse(process.env.ACCESS_TOKEN_SECONDS || 900);
export function generateToken({ userId, role, sid }: JwtPayload) {
  return jwt.sign({ userId, role, sid, kind: 'access' }, key(), {
    ...options,
    algorithm: 'HS256',
    expiresIn: seconds,
  });
}
export function verifyToken(token: string): JwtPayload {
  return claims.parse(jwt.verify(token, key(), { ...options, algorithms: ['HS256'] }));
}
