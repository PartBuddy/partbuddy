import { z } from 'zod';

import { measurePlaceSchema, placeWishSchema } from './measurePlace';

/**
 * 3D scans of the open project: templates to look at, measure and fit parts to. A scan is a file of the project and
 * never a body of the design (main/projects/scans.ts).
 */

export const SCAN_EXTENSIONS = ['ply', 'stl', 'obj', '3mf'] as const;
/** Units a scan may be in; only a 3MF states its own, and is read in millimetres. */
export const MESH_UNITS = ['mm', 'in', 'cm', 'm'] as const;
export type MeshUnit = (typeof MESH_UNITS)[number];
/** Millimetres in one unit. */
export const UNIT_MM: Record<MeshUnit, number> = { mm: 1, in: 25.4, cm: 10, m: 1000 };

export const scanIdSchema = z.string().regex(/^scan-[a-z0-9]{1,24}$/);
/**
 * The control measure: a size the user took on the real part and the same one in the scan, in mm; `scaled` when the scan
 * was then brought to it: by an even `layer` (mm a side) taken off its surface where there is one, else by its scale. `told`: two
 * sizes told how much of each it was, the `scale` with the layer; without it that was assumed from one. `skipped`: the user goes on without, and the scale stays unchecked. `stated`:
 * the file names its unit (a 3MF), so there is nothing to check.
 */
export const scanControlSchema = z.union([z.object({ scan: z.number().positive(), real: z.number().positive(), scaled: z.literal(true).optional(), layer: z.number().optional(), told: z.literal(true).optional(), scale: z.number().positive().optional() }).strict(), z.literal('skipped'), z.literal('stated')]);
export type ScanControl = z.infer<typeof scanControlSchema>;
/** From this share on a scan's scale is off rather than its surface noisy. */
export const CONTROL_LIMIT = 0.005;

const scanPartSchema = z.union([z.number().int().nonnegative(), z.literal('all')]);
export const scanSettleSchema = z.object({ id: scanIdSchema, size: z.tuple([z.number(), z.number(), z.number()]), part: scanPartSchema.optional() }).strict();

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
/**
 * The body a scan goes along with once it is turned or moved (scan/follow.ts): the faces of the one fitted to it as they lay
 * then (`FaceMark`), and where the scan lay at that moment, if not where its file puts it.
 */
const pose = z.array(z.number()).length(16);
/** A step of the timeline that turned or moved bodies; `motion` column by column, null where its sizes hang on parameters. */
export const bodyMovesSchema = z.array(z.object({ bodies: z.array(z.string().max(200)).max(500), motion: pose }).strict().nullable()).max(50);
export type BodyMove = NonNullable<z.infer<typeof bodyMovesSchema>[number]>;
const scanPlaceSchema = z
  .object({
    faces: z.array(z.object({ name: z.string().max(1000), area: z.number(), centroid: vec3, normal: vec3.optional() }).strict()).min(1).max(100),
    at: pose.optional(),
    /** The body with the faces, by name: it may change so much that none of them is left. */
    body: z.string().max(200).optional(),
    /** The body it was put into to be seen there (scanSeat.ts), by name; the user can take it out again. */
    seated: z.string().max(200).optional(),
  })
  .strict();
export const scanFollowsSchema = scanPlaceSchema.extend({
  /** What held before it was put in, latest first: its places in that body as it was then, for undo, and what it goes along with once taken out. */
  earlier: z.array(scanPlaceSchema).max(5).optional(),
});
export type ScanFollows = z.infer<typeof scanFollowsSchema>;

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
    /** The user hid it, or it was joined into another scan. */
    hidden: z.literal(true).optional(),
    /** Of a 3MF with several parts: the chosen one by its place in the file, or all of them. */
    part: scanPartSchema.optional(),
    follows: scanFollowsSchema.optional(),
    /** What it was called before others were merged into it; empty once the user named the whole. */
    was: z.string().max(200).optional(),
  })
  .strict();
export type ScanEntry = z.infer<typeof scanEntrySchema>;
/** More scans than anyone fits one part to; each takes hundreds of megabytes in the view. */
export const MAX_SCANS = 20;
export const scanListSchema = z.array(scanEntrySchema).max(MAX_SCANS);

