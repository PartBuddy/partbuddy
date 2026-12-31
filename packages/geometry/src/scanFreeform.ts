import type { ScanMesh } from './scan';
import { scanDeviation, type ScanDeviation } from './scanDeviation';
import { sectionOf, type ScanOutline } from './scanSection';
import type { ScanSurfaceTree } from './scanSurface';
import { across, add, cross, dot, norm, solve, sub, unit, type Vec3 } from './scanVec';

/**
 * A free form of a scan (a grip, a knob, a limb) as rings to loft a body through: from a clicked place the outline across it
 * is followed both ways, square to its own course or to a fixed axis, until the form ends, parts or steps. Of the many cuts
 * only those are kept that a smooth surface needs.
 */

type Point = [number, number];
/** One section to draw: a plane and the points a closed smooth curve runs through on it. */
export interface FreeformRing {
  origin: Vec3;
  x: Vec3;
  y: Vec3;
  points: Point[];
}
/**
 * Why the form was followed no further: it `ends`, it `parts` into several or meets another, its outline jumps at a `step`,
 * a `hole` of the scan opens it, it comes round to where it began (`ring`), or the user `cut` it there.
 */
export type FreeformEnd = 'ends' | 'parts' | 'step' | 'hole' | 'ring' | 'cut';
export interface Freeform {
  rings: FreeformRing[];
  /** Along its middle in mm: the whole form as followed, and the stretch taken of it. */
  length: number;
  from: number;
  to: number;
  ends: [FreeformEnd, FreeformEnd];
  /** Where a bore or slot runs through it, in mm along the form: the surface closes over them. */
  bridged: { from: number; to: number }[];
  /** The surface the rings make, near to what the CAD kernel lofts: for a preview. */
  mesh: Pick<ScanMesh, 'positions' | 'index'>;
  /** The scan's triangles the form stands for, and how far they lie from `mesh`. */
  part: Uint32Array;
  off: ScanDeviation | null;
}
export interface FreeformOptions {
  /** Cut across this axis everywhere (0 x, 1 y, 2 z) instead of square to the form's own course. */
  axis?: 0 | 1 | 2;
  /** The stretch to take, in mm along the form. */
  from?: number;
  to?: number;
  /** Only the rings spread evenly: where the kernel refuses the closer ones, it takes these. */
  calm?: boolean;
}

/** The kernel's time grows fast with sections and points: 20 of 24 take 4 s, 24 of 48 and 50 of 32 take a minute (SolidCraft 0.77.0). */
const MOST_RINGS = 20;
/** Rings are added until the surface follows every cut this closely (mm): below the noise of a scan. */
const CLOSE = 0.08;
/** So many rings are spread evenly, and no two lie nearer than this share of the length: they would only follow the noise. */
const SPREAD = 9;
const LEAST_GAP = 0.02;
/** The points of a ring; more only where an outline needs them. */
const RING_POINTS = [16, 24, 32] as const;
/** Steps along the form, as a share of its radius there. */
const STRIDE = 0.2;
const LEAST_STEP = 0.12;
/** The outline's area may change by this factor from one step to the next; more at the smallest step is a jump. */
const JUMP = 1.3;
/** A form that has shrunk to this share of its widest radius is at its end. */
const TIP = 0.35;
/** Narrower than this share of the area round about it is the dome of an end, whose centres say nothing about the course. */
const DOME = 0.6;
/** The same close to an end, where a cut that leans runs out through the end face and pulls its centre aside. */
const RUN_OUT = 0.85;
/** Such a cut whose centre lies this far off the course, as a share of the radius, is left out: a loft folds over it. */
const ASIDE = 0.25;
/** An outline open by more than this share of its length has a hole in it. */
const OPEN = 0.1;
/** A bore or slot across the form is passed over when the outline goes on after it within so many radii. */
const BRIDGE = 2.5;
/** Meanwhile what is left of the form may stand out of the outlines before and after by this factor. */
const BESIDE = 1.15;
/** So deep (mm) below the surface the scan belongs to the bore's wall. */
const BORE_WALL = 0.3;
/** Beside a bore or a fork the outline is notched first: longer round for its area than it was, by this factor. Such cuts are left out. */
const NOTCHED = 1.1;
/** So many cuts back it is compared, and taken back at the most. */
const LATELY = 20;
/** Waves kept of an outline, per point of the ring: finer ones are the noise of the scan. */
const WAVES = 0.4;
const SAMPLES = 192;

