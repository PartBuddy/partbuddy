import { MeshoptSimplifier } from 'meshoptimizer';
import { Box3, BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Quaternion, Ray, Vector3 } from 'three';
import { triTable } from 'three/examples/jsm/objects/MarchingCubes.js';
import { MeshBVH } from 'three-mesh-bvh';

import { crossingCorners } from './meshCrossings';
import { movedScan } from './scanEdit';
import type { ScanMesh } from './scan';
import { distanceIn } from './scanNear';

/**
 * The fit hull of a scan: a closed solid a little larger than the scanned thing, to cut a pocket with. A scan is open and
 * noisy, and SolidCraft neither closes nor offsets one (measured 2026-12-30), so the hull is built from distances: on a
 * grid of points, everything nearer to the scan than the clearance is inside, holes a ball of `bridge` cannot pass are
 * closed, and what would keep the thing from sliding out through the opening is filled.
 */

type Vec3 = [number, number, number];
export interface HullOptions {
  /** Room between the scanned thing and the pocket's wall, in mm. */
  clearance: number;
  /** Where the thing goes in and out: the direction it is pulled out to; null for a hull closed all round. */
  opening: Vec3 | null;
  /** Holes up to twice this wide are closed. */
  bridge: number;
}

export interface ScanHull {
  mesh: ScanMesh;
  /** The grid's step in mm; coarser than the clearance, the fit is unsure. */
  step: number;
  /** Triangles that follow no scanned surface: holes closed over and undercuts filled. */
  filled: Uint32Array;
}

/** The most grid points: each takes some 18 bytes, and the time grows with them. */
const POINTS = 24_000_000;
/** SolidCraft cuts with a body of up to some 11,000 facets in seconds; with 46,000 it was not done after 100 s. */
export const HULL_TRIANGLES = 9_000;
/** How far the cutter reaches out of the opening, so a holder higher than the scan stays open. */
const BEYOND = 20;
const FAR = 1e3;
/** Taken off first (mm): next to no folds, and a sixteenth of the triangles left for the places where coarser steps fold. */
const FIRST = 0.03;
/** How far the simplifier may go off in all (mm), tried one after the other. */
const SLACKS = [FIRST, 0.06, 0.12, 0.2, 0.35];

/** How coarse the grid has to be for a box of this size. */
export function hullStep(size: Vec3, { clearance, bridge }: Pick<HullOptions, 'clearance' | 'bridge'>): number {
  const wanted = Math.max(0.15, Math.min(0.5, clearance));
  const pad = 2 * (Math.max(bridge, clearance) + 3 * wanted);
  const volume = size.reduce((product, side) => product * (side + pad), 1);
  return Math.max(wanted, Math.cbrt(volume / POINTS));
}

export async function scanHull(scan: ScanMesh, options: HullOptions): Promise<ScanHull> {
  await MeshoptSimplifier.ready;
  const { clearance, opening, bridge } = options;
  const turn = new Matrix4();
  if (opening) turn.makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(...opening).normalize(), new Vector3(0, 0, 1)));
  const turned = movedScan(scan, turn);
  const { grid, tree } = distances(turned, clearance, bridge);
  fillRings(grid);
  if (opening) for (let i = grid.layer; i < grid.inside.length; i += 1) grid.inside[i] = Math.min(grid.inside[i] ?? FAR, grid.inside[i - grid.layer] ?? FAR);
  fillHollows(grid);
  // Fewer triangles cost accuracy: the bound grows until SolidCraft can cut with the result, and the hull with it, so what
  // the simplifier may take off is given first and the clearance is kept.
  let mesh: ScanMesh | null = null;
  for (const slack of SLACKS) {
    const fine = surfaceOf(grid, slack / 2);
    // Drawn out before it is simplified: long triangles stretched afterwards would run through one another.
    if (opening) fine.positions = pulled(fine.positions, grid);
    // Mending the folds takes most of the time and only adds triangles: a bound that is too tight without it is left at once.
    const rough = fewerOf(fine.positions, fine.index, FIRST);
    const tried = slack > FIRST ? fewerOf(fine.positions, rough, slack - FIRST) : rough;
    if (slack !== SLACKS.at(-1) && tried.length / 3 > HULL_TRIANGLES) continue;
    const some = simplified(fine.positions, fine.index, rough, FIRST, 4 * grid.step) ?? fine.index;
    // The last bound is taken whatever it leaves: a few more triangles than wanted, not hundreds of thousands.
    const fewer = slack > FIRST && some.length / 3 > HULL_TRIANGLES ? simplified(fine.positions, some, some === rough ? tried : null, slack - FIRST, 4 * grid.step, slack === SLACKS.at(-1) ? Infinity : HULL_TRIANGLES) : some;
    mesh = { ...fine, index: fewer ?? some };
    if (mesh.index.length / 3 <= HULL_TRIANGLES) break;
  }
  if (!mesh || mesh.index.length === 0) throw new Error('the scan gives no hull');
  mesh = widened(mesh, turned, clearance / 2);
  const filled = unscanned(mesh, tree, clearance + 2 * grid.step, opening !== null);
  return { mesh: compact(movedScan(mesh, turn.invert())), step: grid.step, filled };
}

