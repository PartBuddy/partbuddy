import type { ScanMesh } from './scan';
import { CUBES, layered } from './scanHull';
import { add, dot, sub, unit, type Vec3 } from './scanVec';

/**
 * One surface through the points of one or several scans, each point having the way its surface faces: on a grid, the
 * distance to the planes of the points round it, worked out a few layers at a time, so a large part needs no more memory
 * than a small one. Where there are no points the surface stays open.
 */

/** What one scan gives. */
export interface Samples {
  points: Float32Array;
  normals: Float32Array;
  colors: Float32Array | null;
  /** How much a point has to say beside the others, 1 where left out. */
  weights?: Float32Array;
}

/** The samples at a mesh's corners and in the middle of its triangles, `index`: the corners alone are too few for a grid as fine as the mesh. */
export function withMiddles({ points, normals, colors, weights }: Samples, index: ArrayLike<number>): Samples {
  const more = (list: Float32Array, wide: number, of: (values: [number, number, number]) => number) => {
    const all = new Float32Array(list.length + (index.length / 3) * wide);
    all.set(list);
    for (let i = 0, at = list.length; i < index.length; i += 3) for (let k = 0; k < wide; k += 1, at += 1) all[at] = of([0, 1, 2].map((c) => list[(index[i + c] ?? 0) * wide + k] ?? 0) as [number, number, number]);
    return all;
  };
  const mean = ([a, b, c]: [number, number, number]) => (a + b + c) / 3;
  const facing = more(normals, 3, mean);
  for (let i = normals.length; i < facing.length; i += 3) facing.set(unit([facing[i] ?? 0, facing[i + 1] ?? 0, facing[i + 2] ?? 0]), i);
  return { points: more(points, 3, mean), normals: facing, colors: colors && more(colors, 3, mean), ...(weights ? { weights: more(weights, 1, (values) => Math.min(...values)) } : {}) };
}

/** How far a point reaches, in steps: the walls that end its reach within the part lie at least 2.5 away, what is kept at most 2.45. */
const REACH = 3;
/** The most grid points worked out at once, over all scans: each takes 40 bytes. A layer has no more, so a part as wide as 600 by 400 mm is drawn to 0.25 mm. */
const AT_ONCE = 12_000_000;
/** The most grid points in one layer. */
const WIDEST = 2_000_000;
/** Two scans whose surfaces lean less than 60° against each other show the same one. */
const SAME = 0.5;
/** What a scan without colours is painted beside one with: grey, as in the view. */
const PLAIN = 0.4;

/** The planes round the grid points of some layers, as one scan says them. */
interface Planes {
  nearest: Float32Array;
  who: Int32Array;
  height: Float32Array;
  weight: Float32Array;
  normal: Float32Array;
  /** The way to the middle of those points, in steps. */
  middle: Float32Array;
}

