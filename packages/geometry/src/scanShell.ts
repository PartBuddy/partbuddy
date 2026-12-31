import type { ScanMesh } from './scan';
import { calmNormals, facetsOf, loosePieces, withoutTriangles } from './scanEdit';
import { layered } from './scanHull';
import { RESTORED } from './scanPutBack';
import { ScanSurfaceTree } from './scanSurface';
import { add, cross, dot, norm, sub, unit, type Vec3 } from './scanVec';

/**
 * A wall behind a thin part scanned from one side only: everything nearer to the scan than the thickness, on the side
 * asked for and not beyond its rim, drawn anew from distances on a grid. The scanned side stays where it is, and the new
 * surface cannot run through itself, as one moved corner by corner would in every crease.
 */

export interface ShellOptions {
  /** How thick the wall gets, in mm. */
  thickness: number;
  /** Behind the scanned side, or in front of it. */
  side: 'in' | 'out';
}
export interface ScanShell {
  /** Closed; what was not scanned has the colour of what is put back. */
  mesh: ScanMesh;
  /** The thinnest place, measured straight through the wall from the scanned side, not out by its rim: mm, and where. */
  least: { thickness: number; at: Vec3 };
}

/** A grid finer than this (mm) shows only noise; a wall needs a few steps through it, or it tears. */
const STEP = { least: 0.2, most: 0.4 } as const;
/** The most triangles, roughly: a scan with more is slow in every step. */
const TRIANGLES = 1_200_000;
/** The most grid points: a byte each, and four for the two layers in hand. */
const POINTS = 200_000_000;
const FAR = 1e3;
/** What a scan without colours is painted beside what is put back: grey, as in the view. */
const PLAIN = 0.4;
/** Over so many rings of triangles the way the rim faces is averaged. */
const CALM = 8;
/** Places the wall is measured at. */
const PLACES = 40_000;

/** Null for a scan without a rim: it encloses its part already. */
export function scanShell(scan: ScanMesh, { thickness, side }: ShellOptions): ScanShell | null {
  const sheet = new Sheet(scan);
  if (!sheet.open) return null;
  const facets = facetsOf(scan);
  const area = facets.area.reduce((sum, value) => sum + value, 0);
  const box = sheet.box();
  const reach = thickness + 3 * STEP.most;
  const volume = box.high.reduce((product, value, k) => product * (value - (box.low[k] ?? 0) + 2 * reach), 1);
  // Both sides of the wall, some four triangles in each square of the grid.
  const step = Math.max(STEP.least, Math.min(STEP.most, thickness / 5), Math.sqrt((8 * area) / TRIANGLES), Math.cbrt(volume / POINTS));
  const drawn = layered(...sheet.field(step, thickness, side === 'in' ? -1 : 1));
  if (drawn.index.length === 0) return null;
  // Triangles hanging loose in the scan make crumbs; a scan of several pieces keeps them.
  const mesh = loosePieces(scan, facets).pieces === 0 ? withoutTriangles(drawn, loosePieces(drawn, facetsOf(drawn)).triangles) : drawn;
  return { mesh: { ...mesh, colors: sheet.colours(mesh, step) }, least: sheet.thinnest(mesh, side === 'in' ? -1 : 1, step) };
}

/** One number for a cell of a grid, some 100,000 cells wide each way. */
const cellOf = (x: number, y: number, z: number) => ((x + 65_536) * 131_072 + y + 65_536) * 131_072 + z + 65_536;

/** A place on the rim, and the way out of the surface there. */
interface RimPlace {
  p: Vec3;
  out: Vec3;
}

/** An open scan, and how a point lies to it. */
class Sheet {
  readonly open: boolean;
  private readonly tree: ScanSurfaceTree;
  private readonly normals: Float32Array;
  /** Rim corners; a rim side by its triangle and the corner it starts from. */
  private readonly rimCorner: Uint8Array;
  private readonly rimSide: Uint8Array;
  /** Places close together along the rim, by cells. */
  private rim = new Map<number, RimPlace[]>();
  /** For each rim corner, along the surface and away from it. */
  private readonly outwards: Float32Array;

