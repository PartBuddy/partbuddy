import type { MeshBVH } from 'three-mesh-bvh';

/** What a search found: the nearest place on the surface and its triangle. */
export interface Nearest {
  readonly at: Float64Array;
  triangle: number;
}

/**
 * The distance from a place to the nearest triangle of `tree`, Infinity when none is nearer than `most`; `found` is told
 * where that is. The same answer as the tree's own `closestPointToPoint`, to the last bit and between triangles equally
 * near, for the millions of places of a grid: in plain numbers. A `most` known from a place beside it saves most of the
 * search.
 */
export function distanceIn(tree: MeshBVH): (x: number, y: number, z: number, most: number, found?: Nearest) => number {
  const at = tree.geometry.getAttribute('position').array;
  const index = tree.geometry.index?.array ?? [];
  // The tree's nodes laid out flat in the order they are walked: the first child of node n is n + 1.
  const boxes: number[] = [];
  /** The second child, or for a leaf its first triangle as -1 - t. */
  const next: number[] = [];
  const counts: number[] = [];
  const above: number[] = [];
  tree.traverse((depth, isLeaf, box, offset, count) => {
    const node = next.length;
    const parent = depth > 0 ? (above[depth - 1] ?? 0) : node;
    if (parent < node - 1) next[parent] = node;
    above[depth] = node;
    for (let i = 0; i < 6; i += 1) boxes.push(box[i] ?? 0);
    next.push(isLeaf ? -1 - offset : 0);
    counts.push(isLeaf ? count : 0);
  });
  const box = Float32Array.from(boxes);
  const second = Int32Array.from(next);
  const held = Int32Array.from(counts);

  const toBox = (node: number, x: number, y: number, z: number) => {
    const i = node * 6;
    const dx = Math.max((box[i] ?? 0) - x, 0, x - (box[i + 3] ?? 0));
    const dy = Math.max((box[i + 1] ?? 0) - y, 0, y - (box[i + 4] ?? 0));
    const dz = Math.max((box[i + 2] ?? 0) - z, 0, z - (box[i + 5] ?? 0));
    return dx * dx + dy * dy + dz * dz;
  };
  /** The nearest place on the triangle looked at last. */
  const place = new Float64Array(3);
  /** Squared; by the region of the triangle the place lies over (Ericson, Real-Time Collision Detection, 5.1.5), reckoned in the same order as three does. */
  const toTriangle = (t: number, x: number, y: number, z: number) => {
    const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
    const ax = at[a] ?? 0;
    const ay = at[a + 1] ?? 0;
    const az = at[a + 2] ?? 0;
    const bx = at[b] ?? 0;
    const by = at[b + 1] ?? 0;
    const bz = at[b + 2] ?? 0;
    const cx = at[c] ?? 0;
    const cy = at[c + 1] ?? 0;
    const cz = at[c + 2] ?? 0;
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    const d1 = ux * (x - ax) + uy * (y - ay) + uz * (z - az);
    const d2 = vx * (x - ax) + vy * (y - ay) + vz * (z - az);
    const d3 = ux * (x - bx) + uy * (y - by) + uz * (z - bz);
    const d4 = vx * (x - bx) + vy * (y - by) + vz * (z - bz);
    const d5 = ux * (x - cx) + uy * (y - cy) + uz * (z - cz);
    const d6 = vx * (x - cx) + vy * (y - cy) + vz * (z - cz);
    const va = d3 * d6 - d5 * d4;
    const vb = d5 * d2 - d1 * d6;
    const vc = d1 * d4 - d3 * d2;
    let nx = ax;
    let ny = ay;
    let nz = az;
    if (d1 <= 0 && d2 <= 0) {
      // The first corner.
    } else if (d3 >= 0 && d4 <= d3) {
      nx = bx;
      ny = by;
      nz = bz;
    } else if (vc <= 0 && d1 >= 0 && d3 <= 0 && d1 - d3 > 0) {
      const s = d1 / (d1 - d3);
      nx = ax + ux * s;
      ny = ay + uy * s;
      nz = az + uz * s;
    } else if (d6 >= 0 && d5 <= d6) {
      nx = cx;
      ny = cy;
      nz = cz;
    } else if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      const w = d2 / (d2 - d6);
      nx = ax + vx * w;
      ny = ay + vy * w;
      nz = az + vz * w;
    } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      nx = bx + (cx - bx) * w;
      ny = by + (cy - by) * w;
      nz = bz + (cz - bz) * w;
    } else {
      const part = 1 / (va + vb + vc);
      nx = ax + ux * (vb * part) + vx * (vc * part);
      ny = ay + uy * (vb * part) + vy * (vc * part);
      nz = az + uz * (vb * part) + vz * (vc * part);
    }
    place[0] = nx;
    place[1] = ny;
    place[2] = nz;
    return (x - nx) * (x - nx) + (y - ny) * (y - ny) + (z - nz) * (z - nz);
  };
  const waiting = new Int32Array(128);
  const waitingAway = new Float64Array(128);

  return (x, y, z, most, found) => {
    let best = most * most;
    let any = false;
    let depth = 0;
    if (toBox(0, x, y, z) < best) {
      waiting[0] = 0;
      waitingAway[0] = 0;
      depth = 1;
    }
    while (depth > 0) {
      depth -= 1;
      if ((waitingAway[depth] ?? 0) >= best) continue;
      let node = waiting[depth] ?? 0;
      for (;;) {
        const count = held[node] ?? 0;
        const other = second[node] ?? 0;
        if (count > 0) {
          for (let t = -1 - other; t < -1 - other + count; t += 1) {
            const away = toTriangle(t, x, y, z);
            if (away < best) {
              best = away;
              any = true;
              if (found) {
                found.at.set(place);
                found.triangle = t;
              }
            }
          }
          break;
        }
        const left = toBox(node + 1, x, y, z);
        const right = toBox(other, x, y, z);
        const [near, far] = [Math.min(left, right), Math.max(left, right)];
        if (near >= best) break;
        if (far < best) {
          waiting[depth] = left <= right ? other : node + 1;
          waitingAway[depth] = far;
          depth += 1;
        }
        node = left <= right ? node + 1 : other;
      }
    }
    return any ? Math.sqrt(best) : Infinity;
  };
}
