import { Box3, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';

const TRIANGLE = [0, 1, 2] as const;

/** Whether the line from `p` to `q` runs through the triangle; one that only touches its rim or lies in its plane does not. */
function pierces(p: Vector3, q: Vector3, [a, b, c]: readonly [Vector3, Vector3, Vector3]): boolean {
  const way = q.clone().sub(p);
  const [u, v] = [b.clone().sub(a), c.clone().sub(a)];
  const h = way.clone().cross(v);
  const flat = u.dot(h);
  if (Math.abs(flat) < 1e-12) return false;
  const s = p.clone().sub(a);
  const x = s.dot(h) / flat;
  const n = s.cross(u);
  const y = way.dot(n) / flat;
  const t = v.dot(n) / flat;
  const rim = 1e-6;
  return x > rim && y > rim && x + y < 1 - rim && t > rim && t < 1 - rim;
}

/** Whether a side of the triangle `from` runs through the other one; neighbours at a corner always meet in the sides that end there. */
function through(from: number[], line: Vector3[], to: number[], face: [Vector3, Vector3, Vector3]): boolean {
  return TRIANGLE.some((k) => {
    const next = (k + 1) % 3;
    const [p, q] = [line[k], line[next]];
    return p && q && !to.includes(from[k] ?? -1) && !to.includes(from[next] ?? -1) && pierces(p, q, face);
  });
}

/** The corners where a surface runs through itself or meets itself along an edge: SolidCraft refuses to cut with such a solid. */
export function crossingCorners({ positions, index }: Pick<ScanMesh, 'positions' | 'index'>): Set<number> {
  const found = new Set<number>();
  if (index.length === 0) return found;
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(new BufferAttribute(index.slice(), 1));
  const tree = new MeshBVH(geometry);
  const order = geometry.index?.array ?? index;
  const sides = new Map<string, number>();
  const cornersOf = (t: number) => TRIANGLE.map((k) => order[t * 3 + k] ?? 0) as [number, number, number];
  const place = (v: number) => new Vector3().fromArray(positions, v * 3);
  const bounds = new Box3();
  for (let t = 0; t < order.length / 3; t += 1) {
    const own = cornersOf(t);
    for (const k of TRIANGLE) {
      const side = [own[k], own[(k + 1) % 3]] as [number, number];
      const times = (sides.get(side.join()) ?? 0) + 1;
      sides.set(side.join(), times);
      if (times > 1) for (const v of side) found.add(v);
    }
    const mine = own.map(place) as [Vector3, Vector3, Vector3];
    bounds.setFromPoints(mine);
    tree.shapecast({
      intersectsBounds: (box) => box.intersectsBox(bounds),
      intersectsRange: (offset, count) => {
        for (let other = Math.max(offset, t + 1); other < offset + count; other += 1) {
          const theirs = cornersOf(other);
          if (theirs.filter((v) => own.includes(v)).length > 1) continue;
          const their = theirs.map(place) as [Vector3, Vector3, Vector3];
          if (through(own, mine, theirs, their) || through(theirs, their, own, mine)) for (const v of [...own, ...theirs]) found.add(v);
        }
        return false;
      },
    });
  }
  return found;
}