/** `wanted`: the grid's step in mm, larger only where the part is too wide for it. */
export function surfaceThrough(given: Samples[], wanted: number): ScanMesh {
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const { points } of given)
    for (let i = 0; i < points.length; i += 1) {
      const k = (i % 3) as 0 | 1 | 2;
      low[k] = Math.min(low[k], points[i] ?? 0);
      high[k] = Math.max(high[k], points[i] ?? 0);
    }
  // The layers lie across the longest side: they are smallest then. Going round the axes keeps what is out outside.
  const size = high.map((value, k) => value - (low[k] ?? 0));
  const longest = size.indexOf(Math.max(...size));
  const axes = [1, 2, 3].map((k) => (longest + k) % 3) as Vec3;
  const step = Math.max(wanted, Math.sqrt(((size[axes[0]] ?? 0) * (size[axes[1]] ?? 0)) / WIDEST));
  const [along, over, up] = axes;
  const pad = REACH + 2;
  const origin = axes.map((k) => (low[k] ?? 0) - pad * step) as Vec3;
  const counts = axes.map((k) => Math.ceil((size[k] ?? 0) / step) + 2 * pad + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const scans = given.map((samples) => ({ ...samples, order: byLayer(samples.points, axes[2], origin[2], step, counts[2], inRows(samples.points, axes[1], origin[1], step, counts[1])) }));
  const deep = Math.max(1, Math.min(counts[2], Math.floor(AT_ONCE / layer / given.length)));
  const planes = given.map((): Planes => ({ nearest: new Float32Array(layer * deep), who: new Int32Array(layer * deep), height: new Float32Array(layer * deep), weight: new Float32Array(layer * deep), normal: new Float32Array(layer * deep * 3), middle: new Float32Array(layer * deep * 3) }));
  const field = new Float32Array(layer * deep);

  /**
   * What the points of a scan say to every grid point of the layers from `from` on that they reach: first which is nearest,
   * then the planes of all. In one loop, as calls for each of a billion pairs take most of the time.
   */
  const reach = ({ points, normals, weights, order: { start, list } }: (typeof scans)[number], { nearest, who, height, weight, normal, middle }: Planes, from: number, looking: boolean) => {
    for (let i = start[Math.max(0, from - REACH)] ?? 0; i < (start[Math.min(counts[2], from + deep + REACH)] ?? 0); i += 1) {
      const v = list[i] ?? 0;
      const p = ((points[v * 3 + along] ?? 0) - origin[0]) / step;
      const q = ((points[v * 3 + over] ?? 0) - origin[1]) / step;
      const r = ((points[v * 3 + up] ?? 0) - origin[2]) / step;
      const n = normals[v * 3 + along] ?? 0;
      const m = normals[v * 3 + over] ?? 0;
      const o = normals[v * 3 + up] ?? 0;
      const own = weights?.[v] ?? 1;
      const [y, z] = [Math.round(q), Math.round(r)];
      for (let k = Math.max(-REACH, from - z); k <= REACH && z + k < from + deep; k += 1) {
        const c = z + k - r;
        for (let j = -REACH; j <= REACH; j += 1) {
          const b = y + j - q;
          const wide = REACH * REACH - b * b - c * c;
          if (wide < 0) continue;
          const half = Math.sqrt(wide);
          const row = counts[0] * (y + j) + layer * (z + k - from);
          const end = Math.floor(p + half);
          for (let x = Math.ceil(p - half); x <= end; x += 1) {
            const at = row + x;
            const a = x - p;
            const far = a * a + b * b + c * c;
            if (looking) {
              if (far < (nearest[at] ?? 0)) {
                nearest[at] = far;
                who[at] = v;
              }
              continue;
            }
            // Only points that face as the nearest one does have a say: across an edge or a thin wall the others look another way.
            const w = (who[at] ?? 0) * 3;
            const alike = n * (normals[w + along] ?? 0) + m * (normals[w + over] ?? 0) + o * (normals[w + up] ?? 0);
            if (alike <= 0) continue;
            const share = Math.exp(-1.5 * far) * alike * alike * own;
            height[at] = (height[at] ?? 0) + share * (a * n + b * m + c * o) * step;
            weight[at] = (weight[at] ?? 0) + share;
            // Which way it lies matters only beside another scan.
            if (planes.length === 1) continue;
            const slot = at * 3;
            normal[slot] = (normal[slot] ?? 0) + share * n;
            normal[slot + 1] = (normal[slot + 1] ?? 0) + share * m;
            normal[slot + 2] = (normal[slot + 2] ?? 0) + share * o;
            middle[slot] = (middle[slot] ?? 0) - share * a;
            middle[slot + 1] = (middle[slot + 1] ?? 0) - share * b;
            middle[slot + 2] = (middle[slot + 2] ?? 0) - share * c;
          }
        }
      }
    }
  };
  const workOut = (from: number) => {
    scans.forEach((scan, s) => {
      const own = planes[s] as Planes;
      own.nearest.fill(Infinity);
      for (const list of [own.height, own.weight, own.normal, own.middle]) list.fill(0);
      reach(scan, own, from, true);
      reach(scan, own, from, false);
    });
    // Out of reach of every point counts as outside; the walls that makes lie away from the points and are left out below.
    const [only, ...more] = planes;
    for (let at = 0; at < field.length; at += 1) field[at] = only && more.length === 0 ? ((only.weight[at] ?? 0) > 0 ? (only.height[at] ?? 0) / (only.weight[at] ?? 1) : 1e3) : planes.some(({ weight }) => (weight[at] ?? 0) > 0) ? together(planes, at) : 1e3;
  };
  let first = -Infinity;
  const drawn = layered({ origin, counts, step }, (z) => {
    if (z < first || z >= first + deep) workOut((first = z));
    return field.slice((z - first) * layer, (z - first + 1) * layer);
  }, 0, CUBES);
  const placed = new Float32Array(drawn.positions.length);
  for (let i = 0; i < placed.length; i += 1) placed[i - (i % 3) + (axes[i % 3] ?? 0)] = drawn.positions[i] ?? 0;
  return beside({ ...drawn, positions: placed }, given, low, step);
}

