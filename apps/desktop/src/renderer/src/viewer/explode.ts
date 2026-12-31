import type { PlayStep } from '../../../shared/assembly';

/**
 * Exploded view and assembly playback (F7, viewport CAD round 2026-11-07): where each body stands
 * when the parts are pulled apart along the directions they are joined in, and at any moment of the
 * animated assembly. Both read the assembly order (the assistant's, or the one proposed from the
 * geometry), so the explosion is the assembly run backwards. Pure, so tests run without WebGL.
 */

export type Vec3 = [number, number, number];
export interface Box {
  min: Vec3;
  max: Vec3;
}

const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

function union(boxes: readonly (Box | undefined)[]): Box | null {
  let result: Box | null = null;
  for (const box of boxes) {
    if (!box) continue;
    result = result
      ? { min: [0, 1, 2].map((i) => Math.min(result?.min[i] ?? 0, box.min[i] ?? 0)) as Vec3, max: [0, 1, 2].map((i) => Math.max(result?.max[i] ?? 0, box.max[i] ?? 0)) as Vec3 }
      : { min: [...box.min], max: [...box.max] };
  }
  return result;
}

const plus = (a: Vec3, b: Vec3, factor = 1): Vec3 => [a[0] + b[0] * factor, a[1] + b[1] * factor, a[2] + b[2] * factor];
const shifted = (box: Box, by: Vec3): Box => ({ min: plus(box.min, by), max: plus(box.max, by) });

/** How far a box reaches along a unit direction, and how far against it. */
const reach = (box: Box, d: Vec3): number => [0, 1, 2].reduce((sum, i) => sum + Math.max((d[i] ?? 0) * (box.min[i] ?? 0), (d[i] ?? 0) * (box.max[i] ?? 0)), 0);
const back = (box: Box, d: Vec3): number => -reach(box, [-d[0], -d[1], -d[2]]);

/** Whether two boxes overlap seen along a unit direction, so one would run into the other on its way out. */
const inTheWay = (a: Box, b: Box, d: Vec3) => [0, 1, 2].every((i) => Math.abs(d[i] ?? 0) >= 0.5 || ((a.min[i] ?? 0) < (b.max[i] ?? 0) && (b.min[i] ?? 0) < (a.max[i] ?? 0)));

/** The gap between parts pulled apart: a share of the whole assembly's diagonal. */
function gapOf(boxes: ReadonlyMap<string, Box>): number {
  const all = union([...boxes.values()]);
  return all ? Math.hypot(all.max[0] - all.min[0], all.max[1] - all.min[1], all.max[2] - all.min[2]) * 0.08 : 5;
}

/** How far `moved` goes along `out` until it stands clear of everything on that way, at least `least`. */
const clearance = (moved: readonly Box[], others: readonly Box[], out: Vec3, gap: number, least: number): number =>
  Math.max(least, ...moved.flatMap((box) => others.filter((other) => inTheWay(box, other, out)).map((other) => reach(other, out) - back(box, out) + gap)));

/** What stands in place when step `k` plays: the parts of the steps before it, without a sub-assembly that waits outside for its own step. */
function standing(steps: readonly PlayStep[], k: number, joins: ReadonlyMap<string, number>): string[] {
  const step = steps[k];
  if (!step) return [];
  const waits = (body: string, group: string | null) => group !== step.group && (joins.get(body) ?? -1) > k;
  const names = steps.slice(0, k).flatMap((earlier) => earlier.bodies.filter((body) => !waits(body, earlier.group)));
  return [...new Set([...names, ...(step.target === null ? [] : [step.target])])].filter((body) => !step.bodies.includes(body));
}

/** The last step that joins each body onto something. */
const lastJoins = (steps: readonly PlayStep[]): Map<string, number> => new Map(steps.flatMap((step, k) => (step.target === null ? [] : step.bodies.map((body): [string, number] => [body, k]))));

const boxesOf = (names: readonly string[], boxes: ReadonlyMap<string, Box>, offsets?: ReadonlyMap<string, Vec3>): Box[] =>
  names.flatMap((name) => {
    const box = boxes.get(name);
    return box ? [shifted(box, offsets?.get(name) ?? [0, 0, 0])] : [];
  });