/** The most bytes of a hull sent to be cut: 84 and 50 for each of its triangles, some 11,000 at most (scanHull.ts). */
export const MAX_HULL_BYTES = 2 * 1024 * 1024;
/** The most bytes of a picture for the assistant; a sheet of all sides has some 200,000. */
export const MAX_SCAN_PICTURE_BYTES = 3 * 1024 * 1024;
/** The most bytes of a missing piece, some 600,000 triangles; one of a few centimetres has 20,000. */
export const MAX_PIECE_BYTES = 30 * 1024 * 1024;
/** Cutting the hull out of a body: `revision` is the design's with the pocket in it; `timeout` when SolidCraft had to be ended, the design then is as before. */
export const pocketResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), revision: z.number() }).strict(),
  z.object({ ok: z.literal(false), reason: z.enum(['timeout', 'refused']), detail: z.string().max(500) }).strict(),
]);
export type PocketResult = z.infer<typeof pocketResultSchema>;

/** A piece taken into the design as a mesh body. */
export const pieceResultSchema = z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), body: z.string() }).strict(), z.object({ ok: z.literal(false), detail: z.string().max(500) }).strict()]);
export type PieceResult = z.infer<typeof pieceResultSchema>;

const point2 = z.tuple([z.number(), z.number()]);
const guess = z.literal(true).optional();
export const sketchCurveSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('line'), from: point2, to: point2, guess }).strict(),
  z.object({ kind: z.literal('arc'), from: point2, through: point2, to: point2, guess }).strict(),
  z.object({ kind: z.literal('circle'), centre: point2, radius: z.number().positive(), guess }).strict(),
]);
/**
 * A cut through a scan to keep as a sketch of the design: closed loops on the plane at `at` mm across an axis, in the other
 * two coordinates. `extrude`: also made into a body between two places on that axis.
 */
export const scanSketchSchema = z
  .object({
    axis: z.enum(['x', 'y', 'z']),
    at: z.number(),
    loops: z.array(z.array(sketchCurveSchema).min(1).max(1500)).min(1).max(50),
    extrude: z.object({ from: z.number(), to: z.number() }).strict().refine(({ from, to }) => to - from >= 0.01, 'nothing between from and to').nullable(),
  })
  .strict();
export type ScanSketchRequest = z.infer<typeof scanSketchSchema>;
/** `profiles`: the closed areas SolidCraft sees in the sketch; `body` when one was made. */
export const scanSketchResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), sketch: z.string(), body: z.string().nullable(), profiles: z.number() }).strict(),
  z.object({ ok: z.literal(false), detail: z.string().max(500) }).strict(),
]);
export type ScanSketchResult = z.infer<typeof scanSketchResultSchema>;

const loops2 = z.array(z.array(sketchCurveSchema).min(1).max(1500)).max(MAX_SCANS);
/**
 * A flat insert the scanned tools drop into: a block of `size` from `corner` on, `height` mm tall, with a pocket `depth` deep
 * whose floor is at `bottom`, and troughs for the fingers. Something is left under both.
 */
export const scanInsertSchema = z
  .object({ corner: point2, size: z.tuple([z.number().positive().max(2000), z.number().positive().max(2000)]), bottom: z.number(), height: z.number().positive().max(500), depth: z.number().positive(), pockets: loops2.min(1), grips: loops2, gripDepth: z.number().positive() })
  .strict()
  .refine(({ height, depth, grips, gripDepth }) => height > depth && (grips.length === 0 || height > gripDepth), 'no floor is left');
export type ScanInsertRequest = z.infer<typeof scanInsertSchema>;
export const scanInsertResultSchema = z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), body: z.string(), revision: z.number() }).strict(), z.object({ ok: z.literal(false), detail: z.string().max(500) }).strict()]);
export type ScanInsertResult = z.infer<typeof scanInsertResultSchema>;

