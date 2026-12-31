import { Matrix4, Vector3 } from 'three';

import type { ScanMesh } from './scan';
import { calmNormals, insideLoop, type Facets } from './scanEdit';
import { ScanSurfaceTree } from './scanSurface';
import { add, dot, norm, sub, unit, type Vec3 } from './scanVec';

/**
 * Smooths burrs and the bumps of scan markers away, and a scanner's noise. Which way the surface should face is told by
 * patches of it, each with its normals turning evenly from place to place: bumps are the odd ones out in such a patch, and
 * across an edge no patch fits both sides, so the edge stays. Then the corners are moved until the triangles face that way.
 */

export interface SmoothScan {
  mesh: ScanMesh;
  /** The furthest any corner was moved, in mm. */
  most: number;
}

/** Patches are laid this many to their radius. */
const SEEDS = 2;
/** The normals of a patch stray by their noise; these bound (as length of the difference) what still belongs to it. */
const STRAY = { least: 0.08, most: 0.35 } as const;
/** The whole scan is smoothed over patches this many triangles wide, and no corner is moved further than this (mm). */
const WHOLE = { wide: 5, most: 0.1, rounds: 30 } as const;
/** Single triangles that lean this far (15°), half of them, from those round them show the scanner's noise, not the part. */
const NOISY = Math.cos((15 * Math.PI) / 180);
/** How much less a patch says that tells another way than the triangle faces (1 less the cosine). */
const ALIKE = 0.08;
/** Corners are moved until none goes on by this much (mm), or so many times. */
const STILL = 1e-4;
const ROUNDS = 800;
/** Normals round a corner that, summed, are this long (1: all alike) make an even place. */
const EVEN = 0.97;
/** How much of its way back a corner is drawn to where it was: where many edges meet nothing else keeps it from running off. */
const HOLD = { even: 0.0003, edge: 0.005 } as const;

/** One number for a cell of a grid, 65,536 cells wide each way. */
const cellOf = (x: number, y: number, z: number) => ((x + 32_768) * 65_536 + y + 32_768) * 65_536 + z + 32_768;

/** Things by the cell of a grid they lie in; a list to be used before the next search. */
class Cells {
  /** What the last search found, and how many. */
  found = new Int32Array(1024);
  count = 0;
  private readonly start = new Map<number, number>();
  private readonly next: Int32Array;
  constructor(
    private readonly places: ArrayLike<number>,
    private readonly size: number,
  ) {
    this.next = new Int32Array(places.length / 3);
    for (let i = 0; i < this.next.length; i += 1) {
      const key = cellOf(this.cell(i * 3), this.cell(i * 3 + 1), this.cell(i * 3 + 2));
      this.next[i] = this.start.get(key) ?? -1;
      this.start.set(key, i);
    }
  }

  private cell(at: number): number {
    return Math.floor((this.places[at] ?? 0) / this.size);
  }

  /** Finds all within one cell's size of a place. */
  near(x: number, y: number, z: number): void {
    const { places, size, next } = this;
    this.count = 0;
    const [a, b, c] = [Math.floor(x / size), Math.floor(y / size), Math.floor(z / size)];
    for (let i = -1; i < 2; i += 1)
      for (let j = -1; j < 2; j += 1)
        for (let k = -1; k < 2; k += 1)
          for (let v = this.start.get(cellOf(a + i, b + j, c + k)) ?? -1; v >= 0; v = next[v] ?? -1) {
            if (((places[v * 3] ?? 0) - x) ** 2 + ((places[v * 3 + 1] ?? 0) - y) ** 2 + ((places[v * 3 + 2] ?? 0) - z) ** 2 > size * size) continue;
            if (this.count === this.found.length) {
              const longer = new Int32Array(this.count * 2);
              longer.set(this.found);
              this.found = longer;
            }
            this.found[this.count] = v;
            this.count += 1;
          }
  }
}

/**
 * Fits parts of the surface: a normal that is `turn` (twelve numbers, four for each axis) times (1, place from the middle in
 * radii). Answers how much of the area follows it, 0 where nothing fits.
 */
class PatchFit {
  readonly turn = new Float64Array(12);
  private readonly matrix = new Float64Array(28);
  private away = new Float64Array(1024);
  private rows = new Float64Array(3072);

  constructor(
    private readonly centre: Float32Array,
    private readonly normal: Float32Array,
    private readonly area: Float32Array,
    private readonly radius: number,
  ) {}