/**
 * How far each step's part starts out from its place in the playback, in mm: until it is clear of what
 * stands on its way, and no farther. By its own length, a tower on short pegs came in from a metre up and
 * the framing left the model small (Rollwagen, 12.12.2026). The first part of each group (no target) stays.
 */
export function travel(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>): number[] {
  // Asked for in every frame of the playback, for the same steps.
  const known = travels.get(steps);
  if (known?.boxes === boxes) return known.distances;
  const gap = gapOf(boxes);
  const joins = lastJoins(steps);
  const distances = steps.map((step, k) => {
    if (step.target === null) return 0;
    const d = unit(step.direction);
    return clearance(boxesOf(step.bodies, boxes), boxesOf(standing(steps, k, joins), boxes), [-d[0], -d[1], -d[2]], gap, gap);
  });
  travels.set(steps, { boxes, distances });
  return distances;
}
const travels = new WeakMap<readonly PlayStep[], { boxes: ReadonlyMap<string, Box>; distances: number[] }>();

/** How far up a tall part goes at least, as a share of its height. */
const TALL_LIFT = 2;

const SIDES: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]];
/** A part leaves by an open side when that way is at most this share of the way it slides in. */
const SHORTER = 0.5;

/** Where each body stands at `amount` from 0 (assembled) to 1 (fully apart): every step's part backs out against its direction. */
export function explodeAlong(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, amount: number): Map<string, Vec3> {
  return new Map([...explodeTraces(steps, boxes, amount)].map(([body, trace]) => [body, trace.offset]));
}

/**
 * Where each body stands exploded (`offset`), and where its own last move out began (`from`): carried
 * with the parts it sits on, then backed out until it is clear of the parts already out. A panel slid
 * in along its whole length leaves by the open side it lies on instead: out along its slide, every long part
 * went the same way and they stood in front of each other (Rollwagen, 12.12.2026). The explosion lines draw
 * only the last move; drawn from the assembled place they crossed the whole scene (Manuel 10.12.2026).
 */
export function explodeTraces(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, amount: number): Map<string, { offset: Vec3; from: Vec3 }> {
  const factor = Math.min(1, Math.max(0, amount));
  const gap = gapOf(boxes);
  const slides = travel(steps, boxes);
  const joins = lastJoins(steps);
  const offsets = new Map<string, Vec3>();
  const starts = new Map<string, Vec3>();
  // Upwards twice as far: seen from above at a slant, what is lifted a little still hides the floor it stood on.
  const gapTo = (out: Vec3) => (out[2] > 0.5 ? 2 * gap : gap);
  // A tall part hides what stands behind it until it hangs well over it (the trolley's towers and their rear feet).
  const least = (out: Vec3, moved: readonly Box[]) => (out[2] > 0.5 ? Math.max(gapTo(out), ...moved.map((box) => (box.max[2] - box.min[2]) * TALL_LIFT)) : gapTo(out));
  steps.forEach((step, k) => {
    // A sub-assembly comes apart by itself: what it goes into later is not in its way.
    const own = step.group !== null && step.bodies.some((body) => (joins.get(body) ?? -1) > k && steps[joins.get(body) ?? -1]?.group !== step.group) ? new Set(steps.filter((other) => other.group === step.group).flatMap((other) => other.bodies)) : null;
    const stands = standing(steps, k, joins).filter((body) => !own || own.has(body));
    const carried = carriedBy(step, steps, boxes, stands, offsets);
    for (const body of step.bodies) {
      const start = plus(offsets.get(body) ?? [0, 0, 0], carried);
      starts.set(body, start);
      offsets.set(body, start);
    }
    if (step.target === null) return;
    const d = unit(step.direction);
    const moved = boxesOf(step.bodies, boxes, offsets);
    const others = boxesOf(stands, boxes, offsets);
    let out: Vec3 = [-d[0], -d[1], -d[2]];
    // Carried out that way already, a part needs no gap of its own: towers side by side go up equally far.
    let distance = clearance(moved, others, out, gapTo(out), Math.max(0, least(out, moved) - carried[0] * out[0] - carried[1] * out[1] - carried[2] * out[2]));
    // Open: nothing beside the part, where it sits, reaches farther out on that side.
    const placed = boxesOf(step.bodies, boxes);
    const around = boxesOf(stands, boxes);
    const open = (side: Vec3) => placed.every((box) => around.every((other) => !inTheWay(box, other, side) || reach(other, side) <= reach(box, side) + 0.5));
    for (const side of SIDES) {
      const aside = clearance(moved, others, side, gapTo(side), gapTo(side));
      if (aside <= (slides[k] ?? 0) * SHORTER && aside < distance && open(side)) [out, distance] = [side, aside];
    }
    for (const body of step.bodies) offsets.set(body, plus(offsets.get(body) ?? [0, 0, 0], out, distance));
  });
  // Everything in proportion: halfway out each part is halfway between its place and where it stands fully apart.
  return new Map([...offsets].map(([body, offset]) => [body, { offset: plus([0, 0, 0], offset, factor), from: plus([0, 0, 0], starts.get(body) ?? [0, 0, 0], factor) }]));
}