interface Station {
  c: Vec3;
  d: Vec3;
  /** The outline in the plane's own coordinates round `c`, evenly spaced, anticlockwise. */
  x: Vec3;
  y: Vec3;
  outline: Point[];
  area: number;
  /** The one before it lies on the other side of a bore or slot. */
  bridged?: true;
}

const radiusOf = (area: number) => Math.sqrt(area / Math.PI);

/** Where the plane through `o` meets the scan, in the coordinates `x`, `y` round `o`. */
function cutAt(tree: ScanSurfaceTree, o: Vec3, x: Vec3, y: Vec3): ScanOutline[] {
  const d = cross(x, y);
  const places = new Map<number, number>();
  const positions: number[] = [];
  const index = tree.crossing(o, d).flatMap((t) =>
    [0, 1, 2].map((k) => {
      const v = tree.corner(t, k);
      let place = places.get(v);
      if (place === undefined) {
        places.set(v, (place = places.size));
        const away = sub(tree.at(v), o);
        positions.push(dot(away, x), dot(away, y), dot(away, d));
      }
      return place;
    }),
  );
  return sectionOf({ positions: Float32Array.from(positions), index: Uint32Array.from(index), colors: null }, 2, 0);
}

function areaOf(points: Point[]): { area: number; centre: Point } {
  let [area, u, v] = [0, 0, 0];
  points.forEach(([a, b], i) => {
    const [c, e] = points[(i + 1) % points.length] ?? [a, b];
    const part = a * e - c * b;
    area += part / 2;
    u += ((a + c) * part) / 6;
    v += ((b + e) * part) / 6;
  });
  return { area, centre: area === 0 ? [0, 0] : [u / area, v / area] };
}

/** `count` places evenly along a closed line. */
function evenly(points: Point[], count: number): Point[] {
  const ring = [...points, points[0] ?? [0, 0]];
  const along = [0];
  for (let i = 1; i < ring.length; i += 1) along.push((along[i - 1] ?? 0) + Math.hypot((ring[i]?.[0] ?? 0) - (ring[i - 1]?.[0] ?? 0), (ring[i]?.[1] ?? 0) - (ring[i - 1]?.[1] ?? 0)));
  const whole = along.at(-1) ?? 0;
  let i = 1;
  return Array.from({ length: count }, (_, k) => {
    const wanted = (whole * k) / count;
    while (i < ring.length - 1 && (along[i] ?? 0) < wanted) i += 1;
    const a: Point = ring[i - 1] ?? [0, 0];
    const b: Point = ring[i] ?? a;
    const w = (wanted - (along[i - 1] ?? 0)) / ((along[i] ?? 0) - (along[i - 1] ?? 0) || 1);
    return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
  });
}

type Found = { station: Station } | { why: FreeformEnd };

/** The outline round `o`, or the one nearest to it; `last` says how large it was a step before. */
function stationAt(tree: ScanSurfaceTree, o: Vec3, d: Vec3, frame: Vec3, last?: Station): Found {
  const x = unit(add(frame, d, -dot(frame, d)));
  const y = cross(d, x);
  const reach = last ? radiusOf(last.area) : Infinity;
  const all = cutAt(tree, o, x, y)
    .filter(({ points }) => points.length > 5)
    .map((outline) => ({ ...outline, ...areaOf(outline.points), near: Math.min(...outline.points.map(([u, v]) => Math.hypot(u, v))) }));
  const whole = all.filter(({ closed, length, points }) => {
    const [first, end] = [points[0], points.at(-1)];
    return closed || (first && end && Math.hypot(first[0] - end[0], first[1] - end[1]) < OPEN * length);
  });
  const away = ({ centre }: { centre: Point }) => Math.hypot(...centre);
  const best = last ? whole.sort((a, b) => away(a) - away(b))[0] : whole.sort((a, b) => a.near - b.near)[0];
  if (!best) return { why: all.some(({ near }) => near < reach * 1.5) ? 'hole' : 'ends' };
  if (last) {
    const area = Math.abs(best.area);
    const beside = whole.filter((outline) => outline !== best && away(outline) < reach * 1.2 && Math.abs(outline.area) > last.area * 0.03).length > 0;
    if (area > last.area * JUMP) return { why: 'parts' };
    if (away(best) > reach) return { why: 'ends' };
    if (area < last.area / JUMP || away(best) > reach * 0.35) return { why: beside ? 'parts' : 'step' };
  }
  const round = best.area < 0 ? best.points.slice().reverse() : best.points;
  const [u, v] = best.centre;
  return { station: { c: add(add(o, x, u), y, v), d, x, y, area: Math.abs(best.area), outline: evenly(round.map(([a, b]) => [a - u, b - v]), SAMPLES) } };
}