/** Of the drawn surface what has points right beside it, with their colours. */
function beside(drawn: ScanMesh, given: Samples[], low: Vec3, step: number): ScanMesh {
  const whole = (list: Float32Array, i: number, from: number) => Math.round(((list[i] ?? 0) - from) / step) + 8;
  const cellOf = (list: Float32Array, v: number) => (whole(list, v * 3, low[0]) * 65_536 + whole(list, v * 3 + 1, low[1])) * 65_536 + whole(list, v * 3 + 2, low[2]);
  const around = [0, 1, -1, 65_536, -65_536, 65_536 ** 2, -(65_536 ** 2)];
  const painted = given.some(({ colors }) => colors);
  // Per cell with points: their colours summed, and how many they are.
  const cells = new Map<number, [number, number, number, number]>();
  for (const { points, colors } of given)
    for (let v = 0; v < points.length / 3; v += 1) {
      const cell = cellOf(points, v);
      let sum = cells.get(cell);
      if (!sum) cells.set(cell, (sum = [0, 0, 0, 0]));
      if (painted) for (const k of [0, 1, 2] as const) sum[k] += colors ? (colors[v * 3 + k] ?? 0) : PLAIN;
      sum[3] += 1;
    }
  const place = new Int32Array(drawn.positions.length / 3);
  const from: number[] = [];
  for (let v = 0; v < place.length; v += 1) {
    const cell = cellOf(drawn.positions, v);
    if (around.some((away) => cells.has(cell + away))) place[v] = 1;
  }
  const index: number[] = [];
  for (let i = 0; i < drawn.index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => drawn.index[i + k] ?? 0);
    if (!corners.every((v) => place[v])) continue;
    for (const v of corners) {
      // 1: beside a point; from 2 on: its place in the new list.
      if (place[v] === 1) place[v] = from.push(v) + 1;
      index.push((place[v] ?? 2) - 2);
    }
  }
  const colors = painted ? new Float32Array(from.length * 3) : null;
  if (colors)
    from.forEach((v, i) => {
      const cell = cellOf(drawn.positions, v);
      const all: [number, number, number, number] = [0, 0, 0, 0];
      // Its own cell's points, or those round it where it has none.
      for (const away of cells.has(cell) ? [0] : around) cells.get(cell + away)?.forEach((value, k) => (all[k as 0 | 1 | 2 | 3] += value));
      for (const k of [0, 1, 2] as const) colors[i * 3 + k] = all[k] / (all[3] || 1);
    });
  return { positions: Float32Array.from({ length: from.length * 3 }, (_, i) => drawn.positions[(from[Math.floor(i / 3)] ?? 0) * 3 + (i % 3)] ?? 0), index: Uint32Array.from(index), colors };
}

/** The points row by row: worked out in that order, those near each other in the grid's memory come together, which is twice as fast. */
const inRows = (...by: [points: Float32Array, axis: number, origin: number, step: number, rows: number]) => byLayer(...by).list;

/** The scan's points in the order of the layers they lie in, and where each layer's begin; within one as `given`. */
function byLayer(points: Float32Array, axis: number, origin: number, step: number, layers: number, given?: Int32Array): { start: Int32Array; list: Int32Array } {
  const count = points.length / 3;
  const start = new Int32Array(layers + 1);
  const of = (v: number) => Math.round(((points[v * 3 + axis] ?? 0) - origin) / step);
  for (let v = 0; v < count; v += 1) start[of(v) + 1] = (start[of(v) + 1] ?? 0) + 1;
  for (let z = 0; z < layers; z += 1) start[z + 1] = (start[z + 1] ?? 0) + (start[z] ?? 0);
  const next = start.slice();
  const list = new Int32Array(count);
  for (let i = 0; i < count; i += 1) {
    const v = given?.[i] ?? i;
    const z = of(v);
    list[next[z] ?? 0] = v;
    next[z] = (next[z] ?? 0) + 1;
  }
  return { start, list };
}

/**
 * The distance to the surface all scans together say. Where two show the same one it is averaged. Where one ends and the
 * other goes on another way, each runs on past its rim a little: at an outer edge only what lies behind both is inside, in
 * an inner corner what lies behind either.
 */
function together(planes: Planes[], at: number): number {
  let [value, sum, n, p]: [number, number, Vec3, Vec3] = [1e3, 0, [0, 0, 0], [0, 0, 0]];
  for (const { height, weight, normal, middle } of planes) {
    const share = weight[at] ?? 0;
    if (!(share > 0)) continue;
    const own = (height[at] ?? 0) / share;
    const m = unit([normal[at * 3] ?? 0, normal[at * 3 + 1] ?? 0, normal[at * 3 + 2] ?? 0]);
    const q: Vec3 = [(middle[at * 3] ?? 0) / share, (middle[at * 3 + 1] ?? 0) / share, (middle[at * 3 + 2] ?? 0) / share];
    if (sum === 0) [value, sum, n, p] = [own, share, m, q];
    else if (dot(n, m) > SAME) {
      const part = share / (sum + share);
      [value, sum, n, p] = [value + (own - value) * part, sum + share, unit(add(n, sub(m, n), part)), add(p, sub(q, p), part)];
    } else {
      // Each surface lies behind the other one at an outer edge.
      const outer = dot(sub(n, m), sub(q, p)) < 0;
      if (outer ? own > value : own < value) [value, n, p] = [own, m, q];
      sum += share;
    }
  }
  return value;
}
