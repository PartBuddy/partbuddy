import type { ScanMesh } from './scan';
import { flood, squares, type PocketRoom } from './scanHull';
import { sectionOf } from './scanSection';
import { curvePoints, sketchOf, type ScanCurve } from './scanSketch';

/**
 * The outline of a scanned tool from above, for a flat drawer insert it drops into: the shadow of the whole scan, so nothing
 * further up catches, with room round it, as few lines and arcs. What the shadow encloses belongs to it.
 */

type Point = [number, number];
type Shadow = ReturnType<typeof shadowOf>;
export interface ToolOutline {
  /** The closed outline of the pocket, the room included. */
  curves: ScanCurve[];
  /** The least room (mm) between the scan's shadow and the curves. */
  least: number;
  /** Separate shadows left out: pieces lying beside the tool. */
  apart: number;
}

/** The most grid points of a shadow. */
const POINTS = 12_000_000;
const STEP = 0.05;
/** A tongue of the insert narrower than twice this (mm) would break off, so its place belongs to the pocket. */
const TONGUE = 1;
/** How often the outline is let out where the curves cut into the room, and how much may stay missing (mm). */
const ROUNDS = 4;
const SHORT = 0.02;

/** The scan seen from above on a grid with `pad` mm round it: marked where something of it lies, and what that encloses. */
function shadowOf({ positions, index }: ScanMesh, pad: number) {
  const low: Point = [Infinity, Infinity];
  const high: Point = [-Infinity, -Infinity];
  for (const v of index)
    for (const k of [0, 1] as const) {
      const value = positions[v * 3 + k] ?? 0;
      low[k] = Math.min(low[k], value);
      high[k] = Math.max(high[k], value);
    }
  const step = Math.max(STEP, Math.sqrt(((high[0] - low[0] + 2 * pad) * (high[1] - low[1] + 2 * pad)) / POINTS));
  const origin: Point = [low[0] - pad, low[1] - pad];
  const counts: [number, number, number] = [Math.ceil((high[0] - low[0] + 2 * pad) / step) + 1, Math.ceil((high[1] - low[1] + 2 * pad) / step) + 1, 1];
  const [nx] = counts;
  const marked = new Uint8Array(nx * counts[1]);
  for (let t = 0; t < index.length; t += 3) {
    const corner = [0, 1, 2].map((k): Point => {
      const v = (index[t + k] ?? 0) * 3;
      return [((positions[v] ?? 0) - origin[0]) / step, ((positions[v + 1] ?? 0) - origin[1]) / step];
    });
    // Also where it is too small to cover a grid point.
    for (const [x, y] of corner) marked[Math.round(x) + nx * Math.round(y)] = 1;
    const ys = corner.map(([, y]) => y);
    for (let y = Math.ceil(Math.min(...ys)); y <= Math.max(...ys); y += 1) {
      let [from, to] = [Infinity, -Infinity];
      corner.forEach((a, k) => {
        const b = corner[(k + 1) % 3] ?? a;
        if (Math.min(a[1], b[1]) > y || Math.max(a[1], b[1]) < y) return;
        const x = a[1] === b[1] ? a[0] : a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
        from = Math.min(from, x, a[1] === b[1] ? b[0] : x);
        to = Math.max(to, x, a[1] === b[1] ? b[0] : x);
      });
      if (from <= to) marked.fill(1, Math.ceil(from) + nx * y, Math.floor(to) + 1 + nx * y);
    }
  }
  const outside = flood(counts, (i) => !marked[i]);
  for (let i = 0; i < marked.length; i += 1) marked[i] = outside[i] ? 0 : 1;
  return { origin, counts, step, away: squares(marked, counts) };
}

/** The outlines `room` mm round the shadow, narrow tongues between them taken in. */
function around({ origin, counts, step, away }: Shadow, room: number) {
  const [nx, ny] = counts;
  const beyond = Uint8Array.from(away, (square) => (Math.sqrt(square) * step > room + TONGUE ? 1 : 0));
  const back = squares(beyond, counts);
  // Its height where the outline runs: the cut through that surface is the outline.
  const height = (i: number) => TONGUE - Math.sqrt(back[i] ?? 0) * step;
  const positions: number[] = [];
  const index: number[] = [];
  const made = new Map<number, number>();
  const corner = (i: number) => {
    let at = made.get(i);
    if (at === undefined) {
      at = positions.length / 3;
      made.set(i, at);
      positions.push(origin[0] + (i % nx) * step, origin[1] + Math.floor(i / nx) * step, height(i));
    }
    return at;
  };
  for (let y = 0; y < ny - 1; y += 1)
    for (let x = 0; x < nx - 1; x += 1) {
      const cell = [x + nx * y, x + 1 + nx * y, x + 1 + nx * (y + 1), x + nx * (y + 1)] as const;
      const above = height(cell[0]) >= 0;
      if (cell.every((i) => height(i) >= 0 === above)) continue;
      const [a, b, c, d] = [corner(cell[0]), corner(cell[1]), corner(cell[2]), corner(cell[3])];
      index.push(a, b, c, a, c, d);
    }
  return sectionOf({ positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null }, 2, 0);
}