/** The way the form runs at the clicked place: the cut through it with the least area is square to it. */
function courseAt(tree: ScanSurfaceTree, p: Vec3, n: Vec3): Station | null {
  const [a, b] = across(n);
  let best: Station | null = null;
  for (let k = 0; k < 24; k += 1) {
    const angle = (k * Math.PI) / 24;
    const d = unit(add([a[0] * Math.cos(angle), a[1] * Math.cos(angle), a[2] * Math.cos(angle)], b, Math.sin(angle)));
    const found = stationAt(tree, p, d, n);
    if ('station' in found && (!best || found.station.area < best.area)) best = found.station;
  }
  return best;
}

/** How long an outline is for the area in it: least for a circle, more with every notch. */
const ragged = ({ outline, area }: Station) => outline.reduce((sum, [u, v], i) => { const [a, b] = outline[(i + 1) % outline.length] ?? [u, v]; return sum + Math.hypot(a - u, b - v); }, 0) ** 2 / area;
/** The last cuts without the notched ones. */
function unnotched(stations: Station[]): Station[] {
  const lately = stations.slice(-LATELY).map(ragged);
  const smooth = Math.min(...lately) * NOTCHED;
  let most = stations.length;
  while (most > 1 && (lately[most - 1 - Math.max(0, stations.length - LATELY)] ?? 0) > smooth) most -= 1;
  return stations.slice(0, most);
}

/** How far the outline reaches from the middle of its plane. */
const spreadOf = (outline: Point[]) => Math.max(...outline.map(([u, v]) => Math.hypot(u, v)));

/** The form beyond a bore or slot that runs through it after `last`: as thick as before, and nothing wider between. */
function pastBore(tree: ScanSurfaceTree, last: Station, d: Vec3, way: 1 | -1): Station | null {
  const radius = radiusOf(last.area);
  const step = Math.max(LEAST_STEP, radius * STRIDE);
  let widest = 0;
  let broken = false;
  for (let gone = step; gone < radius * BRIDGE; gone += step) {
    const o = add(last.c, d, way * gone);
    const found = stationAt(tree, o, d, last.x, last);
    // A step past the bore's edge: right at it the outline still has its notch.
    broken ||= 'why' in found;
    if ('station' in found && broken) {
      const on = stationAt(tree, add(found.station.c, d, way * step), d, last.x, found.station);
      const sound = (cut: Found, before: Station): cut is { station: Station } => 'station' in cut && ragged(cut.station) < ragged(before) * NOTCHED;
      if (sound(on, last) && widest < Math.max(spreadOf(last.outline), spreadOf(on.station.outline)) * BESIDE) {
        // It has to run on from there, or this is only a place between two cavities.
        const beyond = stationAt(tree, add(on.station.c, d, way * radius), d, last.x);
        if (sound(beyond, on.station) && Math.abs(Math.log(beyond.station.area / on.station.area)) < Math.log(JUMP)) return { ...on.station, bridged: true };
      }
      continue;
    }
    // Pieces of the form beside the bore; what lies apart from it is no part of it.
    const pieces = cutAt(tree, o, last.x, last.y).filter(({ points }) => Math.min(...points.map(([u, v]) => Math.hypot(u, v))) < spreadOf(last.outline));
    if (pieces.length === 0) return null;
    widest = Math.max(widest, ...pieces.map(({ points }) => spreadOf(points)));
  }
  return null;
}