/** The triangles `index` made fewer, each at most `slack` mm off; the corners marked in `kept` stay. */
function fewerOf(positions: Float32Array, index: Uint32Array, slack: number, kept = new Uint8Array(positions.length / 3)): Uint32Array {
  return MeshoptSimplifier.simplifyWithAttributes(index, positions, 3, new Float32Array(kept.length), 1, [0], kept, 0, slack, ['ErrorAbsolute'])[0];
}

/**
 * The same without folds. The simplifier folds a noisy wall over itself in places, and
 * SolidCraft refuses to cut with a surface that runs through itself: round such a place the mesh stays as it was. `first` is
 * what the simplifier makes of it with nothing kept, where that is known. Null when more than `most` are left.
 */
function simplified(positions: Float32Array, index: Uint32Array, first: Uint32Array | null, slack: number, around: number, most = Infinity): Uint32Array | null {
  const kept = new Uint8Array(positions.length / 3);
  let made = index;
  for (let round = 0; round < 8; round += 1) {
    made = (round === 0 && first) || fewerOf(positions, index, slack, kept);
    if (made.length / 3 > most) return null;
    const crossing = [...crossingCorners({ positions, index: made })];
    if (crossing.length === 0) return made;
    keepRound(positions, crossing, around, kept);
  }
  return made;
}

/** So often the hull is moved off the scan: a round takes about a second for a scan of 760,000 triangles, and the first does most. */
const ROUNDS = 6;
/** So often a move that folds the hull is taken back a little further before the round is given up. */
const RETREATS = 8;

/**
 * The hull moved outwards where the scan has less than `least` mm to it: the simplifier keeps its bound on the whole only and
 * takes more off in places. It gets no more triangles, and a corner whose move would run the hull through itself stays, so a
 * place may keep less.
 */
function widened(mesh: ScanMesh, scan: ScanMesh, least: number): ScanMesh {
  const { index } = mesh;
  const used = new Uint8Array(scan.positions.length / 3);
  for (const v of scan.index) used[v] = 1;
  const point = new Vector3();
  const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  // Off the grid the hull is built on: a ray along it would run through edges.
  const way = new Vector3(0.3141, 0.5926, 0.7413).normalize();
  let positions = mesh.positions;
  let folds: Set<number> | null = null;
  /** The scan's corners outside the hull, however far: looked for once, as the hull only grows. */
  const outside = new Uint8Array(used.length);
  for (let round = 0; round < ROUNDS; round += 1) {
    // The tree puts the triangles in its own order.
    const ordered = index.slice();
    const tree = new MeshBVH(new BufferGeometry().setAttribute('position', new BufferAttribute(positions, 3)).setIndex(new BufferAttribute(ordered, 1)));
    const distance = distanceIn(tree);
    /** How far each corner of the hull moves, and the sum of the ways out of its triangles. */
    const moves = new Map<number, { by: number; out: Vector3 }>();
    for (let v = 0; v < used.length; v += 1) {
      if (!used[v]) continue;
      point.fromArray(scan.positions, v * 3);
      const close = distance(point.x, point.y, point.z, least) !== Infinity;
      if (!close && round > 0 && !outside[v]) continue;
      const within = tree.raycast(new Ray(point, way), DoubleSide).length % 2 === 1;
      outside[v] = within ? 0 : 1;
      const near = within && !close ? null : tree.closestPointToPoint(point, hit);
      if (!near) continue;
      // A little more than is missing, or the last of it would take many rounds.
      const by = least - (within ? near.distance : -near.distance) + 0.01;
      const corners = [0, 1, 2].map((k) => ordered[near.faceIndex * 3 + k] ?? 0);
      for (const [i, corner] of [a, b, c].entries()) corner.fromArray(positions, (corners[i] ?? 0) * 3);
      const out = b.sub(a).cross(c.sub(a)).normalize();
      for (const corner of corners) {
        const move = moves.get(corner) ?? { by: 0, out: new Vector3() };
        move.by = Math.max(move.by, by);
        move.out.add(out);
        moves.set(corner, move);
      }
    }
    if (moves.size === 0) break;
    const before = (folds ??= crossingCorners({ positions, index }));
    const moved = positions.slice();
    for (const [corner, { by, out }] of moves) point.fromArray(positions, corner * 3).addScaledVector(out.normalize(), by).toArray(moved, corner * 3);
    for (let retreat = 0; ; retreat += 1) {
      const crossing = [...crossingCorners({ positions: moved, index })];
      if (crossing.every((corner) => before.has(corner))) break;
      if (retreat === RETREATS) return { ...mesh, positions };
      for (const corner of crossing) moved.set(positions.subarray(corner * 3, corner * 3 + 3), corner * 3);
    }
    positions = moved;
  }
  return { ...mesh, positions };
}

