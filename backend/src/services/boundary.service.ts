import GeometryFactory from 'jsts/org/locationtech/jts/geom/GeometryFactory.js';
import { z } from 'zod';
import type { PrismaClient } from '@repo/database';
import GeoJSONReader from 'jsts/org/locationtech/jts/io/GeoJSONReader.js';
import IsValidOp from 'jsts/org/locationtech/jts/operation/valid/IsValidOp.js';

import { geometry } from '@repo/shared';
export function validGeometry(input: unknown) {
  const shape = geometry.parse(input);
  if (!IsValidOp.isValid(new GeoJSONReader(new GeometryFactory()).read(shape)))
    throw Error('Invalid polygon topology');
  return shape;
}

const text = z.string().trim().min(1);
const source = { code: text, boundarySource: text, boundaryVersion: text };
const feature = z.object({
  type: z.literal('Feature'),
  crs: z.never().optional(),
  properties: z.discriminatedUnion('kind', [
    z.object({ ...source, kind: z.literal('municipality'), name: text, state: text, district: text }),
    z.object({ ...source, kind: z.literal('ward'), wardName: text, wardNumber: text }),
  ]),
  geometry: z.unknown(),
});
export async function importBoundaries(db: PrismaClient, input: unknown) {
  if (
    !process.env.TEST_DATABASE_URL ||
    process.env.TEST_DATABASE_URL !== process.env.DATABASE_URL ||
    new URL(process.env.TEST_DATABASE_URL).hostname !== '127.0.0.1'
  )
    throw Error('Use administrator Boundary Management to import drafts.');
  const collection = z
    .object({
      type: z.literal('FeatureCollection'),
      features: z.array(feature).min(1),
      crs: z.never().optional(),
    })
    .parse(input);
  const keys = new Set<string>();
  const rows = collection.features.map((f) => {
    const { code, ...props } = f.properties;
    const key = JSON.stringify([code, props.kind === 'ward' ? props.wardNumber : null]);
    if (keys.has(key)) throw Error('Duplicate boundary');
    keys.add(key);
    return { code, props, shape: validGeometry(f.geometry) };
  });
  await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`LOCK TABLE "Municipality","Ward" IN SHARE ROW EXCLUSIVE MODE`;
      for (const { code, props, shape } of rows) {
        if (props.kind !== 'municipality') continue;
        const { kind:_kind, ...metadata } = props;
        const data = { ...metadata, boundaryVerified: true, boundaryData: shape };
        await tx.municipality.upsert({ where: { code }, create: { code, ...data }, update: data });
      }
      for (const { code, props, shape } of rows) {
        if (props.kind !== 'ward') continue;
        const { kind:_kind, wardNumber, ...metadata } = props;
        const { id: municipalityId } = await tx.municipality.findUniqueOrThrow({
          where: { code },
          select: { id: true },
        });
        const data = { ...metadata, boundaryVerified: true, boundaryData: shape };
        await tx.ward.upsert({
          where: { municipalityId_wardNumber: { municipalityId, wardNumber } },
          create: { municipalityId, wardNumber, ...data },
          update: data,
        });
      }
    },
    { timeout: 60000 },
  );
}
