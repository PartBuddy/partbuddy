import type { MeshBVH } from 'three-mesh-bvh';

/**
 * The distance from a place to the nearest triangle of `tree`, Infinity when none is nearer than `most`. The same answer
 * as the tree's own `closestPointToPoint`, for the millions of places of a grid: in plain numbers, without the nearest
 * point. A `most` known from a place beside it saves most of the search.
 */
export function distanceIn(tree: MeshBVH): (x: number, y: number, z: number, most: number) => number {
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
  /** Squared; by the region of the triangle the place lies over (Ericson, Real-Time Collision Detection, 5.1.5). */
  const toTriangle = (t: number, x: number, y: number, z: number) => {
    const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
    const ax = at[a] ?? 0;
    const ay = at[a + 1] ?? 0;
    const az = at[a + 2] ?? 0;
    const ux = (at[b] ?? 0) - ax;
    const uy = (at[b + 1] ?? 0) - ay;
    const uz = (at[b + 2] ?? 0) - az;
    const vx = (at[c] ?? 0) - ax;
    const vy = (at[c + 1] ?? 0) - ay;
    const vz = (at[c + 2] ?? 0) - az;
    const px = x - ax;
    const py = y - ay;
    const pz = z - az;
    const uu = ux * ux + uy * uy + uz * uz;
    const uv = ux * vx + uy * vy + uz * vz;
    const vv = vx * vx + vy * vy + vz * vz;
    const d1 = ux * px + uy * py + uz * pz;
    const d2 = vx * px + vy * py + vz * pz;
    const [d3, d4, d5, d6] = [d1 - uu, d2 - uv, d1 - uv, d2 - vv];
    const va = d3 * d6 - d5 * d4;
    const vb = d5 * d2 - d1 * d6;
    const vc = d1 * d4 - d3 * d2;
    // The nearest point is the first corner + s · u + w · v.
    let s: number;
    let w: number;
    if (d1 <= 0 && d2 <= 0) s = w = 0;
    else if (d3 >= 0 && d4 <= d3) [s, w] = [1, 0];
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) [s, w] = [d1 / (d1 - d3), 0];
    else if (d6 >= 0 && d5 <= d6) [s, w] = [0, 1];
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) [s, w] = [0, d2 / (d2 - d6)];
    else if (va <= 0 && d4 >= d3 && d5 >= d6) {
      w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      s = 1 - w;
    } else {
      const whole = va + vb + vc;
      [s, w] = [vb / whole, vc / whole];
    }
    const dx = px - s * ux - w * vx;
    const dy = py - s * uy - w * vy;
    const dz = pz - s * uz - w * vz;
    const away = dx * dx + dy * dy + dz * dz;
    // A triangle without an area has no region: its corners are as near as it gets.
    return away === away ? away : px * px + py * py + pz * pz;
  };
  const waiting = new Int32Array(128);
  const waitingAway = new Float64Array(128);

  return (x, y, z, most) => {
    let best = most * most;
    let found = false;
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
              found = true;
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
    return found ? Math.sqrt(best) : Infinity;
  };
}
