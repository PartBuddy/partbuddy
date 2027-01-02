import { buildRenderMesh, buildViewerModel, parseTagged3mfBodies, type FaceTable, type TaggedMesh, type ViewerModel } from '@partbuddy/geometry';

import { Triangle, Vector3 } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

import type { BodyModel, Pick } from '../state/store';

/** A body as a tried value would make it, drawn in the place of the one it stands for. */
export interface PreviewBody extends BodyModel {
  /** Its faces that lie on a picked face of the body as it is. */
  picked: number[];
  /** Per face: 1 where the body as it is has none, such as the walls of a new hole. */
  fresh: Uint8Array;
  /** The fill a logo's colour body will have; its name carries it (`colourLayers`, blocks.ts). */
  fill: string | undefined;
}

/** How far off a face a point still lies on it, mm: above what the export rounds. */
const ON = 2e-3;
/** Two pieces of one round wall meet at less than this; a real edge is sharper. */
const SEAM_COS = Math.cos((25 * Math.PI) / 180);

type Box = [number, number, number, number, number, number];
const emptyBox = (): Box => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const grow = (box: Box, x: number, y: number, z: number) => {
  [x, y, z].forEach((value, k) => {
    box[k] = Math.min(box[k] ?? 0, value);
    box[k + 3] = Math.max(box[k + 3] ?? 0, value);
  });
};
/**
 * Whether two faces share some room, more than a common border; along an axis both are flat on, the same place will do.
 * A plain loop: a pattern of 900 cells asks this some thirty million times.
 */
function overlap(a: Box, b: Box): boolean {
  for (let k = 0; k < 3; k += 1) {
    const [a0, a1, b0, b1] = [a[k] as number, a[k + 3] as number, b[k] as number, b[k + 3] as number];
    const flat = a1 - a0 <= 2 * ON && b1 - b0 <= 2 * ON;
    if (Math.min(a1, b1) - Math.max(a0, b0) <= (flat ? -2 * ON : ON)) return false;
  }
  return true;
}

/** The vertices of each face and the box round them. */
function facesOf(positions: ArrayLike<number>, vertexFaces: ArrayLike<number>, count: number): { points: number[][]; boxes: Box[] } {
  const points = Array.from({ length: count }, (): number[] => []);
  const boxes = Array.from({ length: count }, emptyBox);
  for (let v = 0; v < vertexFaces.length; v += 1) {
    const face = vertexFaces[v] ?? 0;
    const [x, y, z] = [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];
    points[face]?.push(x, y, z);
    const box = boxes[face];
    if (box) grow(box, x, y, z);
  }
  return { points, boxes };
}

