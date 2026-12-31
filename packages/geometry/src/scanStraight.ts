import { MeshoptSimplifier } from 'meshoptimizer';
import { Matrix4 } from 'three';

import type { ScanMesh } from './scan';
import { facetsOf, onBed, type Facets } from './scanEdit';
import { openSide } from './scanFace';
import { ScanSurfaceTree } from './scanSurface';
import { mirrorPlanes } from './scanSymmetry';
import { across, add, cross, dot, norm, unit, type Vec3 } from './scanVec';

/** Standing a scan up without a click: along its main faces, where it has no flat ones along its mirror plane, else on its broad side. */

/** Faces lean this little (4°) against each other and still count as parallel or square: scans and moulded walls do. */
const ALIKE = Math.cos((4 * Math.PI) / 180);
/** The small triangles of the scan itself lean up to this (15°) with its noise; without them the mean stays 0.3° off (measured on a lever). */
const NOISY = Math.cos((15 * Math.PI) / 180);
const TWICE = Math.cos((8 * Math.PI) / 180);
const SQUARE = Math.sin((4 * Math.PI) / 180);
/** Directions are read off a mesh of about so many triangles, at most this far (mm) from the scan: larger ones show less noise. */
const COARSE = { triangles: 12_000, off: 0.15 };
/** Faces with less than this share of the surface say nothing about how a part stands. */
const LEAST_FACES = 0.15;
/** A mirror plane less alike than this is chance. */
const LEAST_MIRROR = 0.6;
/** A foot with less than this share of the surface is none: the part then lies on its broad side. */
const LEAST_FOOT = 0.02;
/** A foot with less than this does not turn over a scan that stands straight already: a gamepad has a flat back edge too. */
const GOOD_FOOT = 0.1;

interface Way {
  d: Vec3;
  area: number;
}

/**
 * How the scan is turned and moved so it stands straight on the bed: on the side with the most flat surface, which may be
 * the one the scanner could not see, and its long side from left to right.
 */
export async function straight(mesh: ScanMesh, facets: Facets): Promise<Matrix4> {
  await MeshoptSimplifier.ready;
  const total = facets.area.reduce((sum, value) => sum + value, 0);
  const coarse = { ...mesh, index: mesh.index.length > COARSE.triangles * 3 ? MeshoptSimplifier.simplify(mesh.index, mesh.positions, 3, COARSE.triangles * 3, COARSE.off, ['ErrorAbsolute'])[0] : mesh.index };
  const ways = flatWays(facetsOf(coarse)).map(({ d, area }) => ({ d: gathered(facets, facets.area, gathered(facets, facets.area, d, NOISY).mean, NOISY).mean, area }));
  const mirrors = () => mirrorPlanes(new ScanSurfaceTree(coarse)).filter(({ like }) => like >= LEAST_MIRROR).map(({ normal }) => normal);
  const first = squareTo(ways, total);
  const a = first?.a ?? mirrors()[0] ?? thinnest(mesh);
  // A second direction no third face bears out may be a leaning wall: a mirror plane tells better.
  const mirror = first?.b && !first.sure ? mirrors().find((normal) => Math.abs(dot(normal, a)) < SQUARE) : undefined;
  const b = mirror ? unit(add(mirror, a, -dot(mirror, a))) : (first?.b ?? narrowest(mesh, a));
  return upright(mesh, facets, [a, b, cross(a, b)], total);
}

/** How far (degrees) a scan leans from standing straight, along whichever axes it lies nearest. */
export async function leanOf(mesh: ScanMesh, facets: Facets): Promise<number> {
  const { elements } = await straight(mesh, facets);
  return Math.max(...[0, 1, 2].map((row) => (Math.acos(Math.min(1, Math.max(...[0, 4, 8].map((column) => Math.abs(elements[row + column] ?? 0))))) * 180) / Math.PI));
}

/** The area that looks along `d`, its mean direction, and the area that leans a little more. */
function gathered({ normal }: Pick<Facets, 'normal'>, area: Float32Array, d: Vec3, within = ALIKE): { inside: number; ring: number; mean: Vec3 } {
  let [inside, ring, x, y, z] = [0, 0, 0, 0, 0];
  for (let t = 0; t < area.length; t += 1) {
    const [value, p, q, r] = [area[t] ?? 0, normal[t * 3] ?? 0, normal[t * 3 + 1] ?? 0, normal[t * 3 + 2] ?? 0];
    const along = p * d[0] + q * d[1] + r * d[2];
    if (Math.abs(along) > within) {
      const share = along < 0 ? -value : value;
      inside += value;
      x += share * p;
      y += share * q;
      z += share * r;
    } else if (Math.abs(along) > TWICE) ring += value;
  }
  return { inside, ring, mean: inside > 0 ? unit([x, y, z]) : d };
}

