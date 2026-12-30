import { z } from 'zod';

/**
 * 3D scans of the open project: templates to look at, measure and fit parts to. A scan is a file of the project and
 * never a body of the design (main/projects/scans.ts).
 */

export const SCAN_EXTENSIONS = ['ply', 'stl', 'obj'] as const;
/** Units a scan may be in; no scan format states one. */
export const MESH_UNITS = ['mm', 'in', 'cm', 'm'] as const;
export type MeshUnit = (typeof MESH_UNITS)[number];
/** Millimetres in one unit. */
export const UNIT_MM: Record<MeshUnit, number> = { mm: 1, in: 25.4, cm: 10, m: 1000 };

export const scanIdSchema = z.string().regex(/^scan-[a-z0-9]{1,24}$/);
/**
 * The control measure: a size the user took on the real part and the same one in the scan, in mm; `scaled` when the scan
 * was then brought to it. `skipped`: the user goes on without, and the scale stays unchecked.
 */
export const scanControlSchema = z.union([z.object({ scan: z.number().positive(), real: z.number().positive(), scaled: z.literal(true).optional() }).strict(), z.literal('skipped')]);
export type ScanControl = z.infer<typeof scanControlSchema>;
/** From this share on a scan's scale is off rather than its surface noisy. */
export const CONTROL_LIMIT = 0.005;

export const scanEntrySchema = z
  .object({
    id: scanIdSchema,
    name: z.string().trim().min(1).max(200),
    format: z.enum(SCAN_EXTENSIONS),
    /** Null until its size was looked at once (`scan:settle-unit`). */
    unit: z.enum(MESH_UNITS).nullable(),
    /** It was cleaned or turned: `<id>.edited.ply`, in millimetres, is shown in place of the scanner's file. */
    edited: z.literal(true).optional(),
    control: scanControlSchema.optional(),
  })
  .strict();
export type ScanEntry = z.infer<typeof scanEntrySchema>;
/** More scans than anyone fits one part to; each takes hundreds of megabytes in the view. */
export const MAX_SCANS = 20;
export const scanListSchema = z.array(scanEntrySchema).max(MAX_SCANS);

/** The most bytes of a hull sent to be cut: 84 and 50 for each of its triangles, some 11,000 at most (scanHull.ts). */
export const MAX_HULL_BYTES = 2 * 1024 * 1024;
/** Cutting the hull out of a body: `revision` is the design's with the pocket in it; `timeout` when SolidCraft had to be ended, the design then is as before. */
export const pocketResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), revision: z.number() }).strict(),
  z.object({ ok: z.literal(false), reason: z.enum(['timeout', 'refused']), detail: z.string().max(500) }).strict(),
]);
export type PocketResult = z.infer<typeof pocketResultSchema>;

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
/** What the assistant's tool asks of the view, which holds the scans' triangles (main/agents/scanTool.ts). */
export const scanAskSchema = z.discriminatedUnion('ask', [
  z.object({ ask: z.literal('sizes') }).strict(),
  z.object({ ask: z.literal('faces'), scan: scanIdSchema, point: vec3.optional() }).strict(),
  z.object({ ask: z.literal('section'), scan: scanIdSchema, axis: z.enum(['x', 'y', 'z']), at: z.number() }).strict(),
  z.object({ ask: z.literal('hull'), scan: scanIdSchema, clearance: z.number().positive(), opening: vec3 }).strict(),
  /** `revision`: the design's with the pocket in it, which the view may show a moment later. */
  z.object({ ask: z.literal('room'), scan: scanIdSchema, body: z.string().max(200), clearance: z.number().positive(), revision: z.number() }).strict(),
]);
export type ScanAsk = z.infer<typeof scanAskSchema>;

const surfaceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('plane'), origin: vec3, normal: vec3 }),
  z.object({ kind: z.literal('cylinder'), origin: vec3, axis: vec3, radius: z.number() }),
  z.object({ kind: z.literal('sphere'), origin: vec3, radius: z.number() }),
  z.object({ kind: z.literal('cone'), origin: vec3, axis: vec3, half: z.number() }),
]);
export const scanAnswers = {
  sizes: z.array(z.object({ id: scanIdSchema, min: vec3, max: vec3, triangles: z.number() })).max(MAX_SCANS),
  faces: z.array(z.object({ surface: surfaceSchema, point: vec3, spread: z.number(), hollow: z.boolean(), round: z.number(), area: z.number().optional() })).max(50),
  section: z.array(z.object({ points: z.array(z.tuple([z.number(), z.number()])).max(200), closed: z.boolean(), length: z.number(), stray: z.number() })).max(50),
  hull: z.object({ stl: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 84 && bytes.length <= MAX_HULL_BYTES, 'not a hull'), step: z.number(), filled: z.number() }),
  room: z.object({ least: z.number(), low: z.number(), tight: z.number() }).nullable(),
} as const;
export type ScanAnswer<K extends ScanAsk['ask']> = z.infer<(typeof scanAnswers)[K]>;
/** The view's answer; `result` is checked against the question (ScanDesk). */
export const scanAnswerSchema = z.object({ id: z.number().int(), answer: z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), result: z.unknown() }).strict(), z.object({ ok: z.literal(false), message: z.string().max(1000) }).strict()]) }).strict();