  constructor(private readonly scan: ScanMesh) {
    this.tree = new ScanSurfaceTree(scan, true);
    const facing = calmNormals(scan);
    const count = scan.positions.length / 3;
    this.normals = new Float32Array(count * 3);
    for (const v of new Set(scan.index)) this.normals.set(facing(v), v * 3);
    const { index } = this.tree;
    const sides = new Map<number, number>();
    index.forEach((a, i) => {
      const b = index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
      if (!sides.delete(b * count + a)) sides.set(a * count + b, i);
    });
    this.rimCorner = new Uint8Array(count);
    this.rimSide = new Uint8Array(index.length);
    for (const [key, i] of sides) {
      this.rimSide[i] = 1;
      this.rimCorner[Math.floor(key / count)] = this.rimCorner[key % count] = 1;
    }
    this.open = sides.size > 0;
    this.calmRim();
    this.outwards = this.wayOut();
  }

  /** The noise of the few triangles at the rim would fray the wall's side, the more the thicker it is: they face as those further in do. */
  private calmRim(): void {
    const { index } = this.scan;
    let wide = this.normals;
    for (let round = 0; round < CALM; round += 1) {
      const next = new Float32Array(wide.length);
      for (let i = 0; i < index.length; i += 3) {
        const corners = [(index[i] ?? 0) * 3, (index[i + 1] ?? 0) * 3, (index[i + 2] ?? 0) * 3] as const;
        for (let k = 0; k < 3; k += 1) {
          const sum = (wide[corners[0] + k] ?? 0) + (wide[corners[1] + k] ?? 0) + (wide[corners[2] + k] ?? 0);
          for (const v of corners) next[v + k] = (next[v + k] ?? 0) + sum;
        }
      }
      // Kept short, or they grow past counting.
      for (let v = 0; v < next.length; v += 3) next.set(unit([next[v] ?? 0, next[v + 1] ?? 0, next[v + 2] ?? 0]), v);
      wide = next;
    }
    this.rimCorner.forEach((marked, v) => {
      if (marked) this.normals.set(wide.subarray(v * 3, v * 3 + 3), v * 3);
    });
  }

  /** Out of the surface at each rim corner, evened out over the rim round it. */
  private wayOut(): Float32Array {
    const { index } = this.tree;
    const count = this.rimCorner.length;
    const normalAt = (v: number): Vec3 => [this.normals[v * 3] ?? 0, this.normals[v * 3 + 1] ?? 0, this.normals[v * 3 + 2] ?? 0];
    const sides: [number, number][] = [];
    let ways = new Float32Array(count * 3);
    this.rimSide.forEach((marked, i) => {
      if (!marked) return;
      const [a, b] = [index[i] ?? 0, index[i % 3 === 2 ? i - 2 : i + 1] ?? 0];
      sides.push([a, b]);
      const out = cross(sub(this.tree.at(b), this.tree.at(a)), unit(add(normalAt(a), normalAt(b))));
      for (const v of [a, b]) for (const k of [0, 1, 2] as const) ways[v * 3 + k] = (ways[v * 3 + k] ?? 0) + out[k];
    });
    for (let round = 0; round < CALM; round += 1) {
      const next = ways.slice();
      for (const [a, b] of sides)
        for (let k = 0; k < 3; k += 1) {
          next[a * 3 + k] = (next[a * 3 + k] ?? 0) + (ways[b * 3 + k] ?? 0) / 2;
          next[b * 3 + k] = (next[b * 3 + k] ?? 0) + (ways[a * 3 + k] ?? 0) / 2;
        }
      ways = next.map((value) => value / 2);
    }
    this.rimCorner.forEach((marked, v) => {
      if (!marked) return;
      const [way, n]: [Vec3, Vec3] = [[ways[v * 3] ?? 0, ways[v * 3 + 1] ?? 0, ways[v * 3 + 2] ?? 0], normalAt(v)];
      ways.set(unit(add(way, n, -dot(way, n))), v * 3);
    });
    return ways;
  }