/** Marks in `kept` every corner nearer than `around` to one of `places`, which are looked up by boxes of that size: there may be thousands. */
function keepRound(positions: Float32Array, places: number[], around: number, kept: Uint8Array): void {
  const at = (v: number, axis: number) => positions[v * 3 + axis] ?? 0;
  const boxOf = (v: number, axis: number) => Math.floor(at(v, axis) / around);
  const boxes = new Map<string, number[]>();
  for (const c of places)
    for (let i = 0; i < 27; i += 1) {
      const key = `${String(boxOf(c, 0) + (i % 3) - 1)},${String(boxOf(c, 1) + (Math.floor(i / 3) % 3) - 1)},${String(boxOf(c, 2) + Math.floor(i / 9) - 1)}`;
      const box = boxes.get(key);
      if (box) box.push(c);
      else boxes.set(key, [c]);
    }
  for (let v = 0; v < kept.length; v += 1) {
    if (kept[v]) continue;
    const near = boxes.get(`${String(boxOf(v, 0))},${String(boxOf(v, 1))},${String(boxOf(v, 2))}`);
    if (near?.some((c) => Math.hypot(at(v, 0) - at(c, 0), at(v, 1) - at(c, 1), at(v, 2) - at(c, 2)) < around)) kept[v] = 1;
  }
}

/** The triangles whose middle lies further than `reach` from the scan; with an opening, what lies above the scan is the way out and none of them. */
function unscanned({ positions, index }: ScanMesh, tree: MeshBVH, reach: number, open: boolean): Uint32Array {
  const top = open ? tree.getBoundingBox(new Box3()).max.z : Infinity;
  const middle = new Vector3();
  const corner = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  const found: number[] = [];
  for (let t = 0; t < index.length / 3; t += 1) {
    middle.set(0, 0, 0);
    for (let k = 0; k < 3; k += 1) middle.add(corner.fromArray(positions, (index[t * 3 + k] ?? 0) * 3));
    middle.divideScalar(3);
    // The search looks into its last leaf whatever the reach.
    if (middle.z < top && (tree.closestPointToPoint(middle, hit, 0, reach)?.distance ?? Infinity) >= reach) found.push(t);
  }
  return Uint32Array.from(found);
}

export interface Grid {
  origin: Vec3;
  /** Points along x, y and z. */
  counts: Vec3;
  /** Points in one layer. */
  layer: number;
  step: number;
  /** Below zero inside the hull, in mm. */
  inside: Float32Array;
}