/** The directions flat faces look in, front and back as one, with their area. On a round one the area does not gather in any. */
function flatWays({ normal, area }: Facets): Way[] {
  const total = area.reduce((sum, value) => sum + value, 0);
  const left = Float32Array.from(area);
  const found: Way[] = [];
  // The next flat face is met by its area: places spread evenly over the summed area of what is left.
  for (let round = 0; round < 12; round += 1) {
    const sum = left.reduce((all, value) => all + value, 0);
    let [passed, next, best] = [0, 0, { inside: 0, mean: [0, 0, 1] as Vec3 }];
    left.forEach((value, t) => {
      passed += value;
      if (passed < ((next + 0.5) * sum) / 120) return;
      next = Math.floor((passed * 120) / sum + 0.5);
      const met = gathered({ normal }, left, at(normal, t));
      if (met.inside > best.inside) best = met;
    });
    const d = gathered({ normal }, left, best.mean).mean;
    const { inside, ring } = gathered({ normal }, left, d);
    if (inside < total * LEAST_FOOT) break;
    if (inside > ring * 1.5) found.push({ d, area: inside });
    left.forEach((_, t) => {
      if (Math.abs(dot(at(normal, t), d)) > ALIKE) left[t] = 0;
    });
  }
  return found;
}

/** The direction, and one square to it where there is one, that the most face area runs along; `sure` where faces square to both agree. */
function squareTo(ways: Way[], total: number): { a: Vec3; b: Vec3 | null; sure: boolean } | null {
  const along = (d: Vec3) => ways.filter((way) => Math.abs(dot(way.d, d)) > ALIKE);
  const sum = (list: Way[]) => list.reduce((all, { area }) => all + area, 0);
  let best: { a: Vec3; b: Vec3 | null; area: number } | null = null;
  for (const { d: a } of ways)
    for (const b of [null, ...ways.filter(({ d }) => Math.abs(dot(d, a)) < SQUARE).map(({ d }) => d)]) {
      const area = sum(along(a)) + (b ? sum(along(b)) + sum(along(unit(cross(a, b)))) : 0);
      if (area > (best?.area ?? total * LEAST_FACES)) best = { a, b, area };
    }
  if (!best) return null;
  const { b } = best;
  const mean = (d: Vec3) => unit(along(d).reduce<Vec3>((all, way) => add(all, way.d, way.area * Math.sign(dot(way.d, d))), [0, 0, 0]));
  // The one with more area is kept as it is, the other made square to it.
  const [strong, weak] = b && sum(along(b)) > sum(along(best.a)) ? [b, best.a] : [best.a, b];
  const a = mean(strong);
  if (!weak) return { a, b: null, sure: false };
  const other = mean(weak);
  const second = unit(add(other, a, -dot(other, a)));
  return { a, b: second, sure: along(cross(a, second)).length > 0 };
}

/** The direction the scan is thinnest in, as it lies on a table; up as it is now where turning gains nothing. */
function thinnest({ positions, index }: ScanMesh): Vec3 {
  const step = Math.max(1, Math.floor(index.length / 5000));
  const points = Array.from({ length: Math.floor(index.length / step) }, (_, i) => at(positions, index[i * step] ?? 0));
  const thick = (d: Vec3) => {
    let [low, high] = [Infinity, -Infinity];
    for (const p of points) {
      const along = dot(p, d);
      low = Math.min(low, along);
      high = Math.max(high, along);
    }
    return high - low;
  };
  const thinner = (best: Vec3, list: Vec3[]) => list.reduce((least, d) => { const size = thick(d); return size < least.size ? { d, size } : least; }, { d: best, size: thick(best) }).d;
  // Directions spread evenly over half a ball, then ever closer round the best.
  let best = thinner([0, 0, 1], Array.from({ length: 1500 }, (_, i): Vec3 => {
    const z = (i + 0.5) / 1500;
    const [wide, turn] = [Math.sqrt(1 - z * z), i * 2.399963];
    return [wide * Math.cos(turn), wide * Math.sin(turn), z];
  }));
  for (let lean = 0.03; lean > 0.0005; lean *= 0.7) {
    const [u, v] = across(best);
    best = thinner(best, Array.from({ length: 12 }, (_, i) => unit(add(add(best, u, lean * Math.cos((i * Math.PI) / 6)), v, lean * Math.sin((i * Math.PI) / 6)))));
  }
  return thick(best) < thick([0, 0, 1]) * 0.99 ? best : [0, 0, 1];
}

