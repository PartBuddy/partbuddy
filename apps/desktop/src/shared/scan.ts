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

/**
 * What a scan adds to the room of a printed fit, per side in mm: a scanner's own error of some 0.1 to 0.2 mm and the hull's
 * steps. Own choice, not printed yet: with PLA's fits it gives 0.3, 0.4 and 0.5 mm.
 */
export const SCAN_ROOM = 0.25;
export const POCKET_FITS = { tight: 'clamp', fitting: 'push', loose: 'slide' } as const;
export type PocketFit = keyof typeof POCKET_FITS;
