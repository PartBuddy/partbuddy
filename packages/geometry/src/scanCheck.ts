import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';
import { loosePieces, mayStandOnTable, piecesOf, withoutTriangles, type Facets } from './scanEdit';
import { holesOf } from './scanHoles';
import { random } from './scanSurface';

/** What a beginner cannot see at a scan: holes, crumbs, a wall that is there twice, and whether it gets too large to work with. */
export interface ScanCheck {
  /** It may still hold the table it stood on (`mayStandOnTable`). */
  table: boolean;
  /** Loose pieces, as `loosePieces` counts them. */
  loose: number;
  holes: number;
  /** The widest hole, in mm. */
  widest: number;
  /** A side was not scanned. */
  open: boolean;
  /** The surface lies twice over one another: `share` of it, `apart` mm. `halves`: as two pieces, which can be joined. */
  walls: { share: number; apart: number; halves: boolean } | null;
  /** So many triangles that every step takes long. */
  heavy: boolean;
}

const PLACES = 4000;
/** From so far (mm) off its own wall on, up to `BETWEEN`, a second one is looked for. */
const OFF = 0.1;
const BETWEEN = 1.5;
/** Folds of a noisy scan give less than this share. */
const TWICE = 0.03;
/** At 1.9 million triangles a step took at most 5 s (2026-12-31). */
const HEAVY = 2_500_000;

export function checkScan(mesh: ScanMesh, facets: Facets): ScanCheck {
  const { holes, open } = holesOf(mesh);
  return { table: mayStandOnTable(mesh, facets), loose: loosePieces(mesh, facets).pieces, holes: holes.length, widest: holes[0]?.width ?? 0, open: open > 0, walls: wallsOf(mesh, facets), heavy: mesh.index.length / 3 > HEAVY };
}

/** From outside a part no way away from it leads out through its surface again right away, unless the surface is there twice. */
function wallsOf(mesh: ScanMesh, facets: Facets): ScanCheck['walls'] {
  const { normal, centre, area } = facets;
  const tree = new MeshBVH(new BufferGeometry().setAttribute('position', new BufferAttribute(mesh.positions, 3)).setIndex(new BufferAttribute(mesh.index.slice(), 1)), { indirect: true });
  const sums = new Float64Array(area.length);
  let total = 0;
  area.forEach((value, t) => (sums[t] = total += value));
  const next = random(41);
  const apart: number[] = [];
  for (let i = 0; i < PLACES; i += 1) {
    const wanted = next() * total;
    let t = 0;
    for (let high = sums.length - 1; t < high; ) {
      const middle = (t + high) >> 1;
      if ((sums[middle] ?? 0) < wanted) t = middle + 1;
      else high = middle;
    }
    const way = new Vector3().fromArray(normal, t * 3);
    const hit = tree.raycastFirst(new Ray(new Vector3().fromArray(centre, t * 3).addScaledVector(way, OFF), way), DoubleSide, 0, BETWEEN);
    if (hit?.faceIndex != null && way.dot(new Vector3().fromArray(normal, hit.faceIndex * 3)) > 0.7) apart.push(hit.distance + OFF);
  }
  if (apart.length < PLACES * TWICE) return null;
  apart.sort((a, b) => a - b);
  return { share: (2 * apart.length) / PLACES, apart: apart[apart.length >> 1] ?? 0, halves: halvesOf(mesh, facets) !== null };
}

/** The two scans a file holds side by side, as its largest piece and the others that are no crumbs; null where it is all one. */
export function halvesOf(mesh: ScanMesh, facets: Facets): [ScanMesh, ScanMesh] | null {
  const { root, largest } = piecesOf(mesh, facets);
  const crumbs = new Set(loosePieces(mesh, facets).triangles);
  const [first, second, loose]: [number[], number[], number[]] = [[], [], []];
  for (let t = 0; t < facets.area.length; t += 1) (crumbs.has(t) ? loose : root(mesh.index[t * 3] ?? 0) === largest ? first : second).push(t);
  if (second.length === 0) return null;
  const without = (triangles: number[]) => withoutTriangles(mesh, Uint32Array.from([...triangles, ...loose]));
  return [without(second), without(first)];
}
