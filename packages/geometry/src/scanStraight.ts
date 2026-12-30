import { Matrix4 } from 'three';

import type { ScanMesh } from './scan';
import { onBed, type Facets } from './scanEdit';
import { mainFaces, openSide } from './scanFace';
import { ScanSurfaceTree } from './scanSurface';
import { mirrorPlanes } from './scanSymmetry';
import { across, add, cross, dot, norm, unit, type Vec3 } from './scanVec';

/** Standing a scan up without a click: along its main faces, or along its mirror plane where it has no flat ones. */

/** Faces lean this little (4°) against each other and still count as parallel or square: scans and moulded walls do. */
const ALIKE = Math.cos((4 * Math.PI) / 180);
const SQUARE = Math.sin((4 * Math.PI) / 180);
/** Faces with less than this share of the surface say nothing about how a part stands. */
const LEAST_FACES = 0.15;
/** A mirror plane less alike than this is chance. */
const LEAST_MIRROR = 0.6;
/** A foot with less than this share of the surface is none: the part then lies on its broad side. */
const LEAST_FOOT = 0.02;

interface Way {
  d: Vec3;
  area: number;
}

/**
 * How the scan is turned and moved so it stands straight on the bed: on the side with the most flat surface, which may be
 * the one the scanner could not see, and its long side from left to right. Null where nothing on it tells a direction.
 */
export function straight(mesh: ScanMesh, facets: Facets): Matrix4 | null {
  const total = facets.area.reduce((sum, value) => sum + value, 0);
  const ways = mainFaces(mesh, facets, 16).flatMap(({ surface, area }): Way[] => (surface.kind === 'plane' ? [{ d: surface.normal, area }] : surface.kind === 'cylinder' ? [{ d: surface.axis, area }] : []));
  let first = squareTo(ways, total);
  if (!first) {
    const mirror = mirrorPlanes(new ScanSurfaceTree(mesh))[0];
    if (!mirror || mirror.like < LEAST_MIRROR) return null;
    first = [mirror.normal, null];
  }
  const [a, side] = first;
  const b = side ?? narrowest(mesh, a);
  return upright(mesh, facets, [a, b, cross(a, b)], total);
}

/** The direction, and one square to it where there is one, that the most face area runs along. */
function squareTo(ways: Way[], total: number): [Vec3, Vec3 | null] | null {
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
  if (!weak) return [a, null];
  const other = mean(weak);
  return [a, unit(add(other, a, -dot(other, a)))];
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
  const largest = feet.indexOf(Math.max(...feet));
  const short = [0, 2, 4].reduce((best, side) => (long(side) < long(best) ? side : best));
  const down = (feet[largest] ?? 0) > total * LEAST_FOOT ? largest : short + Number((sides[short]?.[2] ?? 0) > 0);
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