  /** To the first `count` triangles of `near`, starting from those that face as the middle one, `t`, does. */
  fit(near: Int32Array, count: number, t: number): number {
    const { centre, normal, area, radius, turn, matrix } = this;
    if (this.away.length < count) [this.away, this.rows] = [new Float64Array(count * 2), new Float64Array(count * 6)];
    const { away, rows } = this;
    for (let i = 0; i < count; i += 1) for (let k = 0; k < 3; k += 1) rows[i * 3 + k] = ((centre[(near[i] ?? 0) * 3 + k] ?? 0) - (centre[t * 3 + k] ?? 0)) / radius;
    turn.fill(0);
    for (let k = 0; k < 3; k += 1) turn[k * 4] = normal[t * 3 + k] ?? 0;
    let stray = 0.7;
    let share = 0;
    for (let round = 0; round < 5; round += 1) {
      for (let i = 0; i < count; i += 1) {
        const [x, y, z] = [rows[i * 3] ?? 0, rows[i * 3 + 1] ?? 0, rows[i * 3 + 2] ?? 0];
        let sum = 0;
        for (let k = 0; k < 3; k += 1) sum += ((normal[(near[i] ?? 0) * 3 + k] ?? 0) - (turn[k * 4] ?? 0) - (turn[k * 4 + 1] ?? 0) * x - (turn[k * 4 + 2] ?? 0) * y - (turn[k * 4 + 3] ?? 0) * z) ** 2;
        away[i] = Math.sqrt(sum);
      }
      if (round > 0) stray = Math.max(STRAY.least, Math.min(STRAY.most, 2 * (away.slice(0, count).sort()[count >> 1] ?? 0)));
      // Rows of four unknowns and three right sides.
      matrix.fill(0);
      let [inner, all] = [0, 0];
      for (let i = 0; i < count; i += 1) {
        const n = near[i] ?? 0;
        const own = area[n] ?? 0;
        all += own;
        const odd = (away[i] ?? 0) / (2 * stray);
        if (odd >= 1) continue;
        const weight = own * (1 - odd * odd) ** 2;
        inner += weight;
        for (let a = 0; a < 4; a += 1) {
          const w = weight * (a === 0 ? 1 : (rows[i * 3 + a - 1] ?? 0));
          matrix[a * 7] = (matrix[a * 7] ?? 0) + w;
          for (let b = 0; b < 3; b += 1) {
            matrix[a * 7 + b + 1] = (matrix[a * 7 + b + 1] ?? 0) + w * (rows[i * 3 + b] ?? 0);
            matrix[a * 7 + b + 4] = (matrix[a * 7 + b + 4] ?? 0) + w * (normal[n * 3 + b] ?? 0);
          }
        }
      }
      if (!(inner > 0)) return 0;
      // A little against turning, so a patch with next to nothing on one side stays calm there.
      for (let a = 1; a < 4; a += 1) matrix[a * 8] = (matrix[a * 8] ?? 0) + inner * 0.01;
      this.solve();
      share = inner / all;
    }
    return share;
  }

  /** By elimination; what stands on the diagonal is never small. */
  private solve(): void {
    const { matrix, turn } = this;
    for (let a = 0; a < 4; a += 1)
      for (let b = 0; b < 4; b += 1) {
        if (a === b) continue;
        const factor = (matrix[b * 7 + a] ?? 0) / (matrix[a * 8] ?? 1);
        for (let k = a; k < 7; k += 1) matrix[b * 7 + k] = (matrix[b * 7 + k] ?? 0) - factor * (matrix[a * 7 + k] ?? 0);
      }
    for (let a = 0; a < 4; a += 1) for (let k = 0; k < 3; k += 1) turn[k * 4 + a] = (matrix[a * 7 + 4 + k] ?? 0) / (matrix[a * 8] ?? 1);
  }
}

/** The way each triangle faces with those round it: a single one of a noisy scan faces anywhere. */
function calmFacing(mesh: ScanMesh): Float32Array {
  const calm = calmNormals(mesh);
  const facing = new Float32Array(mesh.index.length);
  const corners = Float32Array.from({ length: mesh.positions.length });
  for (const v of new Set(mesh.index)) corners.set(calm(v), v * 3);
  for (let t = 0; t < facing.length; t += 3) {
    const [a, b, c] = [(mesh.index[t] ?? 0) * 3, (mesh.index[t + 1] ?? 0) * 3, (mesh.index[t + 2] ?? 0) * 3];
    facing.set(unit([0, 1, 2].map((k) => (corners[a + k] ?? 0) + (corners[b + k] ?? 0) + (corners[c + k] ?? 0)) as Vec3), t);
  }
  return facing;
}

