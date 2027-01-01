import { MeshoptSimplifier } from 'meshoptimizer';

import type { ScanMesh } from './scan';
import { surfaceOf, type Grid } from './scanHull';
import { RESTORED } from './scanPutBack';
import { ScanSurfaceTree } from './scanSurface';
import { repeatsOf, type Motion, type Repeat } from './scanSymmetry';
import { sub, type Vec3 } from './scanVec';

/**
 * What broke off a scanned part, put back from the part itself: its image in a mirror plane or turned about its axis still
 * has it. The clicked break says where to look, since a hole of the scan or a wanted difference looks the same as a loss.
 * Measured on whole scans broken in the computer (2026-12-30), never on a really broken part.
 */

export interface Restoration {
  /** What the form is taken from; a turn with `count` null is a round part, with 1 one turn of an uneven one. */
  source: { kind: 'mirror' } | { kind: 'turn'; count: number | null };
  /** The missing piece, closed, `gap` away from the break. */
  piece: ScanMesh;
  /** In mm³. */
  volume: number;
  /** The share of the scan round the break the image agrees with, and how far off it is there (mm): how well the piece joins. */
  join: { share: number; off: number };
  /** The scan with the missing part put back in its place, in a colour of its own: a template for the whole spare part. */
  complete: () => ScanMesh;
}

/** What a scan without colours is painted beside it. */
const PLAIN = 0.4;
/** How far (mm) the piece may be simplified. */
const SLACK = 0.02;
/** The most proposals to choose from. */
const PROPOSALS = 3;
/** A piece that joins worse comes from a repeat the part does not have; the wrong ones that join better are for the eye to tell. */
const JOINS = 0.8;
/** How far round the piece (mm) its join is looked at. */
const ROUND_ABOUT = 1.5;
/** A smaller piece (mm³) is noise. */
const LEAST = 2;
/** Thinner than this (mm) scan and image differ by their noise. */
const THIN = 0.5;
/** How far (mm) from the click the break and the missing piece may begin. */
const CLICK = 4;
/** The piece's grid (mm), coarser for a large one. */
const STEP = 0.25;
const POINTS = 6_000_000;
/** More of these coarse cells than a break has room for: the image does not fit the part. */
const CELLS = 60_000;
const BLOCK = 8;

/** The pieces that may have broken off at `at`, best join first; none where no repeat of the part has one there. */
export async function restorations(scan: ScanMesh, at: Vec3, gap: number): Promise<Restoration[]> {
  await MeshoptSimplifier.ready;
  const whole = new ScanSurfaceTree(scan);
  // What may be the break: only what lies near the click, and without it nothing more is worked out.
  const nearby = Array.from({ length: whole.index.length / 3 }, (_, t) => t).filter((t) => between(whole.middle(t), at) < CLICK);
  let around: ReturnType<typeof trianglesAt> | null = null;
  const found = repeatsOf(whole).flatMap((repeat): Restoration[] => {
    const image = (p: Vec3) => outside(whole, repeat.motions, p);
    const start = breakStart(whole, image, at, nearby);
    if (start === null) return [];
    around ??= trianglesAt(whole);
    const broken = breakFrom(whole, image, start, around);
    const made = broken && pieceAt(whole, image, broken.surface, at, gap);
    if (!made) return [];
    const complete = () => completed(scan, whole, broken, pieceAt(whole, image, broken.surface, at, 0)?.piece ?? made.piece);
    return [{ source: sourceOf(repeat), ...made, complete }];
  });
  return found.sort((a, b) => b.join.share - a.join.share).slice(0, PROPOSALS);
}

const sourceOf = (repeat: Repeat): Restoration['source'] => (repeat.kind === 'mirror' ? { kind: 'mirror' } : { kind: 'turn', count: repeat.count });

/** How far outside the image a place lies: the middle one of several turns, so one that shows the break itself is outvoted. */
function outside(scan: ScanSurfaceTree, motions: Motion[], p: Vec3): number {
  const all = motions.map(({ from }) => scan.signed(from(p))).sort((a, b) => a - b);
  return all[all.length >> 1] ?? Infinity;
}

