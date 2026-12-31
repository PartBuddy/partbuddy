import type { Matrix4 } from 'three';

import type { ScanMesh } from './scan';
import { AGREES, alignScans, fitOf, RIM, ScanSide, type Alignment, type ScanFit } from './scanAlign';
import { facetsOf, loosePieces, movedScan, withoutTriangles } from './scanEdit';
import { surfaceThrough, type Samples } from './scanField';
import { add, cross, sub, unit, type Vec3 } from './scanVec';

/**
 * Aligned scans of a part as one mesh. Where several have the surface they are averaged, each fading out towards its rim, so no
 * double wall and no step is left; what a scan drew on past an edge is left out; then the surface is drawn anew through the
 * corners of all. What no scan saw stays open.
 */

/** Two like-facing places no further apart (mm) are one wall seen twice: where a scan bent, more than the pose leaves over. */
const ONE_WALL = 4 * AGREES;
/** What a scan's very rim still has to say beside the other scan. */
const AT_RIM = 0.05;

export interface MergedScan {
  /** Null where the scans do not fit and nobody said to join them all the same. */
  mesh: ScanMesh | null;
  fit: ScanFit;
  /** Loose splinters left out, each less than a twentieth of the part. */
  splinters: number;
}

/** Joins `second`, moved by `motion`, to `first`. A bad fit gives only the warning, unless `anyway`. */
export function mergeScans(first: ScanSide, second: ScanSide, motion: Matrix4, anyway = false): MergedScan {
  const fit = fitOf(first, second, motion);
  if (fit.problem !== null && !anyway) return { mesh: null, fit, splinters: 0 };
  return { ...joinScans([first.scan, movedScan(second.scan, motion)]), fit };
}

/** Joins scans of one part that lie where they belong. */
export function joinScans(scans: ScanMesh[]): { mesh: ScanMesh; splinters: number } {
  const sides = scans.map((scan) => new ScanSide(scan));
  const drawn = surfaceThrough(sides.map((side) => averaged(side, sides.filter((other) => other !== side))), Math.min(...scans.map(stepFor)));
  const loose = loosePieces(drawn, facetsOf(drawn));
  return { mesh: withoutTriangles(drawn, loose.triangles), splinters: loose.pieces };
}

/** The corners of a scan, moved to the middle where others have the surface too. */
function averaged(side: ScanSide, others: ScanSide[]): Samples {
  const { scan, tree, rim } = side;
  const facing = calmNormals(scan);
  const kept: number[] = [];
  const points: number[] = [];
  for (const v of new Set(scan.index)) {
    const [here, n, inwards] = [tree.at(v), facing(v), rim[v] ?? RIM];
    const found = others.flatMap((other) => other.opposite(here, n, ONE_WALL) ?? []);
    // A scanner sees its rims at a flat angle: one that curls away from what another scan saw there, or runs on past an edge, is wrong.
    if (found.length === 0 && inwards < RIM && others.some((other) => (inwards < RIM / 2 && other.covers(here, n, ONE_WALL, inwards)) || side.past(v, other))) continue;
    kept.push(v);
    const sum = found.reduce((all, one) => all + one.rim + 0.01, inwards + 0.01);
    points.push(...found.reduce((at, one) => add(at, sub(one.at, here), (one.rim + 0.01) / sum), here));
  }
  const list = (of: (v: number) => Vec3) => Float32Array.from(kept.flatMap(of));
  const { colors } = scan;
  return {
    points: Float32Array.from(points),
    normals: list(facing),
    colors: colors && list((v) => [colors[v * 3] ?? 0, colors[v * 3 + 1] ?? 0, colors[v * 3 + 2] ?? 0]),
    weights: Float32Array.from(kept, (v) => AT_RIM + (rim[v] ?? RIM) / RIM),
  };
}

/** The way the surface faces round each corner, by area and with its neighbours: the tiny triangles of a noisy scan face anywhere. */
function calmNormals({ positions, index }: ScanMesh): (v: number) => Vec3 {
  const at = (list: ArrayLike<number>, v: number): Vec3 => [list[v * 3] ?? 0, list[v * 3 + 1] ?? 0, list[v * 3 + 2] ?? 0];
  let sums = new Float64Array(positions.length);
  for (const round of [0, 1]) {
    const next = new Float64Array(positions.length);
    for (let i = 0; i < index.length; i += 3) {
      const corners = [index[i] ?? 0, index[i + 1] ?? 0, index[i + 2] ?? 0] as const;
      const [a, b, c] = corners.map((v) => at(round === 0 ? positions : sums, v)) as [Vec3, Vec3, Vec3];
      const own = round === 0 ? cross(sub(b, a), sub(c, a)) : add(add(a, b), c);
      for (const v of corners) for (const k of [0, 1, 2] as const) next[v * 3 + k] = (next[v * 3 + k] ?? 0) + own[k];
    }
    sums = next;
  }
  return (v) => unit(at(sums, v));
}

/**
 * Lays each scan of a part on those that already lie, the first one stays: what fits at once, then what only now has enough in
 * common with the others, last what fits but may slide. Null for one that finds no place, or several.
 */
export function alignAll([first, ...rest]: ScanSide[]): (Alignment | null)[] {
  if (!first) return [];
  const laid: (Alignment | null)[] = rest.map(() => null);
  let whole = first;
  for (let open = rest.map((_, i) => i); open.length > 0; ) {
    const found = open.flatMap((i) => {
      const [only, ...more] = alignScans(whole, rest[i] ?? first);
      return only && more.length === 0 && FITS.has(only.fit.problem) ? [{ i, only }] : [];
    });
    const sure = found.filter(({ only }) => only.fit.problem !== 'slides');
    const take = sure.length > 0 ? sure : found.slice(0, 1);
    if (take.length === 0) break;
    for (const { i, only } of take) laid[i] = only;
    open = open.filter((i) => laid[i] === null);
    if (open.length > 0) whole = new ScanSide(together([whole.scan, ...take.map(({ i, only }) => movedScan((rest[i] ?? first).scan, only.motion))]));
  }
  return laid;
}

/** What a scan may show besides fitting: that it slides is said, and among several two may well show the same side. */
const FITS = new Set<ScanFit['problem']>([null, 'slides', 'same-side']);

function together(scans: ScanMesh[]): ScanMesh {
  const positions = new Float32Array(scans.reduce((sum, scan) => sum + scan.positions.length, 0));
  const index = new Uint32Array(scans.reduce((sum, scan) => sum + scan.index.length, 0));
  let [corners, triangles] = [0, 0];
  for (const scan of scans) {
    positions.set(scan.positions, corners);
    index.set(scan.index.map((v) => v + corners / 3), triangles);
    corners += scan.positions.length;
    triangles += scan.index.length;
  }
  return { positions, index, colors: null };
}

/** The grid that gives the surface as many triangles as the scan has for it. */
function stepFor(scan: ScanMesh): number {
  const { area } = facetsOf(scan);
  return Math.max(0.1, 2.9 * Math.sqrt(area.reduce((sum, value) => sum + value, 0) / area.length));
}