/** Whether the single triangles face anywhere: most patches would then find nothing to follow, and the noise would stay. */
function noisy({ normal }: Facets, facing: Float32Array): boolean {
  const along = Float32Array.from({ length: normal.length / 3 }, (_, t) => (normal[t * 3] ?? 0) * (facing[t * 3] ?? 0) + (normal[t * 3 + 1] ?? 0) * (facing[t * 3 + 1] ?? 0) + (normal[t * 3 + 2] ?? 0) * (facing[t * 3 + 2] ?? 0)).sort();
  return (along[along.length >> 1] ?? 1) < NOISY;
}

/** The way each of the triangles should face, three numbers each, by the patches of `radius` round it. `fine`: told by single triangles, which keeps small shapes but takes a low bump for noise; not where they are all noise. */
function smoothNormals(mesh: ScanMesh, facets: Facets, triangles: Uint32Array, radius: number, fine: boolean): Float32Array {
  const { centre } = facets;
  const facing = calmFacing(mesh);
  const cells = new Cells(centre, radius);
  // One patch in each small cell for each way its triangles face.
  const seeds = new Map<number, number>();
  const size = radius / SEEDS;
  const cell = (t: number) => cellOf(Math.floor((centre[t * 3] ?? 0) / size), Math.floor((centre[t * 3 + 1] ?? 0) / size), Math.floor((centre[t * 3 + 2] ?? 0) / size));
  const seed = (t: number) => {
    const n = [facing[t * 3] ?? 0, facing[t * 3 + 1] ?? 0, facing[t * 3 + 2] ?? 0];
    const far = n.map(Math.abs);
    const most = far.indexOf(Math.max(...far));
    const key = cell(t) * 6 + most * 2 + ((n[most] ?? 0) < 0 ? 1 : 0);
    if (!seeds.has(key)) seeds.set(key, t);
  };
  // All that reach one of the triangles; where most of the scan is asked for, that is all of it.
  if (triangles.length > centre.length / 6) for (let t = 0; t < centre.length / 3; t += 1) seed(t);
  else {
    const seen = new Set<number>();
    const visited = new Set<number>();
    for (const t of triangles) {
      const key = cell(t);
      if (visited.has(key)) continue;
      visited.add(key);
      cells.near(centre[t * 3] ?? 0, centre[t * 3 + 1] ?? 0, centre[t * 3 + 2] ?? 0);
      for (let i = 0; i < cells.count; i += 1) seen.add(cells.found[i] ?? 0);
    }
    for (const t of seen) seed(t);
  }
  const fit = new PatchFit(centre, fine && !noisy(facets, facing) ? facets.normal : facing, facets.area, radius);
  const middles = new Float32Array(seeds.size * 3);
  const turns = new Float64Array(seeds.size * 12);
  const shares = new Float64Array(seeds.size);
  let made = 0;
  for (const t of seeds.values()) {
    cells.near(centre[t * 3] ?? 0, centre[t * 3 + 1] ?? 0, centre[t * 3 + 2] ?? 0);
    const share = cells.count < 6 ? 0 : fit.fit(cells.found, cells.count, t);
    if (share === 0) continue;
    middles.set(centre.subarray(t * 3, t * 3 + 3), made * 3);
    turns.set(fit.turn, made * 12);
    shares[made] = share ** 6;
    made += 1;
  }
  const around = new Cells(middles.subarray(0, made * 3), radius);
  const told = new Float32Array(triangles.length * 3);
  triangles.forEach((t, at) => {
    const [px, py, pz] = [centre[t * 3] ?? 0, centre[t * 3 + 1] ?? 0, centre[t * 3 + 2] ?? 0];
    const [nx, ny, nz] = [facing[t * 3] ?? 0, facing[t * 3 + 1] ?? 0, facing[t * 3 + 2] ?? 0];
    let [sx, sy, sz] = [0, 0, 0];
    around.near(px, py, pz);
    for (let j = 0; j < around.count; j += 1) {
      const i = around.found[j] ?? 0;
      const [x, y, z] = [(px - (middles[i * 3] ?? 0)) / radius, (py - (middles[i * 3 + 1] ?? 0)) / radius, (pz - (middles[i * 3 + 2] ?? 0)) / radius];
      const turn = (k: number) => (turns[i * 12 + k] ?? 0) + (turns[i * 12 + k + 1] ?? 0) * x + (turns[i * 12 + k + 2] ?? 0) * y + (turns[i * 12 + k + 3] ?? 0) * z;
      const [a, b, c] = [turn(0), turn(4), turn(8)];
      const long = Math.sqrt(a * a + b * b + c * c) || 1;
      // The patches of the other side of an edge tell another way; only a burr, which faces neither, hears both.
      const weight = ((shares[i] ?? 0) * Math.exp(-2 * (x * x + y * y + z * z)) * (Math.exp(((nx * a + ny * b + nz * c) / long - 1) / ALIKE) + 1e-6)) / long;
      sx += a * weight;
      sy += b * weight;
      sz += c * weight;
    }
    told.set(sx === 0 && sy === 0 && sz === 0 ? [nx, ny, nz] : unit([sx, sy, sz]), at * 3);
  });
  return told;
}

