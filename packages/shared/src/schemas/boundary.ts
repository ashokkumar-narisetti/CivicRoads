import { z } from 'zod';
const ring = z
  .array(z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]))
  .min(4, 'Add three vertices and close each ring')
  .refine(
    (points) => points.length >= 4 && points[0].every((value, i) => value === points.at(-1)![i]),
    'Close each ring',
  );
const polygon = z.array(ring).min(1);
export const geometry = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('Polygon'), coordinates: polygon, crs: z.never().optional() }),
    z.object({
      type: z.literal('MultiPolygon'),
      coordinates: z.array(polygon).min(1),
      crs: z.never().optional(),
    }),
  ])
  .superRefine((g, ctx) => {
    const rings = g.type === 'Polygon' ? g.coordinates : g.coordinates.flat();
    if (rings.reduce((sum, r) => sum + r.length, 0) > 10000)
      ctx.addIssue({ code: 'custom', message: 'Maximum 10000 positions' });
    if (rings.some((r) => r.some(([x], i) => i > 0 && Math.abs(r[i - 1][0] - x) > 180)))
      ctx.addIssue({ code: 'custom', message: 'Split at the antimeridian' });
  });
export type AreaGeometry =
  | { type: 'Polygon'; coordinates: [number, number][][] }
  | { type: 'MultiPolygon'; coordinates: [number, number][][][] };
export const boundaryTarget = z.object({
  municipalityId: z.string().min(1).max(100),
  wardId: z.string().min(1).max(100).nullish(),
  category: z.enum(['ADMIN_DEFINED', 'DEMO', 'OFFICIAL']),
  geometry,
});
export const draft = boundaryTarget.extend({
  description: z.string().trim().min(3).max(500),
  reason: z.string().trim().min(3).max(500),
  reference: z.string().trim().max(500).optional(),
  documentDate: z.string().date().optional(),
  basedOnId: z.string().min(1).max(120).optional(),
});
export function parseGeoJSON(input: unknown) {
  const feature = z.object({
    type: z.literal('Feature'),
    crs: z.never().optional(),
    geometry,
    properties: z.record(z.string(), z.unknown()).nullish(),
  });
  const rows =
    (input as any)?.type === 'FeatureCollection'
      ? z.object({ crs: z.never().optional(), features: z.array(feature).min(1).max(25) }).parse(input)
          .features
      : [
          (input as any)?.type === 'Feature'
            ? feature.parse(input)
            : { geometry: geometry.parse(input), properties: null },
        ];
  let total = 0;
  return rows.map((row) => {
    const g = row.geometry;
    total += (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()).reduce((n, r) => n + r.length, 0);
    if (total > 10000) throw Error('Maximum 10000 positions per file');
    return { geometry: g as unknown as AreaGeometry, fields: Object.keys(row.properties ?? {}).slice(0, 50) };
  });
}
