import { Box3, Matrix4, Quaternion, SRGBColorSpace, Color, Vector3 } from 'three';

import type { ScanMesh } from './scan';
import { add, cross, sub, unit } from './scanVec';

/**
 * Cleaning a scan and standing it up. Every function names triangles by their number in `mesh.index` and leaves the mesh
 * as it is; the methods are the usual ones (random planes with a refit, union of corners, growing from a click).
 */

type Vec3 = [number, number, number];
export interface ScanPlane {
  /** A point on the plane. */
  origin: Vec3;
  /** Unit length, pointing out of the scanned thing. */
  normal: Vec3;
}

/** Centre, unit normal and area of every triangle. */
export interface Facets {
  centre: Float32Array;
  normal: Float32Array;
  area: Float32Array;
}

export function facetsOf({ positions, index }: ScanMesh): Facets {
  const count = index.length / 3;
  const centre = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const area = new Float32Array(count);
  for (let t = 0; t < count; t += 1) {
    const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
    const [ax = 0, ay = 0, az = 0] = [positions[a], positions[a + 1], positions[a + 2]];
    const [bx = 0, by = 0, bz = 0] = [positions[b], positions[b + 1], positions[b + 2]];
    const [cx = 0, cy = 0, cz = 0] = [positions[c], positions[c + 1], positions[c + 2]];
    const x = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const y = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const z = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const length = Math.sqrt(x * x + y * y + z * z);
    const scale = length > 0 ? 1 / length : 0;
    centre[t * 3] = (ax + bx + cx) / 3;
    centre[t * 3 + 1] = (ay + by + cy) / 3;
    centre[t * 3 + 2] = (az + bz + cz) / 3;
    normal[t * 3] = x * scale;
    normal[t * 3 + 1] = y * scale;
    normal[t * 3 + 2] = z * scale;
    area[t] = length / 2;
  }
  return { centre, normal, area };
}

/** What brings a scan back to before an edit: the scan itself, or where the edit moved few corners, only where those were. */
export type ScanBefore = { mesh: ScanMesh } | { corners: Uint32Array; places: Float32Array };

export function beforeEdit(before: ScanMesh, after: ScanMesh): ScanBefore {
  if (after.index !== before.index || after.colors !== before.colors) return { mesh: before };
  const corners: number[] = [];
  for (let v = 0; v < before.positions.length / 3; v += 1)
    if ([0, 1, 2].some((k) => before.positions[v * 3 + k] !== after.positions[v * 3 + k])) corners.push(v);
  // A corner by number takes four numbers' room instead of three; near that the scan itself is as small.
  if (corners.length * 6 > before.positions.length) return { mesh: before };
  return { corners: Uint32Array.from(corners), places: Float32Array.from(corners.flatMap((v) => [...before.positions.subarray(v * 3, v * 3 + 3)])) };
}

export function takenBack(now: ScanMesh, before: ScanBefore): ScanMesh {
  if ('mesh' in before) return before.mesh;
  const positions = now.positions.slice();
  before.corners.forEach((v, i) => {
    positions.set(before.places.subarray(i * 3, i * 3 + 3), v * 3);
  });
  return { ...now, positions };
}

/** The plane through `triangles` with the least squares of their distances, weighted by area, and the spread about it. */
export function fitPlane({ centre, normal, area }: Facets, triangles: ArrayLike<number>): (ScanPlane & { spread: number }) | null {
  let weight = 0;
  const o = [0, 0, 0];
  const n = [0, 0, 0];
  for (let i = 0; i < triangles.length; i += 1) {
    const t = triangles[i] ?? 0;
    const w = area[t] ?? 0;
    weight += w;
    for (let k = 0; k < 3; k += 1) {
      o[k] = (o[k] ?? 0) + w * (centre[t * 3 + k] ?? 0);
      n[k] = (n[k] ?? 0) + w * (normal[t * 3 + k] ?? 0);
    }
  }
  if (weight === 0) return null;
  const [ox = 0, oy = 0, oz = 0] = o.map((value) => value / weight);
  const m = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < triangles.length; i += 1) {
    const t = triangles[i] ?? 0;
    const w = (area[t] ?? 0) / weight;
    const [x, y, z] = [(centre[t * 3] ?? 0) - ox, (centre[t * 3 + 1] ?? 0) - oy, (centre[t * 3 + 2] ?? 0) - oz];
    [x * x, x * y, x * z, y * y, y * z, z * z].forEach((value, k) => {
      m[k] = (m[k] ?? 0) + w * value;
    });
  }
  const found = smallestAxis(m as [number, number, number, number, number, number]);
  const outward = found.axis[0] * (n[0] ?? 0) + found.axis[1] * (n[1] ?? 0) + found.axis[2] * (n[2] ?? 0) < 0 ? -1 : 1;
  return { origin: [ox, oy, oz], normal: found.axis.map((value) => value * outward) as Vec3, spread: Math.sqrt(Math.max(0, found.value)) };
}

