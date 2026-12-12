import type { BodyModel, Pick } from '../state/store';
import { edgePoints } from './measure';

export type Vec3 = [number, number, number];

/** At most this many points of a pick are projected each frame to find where it lies on the screen. */
const MAX_POINTS = 256;

/** Points spread over the picks (the bar at the selection, UI 2027 B6): a face's mesh vertices, an edge's polyline, a vertex; always where it was clicked. */
export function selectionPoints(bodies: readonly BodyModel[], picks: readonly Pick[]): Vec3[] {
  const points: Vec3[] = [];
  for (const pick of picks) {
    points.push(pick.point);
    const model = bodies[pick.body]?.model;
    if (!model) continue;
    if (pick.kind === 'edge') points.push(...edgePoints(model.edgeSegments, model.edgeRanges, pick.edge));
    if (pick.kind !== 'face') continue;
    const positions = model.geometry.getAttribute('position').array;
    const own: number[] = [];
    model.vertexFaces.forEach((face, index) => {
      if (face === pick.face) own.push(index);
    });
    const stride = Math.max(1, Math.ceil(own.length / MAX_POINTS));
    for (let i = 0; i < own.length; i += stride) {
      const at = (own[i] ?? 0) * 3;
      points.push([positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0]);
    }
  }
  return points;
}

/**
 * A picked bore's rim, with the normals: its neighbours round the same axis that are not much larger than it (a countersink,
 * a chamfer, a counterbore's floor). The bar kept clear of the bore alone and covered its countersink from behind (UI 2027
 * SL-5); it keeps clear of the rim where that faces the camera, and stays at the bore where the rim lies behind the plate.
 */
export function rimPoints(bodies: readonly BodyModel[], picks: readonly Pick[]): { point: Vec3; normal: Vec3 }[] {
  const points: { point: Vec3; normal: Vec3 }[] = [];
  for (const pick of picks) {
    const model = bodies[pick.body]?.model;
    if (!model || pick.kind !== 'face') continue;
    const rim = new Set(rimFaces(model, pick.face));
    if (rim.size === 0) continue;
    const positions = model.geometry.getAttribute('position').array;
    const normals = model.geometry.getAttribute('normal').array;
    const own: number[] = [];
    model.vertexFaces.forEach((face, index) => {
      if (rim.has(face)) own.push(index);
    });
    const stride = Math.max(1, Math.ceil(own.length / MAX_POINTS));
    for (let i = 0; i < own.length; i += stride) {
      const at = (own[i] ?? 0) * 3;
      points.push({ point: [positions[at] ?? 0, positions[at + 1] ?? 0, positions[at + 2] ?? 0], normal: [normals[at] ?? 0, normals[at + 1] ?? 0, normals[at + 2] ?? 0] });
    }
  }
  return points;
}

function rimFaces(model: BodyModel['model'], face: number): number[] {
  const cylinder = model.table.faces[face]?.cylinder;
  if (!cylinder) return [];
  const { origin, axis } = cylinder;
  const area = model.table.faces[face]?.area ?? 0;
  const rim: number[] = [];
  for (let edge = 0; edge * 2 < model.edgeFaces.length; edge += 1) {
    const [a, b] = [model.edgeFaces[edge * 2], model.edgeFaces[edge * 2 + 1]];
    const other = a === face ? b : b === face ? a : undefined;
    const info = other === undefined ? undefined : model.table.faces[other];
    if (!info || rim.includes(info.index) || info.area > 4 * area) continue;
    // Off the axis by its centroid: a face round the same axis has it on the axis.
    const d = info.centroid.map((c, i) => c - (origin[i] ?? 0));
    const along = (d[0] ?? 0) * axis[0] + (d[1] ?? 0) * axis[1] + (d[2] ?? 0) * axis[2];
    const off = Math.hypot((d[0] ?? 0) - along * axis[0], (d[1] ?? 0) - along * axis[1], (d[2] ?? 0) - along * axis[2]);
    if (off < 0.05 * cylinder.radius) rim.push(info.index);
  }
  return rim;
}

/** Room the bar keeps: from the pick, from the view's edges, and under the view tools at the top (px). */
const BAR_GAP = 12;
const BAR_EDGE = 8;
const BAR_TOP = 56;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const overlaps = (a: Rect, b: Rect) => a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

/**
 * Where the bar at the selection goes (target picture arbeitsbereich-hell): centred above what is picked, so it never
 * covers it; below when there is no room above or the tools, the cube or a panel (`avoid`) are in the way; always inside
 * the view. When the pick fills the view it goes to the view's bottom, over the pick but clear of tools and cube (W5);
 * when that is taken too it keeps above, as far down as it must.
 */
export function placeBar(
  box: { minX: number; maxX: number; minY: number; maxY: number },
  bar: { width: number; height: number },
  view: { width: number; height: number },
  avoid: readonly Rect[] = [],
): { left: number; top: number } {
  const left = Math.min(Math.max(BAR_EDGE, (box.minX + box.maxX) / 2 - bar.width / 2), Math.max(BAR_EDGE, view.width - bar.width - BAR_EDGE));
  const above = box.minY - BAR_GAP - bar.height;
  const below = box.maxY + BAR_GAP;
  const free = (top: number) => top >= BAR_EDGE && top + bar.height <= view.height - BAR_EDGE && !avoid.some((rect) => overlaps({ left, top, width: bar.width, height: bar.height }, rect));
  if (free(above)) return { left, top: above };
  if (free(below)) return { left, top: below };
  const bottom = view.height - bar.height - BAR_EDGE;
  if (free(bottom)) return { left, top: bottom };
  return { left, top: above >= BAR_TOP ? above : below + bar.height <= view.height - BAR_EDGE ? below : Math.min(Math.max(BAR_TOP, above), view.height - bar.height - BAR_EDGE) };
}