/** How far a place lies from the shadow, in mm. */
function roomAt({ origin, counts, step, away }: Shadow, [x, y]: Point): number {
  const [i, j] = [Math.round((x - origin[0]) / step), Math.round((y - origin[1]) / step)];
  return i < 0 || j < 0 || i >= counts[0] || j >= counts[1] ? Infinity : Math.sqrt(away[i + counts[0] * j] ?? 0) * step;
}

/** The pocket outline for a scan as it lies, `room` mm wider than its shadow; null when it has none. */
export function toolOutline(scan: ScanMesh, room: number): ToolOutline | null {
  if (scan.index.length === 0) return null;
  const shadow = shadowOf(scan, room + 2 * TONGUE + 1);
  let best: ToolOutline | null = null;
  // The curves smooth the outline, half of it inwards: it is let out until they keep the room everywhere.
  for (let round = 0, wider = room; round < ROUNDS; round += 1) {
    const { loops } = sketchOf(around(shadow, wider));
    const curves = loops[0]?.curves;
    if (!curves) return best;
    const least = curves.flatMap((curve) => curvePoints(curve, 200)).concat(curves.flatMap(along)).reduce((low, p) => Math.min(low, roomAt(shadow, p)), Infinity);
    if (!best || least > best.least) best = { curves, least, apart: loops.length - 1 };
    if (least >= room - SHORT) break;
    wider += room - least;
  }
  return best;
}

/** Places along a line, which `curvePoints` gives by its ends only. */
function along(curve: ScanCurve): Point[] {
  if (curve.kind !== 'line') return [];
  const [dx, dy] = [curve.to[0] - curve.from[0], curve.to[1] - curve.from[1]];
  const count = Math.ceil(Math.hypot(dx, dy) / 0.1);
  return Array.from({ length: count }, (_, i): Point => [curve.from[0] + (dx * i) / count, curve.from[1] + (dy * i) / count]);
}

export interface InsertWish {
  /** Along x and y in mm; null for as large as it has to be. */
  size: Point | null;
  /** Where along the tools the trough for the fingers crosses them, from 0 to 1; null for none. */
  grip: number | null;
}
/** The insert from above, in the first scan's coordinates. */
export interface InsertPlan {
  corner: Point;
  size: Point;
  /** One for each tool, moved beside the first by its `offsets`. */
  pockets: ScanCurve[][];
  offsets: Point[];
  grips: ScanCurve[][];
  /** The least wall left between what is cut out and the insert's rim, below zero where it breaks through. */
  wall: number;
}

/** The wall left when the size is not given, and between two tools (mm). */
const WALL = 5;
/** Room for a finger tip: the trough's width, and how far it reaches past the tool on both sides (mm). */
const GRIP = { width: 22, reach: 15 } as const;

const movedCurve = (curve: ScanCurve, by: Point): ScanCurve => {
  const at = ([x, y]: Point): Point => [x + by[0], y + by[1]];
  if (curve.kind === 'circle') return { ...curve, centre: at(curve.centre) };
  return curve.kind === 'line' ? { ...curve, from: at(curve.from), to: at(curve.to) } : { ...curve, from: at(curve.from), through: at(curve.through), to: at(curve.to) };
};
function boxOf(curves: ScanCurve[]): { min: Point; max: Point } {
  const points = curves.flatMap((curve) => curvePoints(curve));
  const edge = (most: typeof Math.min, k: 0 | 1) => points.reduce((all, p) => most(all, p[k]), points[0]?.[k] ?? 0);
  return { min: [edge(Math.min, 0), edge(Math.min, 1)], max: [edge(Math.max, 0), edge(Math.max, 1)] };
}

/** The trough across a tool lying along `long`, with round ends. */
function gripOf(curves: ScanCurve[], long: 0 | 1, share: number): ScanCurve[] {
  const wide = long === 0 ? 1 : 0;
  const { min, max } = boxOf(curves);
  const r = GRIP.width / 2;
  const free = Math.max(0, max[long] - min[long] - GRIP.width);
  const at = (min[long] + max[long] - free) / 2 + free * share;
  const beside = curves.flatMap((curve) => [...curvePoints(curve), ...along(curve)]).filter((p) => Math.abs(p[long] - at) <= r).map((p) => p[wide]);
  const from = beside.reduce((low, value) => Math.min(low, value), Infinity) - GRIP.reach + r;
  const to = beside.reduce((high, value) => Math.max(high, value), -Infinity) + GRIP.reach - r;
  const place = (l: number, w: number): Point => (long === 0 ? [l, w] : [w, l]);
  return [
    { kind: 'line', from: place(at + r, from), to: place(at + r, to) },
    { kind: 'arc', from: place(at + r, to), through: place(at, to + r), to: place(at - r, to) },
    { kind: 'line', from: place(at - r, to), to: place(at - r, from) },
    { kind: 'arc', from: place(at - r, from), through: place(at, from - r), to: place(at + r, from) },
  ];
}

