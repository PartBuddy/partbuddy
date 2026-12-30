/**
 * What each built feature is for and how it is loaded, written down when PartBuddy builds it (`intent.json` in the
 * project folder, main/projects/intent.ts). Only what PartBuddy built itself is known; later checks read `entries`.
 *
 * An entry is tied to the design by the tags of its faces ("F4:bore"): SolidCraft names every face after the feature
 * that made it, keeps those names through a body rename, and gives an undone feature's number to no later one
 * (measured on 0.62.0). So an entry whose tags are on no body is undone or deleted and moves to `undone`, from where a
 * redo brings it back; the body name follows the faces. A hidden body is not mirrored, so its entries wait there too.
 */

import { z } from 'zod';

import { colourLayers, hookVector, type FeatureBlock } from './blocks';
import type { HingeSpec, LatchSpec, LidSpec, LipSpec, PegSpec, ScrewSpec, SlideSpec, SnapSpec } from './mechanisms';

type Vec3 = [number, number, number];

/** How a feature is loaded or what it is for; one is added only when a check or a list treats it on its own. */
export const LOADS = [
  /** A screw is driven into it along the axis (a boss): it wedges the wall apart all round, so a boss lying in the layers splits along one. */
  'tension',
  /** A screw head presses on it along the axis (screw holes, slots, wall mounts): harmless to the layers, but the place a screw goes. */
  'clamp',
  /** An arm bends towards `direction` (snap hooks, latches): it breaks at its root when the layers cross the arm. */
  'bend',
  /** Forces across the axis (hinge pins, pegs): a pin printed standing shears along a layer. */
  'shear',
  /** A bought part goes into a pocket whose top edge is `pocketTop` (insert, nut, magnet): for a list of what to put in. */
  'insert',
  /** A thread, printed: keep it free of support. */
  'thread',
  /** A surface that mates with another part (lips, guides, dovetails, a knob's bore): keep it clean. */
  'fit',
  /** Seen (text, logo): keep it off the bed and free of support. */
  'visible',
] as const;
export type Load = (typeof LOADS)[number];

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

export const intentEntrySchema = z.object({
  /** The block or mechanism that built it. */
  kind: z.string().min(1).max(40),
  body: z.string().min(1).max(200),
  faces: z.array(z.string().min(1).max(100)).min(1).max(2000),
  /** The place in the model as it was built, in mm. */
  at: vec3,
  /** Of length 1: out of the face the feature is on, or along its line. */
  axis: vec3,
  /** The sizes it was built with, mm unless a word. */
  sizes: z.record(z.string(), z.union([z.number(), z.string()])),
  role: z.object({ load: z.enum(LOADS), direction: vec3.optional(), pocketTop: vec3.optional() }),
});
export type IntentEntry = z.infer<typeof intentEntrySchema>;
export type Intent = { entries: IntentEntry[]; undone: IntentEntry[] };

/** An entry as a build knows it before the faces are read; a place or axis it does not give is read off them. */
export type PlannedEntry = Omit<IntentEntry, 'faces' | 'at' | 'axis'> & { at?: Vec3 | undefined; axis?: Vec3 | undefined };

export type IntentFace = { name: string; centroid: Vec3; area: number; planeNormal?: Vec3 | undefined; cylinder?: { axis: Vec3 } | undefined };
export type IntentBody = { name: string; faces: readonly IntentFace[] };

export const faceTag = (name: string) => name.split(':').slice(0, 2).join(':');

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return v.map((value) => Math.round((value / length) * 1e6) / 1e6 + 0) as Vec3;
};
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const along = (a: Vec3, direction: Vec3, by: number): Vec3 => a.map((value, k) => Math.round((value + (direction[k] ?? 0) * by) * 1000) / 1000 + 0) as Vec3;
const apart = (a: Vec3, b: Vec3) => Math.hypot(...minus(a, b));

/** The way out of the face, from the new faces: the widest cylinder's axis, turned by where it lies; else the widest flat one's normal. */
function axisOf(faces: readonly IntentFace[], at: Vec3, raised: boolean): Vec3 | null {
  const widest = [...faces].sort((a, b) => b.area - a.area);
  const round = widest.find((face) => face.cylinder);
  if (round?.cylinder) {
    const axis = unit(round.cylinder.axis);
    const side = minus(round.centroid, at).reduce((sum, value, k) => sum + value * (axis[k] ?? 0), 0);
    // A boss stands out of the face, a hole goes into it.
    return (raised ? side : -side) < -1e-6 ? (axis.map((value) => 0 - value) as Vec3) : axis;
  }
  const flat = widest.find((face) => face.planeNormal);
  return flat?.planeNormal ? unit(flat.planeNormal) : null;
}