/** Square to `axis`, along the side of the narrowest box round the scan; as it lies now where turning gains nothing. */
function narrowest({ positions, index }: ScanMesh, axis: Vec3): Vec3 {
  const [u, v] = flat(axis);
  const step = Math.max(1, Math.floor(index.length / 30_000));
  const points: [number, number][] = [];
  for (let i = 0; i < index.length; i += step) {
    const p = at(positions, index[i] ?? 0);
    points.push([dot(p, u), dot(p, v)]);
  }
  const box = (degrees: number) => {
    const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    const [low, high] = [[Infinity, Infinity], [-Infinity, -Infinity]] as [[number, number], [number, number]];
    for (const [x, y] of points)
      [x * c + y * s, y * c - x * s].forEach((value, k) => {
        low[k as 0 | 1] = Math.min(low[k as 0 | 1], value);
        high[k as 0 | 1] = Math.max(high[k as 0 | 1], value);
      });
    return (high[0] - low[0]) * (high[1] - low[1]);
  };
  const least = (list: number[]) => list.map((degrees) => ({ degrees, size: box(degrees) })).reduce((best, entry) => (entry.size < best.size ? entry : best));
  const rough = least(Array.from({ length: 90 }, (_, i) => i - 45));
  const fine = least(Array.from({ length: 41 }, (_, i) => rough.degrees - 1 + i * 0.05));
  const turn = fine.size < box(0) * 0.99 ? (fine.degrees * Math.PI) / 180 : 0;
  return add(add([0, 0, 0], u, Math.cos(turn)), v, Math.sin(turn));
}

/** Two directions square to `axis`, the first as near to X or Y as it goes, so a round part keeps its turn. */
function flat(axis: Vec3): [Vec3, Vec3] {
  const near = ([[1, 0, 0], [0, 1, 0]] as Vec3[]).find((d) => Math.abs(dot(d, axis)) < 0.8);
  if (!near) return across(axis);
  const u = unit(add(near, axis, -dot(near, axis)));
  return [u, cross(axis, u)];
}

const at = (values: Float32Array, i: number): Vec3 => [values[i * 3] ?? 0, values[i * 3 + 1] ?? 0, values[i * 3 + 2] ?? 0];

/** Of the ways to stand along three directions: on the largest foot, the long side along X, else as near to now as it goes. */
function upright(mesh: ScanMesh, facets: Facets, axes: [Vec3, Vec3, Vec3], total: number): Matrix4 {
  const sides = axes.flatMap((d): Vec3[] => [d, [-d[0], -d[1], -d[2]]]);
  const reach = sides.map((d) => mesh.index.reduce((most, v) => Math.max(most, dot(at(mesh.positions, v), d)), -Infinity));
  const long = (side: number) => (reach[side] ?? 0) + (reach[side ^ 1] ?? 0);
  const band = Math.max(0.5, norm([long(0), long(2), long(4)]) * 0.005);
  const open = openSide(facets);
  const feet = sides.map((d, i) => {
    let area = open && dot(open.facing, d) > 0.9 ? open.area : 0;
    facets.area.forEach((value, t) => {
      if (dot(at(facets.normal, t), d) > 0.9 && dot(at(facets.centre, t), d) > (reach[i] ?? 0) - band) area += value;
    });
    return area;
  });
  // Top and bottom of a plate are alike but for the noise: then the one that is down now.
  const most = Math.max(...feet);
  const largest = sides.reduce((best, d, i) => ((feet[i] ?? 0) > most * 0.9 && (best < 0 || d[2] < (sides[best]?.[2] ?? 0)) ? i : best), -1);
  const short = [0, 2, 4].reduce((best, side) => (long(side) < long(best) ? side : best));
  const now = most < total * GOOD_FOOT ? sides.findIndex((d) => d[2] < -ALIKE) : -1;
  const down = now >= 0 ? now : most > total * LEAST_FOOT ? largest : short + Number((sides[short]?.[2] ?? 0) > 0);
  const [p = 0, q = 0] = [0, 2, 4].filter((side) => side !== (down & ~1));
  const wide = long(p) > long(q) * 1.02 ? [p] : long(q) > long(p) * 1.02 ? [q] : [p, q];
  const low = sides[down] ?? [0, 0, -1];
  const z: Vec3 = [-low[0], -low[1], -low[2]];
  const turns = wide.flatMap((side) => [side, side ^ 1]).map((side) => {
    const x = sides[side] ?? [1, 0, 0];
    const y = cross(z, x);
    return { x, y, still: x[0] + y[1] + z[2] };
  });
  const { x, y } = turns.reduce((best, turn) => (turn.still > best.still + 1e-6 ? turn : best));
  return onBed(mesh, new Matrix4().set(...x, 0, ...y, 0, ...z, 0, 0, 0, 0, 1));
}
