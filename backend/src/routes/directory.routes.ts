import { hostedAcademic } from '../academic';
import { Router } from 'express';
import { z } from 'zod';
import { prisma as db } from '../services/complaint.service';
import { WorkflowError } from '../services/workflow.service';
import { person, opaque, encode, revoke, check, lock, Tx } from '../services/auth.service';
import { sendSuccess } from '../utils/response';
import { handle } from './auth.routes';
import { valid } from './accounts.routes';

const router = Router();
router.get(
  '/lookups',
  handle(async (_req, res) => {
    const [options] = await db.$queryRaw<object[]>`
 SELECT
 (SELECT coalesce(json_agg(x),'[]') FROM (SELECT id,name,code,"isActive" FROM "Municipality" ORDER BY name)x) municipalities,
 (SELECT coalesce(json_agg(x),'[]') FROM (SELECT id,"wardName","wardNumber","municipalityId","isActive" FROM "Ward" ORDER BY "wardName")x) wards,
 (SELECT coalesce(json_agg(x),'[]') FROM (SELECT id,name,"employeeId","municipalityId" FROM "Officer" WHERE role='OFFICER' ORDER BY name)x) officers,
 (SELECT coalesce(json_agg(x),'[]') FROM (SELECT id,name,"employeeId","municipalityId" FROM "Officer" WHERE role='FIELD_ENGINEER' ORDER BY name)x) engineers,
 (SELECT coalesce(json_agg(x),'[]') FROM (SELECT id,name,"vendorId","municipalityId",(SELECT json_agg(json_build_object('municipalityId',a."municipalityId")) FROM "ContractorArea" a WHERE a."contractorId"=c.id) areas FROM "Contractor" c ORDER BY name)x) contractors`;
    sendSuccess(res, options);
  }),
);

const active = { status: { notIn: ['COMPLETED', 'REJECTED'] as ('COMPLETED' | 'REJECTED')[] } };
const open = { completedAt: null };

const workload = { complaints: { where: active }, officers: { where: { isActive: true } } };
const staffFields = {
  id: true,
  name: true,
  phone: true,
  email: true,
  designation: true,
  employeeId: true,
  municipalityId: true,
  wardId: true,
  isActive: true,
  isAvailable: true,
  onLeave: true,
  suspended: true,
  joinedAt: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
};
const kinds = ['municipalities', 'wards', 'officers', 'engineers', 'contractors'];
const id = z.string().min(1);
const name = person.name;
const code = z
  .string()
  .trim()
  .regex(/^[a-z0-9_-]{1,50}$/i)
  .toUpperCase();