const between = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));

interface Break {
  surface: ScanSurfaceTree;
  /** Its triangles in the scan's tree. */
  triangles: Set<number>;
}

/** This deep (mm) within the image the scan's surface is a break. */
const DEEP = 0.15;

/** The triangle nearest to the click that is a break for sure. */
function breakStart(scan: ScanSurfaceTree, image: (p: Vec3) => number, at: Vec3, nearby: number[]): number | null {
  let start: number | null = null;
  let nearest = CLICK;
  for (const t of nearby) {
    const away = between(scan.middle(t), at);
    if (away < nearest && image(scan.middle(t)) < -2 * DEEP) [start, nearest] = [t, away];
  }
  return start;
}

/** The triangles at each corner, one corner after the other: those of `v` from `first[v]` up to `first[v + 1]`. */
function trianglesAt({ index, positions }: ScanSurfaceTree): { first: Uint32Array; triangles: Uint32Array } {
  const first = new Uint32Array(positions.length / 3 + 1);
  for (const v of index) first[v + 1] = (first[v + 1] ?? 0) + 1;
  for (let v = 1; v < first.length; v += 1) first[v] = (first[v] ?? 0) + (first[v - 1] ?? 0);
  const next = first.slice();
  const triangles = new Uint32Array(index.length);
  index.forEach((v, i) => {
    triangles[next[v] ?? 0] = Math.floor(i / 3);
    next[v] = (next[v] ?? 0) + 1;
  });
  return { first, triangles };
}

/** The break: the scan's surface that hangs together with `start` and lies within the image, where the whole part has material. */
function breakFrom(scan: ScanSurfaceTree, image: (p: Vec3) => number, start: number, around: ReturnType<typeof trianglesAt>): Break | null {
  const seen = new Set([start]);
  const index: number[] = [];
  const triangles = new Set<number>();
  const open = [start];
  for (let t = open.pop(); t !== undefined; t = open.pop()) {
    triangles.add(t);
    for (let k = 0; k < 3; k += 1) {
      const v = scan.corner(t, k);
      index.push(v);
      for (const next of around.triangles.subarray(around.first[v], around.first[v + 1])) {
        if (seen.has(next)) continue;
        seen.add(next);
        if (image(scan.middle(next)) < -DEEP) open.push(next);
      }
    }
  }
  return index.length < 60 ? null : { surface: new ScanSurfaceTree({ positions: scan.positions, index: Uint32Array.from(index) }, true), triangles };
}

/** The scan without the break, and the piece without the side that lay on it. */
function completed(scan: ScanMesh, whole: ScanSurfaceTree, broken: Break, piece: ScanMesh): ScanMesh {
  const corners = scan.positions.length / 3;
  const index: number[] = [];
  whole.index.forEach((v, i) => {
    if (!broken.triangles.has(Math.floor(i / 3))) index.push(v);
  });
  const own = new ScanSurfaceTree(piece);
  for (let t = 0; t < own.index.length / 3; t += 1) if (!broken.surface.near(own.middle(t), STEP)) for (let k = 0; k < 3; k += 1) index.push(corners + own.corner(t, k));
  const colors = new Float32Array(scan.positions.length + piece.positions.length);
  if (scan.colors) colors.set(scan.colors);
  else colors.fill(PLAIN);
  for (let v = scan.positions.length; v < colors.length; v += 3) colors.set(RESTORED, v);
  const positions = new Float32Array(colors.length);
  positions.set(scan.positions);
  positions.set(piece.positions, scan.positions.length);
  return { positions, index: Uint32Array.from(index), colors };
}

