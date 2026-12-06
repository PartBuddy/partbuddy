/**
 * Screen-space picking of B-rep edges and vertices (M1, decided 2026-11-04). Faces are picked by
 * raycasting the mesh; edges and vertices are thin, so they are found by their distance to the
 * pointer in pixels, which keeps them easy to hit at any zoom. Pure functions: the caller passes a
 * projection from world to screen pixels, so tests run without WebGL.
 *
 * Hover runs on every pointer frame, so the near candidates come from a BVH over the vertices and
 * segments (UI 2027 B4): only those inside a small frustum around the pointer are projected. The
 * per-item test is the same as in the full scan, so both give the same candidates.
 */
import { BufferAttribute, BufferGeometry, Frustum, Matrix4, type Camera } from 'three';
import { INTERSECTED, LineSegmentsBVH, NOT_INTERSECTED, PointsBVH, type GeometryBVH } from 'three-mesh-bvh';

export type Vec3 = [number, number, number];

/** World point to screen pixels and depth (0 near … 1 far); null when behind the camera. */
export type Project = (x: number, y: number, z: number) => { x: number; y: number; depth: number } | null;

export interface ScreenCandidate {
  /** Vertex index, or segment index for edges. */
  index: number;
  /** Distance to the pointer in pixels. */
  pixels: number;
  /** The nearest world point (the vertex, or the point on the segment). */
  point: Vec3;
}

type Pointer = { x: number; y: number };

const at = (values: Float32Array, index: number) => values[index] ?? 0;

// Nearest first; equal distances in index order, as the stable sort of the full scan gives them.
const nearestFirst = (a: ScreenCandidate, b: ScreenCandidate) => a.pixels - b.pixels || a.index - b.index;

