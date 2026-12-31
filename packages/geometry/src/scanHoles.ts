import type { ScanMesh } from './scan';
import { RESTORED } from './scanPutBack';
import { across, add, cross, dot, norm, solve, sub, unit, type Vec3 } from './scanVec';

/**
 * The holes of a scan, and their filling: a patch as fine as the rim, bent as the surface round the hole goes on, or eased
 * into it where that is no simple bend. What is filled was not scanned, so it has the colour of what was put back
 * (scanPutBack.ts) and is told to the assistant as that.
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
/** So many waves round a patch still ease it into its surroundings; more would follow the noise of its rim. */
const WAVES = 8;
/** A paraboloid the surroundings stray from by less than so many times their noise is what is missing: easing would only add the noise of the rim. */
const NOISE = 3;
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
  const beside = besideRims(mesh, holes);
  for (const hole of holes) {
    const { rings, places, polar, met } = disk(mesh, hole, around);
    const from = index.length;
    const first = positions.length / 3;
    for (const place of places) positions.push(...place);
    const numbered = [hole.rim, ...rings.slice(1).map((ring) => ring.map((k) => first + k))];
    for (let k = 1; k < numbered.length; k += 1) stitch(numbered[k - 1] ?? [], numbered[k] ?? [], index, k === 1 ? anglesOf(mesh, hole.rim) : null);
    const outside = [...new Set(hole.rim.flatMap((v) => beside.get(v) ?? []))].flatMap((t) => [...mesh.index.subarray(t * 3, t * 3 + 3)]);
    if (!met) eased(positions, [...index.slice(from), ...outside], hole.rim, first, polar);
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
function disk(mesh: ScanMesh, hole: ScanHole, around: Map<number, number[]>): { rings: number[][]; places: Vec3[]; polar: [number, number][]; met: boolean } {
  const { rim } = hole;
  const angles = anglesOf(mesh, rim);
  const corners = rim.map((v) => placeOf(mesh, v));
  // Each corner counts for its half of both sides.
  const arcs = angles.map((_, i) => ((angles[(i + 1) % angles.length] ?? 0) - (angles[(i - 1 + angles.length) % angles.length] ?? 0) + 4 * Math.PI) % (2 * Math.PI));
  const bend = bendAt(mesh, hole, around);
  const heights = corners.map((p) => bend.height(p));
  const step = (2 * Math.PI) / Math.min(STEPS, Math.max(6, rim.length));
  const places: Vec3[] = [];
  const polar: [number, number][] = [];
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
        polar.push([r, at]);
        places.push(add(even, bend.up, bend.height(even) - height / all));
        return places.length - 1;
      }),
    );
    if (middle) return { rings, places, polar, met: bend.met };
  }
}

/** The triangles at each corner of the rims. */
function besideRims({ index }: ScanMesh, holes: ScanHole[]): Map<number, number[]> {
  const beside = new Map<number, number[]>(holes.flatMap(({ rim }) => rim.map((v) => [v, []])));
  index.forEach((v, i) => beside.get(v)?.push(Math.floor(i / 3)));
  return beside;
}

/** The shapes a patch is eased by, none of which moves its rim: waves round it times bows from its rim to its middle. */
function shapesAt(r: number, at: number, waves: number): number[] {
  const shapes: number[] = [];
  const x = 2 * r * r - 1;
  for (let wave = 0; wave <= waves; wave += 1) {
    const high = (1 - r * r) * r ** wave;
    // Legendre's polynomials: powers would be too much alike to be told apart.
    for (const bow of [1, x, (3 * x * x - 1) / 2, (5 * x * x * x - 3 * x) / 2]) {
      shapes.push(high * bow * Math.cos(wave * at));
      if (wave > 0) shapes.push(high * bow * Math.sin(wave * at));
    }
  }
  return shapes;
}

/**
 * Eases a patch into the surface round it, so that it goes on without a kink and bends as little as it can: the smooth filling
 * of Liepa (2003), here by a few even shapes, which is quick and leaves the noise of the rim behind. `triangles`: the
 * patch's and those outside at its rim; its own places start at `first`, and `polar` says where on the disk they lie.
 */
