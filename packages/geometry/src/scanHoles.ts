import type { ScanMesh } from './scan';
import { RESTORED } from './scanPutBack';
import { across, add, dot, norm, solve, sub, unit, type Vec3 } from './scanVec';

/**
 * The holes of a scan, and their filling: a patch as fine as the rim, bent as the surface round the hole goes on. What is
 * filled was not scanned, so it has the colour of what was put back (scanPutBack.ts) and is told to the assistant as that.
 */

export interface ScanHole {
  /** The corners round it, in the order the triangles beside it run. */
  rim: number[];
  /** All the way round, in mm. */
  length: number;
  /** Its widest, in mm. */
  width: number;
  centre: Vec3;
}

/** A rim longer than this share of the scan's size is a side that was not scanned, as where the part stood: no hole to fill. */
const OPEN = 1.2;
/** The most steps round a rim: more only make more triangles. */
const STEPS = 400;
/** What a scan without colours is painted beside what was filled. */
const PLAIN = 0.4;

const placeOf = ({ positions }: Pick<ScanMesh, 'positions'>, v: number): Vec3 => [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];

/** The holes, widest first, and how many sides are open instead. */
export function holesOf(mesh: ScanMesh): { holes: ScanHole[]; open: number } {
  const { index } = mesh;
  const count = mesh.positions.length / 3;
  const sides = new Map<number, number>();
  const low: Vec3 = [Infinity, Infinity, Infinity];
  const high: Vec3 = [-Infinity, -Infinity, -Infinity];
  index.forEach((a, i) => {
    const b = index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
    // A side whose other way is there too is no rim.
    if (!sides.delete(b * count + a)) sides.set(a * count + b, a);
    const p = placeOf(mesh, a);
    for (const k of [0, 1, 2] as const) {
      low[k] = Math.min(low[k], p[k]);
      high[k] = Math.max(high[k], p[k]);
    }
  });
  const next = new Map<number, number[]>();
  for (const [key, a] of sides) {
    const list = next.get(a);
    if (list) list.push(key % count);
    else next.set(a, [key % count]);
  }
  const size = norm(sub(high, low));
  const holes: ScanHole[] = [];
  let open = 0;
  for (const start of next.keys()) {
    const way: number[] = [];
    const seen = new Map<number, number>();
    for (let v: number | undefined = start; v !== undefined; v = next.get(v)?.pop()) {
      const before = seen.get(v);
      if (before === undefined) {
        seen.set(v, way.length);
        way.push(v);
        continue;
      }
      // Two holes that touch at a corner: what closed here is one of them.
      const rim = way.splice(before);
      for (const u of rim) seen.delete(u);
      const hole = rim.length > 2 ? holeOf(mesh, rim) : null;
      if (hole && hole.length > OPEN * size) open += 1;
      else if (hole) holes.push(hole);
      seen.set(v, way.length);
      way.push(v);
    }
  }
  return { holes: holes.sort((a, b) => b.width - a.width), open };
}

function holeOf(mesh: ScanMesh, rim: number[]): ScanHole {
  const places = rim.map((v) => placeOf(mesh, v));
  const centre = places.reduce<Vec3>((sum, p) => add(sum, p, 1 / places.length), [0, 0, 0]);
  const length = places.reduce((sum, p, i) => sum + norm(sub(places[(i + 1) % places.length] ?? p, p)), 0);
  return { rim, length, width: 2 * Math.max(...places.map((p) => norm(sub(p, centre)))), centre };
}

/** The scan with `holes` filled. */
export function filledHoles(mesh: ScanMesh, holes: ScanHole[]): ScanMesh {
  const around = neighbours(mesh);
  const positions = [...mesh.positions];
  const index = [...mesh.index];
  for (const hole of holes) {
    const { rings, places } = disk(mesh, hole, around);
    const first = positions.length / 3;
    for (const place of places) positions.push(...place);
    const numbered = [hole.rim, ...rings.slice(1).map((ring) => ring.map((k) => first + k))];
    for (let k = 1; k < numbered.length; k += 1) stitch(numbered[k - 1] ?? [], numbered[k] ?? [], index, k === 1 ? anglesOf(mesh, hole.rim) : null);
  }
  const colors = new Float32Array(positions.length);
  if (mesh.colors) colors.set(mesh.colors);
  else colors.fill(PLAIN);
  for (let v = mesh.positions.length; v < colors.length; v += 3) colors.set(RESTORED, v);
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index), colors };
}

/** Where each corner of a rim lies on a circle it is stretched to: by the way along it. */
function anglesOf(mesh: ScanMesh, rim: number[]): number[] {
  const angles: number[] = [];
  let way = 0;
  rim.forEach((v, i) => {
    angles.push(way);
    way += norm(sub(placeOf(mesh, rim[(i + 1) % rim.length] ?? v), placeOf(mesh, v)));
  });
  return angles.map((angle) => (angle / (way || 1)) * 2 * Math.PI);
}

