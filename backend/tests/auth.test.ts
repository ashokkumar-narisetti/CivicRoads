import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { SMTPServer } from 'smtp-server';
import { setTimeout as sleep } from 'node:timers/promises';

test('staff security on isolated PostgreSQL', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  assert.equal(process.env.TEST_DATABASE_URL, process.env.DATABASE_URL);
  assert.equal(new URL(process.env.TEST_DATABASE_URL!).hostname, '127.0.0.1');
  const inbox: string[] = [];
  const mail = new SMTPServer({
    disabledCommands: ['AUTH', 'STARTTLS'],
    onData(stream, _session, done) {
      let text = '';
      stream.on('data', (chunk) => (text += chunk));
      stream.on('end', () => {
        inbox.push(text.replace(/=\r?\n/g, ''));
        done();
      });
    },
  });
  await new Promise<void>((resolve) => mail.listen(0, '127.0.0.1', resolve));
  const port = (mail as any).server.address().port;
  Object.assign(process.env, {
    NODE_ENV: 'test',
    JWT_SECRET: randomUUID(),
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(port),
    SMTP_USER: '',
    EMAIL_FROM: 'test@example.invalid',
    FRONTEND_URL: 'http://localhost:5173',
  });
  const { app } = await import('../src/index');
  const { prisma: db } = await import('../src/services/complaint.service');
  const { encode, digest } = await import('../src/services/auth.service');
  const { routeComplaint } = await import('../src/services/assignment.service');
  app.set('trust proxy', 'loopback');
  const api = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => api.once('listening', resolve));
  const addr = api.address();
  assert.ok(addr && typeof addr !== 'string');
  const prefix = randomUUID(),
    secret = randomUUID(),
    adminEmail = prefix + '@example.invalid';
  const city = await db.municipality.create({
    data: { name: 'Auth synthetic A', district: 'Test', isActive: true },
  });
  const other = await db.municipality.create({ data: { name: 'Auth synthetic B', district: 'Test' } });
  t.after(async () => {
    api.close();
    mail.close();
    await db.$disconnect();
  });
  const admin = await db.admin.create({
    data: { name: 'Temporary Administrator', email: adminEmail, passwordHash: await encode(secret) },
  });
  async function request(
    path: string,
    body?: unknown,
    access = '',
    method = body ? 'POST' : 'GET',
    cookie = '',
    csrf = true,
  ) {
    const r = await fetch('http://127.0.0.1:' + addr.port + '/api/' + path, {
      method,
      headers: {
        'X-Forwarded-For': (body as any)?.email?.startsWith('malformed')
          ? '192.0.2.5'
          : path.startsWith('admin/')
            ? '192.0.2.2'
            : '192.0.2.1',
        'Content-Type': 'application/json',
        ...(csrf ? { 'X-CivicRoads': 'staff' } : {}),
        ...(access ? { Authorization: 'Bearer ' + access } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await r.json();
    assert.ok(!JSON.stringify(json).includes('passwordHash'));
    const header = r.headers.get('set-cookie') || '';
    return {
      status: r.status,
      data: json.data,
      token: json.data?.accessToken as string,
      header,
      cookie: header.split(';')[0],
      message: json.message,
    };
  }
  const login = (email: string, password = secret, portal = 'officer') =>
    request(portal + '/auth/login', { email, password });
  const refresh = (cookie: string) => request('auth/refresh', {}, '', 'POST', cookie);
  const me = (a: string) => request('officer/auth/me', undefined, a);
  const root = await login(adminEmail.toUpperCase(), secret, 'admin');
  assert.equal(root.status, 200);
  assert.match(root.header, /HttpOnly/);
  assert.match(root.header, /SameSite=Strict/);
  const create = (n: number, municipalityId = city.id) => ({
    name: 'Test officer',
    email: prefix + n + '@example.invalid',
    phone: '+919000000000',
    employeeId: prefix + '-' + n,
    designation: 'Officer',
    municipalityId,
    password: secret,
  });
  const officers: string[] = [];
  const patch = (n: number, path: string, data: unknown, token = root.token) =>
    request('admin/officers/' + officers[n] + '/' + path, data, token, 'PATCH');
  await t.test(
    'admin provisions five officers across two jurisdictions, validates scope and uniqueness',
    async () => {
      for (let i = 0; i < 5; i++) {
        const r = await request('admin/officers', create(i, i === 2 ? other.id : city.id), root.token);
        assert.equal(r.status, 201);
        officers.push(r.data.id);
      }
      assert.equal(
        (await request('admin/officers', { ...create(6), email: create(0).email.toUpperCase() }, root.token))
          .status,
        409,
      );
      assert.equal(
        (await request('admin/officers', { ...create(6), employeeId: create(0).employeeId }, root.token))
          .status,
        409,
      );
      for (const change of [{ role: 'ADMIN' }, { phone: 'bad' }, { wardId: 'missing' }, { password: 'weak' }])
        assert.equal((await request('admin/officers', { ...create(7), ...change }, root.token)).status, 400);
      assert.equal((await patch(3, 'status', { status: 'INACTIVE' })).status, 200);
      assert.equal((await patch(4, 'availability', { availability: 'ON_LEAVE' })).status, 200);
      assert.equal((await login(create(3).email)).status, 401);
      assert.equal((await login(create(4).email)).status, 200);
    },
  );
  const email = create(0).email;
  const a = await login(email);
  assert.equal(a.status, 200);
  await t.test('invalid, unknown, empty, malformed, CSRF and unsigned requests', async () => {
    const bad = await login(email, randomUUID());
    assert.equal(bad.status, 401);
    assert.equal((await login(create(22).email)).message, bad.message);
    assert.equal((await login('bad')).status, 400);
    assert.equal((await login('', '')).status, 400);
    assert.equal((await request('auth/refresh', {}, '', 'POST', a.cookie, false)).status, 403);
    for (const path of ['admin/complaints', 'officer/dashboard'])
      assert.equal((await request(path)).status, 401);
    assert.equal((await me(a.token + 'x')).status, 401);
    const claims = jwt.decode(a.token) as jwt.JwtPayload;
    for (const delta of [{ exp: 1 }, { iss: 'elsewhere' }, { aud: 'other' }, { kind: 'refresh' }]) {
      const wrong = jwt.sign({ ...claims, ...delta }, process.env.JWT_SECRET!);
      assert.equal((await me(wrong)).status, 401);
    }
  });
  await t.test('admin review, current ownership, role and jurisdiction cannot be forged', async () => {
    assert.equal((await request('admin/complaints?review=true', undefined, root.token)).status, 200);
    assert.equal((await request('admin/complaints', undefined, a.token)).status, 403);
    assert.equal((await request('admin/officers', create(8), a.token)).status, 403);
    assert.equal((await patch(0, 'jurisdiction', { municipalityId: other.id }, a.token)).status, 403);
    assert.equal((await patch(0, 'status', { role: 'ADMIN' }, a.token)).status, 403);
    for (const i of [0, 1, 2, 3]) {
      const c = await db.complaint.create({
        data: {
          municipalityId: i === 2 ? other.id : city.id,
          assignedOfficerId: i === 3 ? null : officers[i],
          imageUrl: 'test',
          complaintCode: randomUUID(),
          citizenName: 'Test',
          latitude: 0,
          longitude: 0,
        },
      });
      assert.equal(
        (await request('officer/complaints/' + c.id + '/assessment', undefined, a.token)).status,
        i === 0 ? 200 : 404,
      );
      if (i === 0) {
        assert.equal((await patch(0, 'status', { status: 'SUSPENDED' })).status, 409);
        assert.ok(
          await routeComplaint(db, c.complaintCode, {
            adminId: admin.id,
            revision: 0,
            municipalityId: city.id,
            officerId: officers[1],
            reason: 'Cover outstanding work',
          }),
        );
      }
    }
    assert.equal((await me(root.token)).status, 403);
  });
  await t.test(
    'rotation, session restoration, reuse revocation, simultaneous devices, logout and logout-all',
    async () => {
      const b = await login(email);
      const rotated = await refresh(a.cookie);
      assert.equal(rotated.status, 200);
      assert.ok(rotated.cookie !== a.cookie);
      assert.equal((await refresh(a.cookie)).status, 401);
      assert.equal((await me(rotated.token)).status, 401);
      assert.equal((await me(b.token)).status, 200);
      assert.equal((await request('officer/auth/logout', {}, b.token)).status, 200);
      assert.equal((await refresh(b.cookie)).status, 401);
      const pair = await Promise.all([login(email), login(email)]);
      assert.equal((await request('auth/logout-all', {}, pair[0].token)).status, 200);
      assert.equal((await me(pair[1].token)).status, 401);
    },
  );
  await t.test('deactivation, suspension, reactivation, reassignment and session expiry', async () => {
    for (const status of ['INACTIVE', 'SUSPENDED']) {
      const b = await login(email);
      assert.equal((await patch(0, 'status', { status })).status, 200);
      assert.equal((await me(b.token)).status, 401);
      assert.equal((await refresh(b.cookie)).status, 401);
      assert.equal((await login(email)).status, 401);
      await patch(0, 'status', { status: 'ACTIVE' });
    }
    const b = await login(email);
    await patch(0, 'jurisdiction', { municipalityId: other.id });
    assert.equal((await me(b.token)).status, 401);
    const moved = await login(email);
    assert.equal(moved.data.user.municipality, other.name);
    await db.authSession.update({
      where: { id: (jwt.decode(moved.token) as jwt.JwtPayload).sid },
      data: { expiresAt: new Date(0) },
    });
    assert.equal((await me(moved.token)).status, 401);
    assert.equal((await refresh(moved.cookie)).status, 401);
    await patch(0, 'status', { status: 'INACTIVE' });
    const c = await db.complaint.create({
      data: { complaintCode: randomUUID(), imageUrl: 'test', citizenName: 'Test', latitude: 0, longitude: 0 },
    });
    assert.equal(
      await routeComplaint(db, c.complaintCode, {
        adminId: admin.id,
        revision: 0,
        municipalityId: other.id,
        officerId: officers[0],
        reason: 'test',
      }),
      false,
    );
  });
  await t.test('administrator invitation and protected reset use the local mail transport', async () => {
    const { password: _, ...input } = create(9);
    const count = inbox.length;
    const result = await request('admin/officers', input, root.token);
    assert.equal(result.status, 201);
    assert.equal(result.data.invitationSent, true);
    const path = 'admin/officers/' + result.data.id + '/reset-password';
    assert.equal((await request(path, {}, root.token)).status, 200);
    assert.equal(inbox.length, count + 2);
    assert.equal(await db.passwordReset.count({ where: { userId: result.data.id, usedAt: null } }), 1);
  });
  await t.test('password change checks old secret and invalidates sessions', async () => {
    const next = randomUUID();
    const change = (currentPassword: string) =>
      request(
        'admin/auth/change-password',
        { currentPassword, newPassword: next, confirmPassword: next },
        root.token,
        'PATCH',
      );
    assert.equal((await change(randomUUID())).status, 400);
    assert.equal((await change(secret)).status, 200);
    assert.equal((await refresh(root.cookie)).status, 401);
    assert.equal((await login(adminEmail, next, 'admin')).status, 200);
  });
  await t.test(
    'real local SMTP, generic recovery, expiration, single use and session invalidation',
    async () => {
      const email = create(1).email;
      const before = await login(email);
      const next = randomUUID();
      const forgot = (email: string) => request('auth/forgot-password', { email });
      const unknown = await forgot(create(31).email);
      async function capture() {
        const n = inbox.length;
        const response = await forgot(email);
        assert.equal(response.message, unknown.message);
        assert.deepEqual(response.data, {});
        for (let i = 0; i < 100 && inbox.length === n; i++) await sleep(50);
        const token = inbox[n]?.match(/#([\w-]{43})/)?.[1];
        assert.ok(token);
        return token;
      }
      const reset = (token: string) =>
        request('auth/reset-password', { token, newPassword: next, confirmPassword: next });
      const expired = await capture();
      await db.passwordReset.update({ where: { digest: digest(expired) }, data: { expiresAt: new Date(0) } });
      assert.equal((await reset(expired)).status, 400);
      const fresh = await capture();
      assert.equal((await reset(fresh)).status, 200);
      assert.equal((await reset(fresh)).status, 400);
      assert.equal((await me(before.token)).status, 401);
      assert.equal((await login(email, next)).status, 200);
      const events = await db.authEvent.findMany({ where: { actorId: officers[1] } });
      assert.ok(events.some((e) => e.event === 'PASSWORD_RESET'));
      assert.ok(!JSON.stringify(events).includes(fresh));
    },
  );
  await t.test('legacy bcrypt is upgraded after valid sign-in', async () => {
    const bcrypt = await import('bcrypt');
    const where = { id: officers[2] };
    await db.officer.update({ where, data: { passwordHash: await bcrypt.hash(secret, 10) } });
    assert.equal((await login(create(2).email)).status, 200);
    const record = await db.officer.findUniqueOrThrow({ where });
    assert.ok(record.passwordHash.startsWith('$argon2id$'));
  });
  await t.test('concurrent refresh replay revokes the family', async () => {
    const b = await login(create(2).email);
    const results = await Promise.all([refresh(b.cookie), refresh(b.cookie)]);
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 401]);
    assert.equal((await me(results.find((r) => r.status === 200)!.token)).status, 401);
  });
  await t.test('progressive account cooldown', async () => {
    const id = create(50).email;
    assert.equal((await login(id)).status, 401);
    let status = 0;
    for (let i = 0; i < 4; i++) status = (await login(id)).status;
    assert.equal(status, 429);
  });
  await t.test('IP limit across addresses', async () => {
    for (let i = 0; i < 31; i++) if ((await login('malformed' + i)).status === 429) return;
    assert.fail('IP throttling missing');
  });
});