/** A free form of the scan: the place clicked on it, the axis to cut across instead of its own course, and the stretch of it in mm. */
export interface FormAsk {
  point: [number, number, number];
  axis: 0 | 1 | 2 | null;
  from?: number | undefined;
  to?: number | undefined;
  /** Fewer sections, spread evenly: for a form SolidCraft refused. */
  calm?: boolean | undefined;
}
const ringsSchema = z.array(z.object({ origin: vec3, x: vec3, y: vec3, points: z.array(point2).min(8).max(64) }).strict()).min(3).max(50);
/** A free form of a scan as the rings to loft a body through, each on its own plane (geometry's scanFreeform.ts). */
export const scanFreeformSchema = z.object({ rings: ringsSchema }).strict();
/** Which free form is meant: a place on it, the axis to cut across instead of its own course, and the stretch of it in mm. */
const formAskSchema = z.object({ point: vec3, axis: z.enum(['x', 'y', 'z']).optional(), from: z.number().optional(), to: z.number().optional(), calm: z.literal(true).optional() }).strict();
export type ScanFreeformRequest = z.infer<typeof scanFreeformSchema>;
/** `timeout`: SolidCraft had to be ended, the design then is as before. */
export const scanFreeformResultSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), body: z.string(), revision: z.number() }).strict(),
  z.object({ ok: z.literal(false), reason: z.enum(['timeout', 'refused']), detail: z.string().max(500) }).strict(),
]);
export type ScanFreeformResult = z.infer<typeof scanFreeformResultSchema>;
export const SCAN_SIDES = ['front', 'right', 'back', 'left', 'top', 'bottom'] as const;
export type ScanSide = (typeof SCAN_SIDES)[number];
/** What the assistant's tool asks of the view, which holds the scans' triangles (main/agents/scanTool.ts). */
export const scanAskSchema = z.discriminatedUnion('ask', [
  /** No scan: how bodies of the design stand, for `partbuddy_tipping`; the view has their meshes too. */
  z.object({ ask: z.literal('standing'), bodies: z.array(z.string().max(200)).min(1).max(50), revision: z.number() }).strict(),
  /** No scan either: how far the bodies reach each of these ways (unit directions), for standing.ts. */
  z.object({ ask: z.literal('reach'), bodies: z.array(z.string().max(200)).min(1).max(50), revision: z.number(), ways: z.array(vec3).min(1).max(20) }).strict(),
  z.object({ ask: z.literal('sizes') }).strict(),
  /** No scan either: where on the bodies and scans the sizes of a measuring sheet are taken (questions.ts). */
  z.object({ ask: z.literal('places'), wishes: z.array(placeWishSchema).min(1).max(32), revision: z.number() }).strict(),
  /** Waits until the scans lie where the design of this `revision` puts them. */
  z.object({ ask: z.literal('settled'), revision: z.number() }).strict(),
  z.object({ ask: z.literal('faces'), scan: scanIdSchema, point: vec3.optional() }).strict(),
  z.object({ ask: z.literal('section'), scan: scanIdSchema, axis: z.enum(['x', 'y', 'z']), at: z.number() }).strict(),
  /** `revision`: the design's the body is measured in, which the view may show a moment later. */
  z.object({ ask: z.literal('deviation'), scan: scanIdSchema, body: z.string().max(200), revision: z.number(), /** Only of what this free form stands for. */ form: formAskSchema.optional() }).strict(),
  z.object({ ask: z.literal('freeform'), scan: scanIdSchema, form: formAskSchema }).strict(),
  /** The scan drawn from one side, or a sheet of all. */
  z.object({ ask: z.literal('picture'), scan: scanIdSchema, side: z.enum(SCAN_SIDES).optional() }).strict(),
  /** Looks for what broke off at `at` and shows the proposals to the user. */
  z.object({ ask: z.literal('restore'), scan: scanIdSchema, at: vec3 }).strict(),
  /** Puts the scan into `body` as it sits there, or, without one, back to where it was scanned. */
  z.object({ ask: z.literal('seat'), scan: scanIdSchema, into: z.object({ body: z.string().max(200), revision: z.number(), up: vec3, front: vec3, point: vec3 }).strict().nullable() }).strict(),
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
/** Why a free form is followed no further (geometry's `FreeformEnd`). */
const FORM_ENDS = ['ends', 'parts', 'step', 'hole', 'ring', 'cut'] as const;
export const scanAnswers = {
  standing: z.object({ base: z.array(point2).min(1), bottom: z.number(), bodies: z.array(z.object({ centre: vec3, volume: z.number().positive(), surface: z.number().positive() })).min(1).max(50) }),
  reach: z.array(z.number()).min(1).max(20),
  settled: z.null(),
  /** In the order asked; `miss`: why there is none, for the assistant. */
  places: z.array(z.union([measurePlaceSchema, z.object({ miss: z.string().max(1000) }).strict()])).max(32),
  /** `putBack`: where what broke off was put back, so the scan there was never scanned. `seated`: the body it is shown sitting in now. `lost`: its body changed so much that where the scan belongs is not known. */
  sizes: z.array(z.object({ id: scanIdSchema, min: vec3, max: vec3, triangles: z.number(), putBack: z.array(z.object({ min: vec3, max: vec3 })), seated: z.string().optional(), lost: z.literal(true).optional() })).max(MAX_SCANS),
  /** `open`: the side of the whole part nothing was scanned of. `designed`: the mesh of a CAD program, not a scan (scanCad.ts). */
  faces: z.object({
    faces: z.array(z.object({ surface: surfaceSchema, point: vec3, spread: z.number(), hollow: z.boolean(), round: z.number(), area: z.number().optional(), putBack: z.number() })).max(50),
    open: z.object({ facing: vec3, area: z.number() }).nullable(),
    designed: z.boolean(),
    /** How far (degrees) the whole scan leans from standing straight. */
    lean: z.number().optional(),
  }),
  section: z.object({
    loops: z.array(z.object({ curves: z.array(sketchCurveSchema).max(1500), gaps: z.array(z.object({ from: point2, to: point2, length: z.number() })).max(500) })).max(50),
    stray: z.number(),
    usual: z.number(),
    designed: z.boolean(),
    putBack: z.array(z.object({ min: point2, max: point2 })),
  }),
  freeform: z
    .object({ rings: ringsSchema, length: z.number(), from: z.number(), to: z.number(), ends: z.tuple([z.enum(FORM_ENDS), z.enum(FORM_ENDS)]), bridged: z.array(z.object({ from: z.number(), to: z.number() })).max(50), usual: z.number(), worst: z.object({ at: vec3, off: z.number() }).nullable(), designed: z.boolean() })
    .nullable(),
  restore: z
    .array(z.object({ source: z.union([z.object({ kind: z.literal('mirror') }), z.object({ kind: z.literal('turn'), count: z.number().nullable() })]), share: z.number(), min: vec3, max: vec3 }))
    .max(3),
  deviation: z
    .object({ middle: z.number(), usual: z.number(), within: z.object({ tenth: z.number(), quarter: z.number() }), apart: z.number(), worst: z.array(z.object({ at: vec3, off: z.number(), area: z.number(), facing: vec3 })).max(20) })
    .nullable(),
  picture: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 0 && bytes.length <= MAX_SCAN_PICTURE_BYTES, 'not a picture'),
  /** The box it then has; null where it comes to rest nowhere near. */
  seat: z.object({ min: vec3, max: vec3, moved: z.number(), turned: z.number(), least: z.number() }).nullable(),
  hull: z.object({ stl: z.instanceof(Uint8Array).refine((bytes) => bytes.length > 84 && bytes.length <= MAX_HULL_BYTES, 'not a hull'), step: z.number(), filled: z.number() }),
  room: z.object({ least: z.number(), low: z.number(), tight: z.number() }).nullable(),
} as const;
export type ScanAnswer<K extends ScanAsk['ask']> = z.infer<(typeof scanAnswers)[K]>;
/** The view's answer; `result` is checked against the question (ScanDesk). */
export const scanAnswerSchema = z.object({ id: z.number().int(), answer: z.discriminatedUnion('ok', [z.object({ ok: z.literal(true), result: z.unknown() }).strict(), z.object({ ok: z.literal(false), message: z.string().max(1000) }).strict()]) }).strict();