/** The planned entries with the faces the build made (`features`, its timeline numbers); one that made none is left out. */
export function builtEntries(planned: readonly PlannedEntry[], bodies: readonly IntentBody[], features: ReadonlySet<number>): IntentEntry[] {
  return planned.flatMap((entry) => {
    const places = planned.flatMap((other) => (other.body === entry.body && other.at ? [other.at] : []));
    // Several of one kind on a body (a row of holes): each new face belongs to the nearest place.
    const faces = (bodies.find((body) => body.name === entry.body)?.faces ?? []).filter(
      (face) => features.has(Number(/^F(\d+):/.exec(face.name)?.[1])) && (!entry.at || places.every((place) => apart(face.centroid, entry.at as Vec3) <= apart(face.centroid, place) + 1e-9)),
    );
    if (faces.length === 0) return [];
    const at = entry.at ?? (([0, 1, 2] as const).map((k) => Math.round((faces.reduce((sum, face) => sum + face.centroid[k], 0) / faces.length) * 1000) / 1000) as Vec3);
    const axis = entry.axis ? unit(entry.axis) : axisOf(faces, at, entry.kind === 'boss');
    if (!axis) return [];
    // A boss holds its insert at its top, not at its foot.
    const role = entry.kind === 'boss' ? { ...entry.role, pocketTop: along(at, axis, Number(entry.sizes.height)) } : entry.role;
    return [{ ...entry, at, axis, role, faces: [...new Set(faces.map((face) => faceTag(face.name)))] }];
  });
}

/**
 * How many entries wait in `undone`, the latest set aside first. Without an end the list grows with every deleted
 * feature and is read and compared after each step. A redo only reaches back to what was just undone; 200 is as many
 * as one print check takes, far above one undo run or the features of a hidden body.
 */
export const UNDONE_LIMIT = 200;

/**
 * The entries as the design is now: in `entries` those whose faces are on a body, on that body; the rest in `undone`.
 * `dropped` gets what no longer fits there: a hidden body that comes back would miss it without a word.
 */
export function followDesign(intent: Intent, bodies: readonly IntentBody[], dropped: (entries: readonly IntentEntry[]) => void = () => undefined): Intent {
  const next: Intent = { entries: [], undone: [] };
  const tags = bodies.map((body) => ({ name: body.name, tags: new Set(body.faces.map((face) => faceTag(face.name))) }));
  for (const entry of [...intent.entries, ...intent.undone]) {
    const holds = (body: (typeof tags)[number]) => entry.faces.some((tag) => body.tags.has(tag));
    const body = tags.find((other) => other.name === entry.body && holds(other)) ?? tags.find(holds);
    if (body) next.entries.push({ ...entry, body: body.name });
    else next.undone.push(entry);
  }
  const cut = next.undone.splice(UNDONE_LIMIT);
  if (cut.length > 0) dropped(cut);
  return next;
}

/** A function block's entries, one per point. */
export function plannedBlock(block: FeatureBlock): PlannedEntry[] {
  const kind = block.block;
  const places = [block.point, ...('more' in block ? (block.more ?? []) : [])];
  const normal = 'normal' in block ? block.normal : undefined;
  const entry = (load: Load, sizes: PlannedEntry['sizes'], role: Partial<PlannedEntry['role']> = {}, body = block.body): PlannedEntry[] =>
    places.map((at) => ({ kind, body, at, axis: normal, sizes, role: { load, ...role, ...(load === 'insert' ? { pocketTop: at } : {}) } }));
  switch (block.block) {
    case 'tappedHole':
      return entry('thread', { size: block.size, ...(block.depth ? { depth: block.depth } : {}) });
    case 'screwHole':
      return entry('clamp', { size: block.size, head: block.head, fit: block.fit });
    case 'insertSeat':
      return entry('insert', { size: block.size, diameter: block.diameter, depth: block.depth });
    case 'nutTrap':
      return entry('insert', { size: block.size, flats: block.flats, depth: block.depth });
    case 'boss':
      return entry('tension', { size: block.size, diameter: block.diameter, height: block.height });
    case 'slot':
      return entry('clamp', { size: block.size, length: block.length, width: block.width });
    case 'text':
      return entry('visible', { height: block.height, depth: block.depth, mode: block.mode });
    case 'logo': {
      // Built up in colours, the drawing is bodies of its own.
      const layers = block.mode === 'emboss' ? colourLayers(block) : [];
      return entry('visible', { width: block.width, depth: block.depth, mode: block.mode }, {}, layers.length > 1 ? layers[0]?.body : undefined);
    }
    case 'lip':
      return entry('fit', { type: block.type, width: block.width, height: block.height, gap: block.gap });
    case 'snapFit':
      return entry('bend', { length: block.length, thickness: block.thickness, width: block.width, catchDepth: block.catchDepth }, { direction: hookVector(block.point, block.normal, block.hook) });
  }
}