function distances(scan: ScanMesh, clearance: number, bridge: number): { grid: Grid; tree: MeshBVH } {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(scan.positions, 3));
  geometry.setIndex(new BufferAttribute(scan.index.slice(), 1));
  const tree = new MeshBVH(geometry);
  const box = tree.getBoundingBox(new Box3());
  const step = hullStep(box.getSize(new Vector3()).toArray(), { clearance, bridge });
  const pad = Math.max(bridge, clearance) + 3 * step;
  const origin = box.min.clone().subScalar(pad).toArray();
  const counts = box.max.clone().addScalar(pad).toArray().map((value, axis) => Math.ceil((value - (origin[axis] ?? 0)) / step) + 1) as Vec3;
  const [nx, ny, nz] = counts;
  const layer = nx * ny;
  const total = layer * nz;
  // Exact distances only where they matter: `layered` takes what lies two steps and more off the wall for the same.
  const reach = clearance + (SLACKS.at(-1) ?? 0) / 2 + 2 * step;
  const near = new Uint8Array(total);
  const { positions, index } = scan;
  for (let t = 0; t < index.length; t += 3) {
    const low = [0, 0, 0];
    const high = [0, 0, 0];
    for (let axis = 0; axis < 3; axis += 1) {
      const [a = 0, b = 0, c = 0] = [positions[(index[t] ?? 0) * 3 + axis], positions[(index[t + 1] ?? 0) * 3 + axis], positions[(index[t + 2] ?? 0) * 3 + axis]];
      low[axis] = Math.round((Math.min(a, b, c) - (origin[axis] ?? 0)) / step);
      high[axis] = Math.round((Math.max(a, b, c) - (origin[axis] ?? 0)) / step);
    }
    for (let z = low[2] ?? 0; z <= (high[2] ?? -1); z += 1)
      for (let y = low[1] ?? 0; y <= (high[1] ?? -1); y += 1) for (let x = low[0] ?? 0; x <= (high[0] ?? -1); x += 1) near[x + nx * (y + ny * z)] = 1;
  }
  const toScan = squares(near, counts);
  // Every place of the scan is at most half a cell's diagonal from a marked point.
  const close = (reach / step + Math.sqrt(3) / 2) ** 2;
  const inside = new Float32Array(total).fill(FAR);
  const distance = distanceIn(tree);
  for (let z = 0, i = 0; z < nz; z += 1)
    for (let y = 0; y < ny; y += 1) {
      let last = Infinity;
      for (let x = 0; x < nx; x += 1, i += 1) {
        // One step on, the scan is at most a step further away.
        last = (toScan[i] ?? 0) <= close ? distance(origin[0] + x * step, origin[1] + y * step, origin[2] + z * step, Math.min(reach, last + 1.001 * step)) : Infinity;
        if (last < FAR) inside[i] = last;
      }
    }
  // Closing: where the middle of a ball of `bridge` gets to from outside, without touching the scan.
  const wall = near;
  for (let i = 0; i < total; i += 1) wall[i] = (inside[i] ?? FAR) < 0.87 * step ? 1 : 0;
  const toWall = squares(wall, counts);
  const outside = flood(counts, (i) => (toWall[i] ?? 0) > (bridge / step) ** 2);
  const toOutside = squares(outside, counts);
  for (let i = 0; i < total; i += 1) {
    // One step lower than the clearance where a hole was closed: there is nothing to keep clear of.
    const closed = bridge - Math.sqrt(toOutside[i] ?? 0) * step + step - clearance;
    inside[i] = Math.min((inside[i] ?? FAR) - clearance, outside[i] ? FAR : closed);
  }
  return { grid: { origin, counts, layer, step, inside }, tree };
}

/**
 * Fills what the scan encloses within a layer, along each axis. The side a thing stood on is never scanned, and too wide for
 * the ball: left open, the pocket would keep a core where the thing is solid.
 */
function fillRings({ inside, counts, step }: Grid): void {
  const strides = [1, counts[0], counts[0] * counts[1]] as const;
  for (const [across, u, v] of [[2, 0, 1], [1, 0, 2], [0, 1, 2]] as const) {
    const size: Vec3 = [counts[u], counts[v], 1];
    for (let k = 0; k < counts[across]; k += 1) {
      const at = (i: number) => k * strides[across] + (i % size[0]) * strides[u] + Math.floor(i / size[0]) * strides[v];
      const outside = flood(size, (i) => (inside[at(i)] ?? 0) > 0);
      for (let i = 0; i < outside.length; i += 1) if (!outside[i] && (inside[at(i)] ?? 0) > 0) inside[at(i)] = -step;
    }
  }
}