/** Follows the form one way from `first`. */
function followed(tree: ScanSurfaceTree, first: Station, way: 1 | -1, fixed: boolean): { stations: Station[]; why: FreeformEnd } {
  let stations = [first];
  let widest = first.area;
  let gone = 0;
  for (;;) {
    const last = stations.at(-1) ?? first;
    const radius = radiusOf(last.area);
    let step = Math.max(LEAST_STEP, radius * STRIDE);
    // The way it went lately: a single centre jumps with the noise.
    const before = stations[Math.max(0, stations.length - 5)] ?? first;
    const lately = sub(last.c, before.c);
    const d = fixed || last.area < widest * DOME || norm(lately) < radius * 0.4 ? last.d : unit(add(last.d, unit(lately), way));
    let found = stationAt(tree, add(last.c, d, way * step), d, last.x, last);
    while ('why' in found && step > LEAST_STEP) {
      step = Math.max(LEAST_STEP, step / 2);
      found = stationAt(tree, add(last.c, d, way * step), d, last.x, last);
    }
    if ('why' in found) {
      const whole = found.why === 'ends' ? stations : unnotched(stations);
      const past = pastBore(tree, whole.at(-1) ?? first, whole.length < stations.length ? (whole.at(-1) ?? first).d : d, way);
      if (past) {
        stations = [...whole, past];
        gone += norm(sub(past.c, last.c));
        continue;
      }
      // A blunt end jumps too, but nothing comes after it.
      const beyond = found.why === 'step' ? stationAt(tree, add(last.c, d, way * radius), d, last.x) : found;
      const why = 'why' in beyond ? beyond.why : found.why;
      return { stations: why === 'ends' ? stations : whole, why };
    }
    stations.push(found.station);
    widest = Math.max(widest, found.station.area);
    if (radiusOf(found.station.area) < TIP * radiusOf(widest)) return { stations, why: 'ends' };
    gone += step;
    if (gone > radius * 4 && norm(sub(found.station.c, first.c)) < radius * 0.5) return { stations: stations.slice(0, -3), why: 'ring' };
    if (stations.length > 2000) return { stations, why: 'cut' };
  }
}

/** Turns every cut square to the smoothed course of the centres round it. */
function squared(tree: ScanSurfaceTree, stations: Station[]): Station[] {
  const along = lengths(stations.map(({ c }) => c));
  const widest = Math.max(...stations.map(({ area }) => radiusOf(area)));
  const whole = along.at(-1) ?? 0;
  const domed = stations.map(({ area }, i) => area < (Math.min(along[i] ?? 0, whole - (along[i] ?? 0)) < widest * 1.5 ? RUN_OUT : DOME) * Math.max(...stations.map((other, k) => (Math.abs((along[k] ?? 0) - (along[i] ?? 0)) < widest * 1.5 ? other.area : 0))));
  const slopes = stations.map((station, i): Vec3 | null => {
    if (domed[i]) return null;
    const reach = Math.max(radiusOf(station.area), widest * 0.5) * 1.2;
    const round = stations.flatMap(({ c }, k) => (!domed[k] && Math.abs((along[k] ?? 0) - (along[i] ?? 0)) < reach ? [{ t: (along[k] ?? 0) - (along[i] ?? 0), c }] : []));
    if (round.length < 4) return null;
    // A parabola through the centres: its slope here is the course, at the ends as well.
    const sums = [0, 1, 2, 3, 4].map((power) => round.reduce((sum, { t }) => sum + t ** power, 0));
    const matrix = [0, 1, 2].map((row) => [0, 1, 2].map((column) => sums[row + column] ?? 0));
    const slope = ([0, 1, 2] as const).map((axis) => solve(matrix, [0, 1, 2].map((power) => round.reduce((sum, { t, c }) => sum + c[axis] * t ** power, 0)))?.[1] ?? 0) as Vec3;
    return norm(slope) < 0.5 ? null : unit(slope);
  });
  const nearest = (i: number) => slopes.reduce((best, slope, k) => (slope && Math.abs(k - i) < Math.abs(best - i) ? k : best), Infinity);
  // One-sided at the ends, the slopes jump there from cut to cut: evened out over the form's own radius.
  const even = slopes.map((slope, i) => slope && unit(slopes.reduce<Vec3>((sum, other, k) => (other && Math.abs((along[k] ?? 0) - (along[i] ?? 0)) < widest ? add(sum, other) : sum), [0, 0, 0])));
  return stations.flatMap((station, i) => {
    const k = nearest(i);
    const [slope, by] = [even[k], stations[k]];
    if (!slope || !by) return [station];
    const away = sub(station.c, by.c);
    if (domed[i] && norm(add(away, slope, -dot(away, slope))) > widest * ASIDE) return [];
    const found = stationAt(tree, station.c, slope, station.x, station);
    // One that cannot be turned with the others, at an open rim, would lie askew between them.
    return 'station' in found ? [{ ...found.station, ...(station.bridged ? { bridged: station.bridged } : {}) }] : [];
  });
}

