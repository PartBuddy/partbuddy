import type { ScanMesh } from './scan';
import { surfaceOf } from './scanHull';
import { add, dot, norm, sub, unit, type Vec3 } from './scanVec';

/**
 * A surface for a scan that holds only points: on a grid, the distance to the planes of the points round it, each point
 * having the way its surface faces (its normal). Where there are no points the surface stays open.
 */

/** So many points should share a cell where the surface runs through it: fewer leave holes, more blur it. */
const SHARED = 3;
/** The most grid points: two numbers each, and a cell for each. shortcut: dense, so large parts get coarse; blocks when those matter. */
const POINTS = 24_000_000;
/** How far a point reaches, in steps: the walls that end its reach within the part lie at least 2.5 away, what is kept at most 2.45. */
const REACH = 3;

export function meshOfPoints(points: Float32Array, normals: Float32Array, colors: Float32Array | null): ScanMesh {
  const at = seamOf(points, normals);
  if (at === null) return surfaceThrough(points, normals, colors);
  const [first, second] = [[0, at * 3], [at * 3, points.length]].map(([from, to]) => surfaceThrough(points.subarray(from, to), normals.subarray(from, to), colors?.subarray(from, to) ?? null)) as [ScanMesh, ScanMesh];
  const put = (a: Float32Array, b: Float32Array) => Float32Array.from({ length: a.length + b.length }, (_, i) => (i < a.length ? a[i] : b[i - a.length]) ?? 0);
  const corners = first.positions.length / 3;
  return {
    positions: put(first.positions, second.positions),
    index: Uint32Array.from({ length: first.index.length + second.index.length }, (_, i) => (i < first.index.length ? (first.index[i] ?? 0) : (second.index[i - first.index.length] ?? 0) + corners)),
    colors: first.colors && second.colors ? put(first.colors, second.colors) : null,
  };
}

/** So many places are looked at for a second wall, and so many pairs of walls say where one scan ends in the file. */
const LOOKED = 20_000;
const PAIRS = 300;

/**
 * Where a second scan of the same part begins in the file, null where it holds one: a scanner's software writes the scans it put
 * together one after the other, and where they do not quite lie on each other the wall is there twice. Averaged, the two
 * would give a wall in between with waves; apart, they can be laid on each other (scanCheck.ts, scanAlign.ts).
 */
function seamOf(points: Float32Array, normals: Float32Array): number | null {
  const count = points.length / 3;
  const place = (list: Float32Array, v: number): Vec3 => [list[v * 3] ?? 0, list[v * 3 + 1] ?? 0, list[v * 3 + 2] ?? 0];
  const { good, low, high } = usable(points, normals);
  if (good.length < 1000) return null;
  const step = stepOf(points, good, low, high);
  // Walls up to this far apart; closer than a step and a half they are the noise of one.
  const reach = 6 * step;
  const cell = (p: Vec3, away: Vec3 = [0, 0, 0]) => p.reduce((key, value, k) => key * 4096 + Math.floor((value - (low[k] ?? 0)) / reach) + 1 + (away[k] ?? 0), 0);
  const cells = new Map<number, number[]>();
  for (const v of good) {
    const key = cell(place(points, v));
    const list = cells.get(key);
    if (list) list.push(v);
    else cells.set(key, [v]);
  }
  const around = [-1, 0, 1].flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z])));
  const changes = new Map<number, number>();
  let pairs = 0;
  const every = Math.max(1, Math.floor(good.length / LOOKED));
  for (let i = 0; i < good.length; i += every) {
    const v = good[i] ?? 0;
    const [p, n] = [place(points, v), unit(place(normals, v))];
    for (const away of around)
      for (const other of cells.get(cell(p, away)) ?? []) {
        const way = sub(place(points, other), p);
        const height = dot(way, n);
        if (Math.abs(height) < 1.5 * step || Math.abs(height) > reach || norm(add(way, n, -height)) > 0.5 * step || dot(unit(place(normals, other)), n) < 0.9) continue;
        // Every place in the file between the two may be the seam.
        const [from, to] = [Math.min(v, other) + 1, Math.max(v, other) + 1];
        changes.set(from, (changes.get(from) ?? 0) + 1);
        changes.set(to, (changes.get(to) ?? 0) - 1);
        pairs += 1;
      }
  }
  if (pairs < PAIRS) return null;
  let [open, most, at, end] = [0, 0, 0, 0];
  for (const [from, change] of [...changes].sort(([a], [b]) => a - b)) {
    if (open === most) end = from;
    open += change;
    if (open > most) [most, at] = [open, from];
  }
  const seam = Math.round((at + Math.max(at, end)) / 2);
  return most > 0.98 * pairs && seam > count / 10 && seam < (count * 9) / 10 ? seam : null;
}