const common = { isActive: z.boolean().default(true) };
const city = z.object({
  ...common,
  name,
  code,
  district: name,
  state: name,
  administrativeType: name,
  contactEmail: person.email.nullish(),
  contactPhone: person.phone.nullish(),
});
const ward = z.object({ ...common, municipalityId: id, wardNumber: code, wardName: name });
const employee = z.object({
  ...person,
  employeeId: code,
  designation: name,
  joinedAt: z.coerce.date().nullish(),
});
const engineer = employee.extend({
  ...common,
  municipalityId: id,
  wardId: id.nullish(),
  email: person.email.nullish(),
  onLeave: z.boolean().default(false),
  isAvailable: z.boolean().default(true),
});
const vendor = z.object({
  ...common,
  municipalityId: id,
  areaIds: z.array(id).max(100).default([]),
  vendorId: code,
  name,
  phone: person.phone,
  email: person.email,
  address: z.string().trim().min(2).max(500),
  contactPerson: name,
  registrationRef: z.string().max(100).nullish(),
  isAvailable: z.boolean().default(true),
});
function blocked() {
  throw new WorkflowError(
    'Reassign open complaints and repair work and transfer active staff before this change.',
  );
}
async function directory(tx: Tx, kind: string, key?: string | { in: string[] }) {
  const where = { id: key };
  if (kind === 'municipalities') {
    const cities = await tx.municipality.findMany({
      where,
      select: {
        id: true,
        name: true,
        code: true,
        state: true,
        district: true,
        administrativeType: true,
        contactPhone: true,
        contactEmail: true,
        isActive: true,
        boundaryVerified: true,
        updatedAt: true,
        createdAt: true,
        _count: { select: { ...workload, wards: true, orders: { where: open } } },
      },
      orderBy: { name: 'asc' },
    });
    if (process.env.CIVIC_LOCAL !== '1' && !hostedAcademic()) return cities;
    type Locality = { village: string; mandal: string; offices: { pin: string }[] };
    const [source] = await tx.$queryRaw<
      { dataset: { rows: Locality[] } }[]
    >`SELECT dataset FROM academic.directory WHERE id=1`;
    const pins = await tx.postalVersion.findMany({
      where: { effectiveTo: null },
      select: { municipalityId: true, postalCode: true },
    });
    return cities.map((c) => ({
      ...c,
      coverage: pins
        .filter((p) => p.municipalityId === c.id)
        .map(
          (p) =>
            p.postalCode +
            ' / ' +
            source.dataset.rows
              .filter((r) => r.offices.some((o) => o.pin === p.postalCode))
              .map((r) => r.village + ' (' + r.mandal + ')')
              .join(', '),
        )
        .join(' | '),
    }));
  }
  if (kind === 'wards')
    return tx.ward.findMany({
      where,
      select: {
        id: true,
        wardName: true,
        wardNumber: true,
        municipalityId: true,
        isActive: true,
        boundaryVerified: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: workload },
      },
      orderBy: { wardName: 'asc' },
    });
  if (kind === 'contractors')
    return tx.contractor.findMany({
      where,
      include: { areas: true, _count: { select: { orders: { where: open } } } },
      orderBy: { name: 'asc' },
    });
  return (
    await tx.officer.findMany({
      where: { ...where, role: kind === 'officers' ? 'OFFICER' : 'FIELD_ENGINEER' },
      select: {
        ...staffFields,
        _count: { select: { complaints: { where: active }, engineeringOrders: { where: open } } },
      },
      orderBy: { name: 'asc' },
    })
  ).map((o) => ({ ...o, email: o.email.endsWith('@directory.invalid') ? null : o.email }));
}
const directoryFilters = z.object({
  page: z.coerce.number().int().min(1).max(100000),
  q: z.string().trim().max(120).default(''),
  status: z.enum(['ACTIVE', 'INACTIVE', 'SUSPENDED']).optional(),
  city: z.string().max(100).optional(),
  avail: z.enum(['AVAILABLE', 'UNAVAILABLE', 'ON_LEAVE']).optional(),
});
async function pageOfIds(kind: string, raw: unknown) {
  const { page, q, status, city, avail } = directoryFilters.parse(raw);
  const match = { contains: q, mode: 'insensitive' as const };
  const paging = { select: { id: true }, take: 26, skip: (page - 1) * 25 };
  const isActive = status ? status === 'ACTIVE' : undefined;
  const isAvailable = avail && avail !== 'ON_LEAVE' ? avail === 'AVAILABLE' : undefined;
  const orderBy = [{ name: 'asc' as const }, { id: 'asc' as const }];
  if (kind === 'municipalities') {
    const pins: string[] = [];
    if (q && (process.env.CIVIC_LOCAL === '1' || hostedAcademic())) {
      const [r] = await db.$queryRaw<
        { dataset: { rows: { village: string; mandal: string; offices: { pin: string }[] }[] } }[]
      >`SELECT dataset FROM academic.directory WHERE id=1`;
      for (const row of r.dataset.rows)
        if ((row.mandal + ' ' + row.village).toLowerCase().includes(q.toLowerCase()))
          pins.push(...row.offices.map((x) => x.pin));
    }
    return db.municipality.findMany({
      ...paging,
      orderBy,
      where: {
        isActive,
        OR: [
          { name: match },
          { district: match },
          { state: match },
          { code: match },
          {
            postalCodes: {
              some: { effectiveTo: null, OR: [{ postalCode: match }, { postalCode: { in: pins } }] },
            },
          },
        ],
      },
    });
  }
  if (kind === 'wards')
    return db.ward.findMany({
      ...paging,
      orderBy: [{ wardName: 'asc' }, { id: 'asc' }],
      where: { municipalityId: city, isActive, OR: [{ wardName: match }, { wardNumber: match }] },
    });
  if (kind === 'contractors')
    return db.contractor.findMany({
      ...paging,
      orderBy,
      where: {
        isActive,
        isAvailable,
        AND: city ? [{ OR: [{ municipalityId: city }, { areas: { some: { municipalityId: city } } }] }] : [],
        OR: [{ name: match }, { email: match }, { vendorId: match }, { contactPerson: match }],
      },
    });
  return db.officer.findMany({
    ...paging,
    orderBy,
    where: {
      role: kind === 'officers' ? 'OFFICER' : 'FIELD_ENGINEER',
      municipalityId: city,
      isActive,
      suspended: status ? status === 'SUSPENDED' : undefined,
      isAvailable,
      onLeave: avail ? avail === 'ON_LEAVE' : undefined,
      OR: [
        { name: match },
        { employeeId: match },
        { email: match },
        { designation: match },
        { municipality: { postalCodes: { some: { effectiveTo: null, postalCode: match } } } },
      ],
    },
  });
}
for (const kind of kinds) {
  const path = '/' + kind;
  router.get(
    path,
    handle(async (req, res) => {
      if (!req.query.page) return sendSuccess(res, await directory(db, kind));
      const ids = await pageOfIds(kind, req.query);
      const keys = ids.slice(0, 25).map((x) => x.id);
      const items = await directory(db, kind, { in: keys });
      items.sort((a, b) => keys.indexOf(a.id) - keys.indexOf(b.id));
      sendSuccess(res, { items, more: ids.length > 25 });
    }),
  );
  router.get(
    path + '/:id',
    handle(async (req, res) => {
      const key = req.params.id;
      const [record] = await directory(db, kind, key);
      if (!record) throw new WorkflowError('Record unavailable.', 404);
      const filter =
        kind === 'municipalities'
          ? { municipalityId: key }
          : kind === 'wards'
            ? { wardId: key }
            : kind === 'officers'
              ? { OR: [{ assignedOfficerId: key }, { assignmentHistory: { some: { newOfficerId: key } } }] }
              : { workOrder: kind === 'engineers' ? { engineerId: key } : { contractorId: key } };
      const history = await db.complaint.findMany({
        where: filter,
        select: {
          complaintCode: true,
          assignedOfficerId: true,
          status: true,
          workOrder: {
            select: { code: true, startedAt: true, completedAt: true, expectedAt: true, actualCost: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      sendSuccess(res, { record, history });
    }),
  );
  const save = handle(async (req, res) => {
    const key = req.params.id;
    const { reason, updatedAt, ...body } = z
      .object({ reason: z.string().trim().min(3).max(500), updatedAt: z.string().datetime().optional() })
      .passthrough()
      .parse(req.body);
    const hash = kind === 'engineers' && !key ? await encode(opaque()) : '';
    const result = await db.$transaction(
      async (tx) => {
        await tx.$executeRaw`LOCK TABLE "Municipality","Ward","Officer","Contractor" IN SHARE ROW EXCLUSIVE MODE`;
        const before = key ? (await directory(tx, kind, key))[0] : undefined;
        if (key && (!before || before.updatedAt.toISOString() !== updatedAt))
          throw new WorkflowError('Refresh this record before editing.');
        const where = { id: key };
        const versioned =
          key &&
          body.isActive === false &&
          (kind === 'municipalities' || kind === 'wards') &&
          (
            await tx.$queryRaw<
              { ready: boolean }[]
            >`SELECT to_regclass('public."BoundaryVersion"') IS NOT NULL ready`
          )[0].ready;
        let saved: { id: string };
        if (kind === 'municipalities') {
          const data = city.strict().parse(body);
          if (
            key &&
            !data.isActive &&
            ((versioned &&
              (await tx.boundaryVersion.count({ where: { municipalityId: key, status: 'ACTIVE' } }))) ||
              (await tx.officer.count({ where: { municipalityId: key, isActive: true } })) ||
              (await tx.complaint.count({ where: { municipalityId: key, ...active } })) ||
              (await tx.workOrder.count({ where: { municipalityId: key, ...open } })))
          )
            blocked();
          saved = key
            ? await tx.municipality.update({ where, data })
            : await tx.municipality.create({ data });
        } else {
          if (
            kind !== 'officers' &&
            !(await valid(tx, {
              municipalityId: id.parse(body.municipalityId),
              wardId: id.nullish().parse(body.wardId),
            }))
          )
            throw new WorkflowError('Select an active jurisdiction.', 400);
          if (kind === 'wards') {
            const data = ward.strict().parse(body);
            if (key) {
              const old = await tx.ward.findUniqueOrThrow({ where, select: { municipalityId: true } });
              if (old.municipalityId !== data.municipalityId)
                throw new WorkflowError(
                  'Create a new ward in the other municipality to preserve jurisdiction history.',
                );
              if (
                !data.isActive &&
                ((versioned &&
                  (await tx.boundaryVersion.count({ where: { wardId: key, status: 'ACTIVE' } }))) ||
                  (await tx.officer.count({ where: { wardId: key, isActive: true } })) ||
                  (await tx.complaint.count({ where: { wardId: key, ...active } })))
              )
                blocked();
            }
            saved = key ? await tx.ward.update({ where, data }) : await tx.ward.create({ data });
          } else if (kind === 'contractors') {
            const { areaIds, ...data } = vendor.strict().parse(body);
            const extra = [...new Set(areaIds)].filter((v) => v !== data.municipalityId);
            if (
              (await tx.municipality.count({ where: { isActive: true, id: { in: extra } } })) !== extra.length
            )
              throw new WorkflowError('Invalid service areas.', 400);
            if (
              key &&
              (await tx.workOrder.count({
                where: {
                  contractorId: key,
                  ...open,
                  municipalityId: data.isActive ? { notIn: [data.municipalityId, ...extra] } : undefined,
                },
              }))
            )
              blocked();
            const create = extra.map((municipalityId) => ({ municipalityId }));
            saved = key
              ? await tx.contractor.update({
                  where,
                  data: {
                    ...data,
                    areas: {
                      deleteMany: { municipalityId: { notIn: extra } },
                      createMany: { data: create, skipDuplicates: true },
                    },
                  },
                })
              : await tx.contractor.create({ data: { ...data, areas: { create } } });
          } else {
            const input =
              kind === 'engineers' ? engineer.strict().parse(body) : employee.strict().parse(body);
            const old = key ? await tx.officer.findUniqueOrThrow({ where, select: staffFields }) : null;
            const email =
              input.email ||
              (old?.email.endsWith('@directory.invalid') ? old.email : opaque() + '@directory.invalid');
            if (await tx.admin.count({ where: { email: { equals: email, mode: 'insensitive' } } }))
              throw new WorkflowError('Email already registered.');
            if (
              old &&
              'municipalityId' in input &&
              (!input.isActive ||
                old.municipalityId !== input.municipalityId ||
                old.wardId !== (input.wardId ?? null)) &&
              (await tx.workOrder.count({ where: { engineerId: key, ...open } }))
            )
              blocked();
            if (key) {
              saved = await tx.officer.update({
                where,
                data: {
                  ...input,
                  email,
                  ...('municipalityId' in input ? { wardId: input.wardId ?? null } : {}),
                },
                select: { id: true },
              });
              if (old?.email !== email) await revoke(tx, { role: 'OFFICER', userId: key });
            } else
              saved = await tx.officer.create({
                data: { ...engineer.parse(body), email, passwordHash: hash, role: 'FIELD_ENGINEER' },
                select: { id: true },
              });
          }
        }
        const [updated] = await directory(tx, kind, saved.id);
        await tx.authEvent.create({
          data: {
            event: kind.toUpperCase() + (key ? '_UPDATED' : '_CREATED'),
            targetId: saved.id,
            actorRole: 'ADMIN',
            actorId: req.user!.userId,
            success: true,
            reason,
            previous: before ? JSON.parse(JSON.stringify(before)) : undefined,
            updated: JSON.parse(JSON.stringify(updated)),
          },
        });
        return updated;
      },
      { timeout: 15000 },
    );
    sendSuccess(res, result, key ? 200 : 201);
  });
  if (kind !== 'officers') router.post(path, save);
  router.patch(path + '/:id', save);
}
router.patch(
  '/profile',
  handle(async (req, res) => {
    const { currentPassword, ...data } = z
      .object({ ...person, currentPassword: z.string().max(128) })
      .strict()
      .parse(req.body);
    const actor = req.user!,
      where = { id: actor.userId };
    await db.$transaction(async (tx) => {
      await lock(tx, actor);
      const old = await tx.admin.findUniqueOrThrow({ where });
      if (!(await check(old.passwordHash, currentPassword)))
        throw new WorkflowError('Check your current password.', 403);
      if (await tx.officer.count({ where: { email: { equals: data.email, mode: 'insensitive' } } }))
        throw new WorkflowError('Account already exists.');
      await tx.admin.update({ where, data });
      if (old.email !== data.email) await revoke(tx, actor);
      await tx.authEvent.create({
        data: {
          actorId: where.id,
          targetId: where.id,
          actorRole: 'ADMIN',
          event: 'PROFILE_UPDATED',
          success: true,
        },
      });
    });
    sendSuccess(res, {});
  }),
);
export default router;