function eased(positions: number[], triangles: number[], rim: number[], first: number, polar: [number, number][]): void {
  const waves = Math.min(WAVES, Math.floor(rim.length / 4));
  const shapes = polar.map(([r, at]) => shapesAt(r, at, waves));
  const count = shapes[0]?.length ?? 0;
  const place = (v: number): Vec3 => [positions[v * 3] ?? 0, positions[v * 3 + 1] ?? 0, positions[v * 3 + 2] ?? 0];
  // How much each corner stands out of those round it (cotangent weights): in the shapes first, then in the places.
  const rows = new Map<number, { row: Float64Array; area: number }>();
  for (const v of [...rim, ...polar.map((_, i) => first + i)]) rows.set(v, { row: new Float64Array(count + 3), area: 0 });
  const pull = (v: number, by: number, weight: number) => {
    const line = rows.get(v);
    if (!line) return;
    const [own, other] = [shapes[v - first], shapes[by - first]];
    if (own || other) for (let k = 0; k < count; k += 1) line.row[k] = (line.row[k] ?? 0) + weight * ((other?.[k] ?? 0) - (own?.[k] ?? 0));
    sub(place(by), place(v)).forEach((value, k) => (line.row[count + k] = (line.row[count + k] ?? 0) + weight * value));
  };
  for (let i = 0; i < triangles.length; i += 3)
    for (let k = 0; k < 3; k += 1) {
      const [a, b, c] = [triangles[i + k] ?? 0, triangles[i + ((k + 1) % 3)] ?? 0, triangles[i + ((k + 2) % 3)] ?? 0];
      const [x, y] = [sub(place(b), place(a)), sub(place(c), place(a))];
      const twice = norm(cross(x, y)) || 1e-12;
      const weight = Math.max(-3, Math.min(8, dot(x, y) / twice)) / 2;
      pull(b, c, weight);
      pull(c, b, weight);
      const line = rows.get(a);
      if (line) line.area += twice / 6;
    }
  const matrix = Array.from({ length: count }, () => new Array<number>(count).fill(0));
  const right = [0, 1, 2].map(() => new Array<number>(count).fill(0));
  for (const { row, area } of rows.values())
    matrix.forEach((line, k) => {
      const own = (row[k] ?? 0) / (area || 1e-12);
      if (own === 0) return;
      for (let j = k; j < count; j += 1) line[j] = (line[j] ?? 0) + own * (row[j] ?? 0);
      right.forEach((side, axis) => (side[k] = (side[k] ?? 0) - own * (row[count + axis] ?? 0)));
    });
  // Brought to one size, and held a little where a small patch cannot tell two shapes apart.
  const size = matrix.map((line, k) => Math.sqrt(line[k] ?? 0) || 1);
  const even = matrix.map((line, k) => line.map((value, j) => (j < k ? (matrix[j]?.[k] ?? 0) : value) / ((size[k] ?? 1) * (size[j] ?? 1)) + (j === k ? 1e-6 : 0)));
  right.forEach((side, axis) => {
    const much = solve(even, side.map((value, k) => value / (size[k] ?? 1)));
    if (much) shapes.forEach((shape, i) => { const at = (first + i) * 3 + axis; positions[at] = shape.reduce((sum, value, k) => sum + (value * (much[k] ?? 0)) / (size[k] ?? 1), positions[at] ?? 0); });
  });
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

/** How far places stand out of those round them along `up`: a scanner's noise, in mm. */
function noiseAlong(mesh: ScanMesh, places: Set<number>, around: Map<number, number[]>, up: Vec3): number {
  let [sum, count] = [0, 0];
  for (const v of places) {
    const beside = around.get(v) ?? [];
    // At the rim those beyond are missing.
    if (beside.length < 4) continue;
    const mean = beside.reduce((all, u) => all + dot(sub(placeOf(mesh, u), placeOf(mesh, v)), up), 0) / beside.length;
    sum += mean ** 2 / (1 + 1 / beside.length);
    count += 1;
  }
  return Math.sqrt(sum / (count || 1));
}

/** How the surface round a hole bends over it: a paraboloid through a band of a sixth of its width, flat where none fits; `met` where only noise strays from it. */
function bendAt(mesh: ScanMesh, hole: ScanHole, around: Map<number, number[]>): { up: Vec3; height: (p: Vec3) => number; met: boolean } {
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
  if (!fit || strays > hole.width * 0.05) return { up, height: () => 0, met: false };
  return { up, height: (p) => height(sub(p, hole.centre)), met: strays < NOISE * noiseAlong(mesh, band, around, up) };
}