/** The squared distance in grid steps from every point to the nearest marked one (Felzenszwalb and Huttenlocher). */
export function squares(marked: Uint8Array, [nx, ny, nz]: Vec3): Float32Array {
  const field = new Float32Array(marked.length);
  for (let i = 0; i < field.length; i += 1) field[i] = marked[i] ? 0 : 1e10;
  const longest = Math.max(nx, ny, nz);
  const foot = new Int32Array(longest);
  const edge = new Float64Array(longest + 1);
  const row = new Float64Array(longest);
  const line = (start: number, stride: number, count: number) => {
    let least = Infinity;
    for (let i = 0; i < count; i += 1) least = Math.min(least, (row[i] = field[start + i * stride] ?? 0));
    if (least >= 1e10) return;
    let last = 0;
    foot[0] = 0;
    edge[0] = -Infinity;
    edge[1] = Infinity;
    for (let i = 1; i < count; i += 1) {
      let at: number;
      for (;;) {
        const f = foot[last] ?? 0;
        at = ((row[i] ?? 0) + i * i - ((row[f] ?? 0) + f * f)) / (2 * (i - f));
        if (at > (edge[last] ?? 0) || last === 0) break;
        last -= 1;
      }
      if (at > (edge[last] ?? 0)) last += 1;
      foot[last] = i;
      edge[last] = at;
      edge[last + 1] = Infinity;
    }
    let k = 0;
    for (let i = 0; i < count; i += 1) {
      while ((edge[k + 1] ?? Infinity) < i) k += 1;
      const f = foot[k] ?? 0;
      field[start + i * stride] = (i - f) ** 2 + (row[f] ?? 0);
    }
  };
  for (let z = 0; z < nz; z += 1) for (let y = 0; y < ny; y += 1) line(nx * (y + ny * z), 1, nx);
  for (let z = 0; z < nz; z += 1) for (let x = 0; x < nx; x += 1) line(x + nx * ny * z, nx, ny);
  for (let y = 0; y < ny; y += 1) for (let x = 0; x < nx; x += 1) line(x + nx * y, nx * ny, nz);
  return field;
}

/** Every point reached from the grid's corner over points that are `free`. */
export function flood([nx, ny, nz]: Vec3, free: (i: number) => boolean): Uint8Array {
  const [layer, total] = [nx * ny, nx * ny * nz];
  // 0 not reached yet, 1 reached, 2 not free: each point is asked once, and a whole run of a row is reached at a time.
  const state = new Uint8Array(total);
  for (let i = 1; i < total; i += 1) if (!free(i)) state[i] = 2;
  const starts = [0];
  for (let start = starts.pop(); start !== undefined; start = starts.pop()) {
    if (state[start] !== 0) continue;
    const row = start - (start % nx);
    let [from, to] = [start, start];
    while (from > row && state[from - 1] === 0) from -= 1;
    while (to < row + nx - 1 && state[to + 1] === 0) to += 1;
    state.fill(1, from, to + 1);
    const y = (row / nx) % ny;
    for (const beside of [y > 0 ? -nx : 0, y < ny - 1 ? nx : 0, -layer, layer]) {
      if (beside === 0 || from + beside < 0 || from + beside >= total) continue;
      for (let i = from + beside; i <= to + beside; i += 1) if (state[i] === 0 && (i === from + beside || state[i - 1] !== 0)) starts.push(i);
    }
  }
  for (let i = 0; i < total; i += 1) if (state[i] === 2) state[i] = 0;
  return state;
}

/** Closes the hull at the top of the grid and fills hollows nothing gets into. */
function fillHollows({ inside, counts, layer, step }: Grid): void {
  // Further out than the surface is ever drawn, or a hull simplified the coarsest would end at the grid, open.
  inside.fill(Math.max(step, SLACKS.at(-1) ?? 0), inside.length - layer);
  const outside = flood(counts, (i) => (inside[i] ?? 0) > 0);
  for (let i = 0; i < inside.length; i += 1) if (!outside[i] && (inside[i] ?? 0) > 0) inside[i] = -step;
}

/** Six tetrahedra round a cell's diagonal: cut one by one, they always give a closed surface. */
const TETRAHEDRA = [
  [0, 1, 3, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 6, 4, 7],
  [0, 4, 5, 7],
  [0, 5, 1, 7],
] as const;