/** Whether two boxes touch, within half a millimetre. */
const touches = (a: Box, b: Box) => [0, 1, 2].every((i) => Math.min(a.max[i] ?? 0, b.max[i] ?? 0) - Math.max(a.min[i] ?? 0, b.min[i] ?? 0) >= -0.5);

/** How much two touching boxes share: the area of the face they meet in, or of the largest side of what they overlap in. */
function shared(a: Box, b: Box): number {
  const [, middle = 0, longest = 0] = [0, 1, 2].map((i) => Math.max(0, Math.min(a.max[i] ?? 0, b.max[i] ?? 0) - Math.max(a.min[i] ?? 0, b.min[i] ?? 0))).sort((x, y) => x - y);
  return middle * longest;
}
/** What a part meets in less than this share of its largest contact does not carry it: a tower reached 8 mm over the rear foot and left its own. */
const BARELY = 0.25;

/**
 * How far a step's part is carried out by what it touches in its place, its target or not: along each axis with the one
 * that went farthest, or not at all between two that went opposite ways. A panel between two towers, joined to the
 * right one by name, flew off to the right with it.
 */
function carriedBy(step: PlayStep, steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, placed: readonly string[], offsets: ReadonlyMap<string, Vec3>): Vec3 {
  if (step.target === null) return [0, 0, 0];
  const moved = boxesOf(step.bodies, boxes);
  const target = boxes.has(step.target) ? [step.target] : steps.filter((other) => other.group === step.target).flatMap((other) => other.bodies);
  const near = [...new Set([...target, ...placed])].filter((body) => boxesOf([body], boxes).some((box) => moved.some((own) => touches(own, box))));
  const area = (body: string) => Math.max(...boxesOf([body], boxes).flatMap((box) => moved.map((own) => shared(own, box))));
  const most = Math.max(...near.map(area));
  const touching = near.filter((body) => area(body) >= most * BARELY);
  // Touching nothing, it goes with its target.
  const ways = (touching.length > 0 ? touching : target.slice(0, 1)).map((body): Vec3 => offsets.get(body) ?? [0, 0, 0]);
  const along = (axis: 0 | 1 | 2) => {
    const [least, most] = [Math.min(0, ...ways.map((way) => way[axis])), Math.max(0, ...ways.map((way) => way[axis]))];
    return least < 0 && most > 0 ? 0 : least + most;
  };
  // Slid in sideways, it stays down with the floor it lies on, though the walls beside it went up.
  const level = Math.abs(unit(step.direction)[2]) < 0.5 ? Math.max(0, Math.min(...ways.map((way) => way[2]))) : along(2);
  return [along(0), along(1), level];
}

/**
 * Whether step `k` only fits something the model does not hold (bought castors screwed under the base): it adds
 * parts its assembly already has, so nothing moves in it.
 */
export function fitsUndrawn(steps: readonly PlayStep[], k: number): boolean {
  const step = steps[k];
  if (!step || step.target !== null || !steps.slice(0, k).some((earlier) => earlier.group === step.group)) return false;
  const before = new Set(steps.slice(0, k).flatMap((earlier) => earlier.bodies));
  return step.bodies.every((body) => before.has(body));
}

