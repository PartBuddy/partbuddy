import type { Matrix4 } from 'three';

import type { ScanMesh } from './scan';
import { AGREES, fitOf, RIM, ScanSide, type ScanFit } from './scanAlign';
import { facetsOf, loosePieces, movedScan, withoutTriangles } from './scanEdit';
import { surfaceOf, type Grid } from './scanHull';
import { ScanSurfaceTree } from './scanSurface';
import { add, sub, type Vec3 } from './scanVec';

/**
 * Two aligned scans as one mesh. Where both have the surface they are averaged, each fading out towards its rim, so no
 * double wall and no step is left; then the surface is drawn anew through both. What neither scan saw stays open.
 */

/** The most grid points. shortcut: one dense grid, too coarse for parts over some 250 mm; blocks along the surface when those matter. */
const POINTS = 24_000_000;
/** Small gaps in both scans up to twice this many steps wide are closed. */
const CLOSES = 1.1;

/** What a scan without colours is painted beside one with. */
const PLAIN = 0.4;
/** Two like-facing places no further apart (mm) are one wall seen twice: where a scan bent, more than the pose leaves over. */
const ONE_WALL = 4 * AGREES;

export interface MergedScan {
  /** Null where the scans do not fit and nobody said to join them all the same. */
  mesh: ScanMesh | null;
  fit: ScanFit;
  /** The new mesh's fineness (mm). */
  step: number;
  /** Loose splinters left out, each less than a twentieth of the part. */
  splinters: number;
}

/** Joins `second`, moved by `motion`, to `first`. A bad fit gives only the warning, unless `anyway`. */
export function mergeScans(first: ScanSide, second: ScanSide, motion: Matrix4, anyway = false): MergedScan {
  const fit = fitOf(first, second, motion);
  const step = stepFor(first.scan);
  if (fit.problem !== null && !anyway) return { mesh: null, fit, step, splinters: 0 };
  const other = new ScanSide(movedScan(second.scan, motion));
  const both = joined(averaged(first, other), averaged(other, first));
  return { ...redrawn(both, stepFor(both)), fit };
}

interface Averaged {
  scan: ScanMesh;
  /** Corners the other scan has as well. */
  shared: Uint8Array;
  /** Corners of a rim that curls away from what the other scan saw there: a scanner sees its rims at a flat angle. */
  curled: Uint8Array;
}

function averaged(side: ScanSide, other: ScanSide): Averaged {
  const { scan, tree, rim } = side;
  const positions = scan.positions.slice();
  const shared = new Uint8Array(positions.length / 3);
  const curled = new Uint8Array(shared.length);
  for (let v = 0; v < shared.length; v += 1) {
    const here = tree.at(v);
    const found = other.opposite(here, tree.cornerNormal(v), ONE_WALL);
    if (!found) {
      if ((rim[v] ?? RIM) < RIM / 2 && other.covers(here, tree.cornerNormal(v), ONE_WALL, rim[v] ?? 0)) curled[v] = 1;
      continue;
    }
    shared[v] = 1;
    positions.set(add(here, sub(found.at, here), (found.rim + 0.01) / (found.rim + (rim[v] ?? RIM) + 0.02)), v * 3);
  }
  return { scan: { ...scan, positions }, shared, curled };
}

/** All of the first, and of the second what the first does not have; the last triangles overlap, so no gap opens between. */
function joined(first: Averaged, second: Averaged): ScanMesh {
  const start = first.scan.positions.length / 3;
  const index: number[] = [];
  const take = ({ scan, curled }: Averaged, from: number, wanted: (corners: number[]) => boolean) => {
    for (let i = 0; i < scan.index.length; i += 3) {
      const corners = [0, 1, 2].map((k) => scan.index[i + k] ?? 0);
      if (!corners.some((v) => curled[v]) && wanted(corners)) for (const v of corners) index.push(from + v);
    }
  };
  take(first, 0, () => true);
  take(second, start, (corners) => !corners.every((v) => second.shared[v]));
  const put = (a: Float32Array, b: Float32Array) => {
    const all = new Float32Array(a.length + b.length);
    all.set(a);
    all.set(b, a.length);
    return all;
  };
  // Beside a coloured scan one without colours is grey, as in the view; what was put back stays known by its colour.
  const grey = ({ positions }: ScanMesh) => new Float32Array(positions.length).fill(PLAIN);
  const [a, b] = [first.scan.colors, second.scan.colors];
  return { positions: put(first.scan.positions, second.scan.positions), index: Uint32Array.from(index), colors: a || b ? put(a ?? grey(first.scan), b ?? grey(second.scan)) : null };
}