function pieceAt(scan: ScanSurfaceTree, image: (p: Vec3) => number, broken: ScanSurfaceTree, at: Vec3, gap: number): Omit<Restoration, 'source' | 'complete'> | null {
  // Past the break, in the image, and not in what is still there: a slanting break runs on through the rest of the part.
  const cells = thickCells((p) => broken.signed(p) > THIN && image(p) < -THIN / 2 && scan.signed(p) > -THIN, at);
  if (!cells) return null;
  const join = joinOf(scan, cells, image);
  if (join.share < JOINS) return null;

  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const cell of cells)
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], cell[axis]);
      high[axis] = Math.max(high[axis], cell[axis]);
    }
  const pad = THIN * 3;
  const sides = ([0, 1, 2] as const).map((axis) => high[axis] - low[axis] + 2 * pad) as Vec3;
  const step = Math.max(STEP, Math.cbrt((sides[0] * sides[1] * sides[2]) / POINTS));
  const origin = low.map((value) => value - pad) as Vec3;
  const counts = sides.map((side) => Math.ceil(side / step) + 1) as Vec3;
  const [nx, ny, nz] = counts;
  // Only round a thick place: thin slivers further away are the noise between the scan and its image.
  const wanted = new Uint8Array(nx * ny * nz);
  const reach = Math.ceil((THIN * 2.2) / step);
  for (const cell of cells) {
    const [x, y, z] = cell.map((value, axis) => Math.round((value - (origin[axis] ?? 0)) / step)) as Vec3;
    for (let k = Math.max(0, z - reach); k <= Math.min(nz - 1, z + reach); k += 1)
      for (let j = Math.max(0, y - reach); j <= Math.min(ny - 1, y + reach); j += 1) wanted.fill(1, Math.max(0, x - reach) + nx * (j + ny * k), Math.min(nx - 1, x + reach) + 1 + nx * (j + ny * k));
  }
  const inside = new Float32Array(wanted.length).fill(step);
  const field = (p: Vec3) => Math.max(image(p), gap - broken.signed(p));
  // The field changes no faster than the distance: a block whose middle lies far from the surface is all one side.
  for (let z = 0; z < nz; z += BLOCK)
    for (let y = 0; y < ny; y += BLOCK)
      for (let x = 0; x < nx; x += BLOCK) {
        const ends: Vec3 = [Math.min(nx, x + BLOCK), Math.min(ny, y + BLOCK), Math.min(nz, z + BLOCK)];
        const points: number[] = [];
        for (let k = z; k < ends[2]; k += 1) for (let j = y; j < ends[1]; j += 1) for (let i = x; i < ends[0]; i += 1) if (wanted[i + nx * (j + ny * k)]) points.push(i + nx * (j + ny * k));
        if (points.length === 0) continue;
        const middle = field([x, y, z].map((value, axis) => (origin[axis] ?? 0) + ((value + (ends[axis] ?? 0) - 1) / 2) * step) as Vec3);
        const same = Math.abs(middle) > (between(ends, [x, y, z]) / 2) * step * 1.05;
        for (const i of points) inside[i] = same ? middle : field([origin[0] + (i % nx) * step, origin[1] + (Math.floor(i / nx) % ny) * step, origin[2] + Math.floor(i / (nx * ny)) * step]);
      }
  const grid: Grid = { origin, counts, layer: nx * ny, step, inside };
  withoutSplinters(grid, cells);
  const fine = surfaceOf(grid, 0);
  const piece = { ...fine, index: MeshoptSimplifier.simplify(fine.index, fine.positions, 3, 0, SLACK, ['ErrorAbsolute'])[0] };
  const volume = volumeOf(piece);
  return volume > LEAST ? { piece, volume, join } : null;
}

/**
 * Leaves of the piece only what hangs together with its thick places. Those are one region, so no part of what broke off is
 * lost: whatever stands loose beside it is nowhere `THIN` thick, the noise between the scan and its image.
 */
