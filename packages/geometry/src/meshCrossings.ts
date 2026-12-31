import { BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';

type Corners = Pick<ScanMesh, 'positions' | 'index'>;

/** Whether the line from corner `p` to corner `q` runs through the triangle `t`; one that only touches its rim or lies in its plane does not. In plain numbers: it is asked millions of times. */
function pierces({ positions: at, index }: Corners, p: number, q: number, t: number): boolean {
  const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
  const [ax, ay, az] = [at[a] ?? 0, at[a + 1] ?? 0, at[a + 2] ?? 0];
  const [px, py, pz] = [at[p * 3] ?? 0, at[p * 3 + 1] ?? 0, at[p * 3 + 2] ?? 0];
  const [wx, wy, wz] = [(at[q * 3] ?? 0) - px, (at[q * 3 + 1] ?? 0) - py, (at[q * 3 + 2] ?? 0) - pz];
  const [ux, uy, uz] = [(at[b] ?? 0) - ax, (at[b + 1] ?? 0) - ay, (at[b + 2] ?? 0) - az];
  const [vx, vy, vz] = [(at[c] ?? 0) - ax, (at[c + 1] ?? 0) - ay, (at[c + 2] ?? 0) - az];
  const [hx, hy, hz] = [wy * vz - wz * vy, wz * vx - wx * vz, wx * vy - wy * vx];
  const flat = ux * hx + uy * hy + uz * hz;
  if (Math.abs(flat) < 1e-12) return false;
  const [sx, sy, sz] = [px - ax, py - ay, pz - az];
  const x = (sx * hx + sy * hy + sz * hz) / flat;
  const [nx, ny, nz] = [sy * uz - sz * uy, sz * ux - sx * uz, sx * uy - sy * ux];
  const y = (wx * nx + wy * ny + wz * nz) / flat;
  const way = (vx * nx + vy * ny + vz * nz) / flat;
  const rim = 1e-6;
  return x > rim && y > rim && x + y < 1 - rim && way > rim && way < 1 - rim;
}

/** Whether a side of the triangle `from` runs through the triangle `to`; neighbours at a corner always meet in the sides that end there. */
function through(mesh: Corners, from: number, to: number): boolean {
  const { index } = mesh;
  const [a, b, c] = [index[to * 3], index[to * 3 + 1], index[to * 3 + 2]];
  for (let k = 0; k < 3; k += 1) {
    const p = index[from * 3 + k] ?? 0;
    const q = index[from * 3 + ((k + 1) % 3)] ?? 0;
    if (p !== a && p !== b && p !== c && q !== a && q !== b && q !== c && pierces(mesh, p, q, to)) return true;
  }
  return false;
}

/** The corners where a surface runs through itself or meets itself along an edge: SolidCraft refuses to cut with such a solid. */
export function crossingCorners({ positions, index: given }: Corners): Set<number> {
  const found = new Set<number>();
  if (given.length === 0) return found;
  const index = given.slice();
  // Puts the triangles of `index` in its own order.
  const tree = new MeshBVH(new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(new BufferAttribute(index, 1)));
  const mesh = { positions, index };
  const corners = positions.length / 3;
  const sides = new Set<number>();
  const boxes = new Float32Array(index.length * 2);
  for (let t = 0; t < index.length / 3; t += 1)
    for (let axis = 0; axis < 3; axis += 1) {
      const [a = 0, b = 0, c = 0] = [0, 1, 2].map((k) => positions[(index[t * 3 + k] ?? 0) * 3 + axis]);
      boxes[t * 6 + axis] = Math.min(a, b, c);
      boxes[t * 6 + 3 + axis] = Math.max(a, b, c);
    }
  for (let t = 0; t < index.length / 3; t += 1) {
    for (let k = 0; k < 3; k += 1) {
      const [p, q] = [index[t * 3 + k] ?? 0, index[t * 3 + ((k + 1) % 3)] ?? 0];
      const side = p * corners + q;
      if (sides.has(side)) found.add(p).add(q);
      sides.add(side);
    }
    const [x = 0, y = 0, z = 0, toX = 0, toY = 0, toZ = 0] = boxes.subarray(t * 6, t * 6 + 6);
    tree.shapecast({
      intersectsBounds: ({ min, max }) => min.x <= toX && max.x >= x && min.y <= toY && max.y >= y && min.z <= toZ && max.z >= z,
      intersectsRange: (offset, count) => {
        for (let other = Math.max(offset, t + 1); other < offset + count; other += 1) {
          const at = other * 6;
          if ((boxes[at] ?? 0) > toX || (boxes[at + 3] ?? 0) < x || (boxes[at + 1] ?? 0) > toY || (boxes[at + 4] ?? 0) < y || (boxes[at + 2] ?? 0) > toZ || (boxes[at + 5] ?? 0) < z) continue;
          let shared = 0;
          for (let i = 0; i < 9; i += 1) if (index[t * 3 + (i % 3)] === index[other * 3 + Math.floor(i / 3)]) shared += 1;
          if (shared > 1) continue;
          if (through(mesh, t, other) || through(mesh, other, t)) for (let k = 0; k < 3; k += 1) found.add(index[t * 3 + k] ?? 0).add(index[other * 3 + k] ?? 0);
        }
        return false;
      },
    });
  }
  return found;
}