/** The blocks only the assistant has (keyhole, woodScrew, magnet, knob), from the arguments their builder accepted. */
export function plannedExtra(args: Record<string, unknown>): PlannedEntry[] {
  const kind = String(args.block);
  const body = String(args.body).trim();
  const places = [args.point, ...(Array.isArray(args.more) ? (args.more as unknown[]) : [])] as Vec3[];
  const sizes = Object.fromEntries(
    ['screw', 'diameter', 'height', 'hold', 'shaft', 'shaftDiameter'].flatMap((key) => (typeof args[key] === 'number' || typeof args[key] === 'string' ? [[key, args[key]]] : [])),
  );
  const load: Load = kind === 'magnet' ? 'insert' : kind === 'knob' ? 'fit' : 'clamp';
  // A knob without a normal points its shaft up.
  const axis = (args.normal ?? (kind === 'knob' ? [0, 0, 1] : undefined)) as Vec3 | undefined;
  return places.map((at) => ({ kind, body, at, axis, sizes, role: { load, ...(load === 'insert' ? { pocketTop: at } : {}) } }));
}

export type MechanismSpec = HingeSpec | SlideSpec | LipSpec | ScrewSpec | LidSpec | SnapSpec | PegSpec | LatchSpec | { fixed: string; moving: string; name: string };

/** A mechanism's entries: one for each body and place that carries a load or mates. */
export function plannedMechanism(kind: string, shape: unknown, spec: MechanismSpec): PlannedEntry[] {
  const entry = (body: string, load: Load, sizes: PlannedEntry['sizes'] = {}, place: { at?: Vec3; axis?: Vec3 | undefined; direction?: Vec3; pocketTop?: Vec3 } = {}): PlannedEntry => {
    const { at, axis, ...role } = place;
    return { kind, body, at, axis, sizes, role: { load, ...role } };
  };
  const both = (load: Load, sizes: PlannedEntry['sizes'], place: { at?: Vec3; axis?: Vec3 } = {}) => [entry(spec.fixed, load, sizes, place), entry(spec.moving, load, sizes, place)];
  const line = ({ from, to }: { from: Vec3; to: Vec3 }) => ({ at: along(from, minus(to, from), 0.5), axis: unit(minus(to, from)) });
  switch (kind) {
    case 'hinge': {
      const hinge = spec as HingeSpec;
      return both('shear', { diameter: hinge.diameter, gap: hinge.gap, knuckles: hinge.knuckles }, line(hinge));
    }
    case 'slide':
      return both('fit', { gap: (spec as SlideSpec).gap }, line(spec as SlideSpec));
    case 'closure':
      return both('fit', {}, { axis: [0, 0, (spec as LipSpec).up] });
    case 'lid': {
      const lid = spec as LidSpec;
      return both('thread', { diameter: lid.diameter, gap: lid.gap }, { at: lid.centre, axis: [0, 0, 1] });
    }
    case 'screw': {
      const screw = spec as ScrewSpec;
      const down = minus(screw.to, screw.from);
      const axis = unit(minus(screw.from, screw.to));
      const sizes = { size: screw.size, head: screw.head };
      return [screw.from, ...screw.more].flatMap((from) => {
        const meet = along(from, down, 1);
        return [
          entry(screw.moving, 'clamp', sizes, { at: from, axis }),
          entry(screw.fixed, screw.thread === 'insert' ? 'insert' : 'thread', sizes, { at: meet, axis, ...(screw.thread === 'insert' ? { pocketTop: meet } : {}) }),
        ];
      });
    }
    case 'snap': {
      const snap = spec as SnapSpec;
      const { length, thickness, width } = snap.hook;
      return [snap.from, ...snap.more].map((at) => entry(snap.fixed, 'bend', { length, thickness, width }, { at, axis: snap.up, direction: unit(snap.toward) }));
    }
    case 'latch': {
      const latch = spec as LatchSpec;
      return [
        entry(latch.moving, 'bend', { width: latch.width, thickness: latch.arm.thick }, { at: latch.from, axis: latch.up, direction: unit(latch.out) }),
        entry(latch.fixed, 'fit', { width: latch.width }, { at: latch.from, axis: latch.out }),
      ];
    }
    case 'plug': {
      if (shape === 'dovetail') return both('fit', { gap: (spec as SlideSpec).gap }, line(spec as SlideSpec));
      if (shape === 'tabs') return both('fit', {});
      const peg = spec as PegSpec;
      const { axis } = line(peg);
      return [peg.from, ...peg.more].map((at) => entry(peg.fixed, 'shear', { diameter: peg.diameter, gap: peg.gap }, { at, axis }));
    }
    default:
      return [];
  }
}
