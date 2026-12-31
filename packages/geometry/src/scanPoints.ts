import type { ScanMesh } from './scan';
import { surfaceThrough } from './scanField';
import { add, dot, norm, sub, unit, type Vec3 } from './scanVec';

/** A surface for a scan that holds only points, each with the way its surface faces (its normal): see scanField.ts. */

/** So many points should share a cell where the surface runs through it: fewer leave holes, more blur it. */
const SHARED = 3;

export function meshOfPoints(points: Float32Array, normals: Float32Array, colors: Float32Array | null): ScanMesh {
  const at = seamOf(points, normals);
  if (at === null) return surfaceOfPoints(points, normals, colors);
  const [first, second] = [[0, at * 3], [at * 3, points.length]].map(([from, to]) => surfaceOfPoints(points.subarray(from, to), normals.subarray(from, to), colors?.subarray(from, to) ?? null)) as [ScanMesh, ScanMesh];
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

/** The surface through the points of one scan. */
function surfaceOfPoints(points: Float32Array, normals: Float32Array, colors: Float32Array | null): ScanMesh {
  const { good, low, high } = usable(points, normals);
  const step = good.length < 10 ? 0 : stepOf(points, good, low, high);
  if (!(step > 0)) return { positions: new Float32Array(), index: new Uint32Array(), colors: null };
  const list = (of: (v: number) => Vec3) => {
    const all = new Float32Array(good.length * 3);
    good.forEach((v, i) => {
      all.set(of(v), i * 3);
    });
    return all;
  };
  const at = (from: Float32Array, v: number): Vec3 => [from[v * 3] ?? 0, from[v * 3 + 1] ?? 0, from[v * 3 + 2] ?? 0];
  return surfaceThrough([{ points: list((v) => at(points, v)), normals: list((v) => unit(at(normals, v))), colors: colors && list((v) => at(colors, v)) }], step);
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
  let step = size / 200;
  // The filled cells of a surface go with the square of the step.
  for (let round = 0; round < 4 && step > 0; round += 1) {
    const cells = new Set<number>();
    const wide = Math.ceil(size / step) + 1;
    for (const v of good) cells.add([0, 1, 2].reduce((key, k) => key * wide + Math.floor(((points[v * 3 + k] ?? 0) - (low[k] ?? 0)) / step), 0));
    step *= Math.sqrt((SHARED * cells.size) / good.length);
  }
  return step;
}