  box(): { low: Vec3; high: Vec3 } {
    const low: Vec3 = [Infinity, Infinity, Infinity];
    const high: Vec3 = [-Infinity, -Infinity, -Infinity];
    for (const v of this.tree.index)
      this.tree.at(v).forEach((value, k) => {
        low[k as 0 | 1 | 2] = Math.min(low[k as 0 | 1 | 2], value);
        high[k as 0 | 1 | 2] = Math.max(high[k as 0 | 1 | 2], value);
      });
    return { low, high };
  }

  /** The nearest place of the sheet, the way it faces there, and whether that is on its rim. */
  private foot(p: Vec3, most: number): { at: Vec3; away: Vec3; n: Vec3; onRim: boolean } | null {
    const near = this.tree.near(p, most);
    if (!near) return null;
    const { index } = this.tree;
    const corner = [0, 1, 2].map((k) => index[near.triangle * 3 + k] ?? 0) as Vec3;
    const [a, b, c] = this.tree.corners(near.triangle);
    // How much of each corner the place is.
    const [u, v, w] = [sub(b, a), sub(c, a), sub(near.at, a)];
    const [uu, uv, vv, wu, wv] = [dot(u, u), dot(u, v), dot(v, v), dot(w, u), dot(w, v)];
    const det = uu * vv - uv * uv || 1;
    const [second, third] = [(vv * wu - uv * wv) / det, (uu * wv - uv * wu) / det];
    const share: Vec3 = [1 - second - third, second, third];
    let n: Vec3 = [0, 0, 0];
    corner.forEach((at, k) => {
      n = add(n, [this.normals[at * 3] ?? 0, this.normals[at * 3 + 1] ?? 0, this.normals[at * 3 + 2] ?? 0], share[k as 0 | 1 | 2]);
    });
    const edge = 1e-3;
    const onRim = ([0, 1, 2] as const).some((k) => (share[((k + 2) % 3) as 0 | 1 | 2] < edge && this.rimSide[near.triangle * 3 + k] === 1) || (share[k] > 1 - edge && this.rimCorner[corner[k]] === 1));
    return { at: near.at, away: sub(p, near.at), n: unit(n), onRim };
  }

  /** Lays places along the rim into cells of `size`. */
  private layRim(size: number): void {
    this.rim = new Map();
    const { index } = this.tree;
    this.rimSide.forEach((marked, i) => {
      if (!marked) return;
      const [from, to] = [index[i] ?? 0, index[i % 3 === 2 ? i - 2 : i + 1] ?? 0];
      const [a, b] = [this.tree.at(from), this.tree.at(to)];
      const [first, last] = [from, to].map((v): Vec3 => [this.outwards[v * 3] ?? 0, this.outwards[v * 3 + 1] ?? 0, this.outwards[v * 3 + 2] ?? 0]) as [Vec3, Vec3];
      const parts = Math.max(1, Math.ceil(norm(sub(b, a)) / (size / 6)));
      for (let k = 0; k < parts; k += 1) {
        const p = add(a, sub(b, a), k / parts);
        const place = { p, out: unit(add(first, sub(last, first), k / parts)) };
        const key = cellOf(...(p.map((value) => Math.floor(value / size)) as Vec3));
        const list = this.rim.get(key);
        if (list) list.push(place);
        else this.rim.set(key, [place]);
      }
    });
  }

  /** The nearest place of the rim, if it is within `size`. */
  private atRim(p: Vec3, size: number): (RimPlace & { far: number }) | null {
    let least: (RimPlace & { far: number }) | null = null;
    const [x, y, z] = p.map((value) => Math.floor(value / size)) as Vec3;
    for (let i = -1; i < 2; i += 1)
      for (let j = -1; j < 2; j += 1)
        for (let k = -1; k < 2; k += 1)
          for (const place of this.rim.get(cellOf(x + i, y + j, z + k)) ?? []) {
            const far = norm(sub(place.p, p));
            if (far < (least?.far ?? size)) least = { ...place, far };
          }
    return least;
  }

