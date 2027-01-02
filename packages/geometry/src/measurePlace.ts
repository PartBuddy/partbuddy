import { DoubleSide, Ray, Vector3, type BufferGeometry, type Matrix4 } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

/**
 * Where on a body or scan a size is taken: the assistant names it roughly, the real surface decides. What is not sure gets
 * no place, because a dimension line beside the right spot is worse than none.
 */

type Vec3 = [number, number, number];
/** A size over the whole thing along an axis, or from one place on its surface to another as the caliper's jaws touch. */
export type PlaceWish = { axis: 'x' | 'y' | 'z' } | { from: Vec3; to: Vec3 };
/** Both touching points and the unit direction the size is taken along; they may lie apart across it (jaws are flat). */
export interface MeasurePlace {
  from: Vec3;
  to: Vec3;
  along: Vec3;
}
export type PlaceMiss = { miss: 'from' | 'to' | 'short' | 'unsure' | 'laid'; /** How far (mm) the surface is from the place named. */ off: number | null };

/** The surface may lie this far (mm) from a place named: a share of the size, within these. */
const REACH = { share: 0.1, least: 1.5, most: 5 };
/** A place this near (mm) to the surface is on it, also where the line only runs along the surface (an edge). */
const ON = 0.5;
/** Shorter (mm) is no size anyone takes. */
const SHORT = 0.3;
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } as const;

const treeOf = (geometry: BufferGeometry) => geometry.boundsTree as unknown as MeshBVH | undefined;

/** Where the line through `at` along `along` meets the surface nearest to it, else the place itself where that is on the surface. */
function touch(tree: MeshBVH, at: Vector3, along: Vector3, reach: number): Vector3 | { off: number | null; unsure?: true } {
  const ray = new Ray(at.clone().addScaledVector(along, -2 * reach), along);
  const hits = tree
    .raycast(ray, DoubleSide)
    .map(({ point }) => ({ point, off: point.distanceTo(at) }))
    .sort((a, b) => a.off - b.off);
  const [first] = hits;
  if (first && first.off <= reach) {
    // Two walls about as near: which one is meant is a guess.
    const other = hits.find(({ point }) => point.distanceTo(first.point) > 0.05);
    return first.off > ON && other && other.off < 2 * first.off ? { off: first.off, unsure: true } : first.point;
  }
  const near = tree.closestPointToPoint(at);
  return near && near.distance <= ON ? near.point : { off: near?.distance ?? null };
}

/** The outermost points along an axis; of several as far out (a flat side), the two most opposite each other. */
function whole(geometry: BufferGeometry, axis: 'x' | 'y' | 'z'): MeasurePlace | PlaceMiss {
  const places = geometry.getAttribute('position');
  const k = { x: 0, y: 1, z: 2 }[axis];
  let [low, high] = [Infinity, -Infinity];
  let to = 0;
  for (let i = 0; i < places.count; i += 1) {
    const value = places.getComponent(i, k);
    if (value < low) low = value;
    if (value > high) [high, to] = [value, i];
  }
  if (!(high - low >= SHORT)) return { miss: 'short', off: null };
  const end = new Vector3().fromBufferAttribute(places, to);
  const at = new Vector3();
  const start = new Vector3();
  let best = Infinity;
  for (let i = 0; i < places.count; i += 1) {
    if (places.getComponent(i, k) > low + 1e-3) continue;
    const aside = at.fromBufferAttribute(places, i).setComponent(k, high).distanceToSquared(end);
    if (aside < best) {
      best = aside;
      start.copy(at).setComponent(k, low);
    }
  }
  return { from: start.toArray(), to: end.toArray(), along: [...AXES[axis]] };
}

/** Sizes this near (mm) to each other are the same one. */
const ALIKE = 0.2;
/** How long it is along a direction. */
function extent(geometry: BufferGeometry, along: Vector3): number {
  const places = geometry.getAttribute('position');
  const at = new Vector3();
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < places.count; i += 1) {
    const value = at.fromBufferAttribute(places, i).dot(along);
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return high - low;
}

/**
 * The place meant on the surface of `geometry`, or why there is none that is sure. `pose`: where a scan was laid since it
 * came in (put into a body, gone along with one). The place may have been read off it before, so it is looked for both as
 * it lies and as it lay; where that gives two different sizes, which one is meant is a guess (`laid`).
 * shortcut: a place read while it lay elsewhere still, in an earlier seat, is missed; keep the pose with each sheet if that comes up.
 */
export function placeOn(geometry: BufferGeometry, wish: PlaceWish, pose?: Matrix4): MeasurePlace | PlaceMiss {
  if ('axis' in wish) {
    const turned = pose && new Vector3(...AXES[wish.axis]).transformDirection(pose);
    if (turned && Math.abs(extent(geometry, turned) - extent(geometry, new Vector3(...AXES[wish.axis]))) > ALIKE) return { miss: 'laid', off: null };
    return whole(geometry, wish.axis);
  }
  const now = between(geometry, wish);
  if (!pose) return now;
  const laid = (at: Vec3) => new Vector3(...at).applyMatrix4(pose).toArray();
  const before = between(geometry, { from: laid(wish.from), to: laid(wish.to) });
  if ('miss' in before) return now;
  if ('miss' in now) return before;
  const size = ({ from, to }: MeasurePlace) => new Vector3(...from).distanceTo(new Vector3(...to));
  const parallel = Math.abs(new Vector3(...now.along).dot(new Vector3(...before.along))) > 0.99;
  return parallel && Math.abs(size(now) - size(before)) <= ALIKE ? now : { miss: 'laid', off: null };
}

function between(geometry: BufferGeometry, wish: { from: Vec3; to: Vec3 }): MeasurePlace | PlaceMiss {
  const tree = treeOf(geometry);
  const [from, to] = [new Vector3(...wish.from), new Vector3(...wish.to)];
  const length = from.distanceTo(to);
  if (!tree || !(length >= SHORT)) return { miss: 'short', off: null };
  const along = to.clone().sub(from).divideScalar(length);
  // Never so far that both ends could meet on one wall.
  const reach = Math.min(Math.max(length * REACH.share, REACH.least), REACH.most, length * 0.4);
  const ends: Vector3[] = [];
  for (const [end, at] of [['from', from], ['to', to]] as const) {
    const found = touch(tree, at, along, reach);
    if (!(found instanceof Vector3)) return { miss: found.unsure ? 'unsure' : end, off: found.off };
    ends.push(found);
  }
  const [a, b] = ends as [Vector3, Vector3];
  const line = b.clone().sub(a);
  if (line.length() < SHORT) return { miss: 'short', off: null };
  return { from: a.toArray(), to: b.toArray(), along: line.normalize().toArray() };
}

/** Whether the place still is where the surface is, after the body or scan was changed or moved. */
export function placeHolds(geometry: BufferGeometry, { from, to, along }: MeasurePlace, axis?: 'x' | 'y' | 'z'): boolean {
  const tree = treeOf(geometry);
  if (!tree) return false;
  const on = (at: Vec3) => (tree.closestPointToPoint(new Vector3(...at))?.distance ?? Infinity) < 0.05;
  if (!on(from) || !on(to)) return false;
  if (!axis) return true;
  const now = whole(geometry, axis);
  const size = (place: MeasurePlace) => place.to.reduce((sum, value, k) => sum + (value - (place.from[k] ?? 0)) * (along[k] ?? 0), 0);
  return !('miss' in now) && Math.abs(size(now) - size({ from, to, along })) < 0.05;
}