/** The eigenvector of the smallest eigenvalue of a symmetric matrix (xx, xy, xz, yy, yz, zz), by Jacobi turns. */
export function smallestAxis([xx, xy, xz, yy, yz, zz]: [number, number, number, number, number, number]): { axis: Vec3; value: number } {
  const a = [[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]] as [Vec3, Vec3, Vec3];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [Vec3, Vec3, Vec3];
  for (let sweep = 0; sweep < 24; sweep += 1) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (Math.abs(a[p][q]) < 1e-18) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = (theta < 0 ? -1 : 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (const row of [0, 1, 2] as const) [a[row][p], a[row][q]] = [c * a[row][p] - s * a[row][q], s * a[row][p] + c * a[row][q]];
      for (const column of [0, 1, 2] as const) [a[p][column], a[q][column]] = [c * a[p][column] - s * a[q][column], s * a[p][column] + c * a[q][column]];
      for (const row of [0, 1, 2] as const) [v[row][p], v[row][q]] = [c * v[row][p] - s * v[row][q], s * v[row][p] + c * v[row][q]];
    }
  }
  const least = ([0, 1, 2] as const).reduce<0 | 1 | 2>((best, k) => (a[k][k] < a[best][best] ? k : best), 0);
  return { axis: [v[0][least], v[1][least], v[2][least]], value: a[least][least] };
}

/** The same numbers every time, so a scan gives the same suggestion again. */
function* random(): Generator<number, never> {
  let state = 0x9e3779b9;
  for (;;) {
    state = Math.imul(state ^ (state >>> 15), state | 1);
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61);
    yield ((state ^ (state >>> 14)) >>> 0) / 2 ** 32;
    state = (state + 0x6d2b79f5) | 0;
  }
}

/** Triangles whose normal is within this of a plane's belong to it: a scanner's noise tilts small ones by 20° and more. */
const ALONG = Math.cos((35 * Math.PI) / 180);

/** Each triangle's normal, evened out with those round its corners: noise tilts the small triangles of a table by more than `ALONG`. */
function smoothedNormals({ positions, index }: ScanMesh, { normal, area }: Facets): Float32Array {
  // Plain loops: this goes over millions of triangles.
  const sums = new Float64Array(positions.length);
  for (let i = 0; i < index.length; i += 1) {
    const [v, t] = [(index[i] ?? 0) * 3, Math.floor(i / 3)];
    for (let k = 0; k < 3; k += 1) sums[v + k] = (sums[v + k] ?? 0) + (normal[t * 3 + k] ?? 0) * (area[t] ?? 0);
  }
  const smoothed = new Float32Array(normal.length);
  for (let t = 0; t < area.length; t += 1) {
    const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
    const at = (k: number) => (sums[a + k] ?? 0) + (sums[b + k] ?? 0) + (sums[c + k] ?? 0);
    const [x, y, z] = [at(0), at(1), at(2)];
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    smoothed[t * 3] = x / length;
    smoothed[t * 3 + 1] = y / length;
    smoothed[t * 3 + 2] = z / length;
  }
  return smoothed;
}

/**
 * The table a thing was scanned on: the plane that faces the thing and holds the most surface, with next to nothing behind it.
 * The thing's own flat underside faces away from it and is none. Gives the triangles of the table and of what lies below.
 */
