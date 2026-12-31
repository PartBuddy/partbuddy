import type { Matrix4 } from 'three';

import type { ScanMesh } from './scan';
import { AGREES, fitOf, RIM, ScanSide, type ScanFit } from './scanAlign';
import { facetsOf, loosePieces, movedScan, withoutTriangles } from './scanEdit';
import { surfaceThrough, type Samples } from './scanField';
import { add, cross, sub, unit, type Vec3 } from './scanVec';

/**
 * Two aligned scans as one mesh. Where both have the surface they are averaged, each fading out towards its rim, so no
 * double wall and no step is left; what a scan drew on past an edge is left out; then the surface is drawn anew through the
 * corners of both. What neither scan saw stays open.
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
  const other = new ScanSide(movedScan(second.scan, motion));
  const drawn = surfaceThrough([averaged(first, other), averaged(other, first)], stepFor(first.scan));
  const loose = loosePieces(drawn, facetsOf(drawn));
  return { mesh: withoutTriangles(drawn, loose.triangles), fit, splinters: loose.pieces };
}

/** The corners of a scan, moved to the middle where the other one has the surface too. */
function averaged(side: ScanSide, other: ScanSide): Samples {
  const { scan, tree, rim } = side;
  const facing = calmNormals(scan);
  const kept: number[] = [];
  const points: number[] = [];
  for (const v of new Set(scan.index)) {
    const [here, n, inwards] = [tree.at(v), facing(v), rim[v] ?? RIM];
    const found = other.opposite(here, n, ONE_WALL);
    // A scanner sees its rims at a flat angle: one that curls away from what the other scan saw there, or runs on past an edge, is wrong.
    if (!found && ((inwards < RIM / 2 && other.covers(here, n, ONE_WALL, inwards)) || (inwards < RIM && side.past(v, other)))) continue;
    kept.push(v);
    points.push(...(found ? add(here, sub(found.at, here), (found.rim + 0.01) / (found.rim + inwards + 0.02)) : here));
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

/** The grid that gives the surface as many triangles as the scan has for it. */
function stepFor(scan: ScanMesh): number {
  const { area } = facetsOf(scan);
  return Math.max(0.1, 2.9 * Math.sqrt(area.reduce((sum, value) => sum + value, 0) / area.length));
}