const lengths = (points: Vec3[]) => {
  let sum = 0;
  return points.map((point, i) => (sum += i > 0 ? norm(sub(point, points[i - 1] ?? point)) : 0));
};

/** The outline without the scan's noise, at `count` places (its first waves, by length along it). */
function smooth(outline: Point[], count: number): (at: number) => Point {
  const waves = Math.floor(count * WAVES);
  const n = outline.length;
  const parts = Array.from({ length: waves * 2 + 1 }, (_, i) => {
    const k = i - waves;
    let [re, im] = [0, 0];
    outline.forEach(([u, v], j) => {
      const [c, s] = [Math.cos((2 * Math.PI * k * j) / n), Math.sin((2 * Math.PI * k * j) / n)];
      re += (u * c + v * s) / n;
      im += (v * c - u * s) / n;
    });
    return { k, re, im };
  });
  return (at) => {
    let [u, v] = [0, 0];
    for (const { k, re, im } of parts) {
      const [c, s] = [Math.cos(2 * Math.PI * k * at), Math.sin(2 * Math.PI * k * at)];
      u += re * c - im * s;
      v += re * s + im * c;
    }
    return [u, v];
  };
}

/** Each outline at `count` places, begun where it lies best on the one before, in frames that do not turn round the course. */
function ringsOf(stations: Station[], count: number): FreeformRing[] {
  let before: { x: Vec3; points: Point[] } | null = null;
  return stations.map((station) => {
    const x = unit(before ? add(before.x, station.d, -dot(before.x, station.d)) : station.x);
    const y = cross(station.d, x);
    const curve = smooth(station.outline.map(([u, v]) => { const p = add(add([0, 0, 0], station.x, u), station.y, v); return [dot(p, x), dot(p, y)]; }), count);
    const at = (shift: number) => Array.from({ length: count }, (_, k) => curve(k / count + shift));
    let shift: number;
    const last = before?.points;
    if (last) {
      const off = (value: number) => at(value).reduce((sum, [u, v], k) => sum + (u - (last[k]?.[0] ?? 0)) ** 2 + (v - (last[k]?.[1] ?? 0)) ** 2, 0);
      const best = (tries: number[]) => tries.map((value) => ({ value, off: off(value) })).reduce((a, b) => (b.off < a.off ? b : a)).value;
      shift = best(Array.from({ length: count * 2 }, (_, k) => k / count / 2));
      for (let width = 0.25 / count; width > 0.02 / count; width /= 2) shift = best([shift - width, shift, shift + width]);
    } else {
      // Begun on the plane's x, so the same form gives the same rings.
      shift = Array.from({ length: SAMPLES }, (_, k) => k / SAMPLES).reduce((a, b) => { const [p, q] = [curve(a), curve(b)]; return Math.atan2(Math.abs(q[1]), q[0]) < Math.atan2(Math.abs(p[1]), p[0]) ? b : a; });
    }
    const points = at(shift);
    before = { x, points };
    return { origin: station.c, x, y, points };
  });
}

/** To a tenth of a micron. */
const tidy = (value: number) => Math.round(value * 10_000) / 10_000;
const placed = ({ origin, x, y, points }: FreeformRing): Vec3[] => points.map(([u, v]) => add(add(origin, x, u), y, v));