function withoutSplinters({ origin, counts: [nx, ny, nz], layer, step, inside }: Grid, cells: Vec3[]): void {
  const kept = new Uint8Array(inside.length);
  const open: number[] = [];
  const visit = (i: number) => {
    if (kept[i] || (inside[i] ?? step) > 0) return;
    kept[i] = 1;
    open.push(i);
  };
  for (const cell of cells) {
    const [x, y, z] = cell.map((value, axis) => Math.round((value - (origin[axis] ?? 0)) / step)) as Vec3;
    visit(x + nx * y + layer * z);
  }
  for (let i = open.pop(); i !== undefined; i = open.pop()) {
    const [x, y, z] = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / layer)];
    if (x > 0) visit(i - 1);
    if (x < nx - 1) visit(i + 1);
    if (y > 0) visit(i - nx);
    if (y < ny - 1) visit(i + nx);
    if (z > 0) visit(i - layer);
    if (z < nz - 1) visit(i + layer);
  }
  for (let i = 0; i < inside.length; i += 1) if (!kept[i] && (inside[i] ?? step) <= 0) inside[i] = step;
}

/** The largest region of thick places that begins near the click; smaller ones there are roughness of the break. */
function thickCells(thick: (p: Vec3) => boolean, at: Vec3): Vec3[] | null {
  const reach = Math.ceil(CLICK / THIN);
  const place = (cell: Vec3): Vec3 => [at[0] + cell[0] * THIN, at[1] + cell[1] * THIN, at[2] + cell[2] * THIN];
  const seen = new Set<string>();
  let largest: Vec3[] = [];
  const visit = (cell: Vec3, open: Vec3[]) => {
    const key = cell.join();
    if (seen.has(key)) return;
    seen.add(key);
    if (thick(place(cell))) open.push(cell);
  };
  for (let x = -reach; x <= reach; x += 1)
    for (let y = -reach; y <= reach; y += 1)
      for (let z = -reach; z <= reach; z += 1) {
        if (Math.hypot(x, y, z) > reach) continue;
        const open: Vec3[] = [];
        const region: Vec3[] = [];
        visit([x, y, z], open);
        for (let cell = open.pop(); cell; cell = open.pop()) {
          region.push(place(cell));
          if (region.length > CELLS) return null;
          for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) visit([cell[0] + i, cell[1] + j, cell[2] + k], open);
        }
        if (region.length > largest.length) largest = region;
      }
  return largest.length > 0 ? largest : null;
}

function joinOf(scan: ScanSurfaceTree, cells: Vec3[], image: (p: Vec3) => number): Restoration['join'] {
  const keyOf = (p: Vec3, x = 0, y = 0, z = 0) => `${String(Math.floor(p[0] / ROUND_ABOUT) + x)},${String(Math.floor(p[1] / ROUND_ABOUT) + y)},${String(Math.floor(p[2] / ROUND_ABOUT) + z)}`;
  const near = new Set<string>();
  for (const cell of cells) for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) near.add(keyOf(cell, x, y, z));
  const off: number[] = [];
  for (const { p } of scan.sample(60_000, 7)) {
    if (off.length >= 4000) break;
    if (!near.has(keyOf(p))) continue;
    const away = image(p);
    // The break itself lies inside the image.
    if (away < -0.3 && cells.some((cell) => between(cell, p) < 2 * THIN)) continue;
    off.push(Math.abs(away));
  }
  off.sort((a, b) => a - b);
  return { share: off.length > 0 ? off.filter((value) => value <= 0.3).length / off.length : 0, off: off[off.length >> 1] ?? Infinity };
}

export function volumeOf({ positions, index }: Pick<ScanMesh, 'positions' | 'index'>): number {
  let sum = 0;
  const at = (i: number, axis: number) => positions[(index[i] ?? 0) * 3 + axis] ?? 0;
  for (let i = 0; i < index.length; i += 3)
    sum += at(i, 0) * (at(i + 1, 1) * at(i + 2, 2) - at(i + 1, 2) * at(i + 2, 1)) + at(i, 1) * (at(i + 1, 2) * at(i + 2, 0) - at(i + 1, 0) * at(i + 2, 2)) + at(i, 2) * (at(i + 1, 0) * at(i + 2, 1) - at(i + 1, 1) * at(i + 2, 0));
  return Math.abs(sum) / 6;
}