  /** What `layered` draws the wall from: below zero within it. */
  field(step: number, thickness: number, way: 1 | -1): Parameters<typeof layered> {
    const reach = thickness + 2 * step;
    const { low, high } = this.box();
    const origin = low.map((value) => value - reach - 2 * step) as Vec3;
    const counts = high.map((value, k) => Math.ceil((value + reach + 2 * step - (origin[k] ?? 0)) / step) + 1) as Vec3;
    const [nx, ny, nz] = counts;
    // Distances are worked out only round the scan's own triangles.
    const near = new Uint8Array(nx * ny * nz);
    for (let t = 0; t < this.tree.index.length / 3; t += 1) {
      const corners = this.tree.corners(t);
      const edge = (most: typeof Math.min, k: 0 | 1 | 2) => most(corners[0][k], corners[1][k], corners[2][k]);
      const from = ([0, 1, 2] as const).map((k) => Math.ceil((edge(Math.min, k) - reach - origin[k]) / step)) as Vec3;
      const to = ([0, 1, 2] as const).map((k) => Math.floor((edge(Math.max, k) + reach - origin[k]) / step)) as Vec3;
      for (let z = from[2]; z <= to[2]; z += 1) for (let y = from[1]; y <= to[1]; y += 1) near.fill(1, from[0] + nx * (y + ny * z), to[0] + 1 + nx * (y + ny * z));
    }
    const soft = 2 * step;
    this.layRim(soft);
    const at = (p: Vec3): number => {
      const foot = this.foot(p, reach);
      if (!foot) return FAR;
      const { away, n, onRim } = foot;
      const height = dot(away, n) * way;
      // Along a crease the way there is not the way it faces; the distance still is the thickness.
      const far = onRim ? height : Math.sign(height) * norm(away);
      // Under a noisy surface the nearest place is often one of the rim although the point is not past it.
      const rim = this.atRim(foot.at, soft);
      const beside = rim ? dot(sub(p, rim.p), rim.out) : -soft;
      return Math.max(-far, far - thickness, beside);
    };
    return [
      { origin, counts, step },
      (z) => {
        const layer = new Float32Array(nx * ny).fill(FAR);
        for (let i = 0; i < layer.length; i += 1) if (near[i + z * nx * ny]) layer[i] = at([origin[0] + (i % nx) * step, origin[1] + Math.floor(i / nx) * step, origin[2] + z * step]);
        return layer;
      },
    ];
  }

  /** The scan's colours where the wall's surface is the scanned one, that of what is put back elsewhere. */
  colours({ positions }: ScanMesh, step: number): Float32Array {
    const { colors } = this.scan;
    const painted = new Float32Array(positions.length);
    for (let v = 0; v < positions.length; v += 3) {
      const near = this.tree.near([positions[v] ?? 0, positions[v + 1] ?? 0, positions[v + 2] ?? 0], step / 2);
      const from = near ? this.tree.corner(near.triangle, 0) * 3 : 0;
      painted.set(!near ? RESTORED : colors ? colors.subarray(from, from + 3) : [PLAIN, PLAIN, PLAIN], v);
    }
    return painted;
  }

  thinnest(mesh: ScanMesh, way: 1 | -1, step: number): ScanShell['least'] {
    const wall = new ScanSurfaceTree(mesh, true);
    const rim = 3 * step;
    this.layRim(rim);
    let least: ScanShell['least'] = { thickness: Infinity, at: [0, 0, 0] };
    for (const { p } of this.tree.sample(PLACES, 11)) {
      // At the rim the way through leaves by the side.
      if (this.atRim(p, rim)) continue;
      const foot = this.foot(p, step);
      if (!foot) continue;
      const into: Vec3 = [foot.n[0] * way, foot.n[1] * way, foot.n[2] * way];
      const through = wall.ahead(add(p, into, step), into);
      if (!through || through.distance + step >= least.thickness) continue;
      // Out by the side after all, where the sheet curls towards its rim.
      const beside = [step, 2 * step].some((past) => (this.atRim(this.foot(add(p, into, through.distance + past), Infinity)?.at ?? p, rim)?.far ?? rim) < step);
      if (!beside) least = { thickness: through.distance + step, at: p };
    }
    return least;
  }
}