/** A natural cubic through `values` at `at`, read at `where`. */
function cubic(at: number[], values: number[]): (where: number) => number {
  const n = at.length;
  const bend = new Float64Array(n);
  const [c, r] = [new Float64Array(n), new Float64Array(n)];
  const gap = (i: number) => (at[i + 1] ?? 0) - (at[i] ?? 0) || 1e-9;
  const rise = (i: number) => ((values[i + 1] ?? 0) - (values[i] ?? 0)) / gap(i);
  for (let i = 1; i < n - 1; i += 1) {
    const pivot = 2 * (gap(i - 1) + gap(i)) - gap(i - 1) * (c[i - 1] ?? 0);
    c[i] = gap(i) / pivot;
    r[i] = (6 * (rise(i) - rise(i - 1)) - gap(i - 1) * (r[i - 1] ?? 0)) / pivot;
  }
  for (let i = n - 2; i > 0; i -= 1) bend[i] = (r[i] ?? 0) - (c[i] ?? 0) * (bend[i + 1] ?? 0);
  return (where) => {
    let i = 0;
    while (i < n - 2 && (at[i + 1] ?? 0) < where) i += 1;
    const [h, a, b] = [gap(i), (at[i + 1] ?? 0) - where, where - (at[i] ?? 0)];
    const [low, high] = [bend[i] ?? 0, bend[i + 1] ?? 0];
    return (low * a ** 3 + high * b ** 3) / (6 * h) + ((values[i] ?? 0) / h - (low * h) / 6) * a + ((values[i + 1] ?? 0) / h - (high * h) / 6) * b;
  };
}

/** The surface through some of the rings, read at any place along the form. */
function surfaceThrough(rings: Vec3[][], at: number[], kept: number[]): (where: number) => Vec3[] {
  const where = kept.map((i) => at[i] ?? 0);
  const lines = (rings[0] ?? []).map((_, k) => ([0, 1, 2] as const).map((axis) => cubic(where, kept.map((i) => rings[i]?.[k]?.[axis] ?? 0))));
  return (place) => lines.map((line) => line.map((read) => read(place)) as Vec3);
}

/** The fewest rings (up to the most) a surface needs to come `CLOSE` to all of them, each added where it is off the most. */
function fewest(rings: Vec3[][], at: number[], calm: boolean): number[] {
  const whole = at.at(-1) ?? 0;
  // Spread out first: over a wide gap beside narrow ones the kernel's surface swings elsewhere than the one here.
  const kept = [...new Set(Array.from({ length: SPREAD }, (_, i) => nearest(at, (whole * i) / (SPREAD - 1))))];
  while (!calm && kept.length < Math.min(MOST_RINGS, rings.length)) {
    const surface = surfaceThrough(rings, at, kept);
    let worst = { i: -1, off: CLOSE };
    rings.forEach((ring, i) => {
      // The dome of an end bends within little of the length.
      const least = whole * LEAST_GAP * Math.min(1, Math.max(0.2, (Math.min(at[i] ?? 0, whole - (at[i] ?? 0)) / whole) * 10));
      if (kept.some((k) => Math.abs((at[k] ?? 0) - (at[i] ?? 0)) < least)) return;
      const model = surface(at[i] ?? 0);
      const off = Math.max(...ring.map((point, k) => norm(sub(point, model[k] ?? point))));
      if (off > worst.off) worst = { i, off };
    });
    if (worst.i < 0) break;
    kept.push(worst.i);
    kept.sort((a, b) => a - b);
  }
  return kept;
}

const nearest = (at: number[], wanted: number) => at.reduce((best, value, i) => (Math.abs(value - wanted) < Math.abs((at[best] ?? 0) - wanted) ? i : best), 0);