export function findTable(mesh: ScanMesh, facets: Facets, diagonal: number): { plane: ScanPlane; triangles: Uint32Array } | null {
  const { centre, area } = facets;
  const normal = smoothedNormals(mesh, facets);
  const count = area.length;
  const next = random();
  const draw = () => next.next().value;
  // Drawn by area, so a finely scanned corner weighs no more than a coarse one.
  const sums = new Float64Array(count);
  let total = 0;
  for (let t = 0; t < count; t += 1) sums[t] = total += area[t] ?? 0;
  const pick = () => {
    const at = draw() * total;
    let low = 0;
    let high = count - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((sums[middle] ?? 0) < at) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  if (count === 0 || total === 0) return null;
  const sample = Uint32Array.from({ length: 3000 }, pick);
  const band = Math.max(0.15, diagonal * 0.002);
  const p = (t: number) => new Vector3().fromArray(centre, t * 3);
  const one = () => sample[Math.floor(draw() * sample.length)] ?? 0;
  let best: { origin: Vector3; normal: Vector3; hits: number } | null = null;
  // Three hits on a table of a twentieth come once in 8,000 draws, so most draws are dropped at a glance: their normals disagree.
  for (let round = 0; round < 30_000; round += 1) {
    const [a, b, c] = [one(), one(), one()];
    const origin = p(a);
    const n = p(b).sub(origin).cross(p(c).sub(origin));
    if (n.lengthSq() === 0) continue;
    n.normalize();
    const tilts = [a, b, c].map((t) => n.x * (normal[t * 3] ?? 0) + n.y * (normal[t * 3 + 1] ?? 0) + n.z * (normal[t * 3 + 2] ?? 0));
    if (!tilts.every((cosine) => cosine > ALONG) && !tilts.every((cosine) => cosine < -ALONG)) continue;
    let hits = 0;
    let facing = 0;
    let above = 0;
    let below = 0;
    for (const t of sample) {
      const d = ((centre[t * 3] ?? 0) - origin.x) * n.x + ((centre[t * 3 + 1] ?? 0) - origin.y) * n.y + ((centre[t * 3 + 2] ?? 0) - origin.z) * n.z;
      if (d > band) above += 1;
      else if (d < -band) below += 1;
      else {
        const cosine = (normal[t * 3] ?? 0) * n.x + (normal[t * 3 + 1] ?? 0) * n.y + (normal[t * 3 + 2] ?? 0) * n.z;
        if (Math.abs(cosine) > ALONG) [hits, facing] = [hits + 1, facing + Math.sign(cosine)];
      }
    }
    const faces = (above >= below ? facing : -facing) > hits * 0.8;
    // Behind a turntable a scanner sees its rim and clamps too, 5 to 6 % in raw scans of 2026-12-31.
    if (!faces || Math.min(above, below) > sample.length * 0.1 || hits <= (best?.hits ?? sample.length * 0.04)) continue;
    best = { origin, normal: above >= below ? n : n.negate(), hits };
  }
  if (!best) return null;
  const near = (plane: ScanPlane, reach: number) => {
    const list: number[] = [];
    for (let t = 0; t < count; t += 1) if (Math.abs(distance(plane, centre, t)) <= reach && Math.abs(along(plane, normal, t)) > ALONG) list.push(t);
    return list;
  };
  let plane: ScanPlane = { origin: best.origin.toArray(), normal: best.normal.toArray() };
  for (let refit = 0; refit < 3; refit += 1) {
    const fitted = fitPlane(facets, near(plane, band));
    if (!fitted) break;
    // Kept pointing at the thing, whichever way the scanner turned the table's triangles.
    const turned = fitted.normal[0] * plane.normal[0] + fitted.normal[1] * plane.normal[1] + fitted.normal[2] * plane.normal[2] < 0;
    plane = { origin: fitted.origin, normal: turned ? (fitted.normal.map((value) => -value) as Vec3) : fitted.normal };
  }
  const triangles: number[] = [];
  for (let t = 0; t < count; t += 1) {
    const d = distance(plane, centre, t);
    if (d < -band || (d <= band && Math.abs(along(plane, normal, t)) > ALONG)) triangles.push(t);
  }
  return { plane, triangles: Uint32Array.from(triangles) };
}

const distance = ({ origin, normal }: ScanPlane, centre: Float32Array, t: number) =>
  ((centre[t * 3] ?? 0) - origin[0]) * normal[0] + ((centre[t * 3 + 1] ?? 0) - origin[1]) * normal[1] + ((centre[t * 3 + 2] ?? 0) - origin[2]) * normal[2];
const along = ({ normal }: ScanPlane, normals: Float32Array, t: number) =>
  (normals[t * 3] ?? 0) * normal[0] + (normals[t * 3 + 1] ?? 0) * normal[1] + (normals[t * 3 + 2] ?? 0) * normal[2];

/** What hangs together: each corner's piece by `root`, the surface of each, and the `largest`. */
export function piecesOf({ positions, index }: ScanMesh, { area }: Facets): { root: (v: number) => number; sums: Map<number, number>; largest: number } {
  const parent = Int32Array.from({ length: positions.length / 3 }, (_, i) => i);
  const root = (v: number) => {
    let at = v;
    for (let up = parent[at] ?? at; up !== at; up = parent[at] ?? at) {
      parent[at] = parent[up] ?? up;
      at = up;
    }
    return at;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = root(index[i] ?? 0);
    parent[root(index[i + 1] ?? 0)] = a;
    parent[root(index[i + 2] ?? 0)] = a;
  }
  const sums = new Map<number, number>();
  for (let t = 0; t < area.length; t += 1) {
    const piece = root(index[t * 3] ?? 0);
    sums.set(piece, (sums.get(piece) ?? 0) + (area[t] ?? 0));
  }
  let largest = -1;
  for (const [piece, sum] of sums) if (sum > (sums.get(largest) ?? -1)) largest = piece;
  return { root, sums, largest };
}

/** From this share of the thing's surface on a loose piece may be its own. */
const OWN = 0.01;

/**
 * Loose pieces that are the thing's own: a stick's cap whose dark stem no scanner saw floats over it. They are no splinters,
 * and lie nearer to the thing than they are wide (9 and 11 mm in raw scans of 2026-12-31; what is left of a turntable 24 mm and more).
 * `piece` tells the piece of each triangle, or -1 for one that is gone.
 */
export function ownPieces({ centre }: Facets, piece: Int32Array, sums: Map<number, number>, largest: number): Set<number> {
  const whole = sums.get(largest) ?? 0;
  const own = new Set<number>();
  for (const [id, sum] of sums) {
    if (id === largest || sum < whole * OWN || sum >= whole / 20) continue;
    const box = new Box3();
    const at = new Vector3();
    piece.forEach((entry, t) => {
      if (entry === id) box.expandByPoint(at.fromArray(centre, t * 3));
    });
    const middle = box.getCenter(new Vector3());
    const half = box.getSize(at).lengthSq() / 4;
    for (let t = 0; t < piece.length; t += 1) {
      if (piece[t] !== largest) continue;
      const away = ((centre[t * 3] ?? 0) - middle.x) ** 2 + ((centre[t * 3 + 1] ?? 0) - middle.y) ** 2 + ((centre[t * 3 + 2] ?? 0) - middle.z) ** 2;
      if (away >= half) continue;
      own.add(id);
      break;
    }
  }
  return own;
}

/** Pieces that hang together with less than a twentieth of the largest one's surface and are not its own, and how many there are; `whole`: the scan is one piece. */
export function loosePieces(mesh: ScanMesh, facets: Facets): { triangles: Uint32Array; pieces: number; whole: boolean } {
  const { index } = mesh;
  const { area } = facets;
  const { root, sums, largest } = piecesOf(mesh, facets);
  const piece = Int32Array.from(area, (_, t) => root(index[t * 3] ?? 0));
  const own = ownPieces(facets, piece, sums, largest);
  const loose = new Set([...sums].filter(([id, sum]) => sum < (sums.get(largest) ?? 0) / 20 && !own.has(id)).map(([id]) => id));
  const triangles: number[] = [];
  piece.forEach((id, t) => {
    if (loose.has(id)) triangles.push(t);
  });
  return { triangles: Uint32Array.from(triangles), pieces: loose.size, whole: sums.size < 2 };
}

/**
 * The table a scan may still hold, or null: a plane that faces the thing and has two fifths of all there is. A
 * wide plate scanned from above looks the same, so this is a question to the user and not a fact.
 */
export function likelyTable(mesh: ScanMesh, facets: Facets): ReturnType<typeof findTable> {
  const { min, max } = extent(mesh, new Matrix4());
  const table = findTable(mesh, facets, Math.hypot(...max.map((value, axis) => value - (min[axis] ?? 0))));
  if (!table) return null;
  const facing = table.triangles.reduce((sum, t) => sum + (facets.area[t] ?? 0) * along(table.plane, facets.normal, t), 0);
  return facing > 0.4 * facets.area.reduce((sum, value) => sum + value, 0) ? table : null;
}
export const mayStandOnTable = (mesh: ScanMesh, facets: Facets): boolean => likelyTable(mesh, facets) !== null;

/** A piece at least this share of the table's radius out from its middle, and this much smaller than the thing, is the table's own. */
const OUT = 0.7;
const SMALL = 0.25;

/** All that is not the scanned thing: the table, what lies loose without it, and the clamps and torn rim round a turntable. Null where there is no table. */
export function tableAndRests(mesh: ScanMesh, facets: Facets, diagonal: number): Uint32Array | null {
  const table = findTable(mesh, facets, diagonal);
  if (!table) return null;
  const { centre, area } = facets;
  const { origin } = table.plane;
  /** How far out a triangle lies from the table's middle, along the table. */
  const out = (t: number) => Math.sqrt(Math.max(0, [0, 1, 2].reduce((sum, k) => sum + ((centre[t * 3 + k] ?? 0) - (origin[k] ?? 0)) ** 2, 0) - distance(table.plane, centre, t) ** 2));
  const reach = Math.sqrt(table.triangles.reduce((sum, t) => sum + (area[t] ?? 0), 0) / Math.PI);
  const rest = withoutTriangles(mesh, table.triangles);
  const taken = new Uint8Array(area.length);
  for (const t of table.triangles) taken[t] = 1;
  const kept = Uint32Array.from({ length: area.length }, (_, t) => t).filter((t) => !taken[t]);
  const { root, sums, largest } = piecesOf(rest, { ...facets, area: Float32Array.from(kept, (t) => area[t] ?? 0) });
  const inmost = new Map<number, number>();
  const pieces = Int32Array.from(kept, (_, i) => root(rest.index[i * 3] ?? 0));
  kept.forEach((t, i) => inmost.set(pieces[i] ?? 0, Math.min(inmost.get(pieces[i] ?? 0) ?? Infinity, out(t))));
  const whole = sums.get(largest) ?? 0;
  const piece = new Int32Array(area.length).fill(-1);
  kept.forEach((t, i) => {
    piece[t] = pieces[i] ?? 0;
  });
  const own = ownPieces(facets, piece, sums, largest);
  return Uint32Array.from([...table.triangles, ...kept.filter((_, i) => {
    const id = pieces[i] ?? 0;
    const share = (sums.get(id) ?? 0) / whole;
    return (share < 1 / 20 && !own.has(id)) || (share < SMALL && (inmost.get(id) ?? 0) > OUT * reach);
  })]);
}

/** A loop's edges are looked up by the row of the screen a triangle lies in, of so many over the loop's height. */
const ROWS = 1024;

/** The triangles whose centre lies inside `loop` on screen, through the whole scan; `view` maps the world to -1…1. */
export function insideLoop({ centre }: Facets, view: ArrayLike<number>, loop: readonly (readonly [number, number])[]): Uint32Array {
  const [xx = 0, xy = 0, , xw = 0, yx = 0, yy = 0, , yw = 0, zx = 0, zy = 0, , zw = 0, ox = 0, oy = 0, , ow = 0] = Array.from(view);
  const [left, right] = [Math.min(...loop.map(([x]) => x)), Math.max(...loop.map(([x]) => x))];
  const [low, high] = [Math.min(...loop.map(([, y]) => y)), Math.max(...loop.map(([, y]) => y))];
  const rowOf = (y: number) => Math.min(ROWS - 1, Math.floor(((y - low) / (high - low)) * ROWS));
  const rows: (readonly [number, number, number, number])[][] = Array.from({ length: ROWS }, () => []);
  loop.forEach(([ax, ay], i) => {
    const [bx, by] = loop[(i + 1) % loop.length] ?? [ax, ay];
    // A level edge is never crossed.
    if (ay !== by) for (let row = rowOf(Math.min(ay, by)); row <= rowOf(Math.max(ay, by)); row += 1) rows[row]?.push([ax, ay, bx, by]);
  });
  const triangles: number[] = [];
  for (let at = 0; at < centre.length; at += 3) {
    const x = centre[at] ?? 0;
    const y = centre[at + 1] ?? 0;
    const z = centre[at + 2] ?? 0;
    const w = xw * x + yw * y + zw * z + ow;
    if (w <= 0) continue;
    const sx = (xx * x + yx * y + zx * z + ox) / w;
    const sy = (xy * x + yy * y + zy * z + oy) / w;
    if (sx < left || sx > right || sy < low || sy > high) continue;
    let inside = false;
    for (const [ax, ay, bx, by] of rows[rowOf(sy)] ?? []) if (ay > sy !== by > sy && sx < ((bx - ax) * (sy - ay)) / (by - ay) + ax) inside = !inside;
    if (inside) triangles.push(at / 3);
  }
  return Uint32Array.from(triangles);
}

/** The scan without `triangles`. */
export function withoutTriangles(mesh: ScanMesh, triangles: Uint32Array): ScanMesh {
  const gone = new Uint8Array(mesh.index.length / 3);
  for (const t of triangles) gone[t] = 1;
  const index = new Uint32Array(mesh.index.length - triangles.length * 3);
  let at = 0;
  for (let t = 0; t < gone.length; t += 1) {
    if (gone[t]) continue;
    index.set(mesh.index.subarray(t * 3, t * 3 + 3), at);
    at += 3;
  }
  return { ...mesh, index };
}

/**
 * The flat face around a clicked point: grown from there over triangles near the plane fitted so far and facing its way,
 * so it stops at the face's edge. Null where nothing lies near the point.
 */
export function planeAt(facets: Facets, point: Vec3): (ScanPlane & { spread: number; triangles: Uint32Array }) | null {
  const { centre } = facets;
  const count = centre.length / 3;
  const away = new Float32Array(count);
  for (let t = 0; t < count; t += 1) away[t] = Math.hypot((centre[t * 3] ?? 0) - point[0], (centre[t * 3 + 1] ?? 0) - point[1], (centre[t * 3 + 2] ?? 0) - point[2]);
  const within = (reach: number) => {
    const list: number[] = [];
    for (let t = 0; t < count; t += 1) if ((away[t] ?? 0) <= reach) list.push(t);
    return list;
  };
  // The first patch: large enough to even out the noise, at least 0.5 mm.
  let nearest = Infinity;
  for (const value of away) nearest = Math.min(nearest, value);
  if (!Number.isFinite(nearest)) return null;
  let reach = nearest + 0.5;
  let patch = within(reach);
  while (patch.length < Math.min(60, count)) {
    reach *= 1.5;
    patch = within(reach);
  }
  let plane = fitPlane(facets, patch);
  for (let round = 0; round < 40 && plane; round += 1) {
    const band = Math.min(0.3, Math.max(0.08, plane.spread * 4));
    const next: number[] = [];
    let far = 0;
    for (let t = 0; t < count; t += 1) {
      if ((away[t] ?? 0) > reach * 1.5 || Math.abs(distance(plane, centre, t)) > band || along(plane, facets.normal, t) < ALONG) continue;
      next.push(t);
      far = Math.max(far, away[t] ?? 0);
    }
    if (next.length === 0) break;
    const done = next.length === patch.length && far <= reach;
    patch = next;
    reach = Math.max(reach, far);
    plane = fitPlane(facets, patch);
    if (done) break;
  }
  return plane && { ...plane, triangles: Uint32Array.from(patch) };
}

/**
 * How a scan is turned and moved so the face with `plane` lies flat on the bed (`down`), or faces the front while the
 * scan keeps standing (`front`). Null for a front that itself points up or down.
 */
export function standing(mesh: ScanMesh, { normal }: ScanPlane, way: 'down' | 'front'): Matrix4 | null {
  const from = new Vector3(...normal);
  if (way === 'front') from.z = 0;
  if (from.length() < 0.2) return null;
  from.normalize();
  const turn = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(from, way === 'down' ? new Vector3(0, 0, -1) : new Vector3(0, -1, 0)));
  // A front that points straight back leaves the axis of the turn open: about Z, so the scan does not fall over.
  if (way === 'front') turn.makeRotationZ(-Math.PI / 2 - Math.atan2(from.y, from.x));
  return onBed(mesh, turn);
}

