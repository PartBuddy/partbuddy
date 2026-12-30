import type { Vec2, Vec3 } from './sketch';

/** Triangles of one closed body as they lie in the design, Z up. */
export interface StandingMesh {
  positions: ArrayLike<number>;
  index: ArrayLike<number>;
}

export interface Standing {
  /** Convex outline of what touches the ground, counter-clockwise; one or two points where only a tip or an edge does. */
  base: Vec2[];
  bottom: number;
  bodies: { centre: Vec3; volume: number; surface: number }[];
}

/** What lies this close (mm) to the lowest point touches the ground: under a layer, over the noise of a mesh. */
const TOUCHES = 0.05;

const cross = (o: Vec2, a: Vec2, b: Vec2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Convex hull (Andrew's monotone chain), counter-clockwise, without points on its edges. */
function hullOf(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Vec2[]) => {
    const chain: Vec2[] = [];
    for (const point of list) {
      while (chain.length > 1 && cross(chain[chain.length - 2]!, chain[chain.length - 1]!, point) <= 1e-9) chain.pop();
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  const hull = [...half(sorted), ...half(sorted.reverse())];
  return hull.length > 0 ? hull : sorted.slice(0, 1);
}

/** How bodies stand together as one rigid thing on the ground under their lowest point. */
export function standingOf(meshes: readonly StandingMesh[]): Standing {
  let bottom = Infinity;
  for (const { positions, index } of meshes) for (let i = 0; i < index.length; i += 1) bottom = Math.min(bottom, positions[index[i]! * 3 + 2]!);
  const touching: Vec2[] = [];
  const bodies = meshes.map(({ positions: p, index }) => {
    let [volume, surface] = [0, 0];
    const moment: Vec3 = [0, 0, 0];
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3];
      for (const corner of [a, b, c]) if (p[corner + 2]! <= bottom + TOUCHES) touching.push([p[corner]!, p[corner + 1]!]);
      const [ux, uy, uz, vx, vy, vz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!, p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      surface += Math.hypot(nx, ny, nz) / 2;
      const part = (p[a]! * nx + p[a + 1]! * ny + p[a + 2]! * nz) / 6;
      volume += part;
      for (let k = 0; k < 3; k += 1) moment[k]! += (part * (p[a + k]! + p[b + k]! + p[c + k]!)) / 4;
    }
    return { centre: moment.map((value) => value / volume) as Vec3, volume: Math.abs(volume), surface };
  });
  return { base: hullOf(touching), bottom, bodies };
}

export interface Tipping {
  /** Degrees the ground may lean before it falls, the worst way; 0 or less: it falls over on level ground. */
  angle: number;
  /** Level distance (mm) from under the centre of mass to the edge it tips over; negative: outside. */
  room: number;
  /** The way it falls, level and of length 1. */
  way: Vec2;
}

/** The weakest way a thing with this centre of mass tips over the outline it stands on. */
export function tippingOf({ base, bottom }: Pick<Standing, 'base' | 'bottom'>, centre: Vec3): Tipping {
  const at: Vec2 = [centre[0], centre[1]];
  const height = Math.max(centre[2] - bottom, 1e-6);
  let worst: Omit<Tipping, 'angle'> | null = null;
  if (base.length > 2) {
    for (const [i, from] of base.entries()) {
      const to = base[(i + 1) % base.length]!;
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const room = cross(from, to, at) / length;
      if (!worst || room < worst.room) worst = { room, way: [(to[1] - from[1]) / length, (from[0] - to[0]) / length] };
    }
  }
  // A tip or an edge holds nothing up: it falls the way its centre lies, or across the edge.
  if (!worst) {
    const [from, to] = [base[0] ?? at, base[1] ?? base[0] ?? at];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const side = length > 0 ? cross(from, to, at) / length : Math.hypot(at[0] - from[0], at[1] - from[1]);
    const out: Vec2 = length > 0 ? [-(to[1] - from[1]) / length, (to[0] - from[0]) / length] : side > 0 ? [(at[0] - from[0]) / side, (at[1] - from[1]) / side] : [1, 0];
    worst = { room: -Math.abs(side), way: side < 0 ? [-out[0], -out[1]] : out };
  }
  return { ...worst, angle: (Math.atan2(worst.room, height) * 180) / Math.PI };
}
