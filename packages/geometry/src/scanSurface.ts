import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Plane, Ray, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

import type { ScanMesh } from './scan';
import { distanceIn, type Nearest } from './scanNear';
import { add, cross, dot, norm, sub, unit, type Vec3 } from './scanVec';

/** A scan to ask for its nearest place, and for the side of it a point lies on although it has holes. */

type Shape = Pick<ScanMesh, 'positions' | 'index'>;
export interface Place {
  p: Vec3;
  /** Away from the material. */
  n: Vec3;
}

/** The same numbers every time: a result must not change from one click to the next. */
export function random(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** The nearest surface looks at a point outside it, or away from one inside; less than this (cosine) and it does not tell the side. */
const SURE = 0.5;

/** Triangles seen from far away as one: `flow` is their summed area as a vector. */
interface Cluster {
  centre: Vec3;
  flow: Vec3;
  radius: number;
  /** Made when a point first comes near: most of a scan is only ever seen from far away. */
  parts: () => Cluster[];
  triangles: number[];
}

export class ScanSurfaceTree {
  readonly size: number;
  readonly centre: Vec3;
  readonly index: Uint32Array;
  private readonly tree: MeshBVH;
  private readonly normals: Float32Array;
  /** Summed over the corners' triangles by their angle: tells the side at an edge or a corner. */
  private readonly cornerNormals: Float32Array;
  /** Corners with a triangle turned against the others round them: the noise of a scan folds it over there. */
  private readonly folded: Uint8Array;
  private readonly areas: Float64Array;
  private readonly rim: Uint8Array;
  private readonly rimCorners: Uint8Array;
  private readonly distance: ReturnType<typeof distanceIn>;
  private readonly hit: Nearest = { at: new Float64Array(3), triangle: 0 };
  private clusters: Cluster | null = null;

  /** `patch`: only a piece of a surface, whose sides run on past its rim; else its rims are holes. */
  constructor(
    private readonly mesh: Shape,
    private readonly patch = false,
  ) {
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(mesh.positions, 3)).setIndex(new BufferAttribute(mesh.index.slice(), 1));
    this.tree = new MeshBVH(geometry);
    this.distance = distanceIn(this.tree);
    this.index = geometry.index?.array as Uint32Array;
    const box = this.tree.getBoundingBox(new Box3());
    this.size = box.getSize(new Vector3()).length();
    this.centre = box.getCenter(new Vector3()).toArray();
    const count = this.index.length / 3;
    this.normals = new Float32Array(count * 3);
    this.cornerNormals = new Float32Array(mesh.positions.length);
    this.areas = new Float64Array(count);
    let sum = 0;
    for (let t = 0; t < count; t += 1) {
      const corners = this.corners(t);
      const doubled = cross(sub(corners[1], corners[0]), sub(corners[2], corners[0]));
      const n = unit(doubled);
      this.normals.set(n, t * 3);
      this.areas[t] = sum += norm(doubled) / 2;
      for (const k of [0, 1, 2] as const) {
        const here = corners[k];
        const angle = Math.acos(Math.max(-1, Math.min(1, dot(unit(sub(corners[((k + 1) % 3) as 0 | 1 | 2], here)), unit(sub(corners[((k + 2) % 3) as 0 | 1 | 2], here))))));
        const at = this.corner(t, k) * 3;
        for (const axis of [0, 1, 2] as const) this.cornerNormals[at + axis] = (this.cornerNormals[at + axis] ?? 0) + n[axis] * angle;
      }
    }
    this.folded = new Uint8Array(mesh.positions.length / 3);
    this.index.forEach((v, i) => {
      if (dot(this.normal(Math.floor(i / 3)), [this.cornerNormals[v * 3] ?? 0, this.cornerNormals[v * 3 + 1] ?? 0, this.cornerNormals[v * 3 + 2] ?? 0]) < 0) this.folded[v] = 1;
    });
    this.rim = new Uint8Array(this.index.length);
    this.rimCorners = new Uint8Array(mesh.positions.length / 3);
    if (!patch) this.markRims();
  }

  get positions(): Float32Array {
    return this.mesh.positions;
  }

  corner(t: number, k: number): number {
    return this.index[t * 3 + k] ?? 0;
  }

  at(v: number): Vec3 {
    const { positions } = this.mesh;
    return [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];
  }

  corners(t: number): [Vec3, Vec3, Vec3] {
    return [this.at(this.corner(t, 0)), this.at(this.corner(t, 1)), this.at(this.corner(t, 2))];
  }

  middle(t: number): Vec3 {
    const [a, b, c] = this.corners(t);
    return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
  }

  normal(t: number): Vec3 {
    return [this.normals[t * 3] ?? 0, this.normals[t * 3 + 1] ?? 0, this.normals[t * 3 + 2] ?? 0];
  }

  /** The way the surface faces round a corner, its triangles averaged: a single one of a noisy scan points anywhere. */
  cornerNormal(v: number): Vec3 {
    return unit([this.cornerNormals[v * 3] ?? 0, this.cornerNormals[v * 3 + 1] ?? 0, this.cornerNormals[v * 3 + 2] ?? 0]);
  }

  near(p: Vec3, most = Infinity): { at: Vec3; distance: number; triangle: number } | null {
    const distance = this.distance(p[0], p[1], p[2], most, this.hit);
    const { at, triangle } = this.hit;
    return distance === Infinity ? null : { at: [at[0] ?? 0, at[1] ?? 0, at[2] ?? 0], distance, triangle };
  }

  /** The first triangle on the way from `p` along `way`. */
  ahead(p: Vec3, way: Vec3): { distance: number; triangle: number } | null {
    const hit = this.tree.raycastFirst(new Ray(new Vector3(...p), new Vector3(...way)), DoubleSide) as { distance: number; faceIndex: number } | null;
    return hit && { distance: hit.distance, triangle: hit.faceIndex };
  }

  /** The triangles a plane may meet. */
  crossing(o: Vec3, d: Vec3): number[] {
    const plane = new Plane(new Vector3(...d), -dot(o, d));
    const found: number[] = [];
    this.tree.shapecast({
      intersectsBounds: (box) => plane.intersectsBox(box),
      intersectsRange: (offset, count) => {
        for (let t = offset; t < offset + count; t += 1) found.push(t);
        return false;
      },
    });
    return found;
  }

  /** The distance to the surface, below zero inside. */
  signed(p: Vec3): number {
    const near = this.near(p);
    if (!near) return Infinity;
    if (near.distance < 1e-7) return 0;
    const [a, b, c] = this.corners(near.triangle);
    const n = this.normal(near.triangle);
    const whole = dot(cross(sub(b, a), sub(c, a)), n) || 1;
    const first = dot(cross(sub(c, b), sub(near.at, b)), n) / whole;
    const second = dot(cross(sub(a, c), sub(near.at, c)), n) / whole;
    const weights = [first, second, 1 - first - second] as const;
    const edge = 0.02;
    if (!this.patch) {
      // Past the rim of a hole the nearest normal does not say the side: how far round the surface closes does.
      const atRim = [0, 1, 2].some((k) => ((weights[(k + 2) % 3] ?? 1) < edge && this.rim[near.triangle * 3 + k]) || ((weights[k] ?? 0) > 1 - edge && this.rimCorners[this.corner(near.triangle, k)]));
      if (atRim) return this.winding(p) > 0.5 ? -near.distance : near.distance;
    }
    let out = n;
    if (Math.min(...weights) < edge) {
      out = [0, 0, 0];
      weights.forEach((weight, k) => {
        const v = this.corner(near.triangle, k) * 3;
        out = add(out, unit([this.cornerNormals[v] ?? 0, this.cornerNormals[v + 1] ?? 0, this.cornerNormals[v + 2] ?? 0]), Math.max(0, weight));
      });
    }
    const side = dot(sub(p, near.at), out);
    // In the folds of a noisy scan the nearest edge or corner looks past the point and says the wrong side.
    if (!this.patch && ([0, 1, 2].some((k) => this.folded[this.corner(near.triangle, k)]) || Math.abs(side) < near.distance * norm(out) * SURE)) return this.winding(p) > 0.5 ? -near.distance : near.distance;
    return side < 0 ? -near.distance : near.distance;
  }

  /** Places spread over the surface by area. */
  sample(count: number, seed: number): (Place & { triangle: number })[] {
    const next = random(seed);
    const total = this.areas.at(-1) ?? 0;
    return Array.from({ length: count }, () => {
      const wanted = next() * total;
      let t = 0;
      for (let high = this.areas.length - 1; t < high; ) {
        const middle = (t + high) >> 1;
        if ((this.areas[middle] ?? 0) < wanted) t = middle + 1;
        else high = middle;
      }
      let [u, v] = [next(), next()];
      if (u + v > 1) [u, v] = [1 - u, 1 - v];
      const [a, b, c] = this.corners(t);
      return { p: add(add(add([0, 0, 0], a, 1 - u - v), b, u), c, v), n: this.normal(t), triangle: t };
    });
  }

  private markRims(): void {
    const count = this.mesh.positions.length / 3;
    const open = new Map<number, number>();
    this.index.forEach((a, i) => {
      const b = this.index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
      const key = Math.min(a, b) * count + Math.max(a, b);
      open.set(key, open.has(key) ? -1 : i);
    });
    for (const i of open.values()) {
      if (i < 0) continue;
      this.rim[i] = 1;
      this.rimCorners[this.index[i] ?? 0] = 1;
      this.rimCorners[this.index[i % 3 === 2 ? i - 2 : i + 1] ?? 0] = 1;
    }
  }

  /** How often the surface goes round `p`: 1 inside, 0 outside, between them near a hole. */
  private winding(p: Vec3): number {
    this.clusters ??= this.cluster(Array.from({ length: this.index.length / 3 }, (_, t) => t));
    let sum = 0;
    const open = [this.clusters];
    for (let cluster = open.pop(); cluster; cluster = open.pop()) {
      const away = sub(cluster.centre, p);
      const distance = norm(away);
      if (distance > cluster.radius * 1.6) sum += dot(cluster.flow, away) / distance ** 3;
      else if (cluster.triangles.length === 0) open.push(...cluster.parts());
      else
        for (const t of cluster.triangles) {
          const [a, b, c] = this.corners(t).map((corner) => sub(corner, p)) as [Vec3, Vec3, Vec3];
          const [x, y, z] = [norm(a), norm(b), norm(c)];
          sum += 2 * Math.atan2(dot(a, cross(b, c)), x * y * z + dot(a, b) * z + dot(b, c) * x + dot(c, a) * y);
        }
    }
    return sum / (4 * Math.PI);
  }

  private cluster(triangles: number[]): Cluster {
    let flow: Vec3 = [0, 0, 0];
    let centre: Vec3 = [0, 0, 0];
    let total = 0;
    const low: Vec3 = [Infinity, Infinity, Infinity];
    const high: Vec3 = [-Infinity, -Infinity, -Infinity];
    const middles = triangles.map((t) => {
      const [a, b, c] = this.corners(t);
      const half = cross(sub(b, a), sub(c, a));
      const middle = this.middle(t);
      flow = add(flow, half, 0.5);
      centre = add(centre, middle, norm(half));
      total += norm(half);
      for (const corner of [a, b, c])
        for (const axis of [0, 1, 2] as const) {
          low[axis] = Math.min(low[axis], corner[axis]);
          high[axis] = Math.max(high[axis], corner[axis]);
        }
      return middle;
    });
    centre = [centre[0] / (total || 1), centre[1] / (total || 1), centre[2] / (total || 1)];
    const radius = Math.hypot(...([0, 1, 2] as const).map((axis) => Math.max(high[axis] - centre[axis], centre[axis] - low[axis])));
    if (triangles.length <= 12) return { centre, flow, radius, parts: () => [], triangles };
    const longest = ([0, 1, 2] as const).reduce((best, axis) => (high[axis] - low[axis] > high[best] - low[best] ? axis : best));
    let parts: Cluster[] | null = null;
    const split = () => {
      const order = triangles.map((t, i) => ({ t, at: middles[i]?.[longest] ?? 0 })).sort((a, b) => a.at - b.at).map(({ t }) => t);
      const half = order.length >> 1;
      return [this.cluster(order.slice(0, half)), this.cluster(order.slice(half))];
    };
    return { centre, flow, radius, parts: () => (parts ??= split()), triangles: [] };
  }
}