/** The places within a hole, on rings that get smaller towards its middle; `rings` number them, the first stands for the rim. */
function disk(mesh: ScanMesh, hole: ScanHole, around: Map<number, number[]>): { rings: number[][]; places: Vec3[] } {
  const { rim } = hole;
  const angles = anglesOf(mesh, rim);
  const corners = rim.map((v) => placeOf(mesh, v));
  // Each corner counts for its half of both sides.
  const arcs = angles.map((_, i) => ((angles[(i + 1) % angles.length] ?? 0) - (angles[(i - 1 + angles.length) % angles.length] ?? 0) + 4 * Math.PI) % (2 * Math.PI));
  const bend = bendAt(mesh, hole, around);
  const heights = corners.map((p) => bend.height(p));
  const step = (2 * Math.PI) / Math.min(STEPS, Math.max(6, rim.length));
  const places: Vec3[] = [];
  const rings: number[][] = [[]];
  for (let radius = 1 - step * 0.9; ; radius -= step * 0.9) {
    const middle = radius < step * 0.6;
    const count = middle ? 1 : Math.max(3, Math.round((2 * Math.PI * radius) / step));
    rings.push(
      Array.from({ length: count }, (_, i) => {
        const [r, at] = [middle ? 0 : radius, (i / count) * 2 * Math.PI];
        // Poisson's formula: the even surface held by the rim. On it the bend of the surroundings, less what the rim has of it already.
        let even: Vec3 = [0, 0, 0];
        let height = 0;
        let all = 0;
        corners.forEach((p, k) => {
          const weight = ((arcs[k] ?? 0) * (1 - r * r)) / (1 - 2 * r * Math.cos(at - (angles[k] ?? 0)) + r * r);
          even = add(even, p, weight);
          height += (heights[k] ?? 0) * weight;
          all += weight;
        });
        even = [even[0] / all, even[1] / all, even[2] / all];
        places.push(add(even, bend.up, bend.height(even) - height / all));
        return places.length - 1;
      }),
    );
    if (middle) return { rings, places };
  }
}

/** Joins two rings with triangles; `angles` where the outer one is the rim, whose corners lie unevenly. */
function stitch(outer: number[], inner: number[], index: number[], angles: number[] | null): void {
  const outerAt = (i: number) => (angles ? (angles[i % outer.length] ?? 0) + (i >= outer.length ? 2 * Math.PI : 0) : (i / outer.length) * 2 * Math.PI);
  const innerAt = (i: number) => (i / inner.length) * 2 * Math.PI;
  const put = (a = 0, b = 0, c = 0) => index.push(a, b, c);
  let [i, j] = [0, 0];
  // The patch runs against the triangles outside.
  while (i < outer.length || (inner.length > 1 && j < inner.length)) {
    const outerFirst = i < outer.length && (inner.length === 1 || j >= inner.length || outerAt(i) + outerAt(i + 1) <= innerAt(j) + innerAt(j + 1));
    if (outerFirst) {
      put(outer[(i + 1) % outer.length], outer[i % outer.length], inner[j % inner.length]);
      i += 1;
    } else {
      put(inner[j % inner.length], inner[(j + 1) % inner.length], outer[i % outer.length]);
      j += 1;
    }
  }
}

function neighbours({ index }: ScanMesh): Map<number, number[]> {
  const around = new Map<number, number[]>();
  index.forEach((a, i) => {
    const b = index[i % 3 === 2 ? i - 2 : i + 1] ?? 0;
    const list = around.get(a);
    if (list) list.push(b);
    else around.set(a, [b]);
  });
  return around;
}

/** How the surface round a hole bends over it: a paraboloid through a band of a sixth of its width; flat where none fits. */
function bendAt(mesh: ScanMesh, hole: ScanHole, around: Map<number, number[]>): { up: Vec3; height: (p: Vec3) => number } {
  const reach = 0.65 * hole.width;
  const band = new Set(hole.rim);
  for (const v of band) for (const next of around.get(v) ?? []) if (band.size < 20_000 && norm(sub(placeOf(mesh, next), hole.centre)) < reach) band.add(next);
  const places = [...band].map((v) => sub(placeOf(mesh, v), hole.centre));
  // Across the hole: the rim's area as a vector.
  const rim = hole.rim.map((v) => sub(placeOf(mesh, v), hole.centre));
  const up = unit(rim.reduce<Vec3>((sum, p, i) => { const q = rim[(i + 1) % rim.length] ?? p; return add(sum, [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]); }, [0, 0, 0]));
  const [u, v] = across(up);
  const terms = (p: Vec3) => { const [x, y] = [dot(p, u) / reach, dot(p, v) / reach]; return [1, x, y, x * x, x * y, y * y]; };
  const form = Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_value, c): number => (r === c ? 1e-6 : 0)));
  const right = [0, 0, 0, 0, 0, 0];
  for (const p of places) {
    const row = terms(p);
    form.forEach((line, r) => {
      row.forEach((value, c) => (line[c] = (line[c] ?? 0) + (row[r] ?? 0) * value));
      right[r] = (right[r] ?? 0) + (row[r] ?? 0) * dot(p, up);
    });
  }
  const fit = places.length > 12 ? solve(form, right) : null;
  const height = (p: Vec3) => (fit ? terms(p).reduce((sum, value, k) => sum + value * (fit[k] ?? 0), 0) : 0);
  const strays = Math.sqrt(places.reduce((sum, p) => sum + (height(p) - dot(p, up)) ** 2, 0) / places.length);
  // Round an edge or a corner no paraboloid says what is missing.
  return fit && strays < hole.width * 0.05 ? { up, height: (p) => height(sub(p, hole.centre)) } : { up, height: () => 0 };
}