/** Moves the corners inside of `triangles` until those face as asked; `limit`: no further than that (mm). */
function turnedTo(mesh: ScanMesh, list: Uint32Array, wanted: Float32Array, rounds: number, limit: number): SmoothScan {
  const { index } = mesh;
  const count = mesh.positions.length / 3;
  // Corners also used by a triangle outside, and those at the scan's rim, hold the rest in place.
  const inside = new Int32Array(count);
  const uses = new Int32Array(count);
  for (const v of index) uses[v] = (uses[v] ?? 0) + 1;
  const sides = new Map<number, number>();
  for (const t of list)
    for (const k of [0, 1, 2]) {
      const [a, b] = [index[t * 3 + k] ?? 0, index[t * 3 + ((k + 1) % 3)] ?? 0];
      inside[a] = (inside[a] ?? 0) + 1;
      if (!sides.delete(b * count + a)) sides.set(a * count + b, a);
    }
  const free = Uint8Array.from(inside, (value, v) => (value > 0 && value === uses[v] ? 1 : 0));
  for (const key of sides.keys()) free[Math.floor(key / count)] = free[key % count] = 0;
  const corners: number[] = [];
  free.forEach((value, v) => {
    if (value) corners.push(v);
  });
  // On an even place a corner moves only the way it faces: along the surface it would drift.
  const facing = new Float64Array(mesh.positions.length);
  list.forEach((t, i) => {
    for (const k of [0, 1, 2]) for (const axis of [0, 1, 2]) facing[(index[t * 3 + k] ?? 0) * 3 + axis] = (facing[(index[t * 3 + k] ?? 0) * 3 + axis] ?? 0) + (wanted[i * 3 + axis] ?? 0);
  });
  const now = Float64Array.from(mesh.positions);
  const push = new Float64Array(now.length);
  const speed = new Float64Array(now.length);
  for (let round = 0; round < rounds; round += 1) {
    for (const v of corners) push[v * 3] = push[v * 3 + 1] = push[v * 3 + 2] = 0;
    list.forEach((t, i) => {
      const [a, b, c] = [(index[t * 3] ?? 0) * 3, (index[t * 3 + 1] ?? 0) * 3, (index[t * 3 + 2] ?? 0) * 3];
      const [x, y, z] = [wanted[i * 3] ?? 0, wanted[i * 3 + 1] ?? 0, wanted[i * 3 + 2] ?? 0];
      const height = (v: number) => x * (now[v] ?? 0) + y * (now[v + 1] ?? 0) + z * (now[v + 2] ?? 0);
      const middle = (height(a) + height(b) + height(c)) / 3;
      for (const v of [a, b, c]) {
        const off = middle - height(v);
        push[v] = (push[v] ?? 0) + off * x;
        push[v + 1] = (push[v + 1] ?? 0) + off * y;
        push[v + 2] = (push[v + 2] ?? 0) + off * z;
      }
    });
    let most = 0;
    // Carrying on the last way: a bump many triangles wide settles in hundreds of rounds, not in tens of thousands.
    const swing = round / (round + 3);
    for (const v of corners) {
      const [x, y, z] = [facing[v * 3] ?? 0, facing[v * 3 + 1] ?? 0, facing[v * 3 + 2] ?? 0];
      const long = Math.sqrt(x * x + y * y + z * z);
      const even = long > EVEN * (inside[v] ?? 1);
      if (even) {
        const up = ((push[v * 3] ?? 0) * x + (push[v * 3 + 1] ?? 0) * y + (push[v * 3 + 2] ?? 0) * z) / (long * long);
        push[v * 3] = x * up;
        push[v * 3 + 1] = y * up;
        push[v * 3 + 2] = z * up;
      }
      const hold = even ? HOLD.even : HOLD.edge;
      for (let k = 0; k < 3; k += 1) {
        const at = v * 3 + k;
        const step = (push[at] ?? 0) / (inside[v] ?? 1) + hold * ((mesh.positions[at] ?? 0) - (now[at] ?? 0)) + swing * (speed[at] ?? 0);
        speed[at] = step;
        now[at] = (now[at] ?? 0) + step;
        most = Math.max(most, Math.abs(step));
      }
    }
    if (most < STILL) break;
  }
  let furthest = 0;
  const positions = mesh.positions.slice();
  for (const v of corners) {
    const from: Vec3 = [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];
    const way = sub([now[v * 3] ?? 0, now[v * 3 + 1] ?? 0, now[v * 3 + 2] ?? 0], from);
    const far = norm(way);
    positions.set(add(from, way, far > limit ? limit / far : 1), v * 3);
    furthest = Math.max(furthest, Math.min(limit, far));
  }
  return { mesh: { ...mesh, positions }, most: furthest };
}