/** `turn`, then the scan's middle to the origin and its lowest point onto the bed. */
export function onBed(mesh: ScanMesh, turn: Matrix4): Matrix4 {
  const { min, max } = extent(mesh, turn);
  return new Matrix4().makeTranslation(-((min[0] ?? 0) + (max[0] ?? 0)) / 2, -((min[1] ?? 0) + (max[1] ?? 0)) / 2, -(min[2] ?? 0)).multiply(turn);
}

function extent({ positions, index }: ScanMesh, turn: Matrix4): { min: number[]; max: number[] } {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const point = new Vector3();
  for (const v of index) {
    point.fromArray(positions, v * 3).applyMatrix4(turn);
    point.toArray().forEach((value, axis) => {
      min[axis] = Math.min(min[axis] ?? value, value);
      max[axis] = Math.max(max[axis] ?? value, value);
    });
  }
  return { min, max };
}

/** The way the surface faces round each corner, by area and with its neighbours: the tiny triangles of a noisy scan face anywhere. */
export function calmNormals({ positions, index }: ScanMesh): (v: number) => Vec3 {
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

export function movedScan(mesh: ScanMesh, by: Matrix4): ScanMesh {
  const positions = new Float32Array(mesh.positions.length);
  const point = new Vector3();
  for (let i = 0; i < positions.length; i += 3) point.fromArray(mesh.positions, i).applyMatrix4(by).toArray(positions, i);
  return { ...mesh, positions };
}

/** A scan as a binary PLY, with the corners its triangles use. */
export function writePly({ positions, index, colors }: ScanMesh): Uint8Array {
  const place = new Int32Array(positions.length / 3).fill(-1);
  let corners = 0;
  for (const v of index) if ((place[v] ?? 0) < 0) place[v] = corners++;
  const triangles = index.length / 3;
  const head = new TextEncoder().encode(
    `ply\nformat binary_little_endian 1.0\ncomment millimetres, written by PartBuddy\nelement vertex ${String(corners)}\nproperty float x\nproperty float y\nproperty float z\n${colors ? 'property uchar red\nproperty uchar green\nproperty uchar blue\n' : ''}element face ${String(triangles)}\nproperty list uchar int vertex_indices\nend_header\n`,
  );
  const stride = colors ? 15 : 12;
  const bytes = new Uint8Array(head.length + corners * stride + triangles * 13);
  bytes.set(head);
  const view = new DataView(bytes.buffer);
  const color = new Color();
  for (let v = 0; v < place.length; v += 1) {
    const slot = place[v] ?? -1;
    if (slot < 0) continue;
    const at = head.length + slot * stride;
    for (let k = 0; k < 3; k += 1) view.setFloat32(at + k * 4, positions[v * 3 + k] ?? 0, true);
    if (!colors) continue;
    // The scan holds linear colours, a PLY those of a screen.
    const hex = color.fromArray(colors, v * 3).getHex(SRGBColorSpace);
    [hex >> 16, (hex >> 8) & 255, hex & 255].forEach((value, k) => {
      bytes[at + 12 + k] = value;
    });
  }
  let at = head.length + corners * stride;
  for (let i = 0; i < index.length; i += 3) {
    bytes[at] = 3;
    for (let k = 0; k < 3; k += 1) view.setInt32(at + 1 + k * 4, place[index[i + k] ?? 0] ?? 0, true);
    at += 13;
  }
  return bytes;
}
