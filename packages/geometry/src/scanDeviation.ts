import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';

/**
 * How far a scan lies from the part rebuilt from it: at each of its corners the distance to the body's surface, more than
 * nothing where the scan stands out of the body. For a picture in colours, and a list of where it is off the most.
 */

type Vec3 = [number, number, number];
export interface ScanDeviation {
  /** In mm for each corner of the scan; NaN where it lies further than `FAR` from the body or belongs to no triangle. */
  off: Float32Array;
  /** Of the corners measured: the middle one, and what 95 % lie within, both in mm. */
  middle: number;
  usual: number;
  /** The share of the measured corners within 0.1 and 0.25 mm. */
  within: { tenth: number; quarter: number };
  /** The share of the scan's corners too far from the body to belong to it. */
  apart: number;
  /** The places that are off the most, each the worst one round about, worst first; none within the scanner's noise. */
  worst: { at: Vec3; off: number; /** Of what is off round about, to the same side by at least half as much, in mm². */ area: number; /** Where that surface looks to. */ facing: Vec3 }[];
}

/** Beyond this (mm) a place of the scan belongs to something else, or to what is not rebuilt yet. */
export const FAR = 3;
/** Below this (mm) a place is as good as a scan gets. */
const NOISE = 0.1;
/** Two of the worst places lie at least this share of the scan's size apart. */
const ROUND_ABOUT = 0.08;
/** A place counts among the worst only when its neighbours are off too: a single spike of the scanner is none. */
const NEIGHBOURS = 6;

export function scanDeviation(scan: Pick<ScanMesh, 'positions' | 'index'>, body: Pick<ScanMesh, 'positions' | 'index'>, most = 6): ScanDeviation | null {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(body.positions, 3)).setIndex(new BufferAttribute(body.index.slice(), 1));
  const tree = new MeshBVH(geometry);
  const faces = geometry.index?.array ?? body.index;
  const count = scan.positions.length / 3;
  const used = new Uint8Array(count);
  for (const v of scan.index) used[v] = 1;
  const off = new Float32Array(count).fill(NaN);
  const point = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const [a, b, c, away] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  // Off any grid the body is built on: a ray along one would run through edges.
  const way = new Vector3(0.3141, 0.5926, 0.7413).normalize();
  const reach = tree.getBoundingBox(new Box3());
  let total = 0;
  const measured: number[] = [];
  for (let v = 0; v < count; v += 1) {
    if (!used[v]) continue;
    total += 1;
    point.fromArray(scan.positions, v * 3);
    if (reach.distanceToPoint(point) > FAR || !tree.closestPointToPoint(point, hit, 0, FAR) || hit.distance > FAR) continue;
    let side = 1;
    if (hit.distance > 0) {
      const corner = (k: number) => (faces[hit.faceIndex * 3 + k] ?? 0) * 3;
      a.fromArray(body.positions, corner(0));
      b.fromArray(body.positions, corner(1)).sub(a);
      c.fromArray(body.positions, corner(2)).sub(a);
      const facing = away.copy(point).sub(hit.point).dot(b.cross(c).normalize()) / hit.distance;
      // Straight above a face its normal says the side; past an edge two faces may disagree, and a ray counts the walls.
      side = Math.abs(facing) > 0.99 ? Math.sign(facing) : tree.raycast(new Ray(point, way), DoubleSide).length % 2 === 1 ? -1 : 1;
    }
    off[v] = side * hit.distance;
    measured.push(v);
  }
  if (measured.length === 0) return null;
  const at = (v: number) => off[v] ?? 0;
  const signed = Float32Array.from(measured, at).sort();
  const plain = signed.map(Math.abs).sort();
  const share = (limit: number) => {
    let low = 0;
    for (let high = plain.length; low < high; ) {
      const mid = (low + high) >> 1;
      if ((plain[mid] ?? 0) <= limit) low = mid + 1;
      else high = mid;
    }
    return low / plain.length;
  };
  return {
    off,
    middle: signed[signed.length >> 1] ?? 0,
    usual: plain[Math.floor(plain.length * 0.95)] ?? 0,
    within: { tenth: share(0.1), quarter: share(0.25) },
    apart: 1 - measured.length / total,
    worst: worstPlaces(scan, off, measured, most),
  };
}

/** The surface round a corner that is off to the same side by at least half as much. */
function roundAbout(positions: Float32Array, index: Uint32Array, off: Float32Array, from: number): { area: number; facing: Vec3 } {
  const peak = off[from] ?? 0;
  const belongs = (v: number) => (off[v] ?? NaN) * Math.sign(peak) >= Math.max(NOISE, Math.abs(peak) / 2);
  const reached = new Uint8Array(off.length);
  reached[from] = 1;
  const taken: number[] = [];
  const left = new Set<number>();
  for (let t = 0; t < index.length; t += 3) if (belongs(index[t] ?? 0) && belongs(index[t + 1] ?? 0) && belongs(index[t + 2] ?? 0)) left.add(t);
  // Over and over the triangles left, each time a ring further.
  for (let grown = true; grown; ) {
    grown = false;
    for (const t of left) {
      const corners = [index[t] ?? 0, index[t + 1] ?? 0, index[t + 2] ?? 0];
      if (!corners.some((v) => reached[v])) continue;
      for (const v of corners) reached[v] = 1;
      taken.push(t);
      left.delete(t);
      grown = true;
    }
  }
  const sum = new Vector3();
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  let area = 0;
  for (const t of taken) {
    a.fromArray(positions, (index[t] ?? 0) * 3);
    b.fromArray(positions, (index[t + 1] ?? 0) * 3).sub(a);
    c.fromArray(positions, (index[t + 2] ?? 0) * 3).sub(a);
    b.cross(c).divideScalar(2);
    area += b.length();
    sum.add(b);
  }
  return { area, facing: sum.normalize().toArray() };
}

function worstPlaces({ positions, index }: Pick<ScanMesh, 'positions' | 'index'>, off: Float32Array, measured: number[], most: number): ScanDeviation['worst'] {
  // Each corner as its neighbours have it at least: the least of them that is off to the same side.
  const steady = Float32Array.from(off, Math.abs);
  const around = new Uint8Array(off.length);
  for (let i = 0; i < index.length; i += 1) {
    const v = index[i] ?? 0;
    const next = index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
    around[v] = Math.min(255, (around[v] ?? 0) + 1);
    const [here, there] = [off[v] ?? NaN, off[next] ?? NaN];
    if (Number.isNaN(there)) continue;
    steady[v] = Math.min(steady[v] ?? 0, here * there > 0 ? Math.abs(there) : 0);
  }
  const box = new Box3();
  const point = new Vector3();
  for (const v of measured) box.expandByPoint(point.fromArray(positions, v * 3));
  const apart = box.getSize(point).length() * ROUND_ABOUT;
  const order = measured.filter((v) => (around[v] ?? 0) >= Math.min(NEIGHBOURS, 3)).sort((p, q) => (steady[q] ?? 0) - (steady[p] ?? 0));
  const worst: ScanDeviation['worst'] = [];
  for (const v of order) {
    if (worst.length === most || (steady[v] ?? 0) < NOISE) break;
    const at: Vec3 = [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];
    if (worst.every((other) => Math.hypot(at[0] - other.at[0], at[1] - other.at[1], at[2] - other.at[2]) > apart)) worst.push({ at, off: off[v] ?? 0, ...roundAbout(positions, index, off, v) });
  }
  return worst;
}
