import { BufferAttribute, BufferGeometry, Line3, Plane, ShapeUtils, Vector2, Vector3, type Box3 } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

/**
 * Where a section plane cuts a body (UI 2027 B10): the cut's outline as line segments (from the BVH, only the
 * triangles the plane crosses), its closed loops, and a cap filling them. A real cap instead of the old trick of
 * painting the body's inside: hollow parts show their walls, and an open shell gets an outline but no cap.
 */

/** Points closer than this (mm) are one point when the loops are joined. */
const JOIN = 1e-4;

/** The outline of the cut through `bvh`'s geometry, as pairs of points (x, y, z, x, y, z per segment). */
export function sectionSegments(bvh: MeshBVH, plane: Plane): Float32Array {
  const out: number[] = [];
  const line = new Line3();
  const hit = new Vector3();
  const found: Vector3[] = [];
  const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const index = bvh.geometry.index?.array ?? [];
  const positions = bvh.geometry.getAttribute('position').array;
  bvh.shapecast({
    intersectsBounds: (box: Box3) => plane.intersectsBox(box),
    intersectsRange: (offset, count) => {
      for (let i = offset; i < offset + count; i += 1) {
        const t = bvh.resolveTriangleIndex(i);
        for (const [k, corner] of corners.entries()) corner.fromArray(positions, (index[t * 3 + k] ?? 0) * 3);
        // A triangle lying in the plane adds nothing: its neighbours carry the outline.
        if (corners.every((corner) => Math.abs(plane.distanceToPoint(corner)) < JOIN)) continue;
        found.length = 0;
        for (let k = 0; k < 3; k += 1) {
          line.set(corners[k], corners[(k + 1) % 3] ?? corners[0]);
          if (plane.intersectLine(line, hit) && !found.some((point) => point.distanceTo(hit) < JOIN)) found.push(hit.clone());
        }
        const [a, b] = found;
        if (found.length === 2 && a && b) out.push(a.x, a.y, a.z, b.x, b.y, b.z);
      }
      return false;
    },
  });
  return new Float32Array(out);
}

const keyOf = (x: number, y: number, z: number) => `${String(Math.round(x / JOIN))},${String(Math.round(y / JOIN))},${String(Math.round(z / JOIN))}`;

/** Joins segments into closed loops; chains that do not close (an open shell) are left out. */
export function sectionLoops(segments: Float32Array): Vector3[][] {
  const count = segments.length / 6;
  const ends = new Map<string, number[]>();
  const point = (s: number, end: 0 | 1) => new Vector3(segments[s * 6 + end * 3], segments[s * 6 + end * 3 + 1], segments[s * 6 + end * 3 + 2]);
  const key = (s: number, end: 0 | 1) => keyOf(segments[s * 6 + end * 3] ?? 0, segments[s * 6 + end * 3 + 1] ?? 0, segments[s * 6 + end * 3 + 2] ?? 0);
  for (let s = 0; s < count; s += 1) {
    for (const end of [0, 1] as const) {
      const list = ends.get(key(s, end)) ?? [];
      list.push(s);
      ends.set(key(s, end), list);
    }
  }
  const used = new Uint8Array(count);
  const loops: Vector3[][] = [];
  for (let start = 0; start < count; start += 1) {
    if (used[start]) continue;
    used[start] = 1;
    const loop = [point(start, 0)];
    const first = key(start, 0);
    let at = key(start, 1);
    let closed = false;
    for (let guard = 0; guard < count; guard += 1) {
      if (at === first) {
        closed = true;
        break;
      }
      const next = (ends.get(at) ?? []).find((s) => !used[s]);
      if (next === undefined) break;
      used[next] = 1;
      const forward = key(next, 0) === at;
      loop.push(point(next, forward ? 0 : 1));
      at = key(next, forward ? 1 : 0);
    }
    if (closed && loop.length >= 3) loops.push(loop);
  }
  return loops;
}

/** Twice the signed area of a 2D ring. */
function area2(ring: Vector2[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const a = ring[i] as Vector2;
    const b = ring[(i + 1) % ring.length] as Vector2;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum;
}

function inside(point: Vector2, ring: Vector2[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i] as Vector2;
    const b = ring[j] as Vector2;
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/**
 * The cap: the loops filled by even-odd nesting (a loop inside an odd number of others is a hole of the smallest
 * one around it), triangulated in the plane. Null when nothing closes.
 */
export function sectionCap(loops: Vector3[][], plane: Plane): BufferGeometry | null {
  if (loops.length === 0) return null;
  const normal = plane.normal.clone().normalize();
  const u = new Vector3().crossVectors(normal, Math.abs(normal.z) < 0.9 ? new Vector3(0, 0, 1) : new Vector3(1, 0, 0)).normalize();
  const v = new Vector3().crossVectors(normal, u);
  const rings = loops.map((loop) => loop.map((p) => new Vector2(p.dot(u), p.dot(v))));
  const areas = rings.map((ring) => Math.abs(area2(ring)));
  const parents = rings.map((ring, i) =>
    rings
      .map((other, j) => ({ j, other }))
      .filter(({ j, other }) => j !== i && (areas[j] ?? 0) > (areas[i] ?? 0) && inside(ring[0] as Vector2, other))
      .map(({ j }) => j),
  );
  const positions: number[] = [];
  for (let i = 0; i < rings.length; i += 1) {
    if ((parents[i]?.length ?? 0) % 2 === 1) continue;
    const contour = rings[i] as Vector2[];
    // Holes: the loops directly inside this one (one level deeper).
    const depth = parents[i]?.length ?? 0;
    const holes = rings.filter((_, j) => parents[j]?.includes(i) === true && parents[j].length === depth + 1);
    const outer = area2(contour) < 0 ? [...contour].reverse() : contour;
    const inner = holes.map((hole) => (area2(hole) > 0 ? [...hole].reverse() : hole));
    const all = [...outer, ...inner.flat()];
    for (const triangle of ShapeUtils.triangulateShape(outer, inner)) {
      for (const index of triangle) {
        const p = all[index] as Vector2;
        const world = u.clone().multiplyScalar(p.x).addScaledVector(v, p.y).addScaledVector(normal, -plane.constant);
        positions.push(world.x, world.y, world.z);
      }
    }
  }
  if (positions.length === 0) return null;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.computeVertexNormals();
  return geometry;
}