/** For each face of the preview the curved face of the body most of its triangles lie on, facing the same way; -1 without one. */
function curvedBefore(before: ViewerModel, after: ViewerModel): Int32Array {
  const found = new Int32Array(after.table.faces.length).fill(-1);
  const tree = before.geometry.boundsTree as unknown as MeshBVH | undefined;
  const oldIndex = before.geometry.index;
  const newIndex = after.geometry.index;
  if (!tree || !oldIndex || !newIndex || before.table.faces.every((face) => face.planeNormal)) return found;
  before.geometry.computeBoundingBox();
  const box = before.geometry.boundingBox;
  // Both chords: the view's (1e-4 of the part, at least 0.01 mm) and the preview's (2e-4).
  const near = Math.max(0.01, (box ? box.min.distanceTo(box.max) : 0) * 1e-4) * 3 + ON;
  const places = after.geometry.getAttribute('position');
  const oldPlaces = before.geometry.getAttribute('position');
  const [now, old] = [new Triangle(), new Triangle()];
  const [middle, way, oldWay] = [new Vector3(), new Vector3(), new Vector3()];
  const hit = { point: new Vector3(), distance: 0, faceIndex: -1 };
  const votes = Array.from(found, () => new Map<number, number>());
  const all = new Uint32Array(found.length);
  for (let i = 0; i < newIndex.count; i += 3) {
    const face = after.vertexFaces[newIndex.getX(i)] ?? 0;
    all[face] = (all[face] ?? 0) + 1;
    now.setFromAttributeAndIndices(places, newIndex.getX(i), newIndex.getX(i + 1), newIndex.getX(i + 2));
    now.getMidpoint(middle);
    hit.faceIndex = -1;
    if (!tree.closestPointToPoint(middle, hit, 0, near) || hit.faceIndex < 0 || hit.distance > near) continue;
    const at = hit.faceIndex * 3;
    const on = before.vertexFaces[oldIndex.getX(at)] ?? 0;
    if (before.table.faces[on]?.planeNormal) continue;
    // The wall of a shallow recess lies as near, but faces aside.
    old.setFromAttributeAndIndices(oldPlaces, oldIndex.getX(at), oldIndex.getX(at + 1), oldIndex.getX(at + 2));
    if (now.getNormal(way).dot(old.getNormal(oldWay)) < 0.8) continue;
    votes[face]?.set(on, (votes[face].get(on) ?? 0) + 1);
  }
  votes.forEach((given, face) => {
    const sum = [...given.values()].reduce((total, count) => total + count, 0);
    // A round wall's halves may be cut elsewhere, so both together make the wall an old one.
    if (sum * 2 > (all[face] ?? 0)) found[face] = [...given].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
  });
  return found;
}

/**
 * For each face of the preview the face of the body it lies on, -1 for a new one. The export numbers the faces anew and
 * names none, so they are told by where they lie: flat ones on the same plane, curved ones by the old face under most of
 * their triangles. The two meshes follow a curve differently closely (mirror.ts, `VIEW_CHORD`), so their points never match.
 * shortcut: a curved face moved by less than the meshes' own error counts as old; ask SolidCraft for the names if that shows.
 */
export function facesBefore(before: ViewerModel, after: ViewerModel, picked: readonly number[]): Int32Array {
  const table = before.table.faces;
  const old = facesOf(before.geometry.getAttribute('position').array, before.vertexFaces, table.length);
  const now = facesOf(after.geometry.getAttribute('position').array, after.vertexFaces, after.table.faces.length);
  const normals = before.geometry.getAttribute('normal').array;
  const firstVertex = new Map<number, number>();
  before.vertexFaces.forEach((face, v) => {
    if (!firstVertex.has(face)) firstVertex.set(face, v);
  });
  // How far a point lies off an old face. The plane is read from the mesh: a part in a moved component has its table elsewhere.
  const off = table.map((face, f): ((x: number, y: number, z: number) => number) | null => {
    const points = old.points[f] ?? [];
    const v = firstVertex.get(f);
    if (v === undefined) return null;
    if (face.planeNormal) {
      const [a, b, c] = [normals[v * 3] ?? 0, normals[v * 3 + 1] ?? 0, normals[v * 3 + 2] ?? 0];
      const at = a * (points[0] ?? 0) + b * (points[1] ?? 0) + c * (points[2] ?? 0);
      return (x, y, z) => Math.abs(a * x + b * y + c * z - at);
    }
    return null;
  });
  const curved = curvedBefore(before, after);
  // A picked face first: where two faces lie in one plane, the preview's belongs to it.
  const order = [...picked, ...table.map((_, f) => f)];
  return Int32Array.from(now.points, (points, n) => {
    const box = now.boxes[n] ?? emptyBox();
    const on = order.find((f) => {
      const far = off[f];
      if (!far || !overlap(box, old.boxes[f] ?? emptyBox())) return false;
      for (let i = 0; i < points.length; i += 3) if (far(points[i] ?? 0, points[i + 1] ?? 0, points[i + 2] ?? 0) > ON) return false;
      return points.length > 0;
    });
    if (on !== undefined) return on;
    return curved[n] ?? -1;
  });
}