function surfaceThrough(points: Float32Array, normals: Float32Array, colors: Float32Array | null): ScanMesh {
  const { good, low, high } = usable(points, normals);
  const nothing: ScanMesh = { positions: new Float32Array(), index: new Uint32Array(), colors: null };
  if (good.length < 10) return nothing;
  const step = stepOf(points, good, low, high);
  if (!(step > 0)) return nothing;

  const pad = REACH + 2;
  const origin = low.map((value) => value - pad * step) as Vec3;
  const counts = high.map((value, k) => Math.ceil((value - (low[k] ?? 0)) / step) + 2 * pad + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const sums = new Float32Array(layer * counts[2]);
  const weights = new Float32Array(sums.length);
  const occupied = new Uint8Array(sums.length);
  for (const v of good) {
    const p = [0, 1, 2].map((k) => ((points[v * 3 + k] ?? 0) - (origin[k] ?? 0)) / step) as Vec3;
    const length = Math.hypot(normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 0);
    const n = [0, 1, 2].map((k) => (normals[v * 3 + k] ?? 0) / length) as Vec3;
    const [x, y, z] = p.map(Math.round) as Vec3;
    const home = x + counts[0] * y + layer * z;
    occupied[home] = 1;
    for (let k = -REACH; k <= REACH; k += 1)
      for (let j = -REACH; j <= REACH; j += 1)
        for (let i = -REACH; i <= REACH; i += 1) {
          const [a, b, c] = [x + i - p[0], y + j - p[1], z + k - p[2]];
          const far = a * a + b * b + c * c;
          if (far > REACH * REACH) continue;
          const at = home + i + counts[0] * j + layer * k;
          const weight = Math.exp(-1.5 * far);
          sums[at] = (sums[at] ?? 0) + weight * (a * n[0] + b * n[1] + c * n[2]) * step;
          weights[at] = (weights[at] ?? 0) + weight;
        }
  }
  // Out of reach of every point counts as outside; the walls that makes lie away from the points and are left out below.
  for (let i = 0; i < sums.length; i += 1) sums[i] = (weights[i] ?? 0) > 0 ? (sums[i] ?? 0) / (weights[i] ?? 1) : 1e3;
  const drawn = surfaceOf({ origin, counts, layer, step, inside: sums }, 0);
  return near(drawn, { origin, counts, layer, step, occupied }, colors ? { points, colors, good } : null);
}

/** The points that say where the surface is and how it faces, and the box round them. */
function usable(points: Float32Array, normals: Float32Array): { good: number[]; low: Vec3; high: Vec3 } {
  const good: number[] = [];
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < points.length / 3; v += 1) {
    const all = [0, 1, 2].flatMap((k) => [points[v * 3 + k] ?? NaN, normals[v * 3 + k] ?? NaN]);
    if (!all.every(Number.isFinite) || Math.hypot(normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 0) < 0.5) continue;
    good.push(v);
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k], points[v * 3 + k] ?? 0);
      high[k] = Math.max(high[k], points[v * 3 + k] ?? 0);
    }
  }
  return { good, low, high };
}

/** The grid's step, by how many cells the points fill: where the surface is seen, `SHARED` of them fall in one. */
function stepOf(points: Float32Array, good: number[], low: Vec3, high: Vec3): number {
  const size = Math.hypot(...low.map((value, k) => (high[k] ?? 0) - value));
  const volume = low.reduce((product, value, k) => product * ((high[k] ?? 0) - value + size * 0.02), 1);
  let step = size / 200;
  // The filled cells of a surface go with the square of the step.
  for (let round = 0; round < 4 && step > 0; round += 1) {
    const cells = new Set<number>();
    const wide = Math.ceil(size / step) + 1;
    for (const v of good) cells.add([0, 1, 2].reduce((key, k) => key * wide + Math.floor(((points[v * 3 + k] ?? 0) - (low[k] ?? 0)) / step), 0));
    step *= Math.sqrt((SHARED * cells.size) / good.length);
  }
  return Math.max(step, Math.cbrt(volume / POINTS));
}

/** Of the drawn surface what has points right beside it, with their colours. */
function near(drawn: ScanMesh, { origin, counts, layer, step, occupied }: { origin: Vec3; counts: Vec3; layer: number; step: number; occupied: Uint8Array }, painted: { points: Float32Array; colors: Float32Array; good: number[] } | null): ScanMesh {
  const cellOf = (positions: Float32Array, v: number) => [0, 1, 2].reduce((sum, k) => sum + Math.round(((positions[v * 3 + k] ?? 0) - (origin[k] ?? 0)) / step) * ([1, counts[0], layer][k] ?? 0), 0);
  const around = [0, 1, -1, counts[0], -counts[0], layer, -layer];
  const seen = new Uint8Array(drawn.positions.length / 3);
  for (let v = 0; v < seen.length; v += 1) {
    const cell = cellOf(drawn.positions, v);
    if (around.some((away) => occupied[cell + away])) seen[v] = 1;
  }
  const place = new Int32Array(seen.length).fill(-1);
  const positions: number[] = [];
  const index: number[] = [];
  const from: number[] = [];
  for (let i = 0; i < drawn.index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => drawn.index[i + k] ?? 0);
    if (!corners.every((v) => seen[v])) continue;
    for (const v of corners) {
      if ((place[v] ?? -1) < 0) {
        place[v] = from.length;
        from.push(v);
        positions.push(drawn.positions[v * 3] ?? 0, drawn.positions[v * 3 + 1] ?? 0, drawn.positions[v * 3 + 2] ?? 0);
      }
      index.push(place[v] ?? 0);
    }
  }
  if (!painted) return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null };
  const sums = new Map<number, [number, number, number, number]>();
  for (const v of painted.good) {
    const cell = cellOf(painted.points, v);
    const sum = sums.get(cell) ?? [0, 0, 0, 0];
    for (const k of [0, 1, 2] as const) sum[k] += painted.colors[v * 3 + k] ?? 0;
    sum[3] += 1;
    sums.set(cell, sum);
  }
  const colors = new Float32Array(positions.length);
  from.forEach((v, i) => {
    const cell = cellOf(drawn.positions, v);
    const all: [number, number, number, number] = [0, 0, 0, 0];
    // Its own cell's points, or those round it where it has none.
    for (const away of sums.has(cell) ? [0] : around) sums.get(cell + away)?.forEach((value, k) => (all[k as 0 | 1 | 2 | 3] += value));
    for (const k of [0, 1, 2] as const) colors[i * 3 + k] = all[k] / (all[3] || 1);
  });
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors };
}
