import type { ViewerModel } from '@partbuddy/geometry';

import type { DimensionTarget } from '../../../shared/contract';
import type { BodyModel, Pick } from '../state/store';
import { overlaps, type Rect } from './selectionBar';
import { edgeLabel } from './viewState';

/** What the dimension field in the selection dock edits (M1b), worked out from the mirrored model. */

type Shown = 'length' | 'diameter' | 'radius' | 'spacing';

export interface Dimension {
  shown: Shown;
  /** The value as shown (a diameter is twice the radius SolidCraft is asked about). */
  value: number;
  target: DimensionTarget;
  /** From the shown value to the value of the target's measure. */
  scale: number;
}

/** True when the face's own edges include a closed loop: a full hole or boss, shown as a diameter. */
function hasClosedLoop(model: ViewerModel, face: number): boolean {
  for (let e = 0; e < model.edgeLengths.length; e += 1) {
    if (model.edgeFaces[e * 2] !== face && model.edgeFaces[e * 2 + 1] !== face) continue;
    const first = model.edgeRanges[e * 2] ?? 0;
    const count = model.edgeRanges[e * 2 + 1] ?? 0;
    const start = model.edgeSegments.subarray(first * 6, first * 6 + 3);
    const end = model.edgeSegments.subarray((first + count) * 6 - 3, (first + count) * 6);
    if (count > 2 && start.every((value, i) => Math.abs(value - (end[i] ?? 0)) < 1e-6)) return true;
  }
  return false;
}

function radiusDimension(model: ViewerModel, body: string, face: number): Dimension | null {
  const info = model.table.faces[face];
  if (!info?.cylinder) return null;
  const full = hasClosedLoop(model, face);
  return {
    shown: full ? 'diameter' : 'radius',
    value: full ? info.cylinder.radius * 2 : info.cylinder.radius,
    target: { measure: 'radius', body, face: info.name },
    scale: full ? 0.5 : 1,
  };
}

/** The distance between two parallel flat faces of one body, or null. */
export function spacingDimension(bodies: BodyModel[], a: Pick, b: Pick): Dimension | null {
  if (a.kind !== 'face' || b.kind !== 'face' || a.body !== b.body || a.face === b.face) return null;
  const body = bodies[a.body];
  const first = body?.model.table.faces[a.face];
  const second = body?.model.table.faces[b.face];
  const n = first?.planeNormal;
  const m = second?.planeNormal;
  if (!body || !first || !second || !n || !m) return null;
  if (Math.abs(Math.abs(n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) - 1) > 1e-6) return null;
  const value = Math.abs(n[0] * (second.point[0] - first.point[0]) + n[1] * (second.point[1] - first.point[1]) + n[2] * (second.point[2] - first.point[2]));
  if (!(value > 1e-6)) return null;
  return { shown: 'spacing', value, target: { measure: 'distance', body: body.name, faces: [first.name, second.name] }, scale: 1 };
}

/** What the dimension field edits: one edge's length or cylinder's radius, or the distance of two parallel faces. */
export function dimensionFor(bodies: BodyModel[], picks: Pick[]): Dimension | null {
  const [a, b] = picks;
  if (picks.length === 1 && a) return dimensionOf(bodies, a);
  return picks.length === 2 && a && b ? spacingDimension(bodies, a, b) : null;
}

/** What the dimension field edits for a selection: an edge length, or the radius of a cylinder. */
export function dimensionOf(bodies: BodyModel[], pick: Pick): Dimension | null {
  const body = bodies[pick.body];
  if (!body) return null;
  const model = body.model;
  if (pick.kind === 'face') return radiusDimension(model, body.name, pick.face);
  if (pick.kind !== 'edge') return null;
  for (const face of [model.edgeFaces[pick.edge * 2], model.edgeFaces[pick.edge * 2 + 1]]) {
    if (face !== undefined && model.table.faces[face]?.cylinder) return radiusDimension(model, body.name, face);
  }
  const length = model.edgeLengths[pick.edge] ?? 0;
  if (!(length > 0)) return null;
  return { shown: 'length', value: length, target: { measure: 'length', body: body.name, edge: edgeLabel(model, pick.edge).name, point: pick.point }, scale: 1 };
}

type Vec3 = [number, number, number];