/** The pairs of curved faces that run on into each other: SolidCraft makes a round wall of two halves, whose seam is no edge. */
function smoothSeams(mesh: TaggedMesh): (a: number, b: number) => boolean {
  const { positions, indices, triangleFaces } = mesh;
  const normal = new Float64Array(indices.length);
  const first = new Map<number, number>();
  const curved = new Set<number>();
  const cos = (s: number, t: number) => [0, 1, 2].reduce((sum, k) => sum + (normal[s * 3 + k] ?? 0) * (normal[t * 3 + k] ?? 0), 0);
  const sharp = new Set<string>();
  const owner = new Map<string, number>();
  for (let t = 0; t < triangleFaces.length; t += 1) {
    const [a = 0, b = 0, c = 0] = indices.subarray(t * 3, t * 3 + 3);
    const at = (v: number, k: number) => positions[v * 3 + k] ?? 0;
    const [u, w] = [[0, 1, 2].map((k) => at(b, k) - at(a, k)), [0, 1, 2].map((k) => at(c, k) - at(a, k))] as [[number, number, number], [number, number, number]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const length = Math.hypot(...n);
    // A triangle drawn to a line has no direction to compare.
    if (length < 1e-9) continue;
    normal.set(n.map((value) => value / length), t * 3);
    const face = triangleFaces[t] ?? 0;
    const start = first.get(face);
    if (start === undefined) first.set(face, t);
    else if (cos(start, t) < 1 - 1e-6) curved.add(face);
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const key = p < q ? `${String(p)}:${String(q)}` : `${String(q)}:${String(p)}`;
      const other = owner.get(key);
      if (other === undefined) {
        owner.set(key, t);
        continue;
      }
      const beside = triangleFaces[other] ?? 0;
      if (beside !== face && cos(other, t) < SEAM_COS) sharp.add(`${String(Math.min(beside, face))}|${String(Math.max(beside, face))}`);
    }
  }
  return (a, b) => curved.has(a) && curved.has(b) && !sharp.has(`${String(Math.min(a, b))}|${String(Math.max(a, b))}`);
}

/** The bodies of a preview (face-tagged 3MF), ready to draw; none when it cannot be read, and the part then stays. */
export function previewBodies(preview: Uint8Array, bodies: readonly BodyModel[], picks: readonly Pick[]): PreviewBody[] {
  let meshes: TaggedMesh[];
  try {
    meshes = parseTagged3mfBodies(preview);
  } catch (error) {
    console.warn('PartBuddy: a preview could not be read', error);
    return [];
  }
  return meshes.map((mesh) => {
    const point: [number, number, number] = [0, 0, 0];
    const table: FaceTable = { model: '', body: mesh.name, units: 'mm', faces: Array.from({ length: mesh.faceCount }, (_, index) => ({ index, name: '', exact: false, area: 0, centroid: point, point })) };
    const model = buildViewerModel(buildRenderMesh(mesh, table, smoothSeams(mesh)), table);
    const fill = bodies.some((body) => body.name === mesh.name) ? undefined : / ([0-9a-f]{6}) \d+$/.exec(mesh.name)?.[1];
    // A piece that falls off the part is compared with the part it was.
    const index = bodies.findIndex((body) => body.name === mesh.name || (!fill && !bodies.some(({ name }) => name === mesh.name) && body.name === meshes[0]?.name));
    const before = bodies[index]?.model;
    const chosen = picks.flatMap((pick) => (pick.kind === 'face' && pick.body === index ? [pick.face] : []));
    const from = before ? facesBefore(before, model, chosen) : null;
    return {
      name: mesh.name,
      model,
      picked: from ? [...from].flatMap((face, n) => (chosen.includes(face) ? [n] : [])) : [],
      fresh: from ? Uint8Array.from(from, (face) => (face < 0 ? 1 : 0)) : new Uint8Array(mesh.faceCount).fill(1),
      fill,
    };
  });
}