/**
 * For each of the 256 ways a cell's corners lie inside: the triangles of its surface, three edges each, an edge as its
 * lower corner times 8 plus the other. Turned so they look out of the hull.
 */
const CELLS = Array.from({ length: 256 }, (_, mask) =>
  TETRAHEDRA.flatMap((tetrahedron) => {
    const ins = tetrahedron.filter((k) => (mask >> k) & 1);
    const outs = tetrahedron.filter((k) => !((mask >> k) & 1));
    if (ins.length === 0 || outs.length === 0) return [];
    const [p = 0, q = 0] = ins;
    const [r = 0, s = 0] = outs;
    const loop: [number, number][] = ins.length === 1 ? outs.map((k) => [p, k]) : outs.length === 1 ? ins.map((k) => [k, r]) : [[p, r], [p, s], [q, s], [q, r]];
    const place = (k: number) => new Vector3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    const middle = (corners: readonly number[]) => corners.reduce((sum, k) => sum.add(place(k)), new Vector3()).divideScalar(corners.length);
    const [a, b, c] = loop.map((edge) => middle(edge));
    if (!a || !b || !c) return [];
    const out = b.sub(a).cross(c.sub(a)).dot(middle(outs).sub(middle(ins)));
    const edges = (out < 0 ? loop.reverse() : loop).map(([from, to]) => Math.min(from, to) * 8 + Math.max(from, to));
    const [e = 0, f = 0, g = 0, h] = edges;
    return h === undefined ? [e, f, g] : [e, f, g, e, g, h];
  }),
);

/** The edges of a cell as `triTable` counts them, written as in `CELLS`. */
const EDGES = [1, 11, 19, 2, 37, 47, 55, 38, 4, 13, 31, 22];
/** The same by marching cubes: a quarter of the triangles for the same surface, closed as well, but where walls touch four may share an edge. */
export const CUBES = Array.from({ length: 256 }, (_, mask) => {
  // The table goes round a cell's floor, so the corners 2 and 3, and 6 and 7, are swapped.
  const at = 16 * ((mask & 0x33) | ((mask & 0x44) << 1) | ((mask & 0x88) >> 1));
  return Array.from(triTable.subarray(at, triTable.indexOf(-1, at)), (edge) => EDGES[edge] ?? 0).reverse(); // Turned to look out, as in `CELLS`.
});

/** The surface where the hull ends, `grow` mm further out. */
export function surfaceOf({ inside, layer, ...grid }: Grid, grow: number): ScanMesh {
  return layered(grid, (z) => inside.subarray(z * layer, (z + 1) * layer), grow);
}

