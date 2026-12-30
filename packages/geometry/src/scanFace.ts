import { Vector3 } from 'three';

import type { ScanMesh } from './scan';
import { fitPlane, smallestAxis, type Facets } from './scanEdit';

/**
 * The face of a scan around a clicked point: a plane, cylinder, sphere or cone. Each kind is started on patches of growing
 * size, grown over the triangles that lie on it and refitted by least squares; the kind that explains the most surface
 * wins, the simpler one where two explain about as much.
 */

type Vec3 = [number, number, number];
export type ScanSurface =
  | { kind: 'plane'; origin: Vec3; normal: Vec3 }
  | { kind: 'cylinder'; origin: Vec3; axis: Vec3; radius: number }
  | { kind: 'sphere'; origin: Vec3; radius: number }
  /** `origin` is the tip, `axis` points from it into the cone, `half` is half its opening angle in radians. */
  | { kind: 'cone'; origin: Vec3; axis: Vec3; half: number };

export interface ScanFace {
  surface: ScanSurface;
  /** The clicked place, moved onto the surface. */
  point: Vec3;
  /** Standard deviation of the scan from the surface, in mm. */
  spread: number;
  /** Whether the face curves round the material (a pin) or round nothing (a hole); false for a plane. */
  hollow: boolean;
  /** How much of the way round a cylinder, cone or sphere was scanned, in degrees; 360 for a plane. */
  round: number;
  triangles: Uint32Array;
}

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: Vec3, b: Vec3): Vec3 => add(a, b, -1);
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3) => Math.hypot(...a);
const unit = (a: Vec3): Vec3 => {
  const length = norm(a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const across = (axis: Vec3): [Vec3, Vec3] => {
  const first = unit(cross(axis, Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
  return [first, cross(axis, first)];
};

/** How far `p` lies outside a surface (negative inside), and the surface's normal there. */
function against(surface: ScanSurface, p: Vec3): { off: number; normal: Vec3 } {
  const from = sub(p, surface.origin);
  if (surface.kind === 'plane') return { off: dot(from, surface.normal), normal: surface.normal };
  if (surface.kind === 'sphere') return { off: norm(from) - surface.radius, normal: unit(from) };
  const high = dot(from, surface.axis);
  const side = add(from, surface.axis, -high);
  const out = unit(side);
  if (surface.kind === 'cylinder') return { off: norm(side) - surface.radius, normal: out };
  const [c, s] = [Math.cos(surface.half), Math.sin(surface.half)];
  return { off: norm(side) * c - high * s, normal: add([out[0] * c, out[1] * c, out[2] * c], surface.axis, -s) };
}

/** The surface with its free values changed by `d`: lengths in mm, turns in radians. */
function changed(surface: ScanSurface, d: readonly number[]): ScanSurface {
  const [a = 0, b = 0, c = 0, e = 0, f = 0, g = 0] = d;
  switch (surface.kind) {
    case 'plane':
      return surface;
    case 'sphere':
      return { ...surface, origin: add(surface.origin, [a, b, c]), radius: surface.radius + e };
    case 'cylinder': {
      const [u, v] = across(surface.axis);
      return { ...surface, origin: add(add(surface.origin, u, a), v, b), axis: unit(add(add(surface.axis, u, c), v, e)), radius: surface.radius + f };
    }
    case 'cone': {
      const [u, v] = across(surface.axis);
      return { ...surface, origin: add(surface.origin, [a, b, c]), axis: unit(add(add(surface.axis, u, e), v, f)), half: surface.half + g };
    }
  }
}
const FREE = { plane: 0, sphere: 4, cylinder: 5, cone: 6 } as const;

/** Solves a small linear system by elimination; null where it has no single answer. */
function solve(matrix: number[][], right: number[]): number[] | null {
  const n = right.length;
  const m = matrix.map((row, i) => [...row, right[i] ?? 0]);
  for (let column = 0; column < n; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < n; row += 1) if (Math.abs(m[row]?.[column] ?? 0) > Math.abs(m[pivot]?.[column] ?? 0)) pivot = row;
    const top = m[pivot];
    const swapped = m[column];
    if (!top || !swapped || Math.abs(top[column] ?? 0) < 1e-12) return null;
    m[pivot] = swapped;
    m[column] = top;
    for (let row = 0; row < n; row += 1) {
      const line = m[row];
      if (row === column || !line) continue;
      const factor = (line[column] ?? 0) / (top[column] ?? 1);
      for (let k = column; k <= n; k += 1) line[k] = (line[k] ?? 0) - factor * (top[k] ?? 0);
    }
  }
  return m.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}

/** Least squares of the distances of `points` (Levenberg-Marquardt with differences for slopes). */
function refine(start: ScanSurface, points: Vec3[], rounds: number): ScanSurface {
  const free = FREE[start.kind];
  let surface = start;
  const cost = (candidate: ScanSurface) => points.reduce((sum, p) => sum + against(candidate, p).off ** 2, 0);
  let error = cost(surface);
  let damp = 1e-3;
  for (let round = 0; round < rounds && free > 0; round += 1) {
    const step = 1e-5;
    const moved = Array.from({ length: free }, (_, k) => changed(surface, Array.from({ length: free }, (__, j) => (j === k ? step : 0))));
    const normal = Array.from({ length: free }, () => new Array<number>(free).fill(0));
    const right = new Array<number>(free).fill(0);
    for (const p of points) {
      const { off } = against(surface, p);
      const slope = moved.map((candidate) => (against(candidate, p).off - off) / step);
      for (let i = 0; i < free; i += 1) {
        right[i] = (right[i] ?? 0) - (slope[i] ?? 0) * off;
        const row = normal[i];
        if (row) for (let j = 0; j < free; j += 1) row[j] = (row[j] ?? 0) + (slope[i] ?? 0) * (slope[j] ?? 0);
      }
    }
    const by = solve(normal.map((row, i) => row.map((value, j) => (i === j ? value * (1 + damp) + 1e-12 : value))), right);
    if (!by) break;
    const next = changed(surface, by);
    const less = cost(next);
    if (less < error) {
      const gained = error - less;
      surface = next;
      error = less;
      damp = Math.max(1e-9, damp / 10);
      if (gained < 1e-9 * points.length) break;
    } else {
      damp *= 10;
      if (damp > 1e6) break;
    }
  }
  return surface;
}

/** A first guess of each curved kind from the places and normals of a patch. */
function guess(kind: 'cylinder' | 'sphere' | 'cone', facets: Facets, patch: number[]): ScanSurface | null {
  const at = (from: Float32Array, t: number): Vec3 => [from[t * 3] ?? 0, from[t * 3 + 1] ?? 0, from[t * 3 + 2] ?? 0];
  const mean = patch.reduce<Vec3>((sum, t) => add(sum, at(facets.centre, t), 1 / patch.length), [0, 0, 0]);
  const lean = patch.reduce<Vec3>((sum, t) => add(sum, at(facets.normal, t), 1 / patch.length), [0, 0, 0]);
  if (kind === 'sphere') {
    // Every place is centre + r · normal (r negative in a hollow): the slope of places over normals.
    let up = 0;
    let down = 0;
    for (const t of patch) {
      const n = sub(at(facets.normal, t), lean);
      up += dot(n, sub(at(facets.centre, t), mean));
      down += dot(n, n);
    }
    const radius = down > 0 ? up / down : 0;
    return Math.abs(radius) > 0.2 && Math.abs(radius) < 1000 ? { kind, origin: add(mean, lean, -radius), radius: Math.abs(radius) } : null;
  }
  // Normals of a cylinder lie square to its axis; those of a cone all lean the same way against it.
  const middle: Vec3 = kind === 'cylinder' ? [0, 0, 0] : lean;
  const m: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
  for (const t of patch) {
    const [x, y, z] = sub(at(facets.normal, t), middle);
    m[0] += x * x;
    m[1] += x * y;
    m[2] += x * z;
    m[3] += y * y;
    m[4] += y * z;
    m[5] += z * z;
  }
  const { axis } = smallestAxis(m);
  if (kind === 'cylinder') {
    const flat = (v: Vec3) => add(v, axis, -dot(v, axis));
    const [centre, slant] = [flat(mean), flat(lean)];
    let up = 0;
    let down = 0;
    for (const t of patch) {
      const n = sub(flat(at(facets.normal, t)), slant);
      up += dot(n, sub(flat(at(facets.centre, t)), centre));
      down += dot(n, n);
    }
    const radius = down > 0 ? up / down : 0;
    return Math.abs(radius) > 0.2 && Math.abs(radius) < 1000 ? { kind, origin: add(add(centre, slant, -radius), axis, dot(mean, axis)), axis, radius: Math.abs(radius) } : null;
  }
  // Every tangent plane of a cone runs through its tip.
  const rows = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const right = [0, 0, 0];
  for (const t of patch) {
    const n = at(facets.normal, t);
    const away = dot(n, sub(at(facets.centre, t), mean));
    for (const i of [0, 1, 2] as const) {
      right[i] = (right[i] ?? 0) + n[i] * away;
      const row = rows[i];
      if (row) for (const j of [0, 1, 2] as const) row[j] = (row[j] ?? 0) + n[i] * n[j];
    }
  }
  const tip = solve(rows, right);
  if (!tip) return null;
  const origin = add(mean, tip as Vec3);
  const into = dot(sub(mean, origin), axis) < 0 ? ([-axis[0], -axis[1], -axis[2]] as Vec3) : axis;
  const half = Math.asin(Math.min(1, Math.abs(dot(lean, axis)) / (norm(lean) || 1)));
  return norm(tip as Vec3) < 2000 && half > 0.01 && half < 1.5 ? { kind, origin, axis: into, half } : null;
}

/** A triangle belongs to a face when its normal is within this of the surface's: small ones tilt with the noise. */
const FACING = Math.cos((35 * Math.PI) / 180);
/** Triangles looked at while a face grows, beside all those near the click; the last fit takes the whole face. */
const LOOKED_AT = 30_000;
/** How far from its first place (mm) a small hole reaches. */
const HOLE = 20;
/** Triangles a fit takes while a face grows, and for the result. */
const FITTED = { growing: 150, result: 1500 };

/** `only`: just a hole of a few mm is looked for, many times faster than every kind at every size. */
export function faceAt(mesh: ScanMesh, facets: Facets, point: Vec3, only?: 'hole'): ScanFace | null {
  const { centre, normal, area } = facets;
  const total = area.length;
  if (total === 0) return null;
  const stride = Math.max(1, Math.floor(total / LOOKED_AT));
  const place = (from: Float32Array, t: number): Vec3 => [from[t * 3] ?? 0, from[t * 3 + 1] ?? 0, from[t * 3 + 2] ?? 0];
  // Nearest first, so each growing step looks only at what is in reach. The clicked triangle's own neighbours all count.
  const away = new Float32Array(total);
  for (let t = 0; t < total; t += 1) away[t] = Math.hypot((centre[t * 3] ?? 0) - point[0], (centre[t * 3 + 1] ?? 0) - point[1], (centre[t * 3 + 2] ?? 0) - point[2]);
  let step = 0.5;
  const inReach = (reach: number) => {
    let count = 0;
    for (let t = 0; t < total; t += 1) if ((away[t] ?? 0) <= reach) count += 1;
    return count;
  };
  let nearest = Infinity;
  for (const value of away) nearest = Math.min(nearest, value);
  while (inReach(nearest + step) < Math.min(60, total)) step *= 1.5;
  const first = nearest + step;
  const near: number[] = [];
  for (let t = 0; t < total; t += 1) if ((away[t] ?? 0) <= first * 2 || (t % stride === 0 && (!only || (away[t] ?? 0) <= HOLE))) near.push(t);
  near.sort((a, b) => (away[a] ?? 0) - (away[b] ?? 0));
  const until = (reach: number) => {
    let low = 0;
    let high = near.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((away[near[middle] ?? 0] ?? 0) <= reach) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const looks = near.slice(0, until(first)).reduce<Vec3>((sum, t) => add(sum, place(normal, t), area[t] ?? 0), [0, 0, 0]);

  const corners = (patch: number[], most: number): Vec3[] => {
    const every = Math.max(1, Math.ceil(patch.length / most));
    const list: Vec3[] = [];
    for (let i = 0; i < patch.length; i += every) for (let k = 0; k < 3; k += 1) list.push(place(mesh.positions, mesh.index[(patch[i] ?? 0) * 3 + k] ?? 0));
    return list;
  };
  const fit = (kind: ScanSurface['kind'], patch: number[], from: ScanSurface | null): ScanSurface | null => {
    if (kind === 'plane') {
      const plane = fitPlane(facets, patch);
      return plane && { kind, origin: plane.origin, normal: plane.normal };
    }
    const start = from ?? guess(kind, facets, patch);
    return start && refine(start, corners(patch, FITTED.growing), 8);
  };
  const spreadOf = (surface: ScanSurface, patch: number[]) => {
    const points = corners(patch, FITTED.growing);
    return Math.sqrt(points.reduce((sum, p) => sum + against(surface, p).off ** 2, 0) / points.length);
  };
  const sensible = (surface: ScanSurface) =>
    surface.kind === 'plane' || (surface.kind === 'cone' ? surface.half > 0.01 && surface.half < 1.5 : surface.radius > 0.2 && surface.radius < 1000);

  const grown = (kind: ScanSurface['kind'], size: number) => {
    let reach = first * size;
    let patch = near.slice(0, until(reach)).filter((t) => dot(place(normal, t), unit(looks)) > 0.25);
    if (patch.length < 12) return null;
    let surface = fit(kind, patch, null);
    if (!surface || !sensible(surface)) return null;
    let spread = Math.min(0.1, spreadOf(surface, patch));
    // The side the scan's surface looks to: away from the axis on a pin, towards it in a hole.
    const side = Math.sign(dot(against(surface, point).normal, looks)) || 1;
    for (let round = 0; round < 30; round += 1) {
      const band = Math.min(0.3, Math.max(0.08, spread * 4));
      const next: number[] = [];
      let far = 0;
      const end = until(reach * 1.5);
      for (let i = 0; i < end; i += 1) {
        const t = near[i] ?? 0;
        const { off, normal: faces } = against(surface, place(centre, t));
        if (Math.abs(off) > band || dot(faces, place(normal, t)) * side < FACING) continue;
        next.push(t);
        far = Math.max(far, away[t] ?? 0);
      }
      if (next.length < 12) return null;
      const done = next.length === patch.length && far <= reach;
      patch = next;
      reach = Math.max(reach, far);
      surface = fit(kind, patch, surface);
      if (!surface || !sensible(surface)) return null;
      spread = spreadOf(surface, patch);
      if (done) break;
    }
    // Thinned out beyond the first patches: a triangle there stands for `stride` of them.
    const covers = patch.reduce((sum, t) => sum + (area[t] ?? 0) * ((away[t] ?? 0) <= first * 2 ? 1 : stride), 0);
    // The clicked place itself must lie on it: a fit may slide off to a neighbour.
    return Math.abs(against(surface, point).off) < 0.5 ? { surface, patch, spread, side, covers } : null;
  };

  const found = (only ? (['cylinder'] as const) : (['plane', 'cylinder', 'sphere', 'cone'] as const)).flatMap((kind) => {
    let best: ReturnType<typeof grown> = null;
    for (const size of kind === 'plane' ? [1] : only ? [1, 2] : [1, 2, 4, 8]) {
      const next = grown(kind, size);
      if (!next || (best && next.covers <= best.covers)) continue;
      // Two sizes that come to the same face: a larger one finds no other.
      const same = best !== null && next.covers < best.covers * 1.05;
      best = next;
      if (same) break;
    }
    return best ? [best] : [];
  });
  const most = Math.max(...found.map((entry) => entry.covers));
  const best = found.find((entry) => entry.covers >= most * 0.8);
  if (!best) return null;
  const { patch, side } = best;
  let { surface, spread } = best;
  const band = Math.min(0.3, Math.max(0.08, spread * 4));
  const reach = away[patch.reduce((far, t) => ((away[t] ?? 0) > (away[far] ?? 0) ? t : far), patch[0] ?? 0)] ?? 0;
  const triangles: number[] = [];
  for (let t = 0; t < total; t += 1) {
    if ((away[t] ?? 0) > reach) continue;
    const p = place(centre, t);
    const { off, normal: faces } = against(surface, p);
    if (Math.abs(off) > band || dot(faces, place(normal, t)) * side < FACING) continue;
    triangles.push(t);
  }
  // Once more over the whole face: the growing looked at a part of it.
  if (surface.kind === 'plane') surface = fit('plane', triangles, null) ?? surface;
  else surface = refine(surface, corners(triangles, FITTED.result), 30);
  const points = corners(triangles, FITTED.result);
  spread = Math.sqrt(points.reduce((sum, p) => sum + against(surface, p).off ** 2, 0) / Math.max(1, points.length));
  const { off, normal: out } = against(surface, point);
  return {
    surface,
    point: add(point, out, -off),
    spread,
    hollow: surface.kind !== 'plane' && side < 0,
    round: roundOf(surface, patch.map((t) => place(centre, t))),
    triangles: Uint32Array.from(triangles),
  };
}

function roundOf(surface: ScanSurface, points: Vec3[]): number {
  if (surface.kind === 'plane') return 360;
  // Round a sphere: about the axis through the middle of what was scanned.
  const axis = surface.kind === 'sphere' ? unit(sub(points.reduce<Vec3>((sum, p) => add(sum, p, 1 / points.length), [0, 0, 0]), surface.origin)) : surface.axis;
  if (surface.kind === 'sphere') return (2 * Math.max(...points.map((p) => Math.acos(Math.min(1, Math.max(-1, dot(unit(sub(p, surface.origin)), axis)))))) * 180) / Math.PI;
  const [u, v] = across(axis);
  const bins = new Set(points.map((p) => Math.floor(((Math.atan2(dot(sub(p, surface.origin), v), dot(sub(p, surface.origin), u)) + Math.PI) / (2 * Math.PI)) * 72)));
  return Math.min(360, bins.size * 5);
}

/** The direction of a face: a plane's normal, an axis; a sphere has none. */
type Measured = Omit<ScanFace, 'triangles'>;
const directionOf = (surface: ScanSurface): Vec3 | null => (surface.kind === 'plane' ? surface.normal : surface.kind === 'sphere' ? null : surface.axis);
/** Axes and planes this close to parallel (degrees) have a distance. */
const PARALLEL = 4;
/** Opposite walls of a moulded part lean towards each other; up to this their distance is taken where they were clicked. */
const LEANING = 25;

/**
 * What lies between two faces: a distance (between planes where they were clicked, from an axis or a sphere's centre to the
 * other) and the angle in degrees where they are not parallel.
 */
export function betweenFaces(a: Measured, b: Measured): { distance?: number; angle?: number } {
  const [da, db] = [directionOf(a.surface), directionOf(b.surface)];
  const planes = [a, b].filter((face) => face.surface.kind === 'plane').length;
  let angle = 0;
  if (da && db) {
    const between = (Math.acos(Math.min(1, Math.abs(dot(da, db)))) * 180) / Math.PI;
    // An axis runs along a plane when it stands square to its normal.
    angle = planes === 1 ? 90 - between : between;
    if (angle > (planes === 2 ? LEANING : PARALLEL)) return { angle };
  }
  const leaning = angle > 0.5 ? { angle } : {};
  if (a.surface.kind === 'plane' && b.surface.kind === 'plane') {
    // Along the middle of both normals, through the middle between the clicks: where a caliper's jaws would sit.
    const same = dot(a.surface.normal, b.surface.normal) > 0 ? 1 : -1;
    const along = unit(add(a.surface.normal, b.surface.normal, same));
    const from = add(a.point, sub(b.point, a.point), 0.5);
    const [first, second] = [a.surface, b.surface].map((plane) => dot(sub(plane.origin, from), plane.normal) / dot(along, plane.normal));
    return { distance: Math.abs((first ?? 0) - (second ?? 0)), ...leaning };
  }
  const spot = (face: Measured) => (face.surface.kind === 'plane' ? face.point : face.surface.origin);
  const from = sub(spot(b), spot(a));
  const plane = [a.surface, b.surface].find((surface) => surface.kind === 'plane');
  if (plane?.kind === 'plane') {
    // An axis that leans a little: from where it was clicked.
    const round = a.surface.kind === 'plane' ? b : a;
    const axis = directionOf(round.surface);
    const on = axis && round.surface.kind === 'cylinder' ? add(round.surface.origin, axis, dot(sub(round.point, round.surface.origin), axis)) : round.surface.origin;
    return { distance: Math.abs(dot(sub(on, plane.origin), plane.normal)), ...leaning };
  }
  const axis = da ?? db;
  return { distance: axis ? new Vector3(...from).cross(new Vector3(...axis)).length() : norm(from), ...leaning };
}

/** A hole scanned from one side shows about half of its wall. */
const isHole = ({ surface, hollow, round }: Pick<ScanFace, 'surface' | 'hollow' | 'round'>) => surface.kind === 'cylinder' && hollow && round >= 150;

/**
 * The largest faces of a scan, at most `most`, and the holes found beside them, at most as many again: each from a triangle no face before took, tried at places spread over the
 * scan by area, so a small face may be missed and a large one is not.
 */
export function mainFaces(mesh: ScanMesh, facets: Facets, most: number): (Omit<ScanFace, 'triangles'> & { area: number })[] {
  const { centre, area } = facets;
  const taken = new Uint8Array(area.length);
  const found: ReturnType<typeof mainFaces> = [];
  const tries = most * 3;
  // The next place lies the golden ratio further along the summed area: never two close together for long.
  const sums = new Float64Array(area.length);
  let sum = 0;
  const addUp = () => {
    sum = 0;
    for (let t = 0; t < area.length; t += 1) sums[t] = sum += taken[t] ? 0 : (area[t] ?? 0);
  };
  addUp();
  // Then small holes, in what the large faces left.
  for (let n = 0; n < tries + most * 2; n += 1) {
    const small = n >= tries;
    if (small && n % 4 === 0) addUp();
    if (sum <= 0) break;
    const wanted = ((n * 0.6180339887 + 0.31) % 1) * sum;
    let t = 0;
    for (let high = area.length - 1; t < high; ) {
      const middle = (t + high) >> 1;
      if ((sums[middle] ?? 0) < wanted) t = middle + 1;
      else high = middle;
    }
    if (taken[t]) continue;
    taken[t] = 1;
    const face = faceAt(mesh, facets, [centre[t * 3] ?? 0, centre[t * 3 + 1] ?? 0, centre[t * 3 + 2] ?? 0], small ? 'hole' : undefined);
    if (!face || (small && !isHole(face))) continue;
    const fresh = face.triangles.filter((k) => !taken[k]);
    for (const k of face.triangles) taken[k] = 1;
    // Mostly a face that is there already, met again from its rim.
    if (fresh.length * 2 < face.triangles.length) continue;
    const { surface, point, spread, hollow, round } = face;
    found.push({ surface, point, spread, hollow, round, area: face.triangles.reduce((all, k) => all + (area[k] ?? 0), 0) });
  }
  found.sort((a, b) => b.area - a.area);
  return [...found.slice(0, most), ...found.slice(most).filter(isHole).slice(0, most)];
}

/** Less than this share of a scan's area missing on one side is its usual holes. */
const OPEN_SIDE = 0.05;
/**
 * The side of the part that was not scanned: over a closed surface the areas facing every way cancel out, so what is left
 * faces the other way of what is missing. Null where no side is missing, or two that face each other.
 */
export function openSide({ normal, area }: Facets): { facing: Vec3; area: number } | null {
  const left: Vec3 = [0, 0, 0];
  let total = 0;
  area.forEach((value, t) => {
    total += value;
    for (const k of [0, 1, 2] as const) left[k] -= (normal[t * 3 + k] ?? 0) * value;
  });
  const missing = norm(left);
  return missing > total * OPEN_SIDE ? { facing: unit(left), area: missing } : null;
}