/** As fine as the scan's own triangles. */
function stepFor({ positions, index }: ScanMesh): number {
  const sides: number[] = [];
  for (let i = 0; i < index.length; i += 3 * Math.ceil(index.length / 30_000)) sides.push(Math.hypot(...[0, 1, 2].map((k) => (positions[(index[i] ?? 0) * 3 + k] ?? 0) - (positions[(index[i + 1] ?? 0) * 3 + k] ?? 0))));
  sides.sort((a, b) => a - b);
  const { low, high } = boxOf({ positions, index });
  const volume = high.reduce((product, value, k) => product * (value - (low[k] ?? 0) + 2), 1);
  return Math.max(sides[sides.length >> 1] ?? 0, 0.1, Math.cbrt(volume / POINTS));
}

function boxOf({ positions, index }: Pick<ScanMesh, 'positions' | 'index'>): { low: Vec3; high: Vec3 } {
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const v of index)
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k], positions[v * 3 + k] ?? 0);
      high[k] = Math.max(high[k], positions[v * 3 + k] ?? 0);
    }
  return { low, high };
}

function redrawn(both: ScanMesh, step: number): Omit<MergedScan, 'fit'> {
  const tree = new ScanSurfaceTree(both);
  const reach = 2 * step;
  const { low, high } = boxOf(both);
  const origin = low.map((value) => value - reach - step) as Vec3;
  const counts = high.map((value, k) => Math.ceil((value + reach + step - (origin[k] ?? 0)) / step) + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const near = new Uint8Array(layer * counts[2]);
  for (let t = 0; t < both.index.length / 3; t += 1) {
    const corners = tree.corners(t);
    const [from, to] = [Math.min, Math.max].map((pick, end) => origin.map((start, k) => Math.round((pick(...corners.map((corner) => corner[k] ?? 0)) + (end ? reach : -reach) - start) / step)) as Vec3) as [Vec3, Vec3];
    for (let z = from[2]; z <= to[2]; z += 1) for (let y = from[1]; y <= to[1]; y += 1) near.fill(1, from[0] + counts[0] * (y + counts[1] * z), to[0] + 1 + counts[0] * (y + counts[1] * z));
  }
  // Away from the surface everything counts as outside; the walls that makes within the part lie too far from the scans to stay.
  const inside = new Float32Array(near.length).fill(1e3);
  for (let i = 0; i < near.length; i += 1) {
    if (!near[i]) continue;
    const p: Vec3 = [origin[0] + (i % counts[0]) * step, origin[1] + (Math.floor(i / counts[0]) % counts[1]) * step, origin[2] + Math.floor(i / layer) * step];
    if (tree.near(p, reach)) inside[i] = tree.signed(p);
  }
  const grid: Grid = { origin, counts, layer, step, inside };
  const drawn = surfaceOf(grid, 0);
  const mesh = seen(drawn, both, tree, CLOSES * step);
  const loose = loosePieces(mesh, facetsOf(mesh));
  return { mesh: withoutTriangles(mesh, loose.triangles), step, splinters: loose.pieces };
}

/** Of the drawn surface what lies on a scan, with the scan's colours. */
function seen(drawn: ScanMesh, both: ScanMesh, tree: ScanSurfaceTree, reach: number): ScanMesh {
  const place = new Int32Array(drawn.positions.length / 3).fill(-1);
  const positions: number[] = [];
  const colors: number[] = [];
  const index: number[] = [];
  const at = (v: number): Vec3 => [drawn.positions[v * 3] ?? 0, drawn.positions[v * 3 + 1] ?? 0, drawn.positions[v * 3 + 2] ?? 0];
  for (let i = 0; i < drawn.index.length; i += 3) {
    const corners = [0, 1, 2].map((k) => drawn.index[i + k] ?? 0);
    if (!tree.near(corners.reduce<Vec3>((sum, v) => add(sum, at(v), 1 / 3), [0, 0, 0]), reach)) continue;
    for (const v of corners) {
      if ((place[v] ?? -1) < 0) {
        place[v] = positions.length / 3;
        positions.push(...at(v));
        const from = both.colors && tree.near(at(v));
        if (both.colors && from) for (let k = 0; k < 3; k += 1) colors.push(both.colors[tree.corner(from.triangle, 0) * 3 + k] ?? 0);
      }
      index.push(place[v] ?? 0);
    }
  }
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: both.colors ? Float32Array.from(colors) : null };
}