/** Lays the tools' outlines side by side into one insert. */
export function insertPlan(outlines: ScanCurve[][], { size, grip }: InsertWish): InsertPlan {
  const pockets: ScanCurve[][] = [];
  const grips: ScanCurve[][] = [];
  const offsets: Point[] = [];
  const first = boxOf(outlines[0] ?? []);
  // Beside each other across the first one's length.
  const long = first.max[0] - first.min[0] >= first.max[1] - first.min[1] ? 0 : 1;
  const wide = long === 0 ? 1 : 0;
  let next: number | null = null;
  for (const curves of outlines) {
    const across = grip === null ? [] : gripOf(curves, long, grip);
    const { min, max } = boxOf([...curves, ...across]);
    const own = boxOf(curves);
    const by: Point = [0, 0];
    if (next !== null) {
      by[wide] = next - min[wide];
      by[long] = (first.min[long] + first.max[long] - own.min[long] - own.max[long]) / 2;
    }
    next = max[wide] + by[wide] + WALL;
    offsets.push(by);
    pockets.push(curves.map((curve) => movedCurve(curve, by)));
    if (across.length > 0) grips.push(across.map((curve) => movedCurve(curve, by)));
  }
  const { min, max } = boxOf([...pockets.flat(), ...grips.flat()]);
  const wanted: Point = size ?? [Math.ceil(max[0] - min[0] + 2 * WALL), Math.ceil(max[1] - min[1] + 2 * WALL)];
  return {
    corner: [(min[0] + max[0] - wanted[0]) / 2, (min[1] + max[1] - wanted[1]) / 2],
    size: wanted,
    pockets,
    offsets,
    grips,
    wall: Math.min(wanted[0] - (max[0] - min[0]), wanted[1] - (max[1] - min[1])) / 2,
  };
}

/**
 * The room a scan moved by `offset` really has beside the walls of an insert, cut at `at` mm: from every corner of the scan,
 * however high, for it goes in from above. Null where the insert lies nowhere near.
 */
export function insertRoom(scan: ScanMesh, body: Pick<ScanMesh, 'positions' | 'index'>, at: number, [ox, oy]: Point, room: number): Omit<PocketRoom, 'held'> | null {
  const walls = sectionOf({ ...body, colors: null }, 2, at).flatMap(({ points }) => points.slice(1).map((to, i) => [...(points[i] ?? to), ...to] as const));
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [ax, ay, bx, by] of walls) {
    box[0] = Math.min(box[0], ax, bx);
    box[1] = Math.min(box[1], ay, by);
    box[2] = Math.max(box[2], ax, bx);
    box[3] = Math.max(box[3], ay, by);
  }
  const used = new Uint8Array(scan.positions.length / 3);
  for (const v of scan.index) used[v] = 1;
  const rooms = new Float32Array(used.length).fill(Infinity);
  const near: number[] = [];
  for (let v = 0; v < used.length; v += 1) {
    if (!used[v]) continue;
    const [x, y] = [(scan.positions[v * 3] ?? 0) + ox, (scan.positions[v * 3 + 1] ?? 0) + oy];
    if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
    let least = Infinity;
    let solid = false;
    for (const [ax, ay, bx, by] of walls) {
      const [dx, dy] = [bx - ax, by - ay];
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      least = Math.min(least, (ax + dx * t - x) ** 2 + (ay + dy * t - y) ** 2);
      if (ay > y !== by > y && x < ax + (dx * (y - ay)) / dy) solid = !solid;
    }
    const value = Math.sqrt(least) * (solid ? -1 : 1);
    if (value >= room * 4) continue;
    rooms[v] = value;
    near.push(value);
  }
  if (near.length === 0) return null;
  const sorted = Float32Array.from(near).sort();
  const tight: number[] = [];
  for (let t = 0; t < scan.index.length / 3; t += 1) if ([0, 1, 2].some((k) => (rooms[scan.index[t * 3 + k] ?? 0] ?? Infinity) < room / 2)) tight.push(t);
  return { least: sorted[0] ?? 0, low: sorted[Math.floor(sorted.length / 100)] ?? 0, tight: Uint32Array.from(tight) };
}