/** Where the drag arrow of a dimension sits, the way that makes the value larger, and how much a mm of drag adds. */
export interface DimensionHandle {
  origin: Vec3;
  direction: Vec3;
  /** A diameter grows by 2 mm for each mm the side moves out. */
  perMm: number;
  /** The value may be zero or negative (a logo's distance from its face's middle). */
  signed?: boolean;
  /** The points of the picked face's own edges: when that face is small on screen, the arrow sits beside it. */
  outline?: Vec3[];
  /** A cylinder's axis: its arrow runs across the cylinder on screen (`acrossView`). */
  axis?: Vec3;
  /** What a drag snaps to, mm; 1 when absent. */
  step?: number;
}

function unit(v: Vec3): Vec3 | null {
  const length = Math.hypot(v[0], v[1], v[2]);
  return length > 1e-9 ? [v[0] / length, v[1] / length, v[2] / length] : null;
}

const sub = (a: readonly number[], b: readonly number[]): Vec3 => [(a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0), (a[2] ?? 0) - (b[2] ?? 0)];
const dot = (a: readonly number[], b: readonly number[]) => (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
const cross = (a: readonly number[], b: readonly number[]): Vec3 => [
  (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
  (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
  (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
];

/**
 * The drag arrow for the dimension of a selection: at the far end of an edge along it, on a
 * cylinder outwards from its axis, at the second of two faces away from the first.
 */
export function handleOf(bodies: BodyModel[], picks: Pick[], dimension: Dimension): DimensionHandle | null {
  const [a, b] = picks;
  const model = a ? bodies[a.body]?.model : undefined;
  if (!a || !model) return null;
  const target = dimension.target;
  if (target.measure === 'length' && a.kind === 'edge') {
    const first = model.edgeRanges[a.edge * 2] ?? 0;
    const count = model.edgeRanges[a.edge * 2 + 1] ?? 0;
    if (count < 1) return null;
    const points = model.edgeSegments.subarray(first * 6, (first + count) * 6);
    const direction = unit(sub(Array.from(points.subarray(3, 6)), Array.from(points.subarray(0, 3))));
    if (!direction) return null;
    // The segments of an edge need not come in order: the arrow goes to the point furthest along it.
    let origin: Vec3 = [points[0] ?? 0, points[1] ?? 0, points[2] ?? 0];
    for (let i = 3; i < points.length; i += 3) {
      const point: Vec3 = [points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0];
      if (dot(sub(point, origin), direction) > 0) origin = point;
    }
    return { origin, direction, perMm: 1 };
  }
  if (target.measure === 'radius') {
    const cylinder = model.table.faces.find((face) => face.name === target.face)?.cylinder;
    if (!cylinder) return null;
    const along = dot(sub(a.point, cylinder.origin), cylinder.axis);
    const onAxis = [0, 1, 2].map((i) => (cylinder.origin[i] ?? 0) + (cylinder.axis[i] ?? 0) * along);
    const direction = unit(sub(a.point, onAxis));
    const face = model.table.faces.findIndex((entry) => entry.name === target.face);
    return direction ? { origin: a.point, direction, perMm: dimension.shown === 'diameter' ? 2 : 1, outline: faceOutline(model, face), axis: [...cylinder.axis] } : null;
  }
  if (target.measure === 'distance' && a.kind === 'face' && b?.kind === 'face') {
    const first = model.table.faces[a.face];
    const second = model.table.faces[b.face];
    const normal = second?.planeNormal;
    if (!first || !second || !normal) return null;
    const away = dot(sub(second.point, first.point), normal) >= 0 ? 1 : -1;
    return { origin: b.point, direction: [normal[0] * away, normal[1] * away, normal[2] * away], perMm: 1 };
  }
  return null;
}

/** The end points of every segment of the face's own edges. */
export function faceOutline(model: { edgeFaces: Uint32Array; edgeRanges: Uint32Array; edgeSegments: Float32Array }, face: number): Vec3[] {
  const points: Vec3[] = [];
  for (let e = 0; e * 2 < model.edgeFaces.length; e += 1) {
    if (model.edgeFaces[e * 2] !== face && model.edgeFaces[e * 2 + 1] !== face) continue;
    const first = model.edgeRanges[e * 2] ?? 0;
    const count = model.edgeRanges[e * 2 + 1] ?? 0;
    for (let i = first * 6; i < (first + count) * 6; i += 3) points.push([model.edgeSegments[i] ?? 0, model.edgeSegments[i + 1] ?? 0, model.edgeSegments[i + 2] ?? 0]);
  }
  return points;
}

/** Seen this far off its axis (|axis × eye|, 30°), a cylinder's arrow runs across it on screen (`acrossView`). */
const OFF_AXIS = 0.5;

/**
 * The radial line a cylinder's arrow follows (Nachtrag Zieh-Griff-Reste): the one square to axis and eye, so on screen
 * it runs across the cylinder, on the side the radial through the picked point leans to (upwards when it leans to
 * neither). That one alone pointed near the eye on a long fillet seen from above and showed level, along the fillet;
 * in an oblique hole at the view's edge it ran along the bore. Seen (almost) along the axis every radial lies on the
 * screen, and the picked one stays. `eye` is the unit vector from the point to the eye, `up` the camera's up;
 * dragging along any radial changes the radius alike.
 */
export function acrossView(direction: Vec3, axis: Vec3, eye: Vec3, up: Vec3): Vec3 {
  const across = cross(axis, eye);
  if (Math.hypot(...across) < OFF_AXIS) return direction;
  const unitAcross = unit(across);
  if (!unitAcross) return direction;
  const side = dot(unitAcross, direction);
  const sign = Math.abs(side) > 0.1 ? Math.sign(side) : dot(unitAcross, up) >= 0 ? 1 : -1;
  return [unitAcross[0] * sign, unitAcross[1] * sign, unitAcross[2] * sign];
}

type Px = { x: number; y: number };

/** A face up to this many arrow widths across on screen keeps the arrow beside it, not on it. */
const SMALL_FACE_GRIPS = 3;
/** Space between the face's outline, or the bar at the selection, and the arrow's disc, in px: 8 clear of its white rim and ring (3.5). */
const GRIP_GAP_PX = 12;

/**
 * How far the drag arrow moves on screen off its foot (Nachtrag Zieh-Griff, Zieh-Griff-Reste). Off a small face, and off
 * any hole (`room.hole`: the wall seen is the inside, so it never jumps into the hole as it grows on screen), it goes
 * along the arrow (out of a hole into the wall around it, out of a boss into the air) until its rim clears the face's
 * outline. `foot` is the handle's origin, `along` the arrow's direction, both on screen. It keeps inside the view
 * (`room.view`, px) and off the bar at the selection (`room.avoid`): else the other way past the outline, else straight
 * up or down off the bar, and at last as far into the view as it must.
 */
export function gripShift(foot: Px, along: Px, outline: Px[], grip: number, room: { view?: { width: number; height: number }; avoid?: readonly Rect[]; hole?: boolean } = {}): Px {
  const length = Math.hypot(along.x, along.y);
  if (length < 1e-6 || outline.length === 0) return { x: 0, y: 0 };
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const small = room.hole === true || Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) <= SMALL_FACE_GRIPS * grip;
  const past = (u: Px): Px => {
    const shift = Math.max(0, ...outline.map((p) => (p.x - foot.x) * u.x + (p.y - foot.y) * u.y)) + grip / 2 + GRIP_GAP_PX;
    return { x: u.x * shift, y: u.y * shift };
  };
  const u = { x: along.x / length, y: along.y / length };
  const choices = small ? [past(u), past({ x: -u.x, y: -u.y })] : [{ x: 0, y: 0 }];
  const { view, avoid = [] } = room;
  const half = grip / 2;
  const inView = (s: Px) => !view || (foot.x + s.x >= half && foot.x + s.x <= view.width - half && foot.y + s.y >= half && foot.y + s.y <= view.height - half);
  const under = (s: Px) =>
    avoid.find((rect) => overlaps({ left: foot.x + s.x - half - GRIP_GAP_PX, top: foot.y + s.y - half - GRIP_GAP_PX, width: grip + 2 * GRIP_GAP_PX, height: grip + 2 * GRIP_GAP_PX }, rect));
  const free = choices.find((s) => inView(s) && !under(s));
  if (free) return free;
  let shift = choices.find(inView) ?? choices[0] ?? { x: 0, y: 0 };
  const bar = under(shift);
  if (bar) {
    const y = foot.y + shift.y;
    const down = bar.top + bar.height + GRIP_GAP_PX + half - y;
    const up = bar.top - GRIP_GAP_PX - half - y;
    const fitsUp = !view || y + up >= half;
    const fitsDown = !view || y + down <= view.height - half;
    shift = { x: shift.x, y: shift.y + (fitsUp && (!fitsDown || -up < down) ? up : down) };
  }
  if (!view) return shift;
  const clamp = (at: number, size: number) => Math.min(Math.max(at, half), Math.max(half, size - half)) - at;
  return { x: clamp(foot.x + shift.x, view.width) + shift.x, y: clamp(foot.y + shift.y, view.height) + shift.y };
}

/** Least way between the middles of two grips, and of a grip and what it changes, in px: a disc of 28 with its ring, and a gap. */
export const GRIPS_APART_PX = 42;

/**
 * Where a grip at `at` goes so it stands clear of `others` (the middle of what it changes, the grips set before it):
 * on along `way`, on screen, until the last of them is far enough away.
 */
export function clearOf(at: Px, way: Px, others: readonly Px[], apart = GRIPS_APART_PX): Px {
  const length = Math.hypot(way.x, way.y);
  const u = length < 1e-6 ? { x: 1, y: 0 } : { x: way.x / length, y: way.y / length };
  let on = 0;
  // Each step leaves one of them behind for good, so as many rounds as there are others will do.
  for (let round = 0; round <= others.length; round += 1) {
    const near = others.find((other) => Math.hypot(at.x + u.x * on - other.x, at.y + u.y * on - other.y) < apart - 1e-3);
    if (!near) break;
    const [dx, dy] = [at.x - near.x, at.y - near.y];
    const along = dx * u.x + dy * u.y;
    on = -along + Math.sqrt(Math.max(0, along * along - (dx * dx + dy * dy - apart * apart)));
  }
  return { x: at.x + u.x * on, y: at.y + u.y * on };
}

/** The pointer's way from a turn's middle in the face's own across and up, as 1 mm of each lands on screen; null where the face is seen edge-on. */
function onFace(across: Px, up: Px, at: Px): Px | null {
  const area = across.x * up.y - across.y * up.x;
  if (Math.abs(area) < 0.05 * Math.hypot(across.x, across.y) * Math.hypot(up.x, up.y) || area === 0) return null;
  return { x: (at.x * up.y - at.y * up.x) / area, y: (across.x * at.y - across.y * at.x) / area };
}

/**
 * The angle a grip pulled round its middle gives, −180 to 180 degrees: `from` and `to` are the pointer from that middle on
 * screen, at the press and now; in whole degrees, in tenths with `fine`. Null where the face is seen edge-on.
 */
export function turnedOnFace(base: number, across: Px, up: Px, from: Px, to: Px, fine: boolean): number | null {
  const [a, b] = [onFace(across, up, from), onFace(across, up, to)];
  if (!a || !b || Math.hypot(b.x, b.y) < 1e-9) return null;
  const grid = fine ? 0.1 : 1;
  const angle = Math.round((base + ((Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) * 180) / Math.PI) / grid) * grid;
  return Math.round((((((angle + 180) % 360) + 360) % 360) - 180) * 1000) / 1000 || 0;
}

/**
 * Where a free pull over the face leads: the pointer's way on screen taken apart into the face's across and up, as 1 mm of
 * each lands there, to whole mm (tenths with `fine`), an axis pulled less than half a step staying as it was; null where the face is seen edge-on and the two fall together.
 */
export function movedOnFace(base: readonly [number, number], across: Px, up: Px, moved: Px, fine: boolean): [number, number] | null {
  const way = onFace(across, up, moved);
  if (!way) return null;
  const grid = fine ? 0.1 : 1;
  const on = (start: number, way: number) => (Math.abs(way) < grid / 2 ? start : Math.round(Math.round((start + way) / grid) * grid * 1000) / 1000 || 0);
  return [on(base[0], way.x), on(base[1], way.y)];
}

/**
 * The value a drag gives: the pointer's movement on screen along the arrow as projected there
 * (`step` is where 1 mm along the arrow lands, from its foot), in whole mm (or the handle's own step) or tenths with `fine`.
 */
export function draggedValue(base: number, handle: DimensionHandle, step: { x: number; y: number }, moved: { x: number; y: number }, fine: boolean): number | null {
  const pixels = step.x * step.x + step.y * step.y;
  // An arrow that points at the camera has no direction on screen to drag along.
  if (pixels < 0.25) return null;
  const mm = (moved.x * step.x + moved.y * step.y) / pixels;
  const grid = fine ? 0.1 : (handle.step ?? 1);
  const value = Math.round((base + mm * handle.perMm) / grid) * grid;
  return value > 0 || handle.signed ? Math.round(value * 1000) / 1000 || 0 : null;
}