function vertexAt(vertices: Float32Array, v: number, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate | null {
  const x = at(vertices, v * 3);
  const y = at(vertices, v * 3 + 1);
  const z = at(vertices, v * 3 + 2);
  const screen = project(x, y, z);
  if (!screen) return null;
  const pixels = Math.hypot(screen.x - pointer.x, screen.y - pointer.y);
  return pixels <= maxPixels ? { index: v, pixels, point: [x, y, z] } : null;
}

function segmentAt(segments: Float32Array, index: number, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate | null {
  const s = index * 6;
  const a0: Vec3 = [at(segments, s), at(segments, s + 1), at(segments, s + 2)];
  const b0: Vec3 = [at(segments, s + 3), at(segments, s + 4), at(segments, s + 5)];
  const a = project(...a0);
  const b = project(...b0);
  if (!a || !b) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const span = dx * dx + dy * dy;
  // Parameter of the closest point on the projected segment, clamped to the segment.
  const t = span === 0 ? 0 : Math.min(1, Math.max(0, ((pointer.x - a.x) * dx + (pointer.y - a.y) * dy) / span));
  const pixels = Math.hypot(a.x + dx * t - pointer.x, a.y + dy * t - pointer.y);
  if (pixels > maxPixels) return null;
  // Linear in screen space is close enough on a short tessellation segment.
  return { index, pixels, point: [a0[0] + (b0[0] - a0[0]) * t, a0[1] + (b0[1] - a0[1]) * t, a0[2] + (b0[2] - a0[2]) * t] };
}

/** Vertices within `maxPixels` of the pointer, nearest first (projects every vertex). */
export function vertexCandidates(vertices: Float32Array, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate[] {
  const found: ScreenCandidate[] = [];
  for (let v = 0; v < vertices.length / 3; v += 1) {
    const candidate = vertexAt(vertices, v, project, pointer, maxPixels);
    if (candidate) found.push(candidate);
  }
  return found.sort(nearestFirst);
}

/** Edge segments within `maxPixels` of the pointer, nearest first, with the closest point on each (projects every segment). */
export function segmentCandidates(segments: Float32Array, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate[] {
  const found: ScreenCandidate[] = [];
  for (let s = 0; s < segments.length / 6; s += 1) {
    const candidate = segmentAt(segments, s, project, pointer, maxPixels);
    if (candidate) found.push(candidate);
  }
  return found.sort(nearestFirst);
}

/**
 * The part of the view within `pixels` of the pointer (a square, a pixel wider than the pick circle), as a
 * frustum in world space; `slack` widens its planes by that many world units against rounding at the
 * near and far plane. `width`/`height` are the CSS size the pointer is measured in.
 */
export function pickFrustum(camera: Camera, width: number, height: number, pointer: Pointer, pixels: number, slack: number): Frustum {
  const r = pixels + 1;
  const x0 = ((pointer.x - r) / width) * 2 - 1;
  const x1 = ((pointer.x + r) / width) * 2 - 1;
  const y0 = 1 - ((pointer.y + r) / height) * 2;
  const y1 = 1 - ((pointer.y - r) / height) * 2;
  // Maps the small square of clip space onto the whole of it.
  const zoom = new Matrix4().set(2 / (x1 - x0), 0, 0, -(x1 + x0) / (x1 - x0), 0, 2 / (y1 - y0), 0, -(y1 + y0) / (y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1);
  const frustum = new Frustum().setFromProjectionMatrix(zoom.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse));
  for (const plane of frustum.planes) plane.constant += slack;
  return frustum;
}

// One BVH per array, built on first use: the arrays of a model never change.
const trees = new WeakMap<Float32Array, GeometryBVH>();

function treeOf(values: Float32Array, Kind: typeof PointsBVH | typeof LineSegmentsBVH): GeometryBVH {
  let tree = trees.get(values);
  if (!tree) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(values, 3));
    // Indirect: the BVH sorts its own buffer and leaves the order of the arrays as it is.
    tree = new Kind(geometry, { indirect: true });
    trees.set(values, tree);
  }
  return tree;
}

/** Builds the hover trees of a body ahead of the first hover (UI 2027 B4); later calls find them built. */
export function prebuildPickTrees(vertices: Float32Array, segments: Float32Array): void {
  if (vertices.length > 0) treeOf(vertices, PointsBVH);
  if (segments.length > 0) treeOf(segments, LineSegmentsBVH);
}

function near(values: Float32Array, Kind: typeof PointsBVH | typeof LineSegmentsBVH, test: (index: number) => ScreenCandidate | null, frustum: Frustum): ScreenCandidate[] {
  const found: ScreenCandidate[] = [];
  if (values.length === 0) return found;
  const tree = treeOf(values, Kind) as GeometryBVH & { resolvePrimitiveIndex(i: number): number };
  tree.shapecast({
    intersectsBounds: (box) => (frustum.intersectsBox(box) ? INTERSECTED : NOT_INTERSECTED),
    intersectsRange: (offset, count) => {
      for (let i = offset; i < offset + count; i += 1) {
        const candidate = test(tree.resolvePrimitiveIndex(i));
        if (candidate) found.push(candidate);
      }
      return false;
    },
  });
  return found.sort(nearestFirst);
}

/** As vertexCandidates, but only for the vertices inside `frustum` (see pickFrustum, at least `maxPixels` wide). */
export function nearVertices(vertices: Float32Array, frustum: Frustum, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate[] {
  return near(vertices, PointsBVH, (v) => vertexAt(vertices, v, project, pointer, maxPixels), frustum);
}

/** As segmentCandidates, but only for the segments reaching into `frustum` (see pickFrustum, at least `maxPixels` wide). */
export function nearSegments(segments: Float32Array, frustum: Frustum, project: Project, pointer: Pointer, maxPixels: number): ScreenCandidate[] {
  return near(segments, LineSegmentsBVH, (s) => segmentAt(segments, s, project, pointer, maxPixels), frustum);
}

/** Pick radii in CSS pixels: vertices win over edges, edges over faces. */
export const PICK_PIXELS = { vertex: 8, edge: 6 } as const;