/** The closed surface of rings: `mesh` of the form, its ends flat. */
function skin(rings: Vec3[][]): Pick<ScanMesh, 'positions' | 'index'> {
  const count = rings[0]?.length ?? 0;
  const positions = rings.flat(2);
  const index: number[] = [];
  for (let i = 0; i + 1 < rings.length; i += 1)
    for (let k = 0; k < count; k += 1) {
      const [a, b] = [i * count + k, i * count + ((k + 1) % count)];
      index.push(a, b, b + count, a, b + count, a + count);
    }
  for (const [i, flip] of [[0, true], [rings.length - 1, false]] as const) {
    const middle = positions.length / 3;
    positions.push(...(rings[i] ?? []).reduce<Vec3>((sum, point) => add(sum, point, 1 / count), [0, 0, 0]));
    for (let k = 0; k < count; k += 1) {
      const [a, b] = [i * count + k, i * count + ((k + 1) % count)];
      index.push(middle, ...(flip ? [b, a] : [a, b]));
    }
  }
  return { positions: Float32Array.from(positions), index: Uint32Array.from(index) };
}

/** Cuts that would cross the one before inside the form (a bend tighter than the form is thick) are left out; its last one stays. */
function inOrder(stations: Station[]): Station[] {
  const ahead = (a: Station, b: Station) => b.outline.every(([u, v]) => dot(sub(add(add(b.c, b.x, u), b.y, v), a.c), a.d) > 0) && a.outline.every(([u, v]) => dot(sub(add(add(a.c, a.x, u), a.y, v), b.c), b.d) < 0);
  const kept: Station[] = [];
  for (const station of stations) {
    const last = kept.at(-1);
    if (!last || ahead(last, station)) kept.push(station);
  }
  return kept;
}

/** The scan's triangles between the two ends of the form and not far beside it. */
function partOf(tree: ScanSurfaceTree, stations: Station[]): Uint32Array {
  const [first, last] = [stations[0], stations.at(-1)];
  if (!first || !last) return new Uint32Array();
  const wide = stations.map(({ c, outline }) => ({ c, reach: Math.max(...outline.map(([u, v]) => Math.hypot(u, v))) * 1.15 + 0.5 }));
  const inside = new Int8Array(tree.positions.length / 3);
  const within = (v: number) => {
    if (inside[v] === 0) {
      const p = tree.at(v);
      let near = wide[0];
      let best = Infinity;
      for (const place of wide) {
        const distance = norm(sub(p, place.c));
        if (distance < best) [near, best] = [place, distance];
      }
      const past = (near === wide[0] && dot(sub(p, first.c), first.d) < 0) || (near === wide.at(-1) && dot(sub(p, last.c), last.d) > 0);
      inside[v] = near && best < near.reach && !past ? 1 : -1;
    }
    return inside[v] === 1;
  };
  const part: number[] = [];
  for (let t = 0; t < tree.index.length / 3; t += 1) {
    const corners = [tree.corner(t, 0), tree.corner(t, 1), tree.corner(t, 2)];
    if (corners.every(within)) part.push(...corners);
  }
  return Uint32Array.from(part);
}

/** The walls of a bore passed over are no part of the form: they lie inside its surface, between the outlines beside the bore. */
function withoutBores(tree: ScanSurfaceTree, part: Uint32Array, mesh: Freeform['mesh'], stations: Station[]): Uint32Array {
  const bores = stations.flatMap((station, i) => {
    const before = stations[i - 1];
    return before && station.bridged ? [{ before, station }] : [];
  });
  const off = bores.length > 0 ? scanDeviation({ positions: tree.positions, index: part }, mesh)?.off : undefined;
  if (!off) return part;
  const wall = (v: number) => (Number.isNaN(off[v]) || (off[v] ?? 0) < -BORE_WALL) && bores.some(({ before, station }) => dot(sub(tree.at(v), before.c), before.d) > 0 && dot(sub(tree.at(v), station.c), station.d) < 0);
  return part.filter((_, i) => ![0, 1, 2].some((k) => wall(part[i - (i % 3) + k] ?? 0)));
}

