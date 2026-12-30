import type { ScanMesh } from './scan';
import { facetsOf } from './scanEdit';

/**
 * Downloaded models among the templates: the mesh a CAD program wrote has exact planes and few, long triangles, where a
 * scanner writes many small ones that stray. Told apart by the surface alone, since either comes in any format.
 */

/** Triangles in one plane to this (share of the size of the part; of a unit normal) belong together. */
const SAME = { place: 1e-4, normal: 1e-3 };
/** A flat place counts from this share of the surface on; the mesh is a designed one from this share of it in such places on. */
const FLAT = { place: 0.001, whole: 0.6 };
/** More triangles than this are taken for a scan unseen: looking through millions takes seconds. */
const LOOKED_AT = 300_000;

/** Whether the mesh was designed, not scanned. */
export function isDesigned(mesh: ScanMesh): boolean {
  if (mesh.index.length / 3 > LOOKED_AT) return false;
  const { centre, normal, area } = facetsOf(mesh);
  const size = mesh.index.reduce((most, v) => Math.max(most, Math.abs(mesh.positions[v * 3] ?? 0), Math.abs(mesh.positions[v * 3 + 1] ?? 0), Math.abs(mesh.positions[v * 3 + 2] ?? 0)), 0);
  const planes = new Map<string, { area: number; count: number }>();
  let total = 0;
  for (let t = 0; t < area.length; t += 1) {
    const [x = 0, y = 0, z = 0] = [normal[t * 3], normal[t * 3 + 1], normal[t * 3 + 2]];
    const away = x * (centre[t * 3] ?? 0) + y * (centre[t * 3 + 1] ?? 0) + z * (centre[t * 3 + 2] ?? 0);
    const key = [x / SAME.normal, y / SAME.normal, z / SAME.normal, away / (size * SAME.place)].map(Math.round).join(' ');
    const plane = planes.get(key) ?? { area: 0, count: 0 };
    plane.area += area[t] ?? 0;
    plane.count += 1;
    planes.set(key, plane);
    total += area[t] ?? 0;
  }
  let flat = 0;
  for (const plane of planes.values()) if (plane.count > 1 && plane.area >= total * FLAT.place) flat += plane.area;
  return flat >= total * FLAT.whole;
}

/** So many triangles a designed mesh is brought to, about; never more than `most`. */
const TRIANGLES = { wanted: 20_000, most: 250_000 };
const SHORTEST = 0.3;

/**
 * The same surface in small triangles: the faces, the fit hull and the deviation are measured at its corners, and a
 * designed mesh has them at its edges only. Edges longer than one length are halved until none is left, which
 * leaves no gap, as both triangles at an edge halve it.
 */
export function finer(mesh: ScanMesh): ScanMesh {
  const surface = facetsOf(mesh).area.reduce((sum, value) => sum + value, 0);
  const longest = Math.max(SHORTEST, Math.sqrt((surface / TRIANGLES.wanted) * 4));
  const positions = [...mesh.positions];
  let index = [...mesh.index];
  for (;;) {
    const middles = new Map<number, number>();
    const corners = positions.length / 3;
    const middle = (a: number, b: number): number | null => {
      const at = (v: number, k: number) => positions[v * 3 + k] ?? 0;
      if (Math.hypot(at(a, 0) - at(b, 0), at(a, 1) - at(b, 1), at(a, 2) - at(b, 2)) <= longest) return null;
      const key = Math.min(a, b) * corners + Math.max(a, b);
      const known = middles.get(key);
      if (known !== undefined) return known;
      const v = positions.length / 3;
      for (const k of [0, 1, 2]) positions.push((at(a, k) + at(b, k)) / 2);
      middles.set(key, v);
      return v;
    };
    const next: number[] = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a = 0, b = 0, c = 0] = [index[i], index[i + 1], index[i + 2]];
      const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
      // Round the outline with its halved edges, one corner cut off after the other.
      if (ab !== null && bc !== null && ca !== null) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (ab !== null && bc !== null) next.push(ab, b, bc, a, ab, bc, a, bc, c);
      else if (bc !== null && ca !== null) next.push(bc, c, ca, b, bc, ca, b, ca, a);
      else if (ca !== null && ab !== null) next.push(ca, a, ab, c, ca, ab, c, ab, b);
      else if (ab !== null) next.push(a, ab, c, ab, b, c);
      else if (bc !== null) next.push(b, bc, a, bc, c, a);
      else if (ca !== null) next.push(c, ca, b, ca, a, b);
      else next.push(a, b, c);
    }
    if (next.length === index.length || next.length > TRIANGLES.most * 3) return { positions: Float32Array.from(positions.slice(0, corners * 3)), index: Uint32Array.from(index), colors: null };
    index = next;
  }
}
