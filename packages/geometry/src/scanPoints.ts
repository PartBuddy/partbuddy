import type { ScanMesh } from './scan';
import { surfaceOf } from './scanHull';
import type { Vec3 } from './scanVec';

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
  const whole = Float32Array.from({ length: points.length }, (_, i) => points[i] ?? 0);
  const good: number[] = [];
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < whole.length / 3; v += 1) {
    const all = [0, 1, 2].flatMap((k) => [whole[v * 3 + k] ?? NaN, normals[v * 3 + k] ?? NaN]);
    if (!all.every(Number.isFinite) || Math.hypot(normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 0) < 0.5) continue;
    good.push(v);
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k], whole[v * 3 + k] ?? 0);
      high[k] = Math.max(high[k], whole[v * 3 + k] ?? 0);
    }
  }
  const nothing: ScanMesh = { positions: new Float32Array(), index: new Uint32Array(), colors: null };
  if (good.length < 10) return nothing;
  const step = stepOf(whole, good, low, high);
  if (!(step > 0)) return nothing;

  const pad = REACH + 2;
  const origin = low.map((value) => value - pad * step) as Vec3;
  const counts = high.map((value, k) => Math.ceil((value - (low[k] ?? 0)) / step) + 2 * pad + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const sums = new Float32Array(layer * counts[2]);
  const weights = new Float32Array(sums.length);
  const occupied = new Uint8Array(sums.length);
  for (const v of good) {
    const p = [0, 1, 2].map((k) => ((whole[v * 3 + k] ?? 0) - (origin[k] ?? 0)) / step) as Vec3;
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
  return near(drawn, { origin, counts, layer, step, occupied }, colors ? { points: whole, colors, good } : null);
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