/** The free form at the clicked place `p` with the scan's normal `n` there; null where no closed outline runs round it. */
export function freeformAt(tree: ScanSurfaceTree, p: Vec3, n: Vec3, { axis, from, to, calm = false }: FreeformOptions = {}): Freeform | null {
  const fixed = axis !== undefined;
  let first: Station | null;
  if (fixed) {
    const d: Vec3 = [axis === 0 ? 1 : 0, axis === 1 ? 1 : 0, axis === 2 ? 1 : 0];
    const found = stationAt(tree, p, d, axis === 0 ? [0, 1, 0] : [1, 0, 0]);
    first = 'station' in found ? found.station : null;
  } else first = courseAt(tree, p, n);
  if (!first) return null;
  const on = followed(tree, first, 1, fixed);
  const back = on.why === 'ring' ? { stations: [first], why: 'ring' as const } : followed(tree, first, -1, fixed);
  // Followed backwards, a bore lies after the station that was marked, not before it.
  const reversed = back.stations.map((station, i) => ({ c: station.c, d: station.d, x: station.x, y: station.y, outline: station.outline, area: station.area, ...(back.stations[i + 1]?.bridged ? { bridged: true as const } : {}) }));
  const start = reversed[0]?.bridged ? { ...first, bridged: true as const } : first;
  let stations: Station[] = [...reversed.slice(1).reverse(), start, ...on.stations.slice(1)];
  if (!fixed) stations = squared(tree, squared(tree, stations));
  stations = inOrder(stations);
  const along = lengths(stations.map(({ c }) => c));
  const length = along.at(-1) ?? 0;
  const taken = stations.filter((_, i) => (along[i] ?? 0) >= (from ?? 0) - 1e-6 && (along[i] ?? 0) <= (to ?? length) + 1e-6);
  const [low, high] = [taken[0], taken.at(-1)];
  if (!low || !high || taken.length < 3) return null;
  const bridged = taken.flatMap((station, i) => {
    const [before, here] = [taken[i - 1], along[stations.indexOf(station)] ?? 0];
    return before && station.bridged ? [{ from: along[stations.indexOf(before)] ?? 0, to: here }] : [];
  });
  const reach: [number, number] = [along[stations.indexOf(low)] ?? 0, along[stations.indexOf(high)] ?? 0];
  const count = pointsFor(taken);
  const all = ringsOf(taken, count);
  const at = lengths(taken.map(({ c }) => c));
  const kept = fewest(all.map(placed), at, calm);
  const rings = kept.flatMap((i) => all[i] ?? []).map((ring) => ({ ...ring, points: ring.points.map(([u, v]): Point => [tidy(u), tidy(v)]) }));
  // Finer than the rings, round and along, for the preview.
  const fine = all.map((ring) => ({ ...ring, points: finer(ring.points) }));
  const surface = surfaceThrough(fine.map(placed), at, kept);
  const steps = Math.min(160, Math.max(24, taken.length * 2));
  const mesh = skin(Array.from({ length: steps + 1 }, (_, i) => surface(((at.at(-1) ?? 0) * i) / steps)));
  const part = withoutBores(tree, partOf(tree, taken), mesh, taken);
  return {
    rings,
    length,
    from: reach[0],
    to: reach[1],
    ends: [low === stations[0] ? back.why : 'cut', high === stations.at(-1) ? on.why : 'cut'],
    bridged,
    mesh,
    part,
    off: part.length > 0 ? scanDeviation({ positions: tree.positions, index: part }, mesh) : null,
  };
}

/** Three times the points on the closed cubic through them, as the CAD kernel draws it. */
function finer(points: Point[]): Point[] {
  const n = points.length;
  const at = (i: number) => points[((i % n) + n) % n] ?? [0, 0];
  return points.flatMap((_, i) => [0, 1 / 3, 2 / 3].map((t): Point => {
    const read = (k: 0 | 1) => {
      const [a, b, c, d] = [at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k]];
      return b + (t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) / 2;
    };
    return [read(0), read(1)];
  }));
}

/** The fewest points whose rings stay near the outlines almost everywhere, or no farther than more points would. */
function pointsFor(stations: Station[]): number {
  const [least, , most] = RING_POINTS;
  const off = (count: number) =>
    Math.max(
      ...stations.map(({ outline }) => {
        const curve = smooth(outline, count);
        const all = outline.map(([u, v], i) => {
          const [a, b] = curve(i / outline.length);
          return Math.hypot(a - u, b - v);
        });
        return all.sort((a, b) => a - b)[Math.floor(all.length * 0.9)] ?? 0;
      }),
    );
  const best = off(most);
  return RING_POINTS.find((count) => off(count) < Math.max(CLOSE, best + CLOSE / 2)) ?? least;
}