/** The same from a grid too large to hold: its layers are asked for one after the other, each once. */
export function layered({ counts: [nx, ny, nz], origin, step }: Pick<Grid, 'counts' | 'origin' | 'step'>, layerAt: (z: number) => Float32Array, grow = 0, cells = CELLS): ScanMesh {
  const layer = nx * ny;
  const corner = [0, 1, nx, nx + 1];
  const positions: number[] = [];
  const index: number[] = [];
  // The places made on the edges that start in the lower and in the upper layer of a row of cells: seven ways per point.
  let lower = new Int32Array(layer * 8).fill(-1);
  let upper = new Int32Array(layer * 8).fill(-1);
  let [under, over] = [layerAt(0), layerAt(0)];
  // Per row of a layer the first and the last point inside: most cells of a large grid lie far off the surface.
  const spanOf = (values: Float32Array) => {
    const span = new Int32Array(ny * 2);
    for (let y = 0; y < ny; y += 1) {
      let [first, end] = [nx, -1];
      for (let i = y * nx; i < (y + 1) * nx; i += 1)
        if ((values[i] ?? FAR) - grow <= 0) {
          if (first === nx) first = i - y * nx;
          end = i - y * nx;
        }
      span[y * 2] = first;
      span[y * 2 + 1] = end;
    }
    return span;
  };
  let below: Int32Array;
  let above = spanOf(over);
  const inside = (i: number, k: number) => ((k & 4 ? over : under)[i + (corner[k & 3] ?? 0)] ?? FAR) - grow;
  const at = (i: number, k: number) => Math.max(-2 * step, Math.min(2 * step, inside(i, k)));
  for (let z = 0; z < nz - 1; z += 1) {
    [under, over] = [over, layerAt(z + 1)];
    [below, above] = [above, spanOf(over)];
    for (let y = 0; y < ny - 1; y += 1) {
      const [first, end] = [Math.min(below[y * 2] ?? 0, below[y * 2 + 2] ?? 0, above[y * 2] ?? 0, above[y * 2 + 2] ?? 0), Math.max(below[y * 2 + 1] ?? 0, below[y * 2 + 3] ?? 0, above[y * 2 + 1] ?? 0, above[y * 2 + 3] ?? 0)];
      for (let x = Math.max(0, first - 1); x <= Math.min(nx - 2, end); x += 1) {
        const i = x + nx * y;
        let mask = 0;
        for (let k = 0; k < 8; k += 1) if (inside(i, k) <= 0) mask |= 1 << k;
        for (const edge of cells[mask] ?? []) {
          const from = edge >> 3;
          const to = edge & 7;
          const slots = from & 4 ? upper : lower;
          const slot = (i + (corner[from & 3] ?? 0)) * 8 + (to - from);
          let made = slots[slot] ?? -1;
          if (made < 0) {
            const a = at(i, from);
            const b = at(i, to);
            // Never quite on a grid point: triangles without an area are no surface.
            const w = Math.max(0.02, Math.min(0.98, a / (a - b)));
            made = positions.length / 3;
            slots[slot] = made;
            positions.push(
              origin[0] + (x + (from & 1) * (1 - w) + (to & 1) * w) * step,
              origin[1] + (y + ((from >> 1) & 1) * (1 - w) + ((to >> 1) & 1) * w) * step,
              origin[2] + (z + (from >> 2) * (1 - w) + (to >> 2) * w) * step,
            );
          }
          index.push(made);
        }
      }
    }
    [lower, upper] = [upper, lower];
    upper.fill(-1);
  }
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null };
}

/** The hull's flat top drawn out of the opening. */
function pulled(positions: Float32Array, { origin, counts, step }: Grid): Float32Array {
  const top = origin[2] + (counts[2] - 2) * step;
  return positions.map((value, i) => (i % 3 === 2 && value > top ? value + BEYOND : value));
}

/** Only the corners the triangles use. */
function compact({ positions, index }: ScanMesh): ScanMesh {
  const place = new Int32Array(positions.length / 3).fill(-1);
  const kept: number[] = [];
  const next = index.map((v) => {
    if ((place[v] ?? -1) < 0) {
      place[v] = kept.length / 3;
      kept.push(positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0);
    }
    return place[v] ?? 0;
  });
  return { positions: Float32Array.from(kept), index: next, colors: null };
}

export interface PocketRoom {
  /** The least room between the scan and the body in mm, below zero where they run into each other. */
  least: number;
  /** The room all but one in a hundred places have. */
  low: number;
  /** The scan's triangles with less than half the clearance. */
  tight: Uint32Array;
}

/** How much room the scanned thing really has in a body cut for it, from the scan's corners to the body's surface; null when none lies near it. */
export function pocketRoom(scan: ScanMesh, body: Pick<ScanMesh, 'positions' | 'index'>, clearance: number): PocketRoom | null {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(body.positions, 3)).setIndex(new BufferAttribute(body.index.slice(), 1));
  const tree = new MeshBVH(geometry);
  const used = new Uint8Array(scan.positions.length / 3);
  for (const v of scan.index) used[v] = 1;
  const distance = distanceIn(tree);
  const room = new Float32Array(used.length).fill(Infinity);
  const near: number[] = [];
  const point = new Vector3();
  // Off any grid the body is built on: a ray along one would run through edges.
  const way = new Vector3(0.3141, 0.5926, 0.7413).normalize();
  const box = tree.getBoundingBox(new Box3());
  for (let v = 0; v < used.length; v += 1) {
    if (!used[v]) continue;
    point.fromArray(scan.positions, v * 3);
    const within = box.containsPoint(point) && tree.raycast(new Ray(point, way), DoubleSide).length % 2 === 1;
    const away = distance(point.x, point.y, point.z, within ? Infinity : clearance * 4);
    if (away === Infinity) continue;
    room[v] = within ? -away : away;
    near.push(room[v] ?? 0);
  }
  if (near.length === 0) return null;
  const sorted = Float32Array.from(near).sort();
  const tight: number[] = [];
  for (let t = 0; t < scan.index.length / 3; t += 1) if ([0, 1, 2].some((k) => (room[scan.index[t * 3 + k] ?? 0] ?? Infinity) < clearance / 2)) tight.push(t);
  return { least: sorted[0] ?? 0, low: sorted[Math.floor(sorted.length / 100)] ?? 0, tight: Uint32Array.from(tight) };
}