/** Where a body stands at a moment of the playback, and whether it is there yet. */
export interface PlayPose {
  offset: Vec3;
  visible: boolean;
}

/**
 * The bodies at playback position `p` from 0 (nothing placed) to the number of steps (all placed):
 * during step k (k ≤ p < k + 1) its part comes in along its direction; a part shows from the start
 * of its first step. A sub-assembly is built away from its place and moves in as one piece.
 */
export function playbackPoses(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, p: number): Map<string, PlayPose> {
  const distances = travel(steps, boxes);
  const poses = new Map<string, PlayPose>();
  steps.forEach((step, k) => {
    const d = unit(step.direction);
    const remaining = 1 - Math.min(1, Math.max(0, p - k));
    // Smooth start and stop of each move.
    const eased = remaining * remaining * (3 - 2 * remaining);
    const distance = (distances[k] ?? 0) * eased;
    for (const body of step.bodies) {
      const pose = poses.get(body) ?? { offset: [0, 0, 0], visible: false };
      pose.offset = [pose.offset[0] - d[0] * distance, pose.offset[1] - d[1] * distance, pose.offset[2] - d[2] * distance];
      // At rest on the end of a step only what is placed shows: the next part hung in the air beside it, as if it were the step's.
      pose.visible ||= p > k || (k === 0 && p === 0);
      poses.set(body, pose);
    }
  });
  return poses;
}

/** The section the playback's camera frames at position `p`, and whether it is at rest on its end: then it comes closer to what is built. */
export function playShot(steps: readonly PlayStep[], p: number): { first: number; built: boolean } {
  const first = playSection(steps, activeStep(p, steps.length));
  return { first, built: p > first && Number.isInteger(p) && (p >= steps.length || playSection(steps, p) !== first) };
}

/** The first step of the section step `k` belongs to: a sub-assembly, the main assembly, or a step that fits what the model does not hold. */
export function playSection(steps: readonly PlayStep[], k: number): number {
  let first = Math.max(0, k);
  while (first > 0 && !fitsUndrawn(steps, first) && !fitsUndrawn(steps, first - 1) && steps[first - 1]?.group === steps[first]?.group) first -= 1;
  return first;
}

/** The share of the way a part comes in that the playback's framing covers: it enters from the edge of the view, or the placed parts stay small. */
const PLAY_FRAMED = 0.5;

/** The boxes in view during a section: all that stands or waits there and each part on its way in, or only what stands at its end. */
export function playedBoxes(steps: readonly PlayStep[], boxes: ReadonlyMap<string, Box>, { first, built }: { first: number; built: boolean }): Box[] {
  const played = steps.map((_, k) => k).filter((k) => playSection(steps, k) === first);
  const end = first + played.length;
  // Between its start and its end only the parts of its own steps move.
  const stand = (built ? [end] : [first, end]).flatMap((p) => [...playbackPoses(steps, boxes, p)].filter(([, pose]) => pose.visible).flatMap(([body, pose]) => boxesOf([body], boxes, new Map([[body, pose.offset]]))));
  if (built) return stand;
  const coming = played.flatMap((k) => {
    const [from, to] = [playbackPoses(steps, boxes, k), playbackPoses(steps, boxes, k + 1)];
    return (steps[k]?.bodies ?? []).flatMap((body) => {
      const [start, rest]: [Vec3, Vec3] = [from.get(body)?.offset ?? [0, 0, 0], to.get(body)?.offset ?? [0, 0, 0]];
      return boxesOf([body], boxes, new Map([[body, plus(rest, plus(start, rest, -1), PLAY_FRAMED)]]));
    });
  });
  return [...stand, ...coming];
}

/**
 * The step playing at position `p`; on the end of a step (a whole number) the step just done, so a
 * step back or forward names the step it shows. -1 before anything plays.
 */
export function activeStep(p: number, count: number): number {
  if (count === 0 || p < 0) return -1;
  return Math.min(count - 1, Math.max(0, Math.ceil(p - 1e-6) - 1));
}