/** Smooths a marked place of about `radius` mm: what stands out of the surface round it goes, no corner by more than a quarter of that. Null for a place too small. */
export function smoothPlace(mesh: ScanMesh, facets: Facets, triangles: Uint32Array, radius: number): SmoothScan | null {
  if (triangles.length < 6) return null;
  return turnedTo(mesh, triangles, smoothNormals(mesh, facets, triangles, radius, false), ROUNDS, radius / 4);
}

/** Takes the noise off the whole scan, no place moved by more than a tenth of a millimetre. */
export function smoothAll(mesh: ScanMesh, facets: Facets): SmoothScan {
  const { area } = facets;
  const wide = Math.sqrt((2 * area.reduce((sum, value) => sum + value, 0)) / area.length);
  const all = Uint32Array.from(area.keys());
  return turnedTo(mesh, all, smoothNormals(mesh, facets, all, (WHOLE.wide * wide) / 2, true), WHOLE.rounds, WHOLE.most);
}

/** The triangles of the surface within `radius` mm of a clicked place, joined to it. */
export function trianglesRound({ positions, index }: ScanMesh, { centre }: Facets, p: Vec3, radius: number): Uint32Array {
  const near: number[] = [];
  let [start, least] = [-1, Infinity];
  for (let t = 0; t < index.length / 3; t += 1) {
    const far = Math.hypot((centre[t * 3] ?? 0) - p[0], (centre[t * 3 + 1] ?? 0) - p[1], (centre[t * 3 + 2] ?? 0) - p[2]);
    if (far > radius) continue;
    near.push(t);
    if (far < least) [start, least] = [t, far];
  }
  if (start < 0 || positions.length === 0) return new Uint32Array(0);
  const at = new Map<number, number[]>();
  for (const t of near)
    for (const k of [0, 1, 2]) {
      const v = index[t * 3 + k] ?? 0;
      const list = at.get(v);
      if (list) list.push(t);
      else at.set(v, [t]);
    }
  const joined = new Set([start]);
  for (const t of joined) for (const k of [0, 1, 2]) for (const other of at.get(index[t * 3 + k] ?? 0) ?? []) joined.add(other);
  return Uint32Array.from(joined);
}

/** The triangles seen inside a loop drawn over the view, not those hidden behind them. `view`: world to -1…1. */
export function seenInside(mesh: ScanMesh, facets: Facets, view: number[], loop: [number, number][]): Uint32Array {
  const world = new Matrix4().fromArray(view);
  const back = world.clone().invert();
  const tree = new ScanSurfaceTree(mesh, true);
  const point = new Vector3();
  return insideLoop(facets, view, loop).filter((t) => {
    const p: Vec3 = [facets.centre[t * 3] ?? 0, facets.centre[t * 3 + 1] ?? 0, facets.centre[t * 3 + 2] ?? 0];
    point.set(...p).applyMatrix4(world);
    const eye = point.setZ(-1).applyMatrix4(back).toArray();
    const way = sub(eye, p);
    const far = norm(way);
    const out = unit(way);
    // The noise of the surface round it hides nothing.
    const first = tree.ahead(add(p, out, 0.3), out);
    return dot([facets.normal[t * 3] ?? 0, facets.normal[t * 3 + 1] ?? 0, facets.normal[t * 3 + 2] ?? 0], out) > -0.5 && (!first || first.distance > far);
  });
}