/** So many corners tell whether a scan fits. */
const SAMPLE = 4_000;
/** The body holds the thing when this share of it lies near a wall, and runs into none by more than this (mm). */
const HELD = 0.2;
const INTO = -0.1;
/** The widest room a pocket is cut with (mm), and the steps of SolidCraft's meshes. */
const WIDEST = 3.5;
/** The thirteen ways through a cube's middle, and the share of the corners near a wall that has to find one on each side. */
const AXES = Array.from({ length: 27 }, (_, i) => new Vector3((i % 3) - 1, (Math.floor(i / 3) % 3) - 1, Math.floor(i / 9) - 1)).slice(14).map((way) => way.normalize());
const SIDES = 0.01;

/**
 * Of these motions of the scan the one that lays it into a pocket of the body best; null where it fits in none. In a pocket
 * it has walls on both sides in two ways: what only lies on a plate or leans in a stand is in none.
 */
export function fittingPlace(scan: ScanMesh, body: Pick<ScanMesh, 'positions' | 'index'>, motions: readonly Matrix4[]): { motion: number; held: number } | null {
  const tree = new MeshBVH(new BufferGeometry().setAttribute('position', new BufferAttribute(body.positions, 3)).setIndex(new BufferAttribute(body.index.slice(), 1)));
  const box = tree.getBoundingBox(new Box3());
  const used = [...new Set(scan.index)];
  const every = Math.max(1, used.length / SAMPLE);
  const corners = Array.from({ length: Math.floor(used.length / every) }, (_, i) => new Vector3().fromArray(scan.positions, (used[Math.floor(i * every)] ?? 0) * 3));
  const point = new Vector3();
  const hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
  // Off any grid the body is built on: a ray along one would run through edges.
  const way = new Vector3(0.3141, 0.5926, 0.7413).normalize();
  let best: { motion: number; held: number } | null = null;
  for (const [motion, matrix] of motions.entries()) {
    const room: number[] = [];
    const sides = AXES.map(() => [0, 0] as [number, number]);
    for (const corner of corners) {
      point.copy(corner).applyMatrix4(matrix);
      if (box.containsPoint(point) && tree.raycast(new Ray(point, way), DoubleSide).length % 2 === 1) room.push(-(tree.closestPointToPoint(point, hit)?.distance ?? 0));
      else if ((tree.closestPointToPoint(point, hit, 0, WIDEST)?.distance ?? Infinity) < WIDEST) {
        room.push(hit.distance);
        if (hit.distance < 1e-6) continue;
        const to = point.sub(hit.point).divideScalar(-hit.distance);
        AXES.forEach((axis, i) => {
          const along = to.dot(axis);
          const side = sides[i];
          if (side && Math.abs(along) > 0.9) side[along > 0 ? 0 : 1] += 1;
        });
      }
    }
    const held = room.length / corners.length;
    room.sort((a, b) => a - b);
    if (held < Math.max(HELD, (best?.held ?? 0) + 0.01) || (room[Math.floor(room.length / 100)] ?? 0) < INTO) continue;
    const between = AXES.filter((_, i) => Math.min(...(sides[i] ?? [0])) > SIDES * room.length);
    if (between.some((a) => between.some((b) => Math.abs(a.dot(b)) < 0.6))) best = { motion, held };
  }
  return best;
}

/** The mesh as a binary STL. */
export function writeStl({ positions, index }: ScanMesh): Uint8Array<ArrayBuffer> {
  const count = index.length / 3;
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, count, true);
  // Without normals: readers take them from the corners' order.
  for (let t = 0; t < count; t += 1)
    for (let k = 0; k < 9; k += 1) view.setFloat32(84 + t * 50 + 12 + k * 4, positions[(index[t * 3 + Math.floor(k / 3)] ?? 0) * 3 + (k % 3)] ?? 0, true);
  return bytes;
}
