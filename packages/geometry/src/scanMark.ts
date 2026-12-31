import { Triangle, Vector3 } from 'three';

import type { ScanMesh } from './scan';
import { ownPieces, piecesOf, withoutTriangles, type Facets } from './scanEdit';

/** `found` added to the triangles marked `before`, or taken off them; in the order of the mesh. */
export function markedWith(count: number, before: Uint32Array | null, found: Uint32Array, how: 'add' | 'off'): Uint32Array {
  const marked = new Uint8Array(count);
  for (const t of before ?? []) marked[t] = 1;
  for (const t of found) marked[t] = how === 'add' ? 1 : 0;
  const list = new Uint32Array(marked.reduce((sum, value) => sum + value, 0));
  let at = 0;
  marked.forEach((value, t) => {
    if (value) list[at++] = t;
  });
  return list;
}

/**
 * All but the piece at `point` and what is its own (`ownPieces`). What stands on a `table` often hangs together with it in the scan: that comes off first,
 * unless the point lies on the table itself, which then is the part.
 */
export function allBut(mesh: ScanMesh, facets: Facets, point: readonly [number, number, number], table: Uint32Array | null): Uint32Array {
  const { positions, index } = mesh;
  const count = index.length / 3;
  const place = new Vector3(...point);
  const triangle = new Triangle();
  const near = new Vector3();
  let clicked = 0;
  let least = Infinity;
  for (let t = 0; t < count; t += 1) {
    triangle.a.fromArray(positions, (index[t * 3] ?? 0) * 3);
    triangle.b.fromArray(positions, (index[t * 3 + 1] ?? 0) * 3);
    triangle.c.fromArray(positions, (index[t * 3 + 2] ?? 0) * 3);
    const away = triangle.closestPointToPoint(place, near).distanceToSquared(place);
    if (away < least) [least, clicked] = [away, t];
  }
  const taken = new Uint8Array(count);
  for (const t of table ?? []) taken[t] = 1;
  const off = table !== null && !taken[clicked] ? table : new Uint32Array();
  if (off.length === 0) taken.fill(0);
  const { root, sums } = piecesOf(withoutTriangles(mesh, off), { ...facets, area: facets.area.filter((_, t) => !taken[t]) });
  const part = root(index[clicked * 3] ?? 0);
  const piece = Int32Array.from({ length: count }, (_, t) => (taken[t] ? -1 : root(index[t * 3] ?? 0)));
  const own = ownPieces(facets, piece, sums, part).add(part);
  return Uint32Array.from({ length: count }, (_, t) => t).filter((t) => !own.has(piece[t] ?? -1));
}

/** What is `marked` without the clicked piece, which `others` leaves out; null where that piece is not marked. */
export function keptPiece(count: number, marked: Uint32Array, others: Uint32Array): Uint32Array | null {
  const other = new Uint8Array(count);
  for (const t of others) other[t] = 1;
  const rest = marked.filter((t) => other[t]);
  return (marked.length - rest.length) * 2 > count - others.length ? rest : null;
}
