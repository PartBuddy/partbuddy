import { Matrix4, Vector3 } from 'three';

import { random, type Place, type ScanSurfaceTree } from './scanSurface';
import { across, add, cross, dot, norm, solve, sub, unit, type Vec3 } from './scanVec';

/**
 * How a scanned part repeats itself, found without a hint: mirror planes, and an axis it is round about or divided like a
 * gear. A broken part still shows it, as most of its surface is whole.
 */

/** A move that lays the part on itself. */
export interface Motion {
  to: (p: Vec3) => Vec3;
  turn: (n: Vec3) => Vec3;
  /** The way back, from the image to the scan. */
  from: (p: Vec3) => Vec3;
}
export type Repeat =
  | { kind: 'mirror'; motions: [Motion] }
  /** `count` equal parts round an axis; null when it is round. Several turns, so one that shows the break is outvoted. */
  | { kind: 'turn'; count: number | null; motions: Motion[] };

/** A place lies on the scan when it is this near (mm). */
const TOLERANCE = 0.3;
/** The share of the surface that must land on itself. A part with a corner off and an uneven foot still has it. */
const LIKE = 0.5;
/** So many parts and more are round: a small turn also lays the gap of a break almost on itself, and then fits best. */
const ROUND = 30;

export function mirrored(normal: Vec3, distance: number): Motion {
  const flip = (p: Vec3) => add(p, normal, -2 * (dot(normal, p) - distance));
  return { to: flip, from: flip, turn: (n) => add(n, normal, -2 * dot(n, normal)) };
}

export function turned(axis: Vec3, through: Vec3, degrees: number): Motion {
  const rotation = new Matrix4().makeRotationAxis(new Vector3(...axis), (degrees * Math.PI) / 180).elements;
  const by = (p: Vec3): Vec3 => [0, 1, 2].map((r) => (rotation[r] ?? 0) * p[0] + (rotation[r + 4] ?? 0) * p[1] + (rotation[r + 8] ?? 0) * p[2]) as Vec3;
  // A rotation's inverse is its mirror image across the diagonal.
  const back = (p: Vec3): Vec3 => [0, 4, 8].map((c) => (rotation[c] ?? 0) * p[0] + (rotation[c + 1] ?? 0) * p[1] + (rotation[c + 2] ?? 0) * p[2]) as Vec3;
  return { to: (p) => add(by(sub(p, through)), through), turn: by, from: (p) => add(back(sub(p, through)), through) };
}

/** The share of places a motion lays back on the scan, facing the same way. */
function likeness(scan: ScanSurfaceTree, places: Place[], { to, turn }: Motion): number {
  let hits = 0;
  for (const { p, n } of places) {
    const near = scan.near(to(p), TOLERANCE);
    if (near && dot(scan.normal(near.triangle), turn(n)) > 0.7) hits += 1;
  }
  return hits / places.length;
}

/** The likely repeats of a part, the most alike first; those of a round body are told apart by what on it is not round. */
export function repeatsOf(scan: ScanSurfaceTree): Repeat[] {
  const axis = turnAxis(scan);
  if (axis?.count === null) {
    const round: Repeat = { kind: 'turn', count: null, motions: [70, 120, 180, 240, 290].map((degrees) => turned(axis.axis, axis.through, degrees)) };
    return [round, ...unevenly(scan, axis.axis, axis.through)];
  }
  const mirrors = mirrorPlanes(scan).filter(({ like }) => like > LIKE + 0.1).slice(0, 2).map(({ normal, distance }): Repeat => ({ kind: 'mirror', motions: [mirrored(normal, distance)] }));
  if (!axis) return mirrors;
  const count = axis.count;
  const steps = [...new Set(Array.from({ length: 5 }, (_, i) => 1 + Math.round((i * (count - 2)) / 4)))];
  return [{ kind: 'turn', count, motions: steps.map((step) => turned(axis.axis, axis.through, (step * 360) / count)) }, ...mirrors];
}

/** Planes the part is alike on both sides of: pairs of places vote for the plane between them, the best are fitted. */
export function mirrorPlanes(scan: ScanSurfaceTree): { normal: Vec3; distance: number; like: number }[] {
  const next = random(3);
  const places = scan.sample(4000, 3);
  const votes = new Map<string, { count: number; normal: Vec3; high: number }>();
  const any = () => places[Math.floor(next() * places.length)] ?? { p: [0, 0, 0], n: [0, 0, 1] };
  for (let i = 0; i < 500_000; i += 1) {
    const [a, b] = [any(), any()] as [Place, Place];
    const between = sub(a.p, b.p);
    const apart = norm(between);
    if (apart < scan.size * 0.05) continue;
    let normal = unit(between);
    // Mirrored, the one normal is the other. Two that run along the plane say nothing about it.
    const along = dot(a.n, normal);
    if (Math.abs(along) < 0.05 || dot(add(a.n, normal, -2 * along), b.n) < 0.985) continue;
    const largest = ([0, 1, 2] as const).reduce((best, k) => (Math.abs(normal[k]) > Math.abs(normal[best]) ? k : best));
    if (normal[largest] < 0) normal = [-normal[0], -normal[1], -normal[2]];
    const high = dot(normal, sub(add(b.p, between, 0.5), scan.centre));
    const key = [...normal.map((value) => Math.round(value * 14)), Math.round(high / (scan.size * 0.012))].join();
    const vote = votes.get(key) ?? { count: 0, normal: [0, 0, 0], high: 0 };
    votes.set(key, { count: vote.count + 1, normal: add(vote.normal, normal), high: vote.high + high });
  }
  const found: ReturnType<typeof mirrorPlanes> = [];
  for (const vote of [...votes.values()].sort((a, b) => b.count - a.count).slice(0, 30)) {
    const { normal, high } = fitPlane(scan, places.slice(0, 900), unit(vote.normal), vote.high / vote.count);
    const distance = high + dot(normal, scan.centre);
    const same = found.some((other) => Math.abs(dot(other.normal, normal)) > 0.999 && Math.abs(dot(sub(add([0, 0, 0], other.normal, other.distance), add([0, 0, 0], normal, distance)), normal)) < TOLERANCE * 3);
    if (!same) found.push({ normal, distance, like: likeness(scan, places.slice(0, 2500), mirrored(normal, distance)) });
  }
  return found.sort((a, b) => b.like - a.like);
}

/** Brings a mirror plane, `high` from the scan's middle, to where the image lies best on the scan. */
function fitPlane(scan: ScanSurfaceTree, places: Place[], normal: Vec3, high: number): { normal: Vec3; high: number } {
  let band = scan.size * 0.03;
  for (let round = 0; round < 18; round += 1) {
    const { to, turn } = mirrored(normal, high + dot(normal, scan.centre));
    const [u, v] = across(normal);
    const step = leastSquares(3, places, (place) => {
      const image = to(place.p);
      const near = scan.near(image, band);
      if (!near) return null;
      const facing = scan.normal(near.triangle);
      if (dot(facing, turn(place.n)) < 0.6) return null;
      const away = sub(place.p, scan.centre);
      const above = dot(normal, away) - high;
      const across = dot(facing, normal);
      return { slopes: [2 * across, ...[u, v].map((side) => -2 * (dot(side, away) * across + above * dot(facing, side)))], off: dot(facing, sub(image, near.at)) };
    });
    if (!step) break;
    normal = unit(add(add(normal, u, step[1]), v, step[2]));
    high += step[0] ?? 0;
    band = Math.max(TOLERANCE * 2, band * 0.7);
  }
  return { normal, high };
}

/** The step of the free values that takes the summed squares of the distances down the most. */
export function leastSquares(free: number, places: Place[], look: (place: Place, i: number) => { slopes: number[]; off: number } | null): number[] | null {
  const matrix = Array.from({ length: free }, () => new Array<number>(free).fill(0));
  const right = new Array<number>(free).fill(0);
  places.forEach((place, i) => {
    const seen = look(place, i);
    if (!seen) return;
    matrix.forEach((row, r) => {
      const slope = seen.slopes[r] ?? 0;
      right[r] = (right[r] ?? 0) - slope * seen.off;
      seen.slopes.forEach((other, c) => (row[c] = (row[c] ?? 0) + slope * other));
    });
  });
  // A value nothing holds (a plate's plane along itself) stays where it is.
  matrix.forEach((row, r) => (row[r] = (row[r] ?? 0) + 1e-3));
  return solve(matrix, right);
}

interface Line {
  n: Vec3;
  /** The normal's moment about the middle of the scan, in halves of its size. */
  moment: Vec3;
}

/** The axis a part repeats round, if any: every normal of a round body meets it. */
function turnAxis(scan: ScanSurfaceTree): { axis: Vec3; through: Vec3; count: number | null } | null {
  const places = scan.sample(4000, 5);
  const next = random(5);
  const half = scan.size / 2;
  const lines = places.map(({ p, n }): Line => ({ n, moment: cross(add([0, 0, 0], sub(p, scan.centre), 1 / half), n) }));
  const miss = (fit: { axis: Vec3; moment: Vec3 }, line: Line) => Math.abs(dot(line.moment, fit.axis) + dot(line.n, fit.moment));
  const tries: { axis: Vec3; moment: Vec3; meets: number }[] = [];
  for (let i = 0; i < 1500; i += 1) {
    const fit = axisOf(Array.from({ length: 6 }, () => lines[Math.floor(next() * lines.length)]).filter((line) => line !== undefined));
    if (fit) tries.push({ ...fit, meets: lines.reduce((sum, line) => sum + (miss(fit, line) < 0.03 ? 1 : 0), 0) });
  }
  let best: { axis: Vec3; through: Vec3; count: number | null; like: number } | null = null;
  for (const first of tries.sort((a, b) => b.meets - a.meets).slice(0, 6)) {
    let fit: { axis: Vec3; moment: Vec3 } = first;
    for (const band of [0.05, 0.03, 0.02, 0.02, 0.015, 0.015]) fit = axisOf(lines.filter((line) => miss(fit, line) < band)) ?? fit;
    const { axis, through } = fitAxis(scan, places.slice(0, 1200), fit.axis, add(scan.centre, cross(fit.axis, fit.moment), half));
    const some = places.slice(0, 800);
    const like = (degrees: number) => likeness(scan, some, turned(axis, through, degrees));
    const anyway = [37, 101, 163, 229, 307].reduce((sum, degrees) => sum + like(degrees) / 5, 0);
    const divided = Array.from({ length: ROUND - 1 }, (_, i) => i + 2).map((count) => ({ count, like: Math.min(like(360 / count), like(720 / count)) }));
    const top = Math.max(anyway, ...divided.map((entry) => entry.like));
    // The finest division about as good as the best: a gear of twelve teeth also repeats by halves and thirds.
    const finest = divided.filter((entry) => entry.like > top - 0.06).at(-1)?.count ?? ROUND;
    const count = anyway >= top - 0.06 || finest >= ROUND ? null : finest;
    if (top > (best?.like ?? LIKE)) best = { axis, through, count, like: top };
  }
  return best;
}

/** The axis nearest to all lines: the smallest value of a quadratic form, its moment eliminated. */
function axisOf(lines: Line[]): { axis: Vec3; moment: Vec3 } | null {
  const sums = (left: (line: Line) => Vec3, right: (line: Line) => Vec3) => {
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const line of lines) {
      const [a, b] = [left(line), right(line)];
      m.forEach((row, r) => { b.forEach((value, c) => (row[c] = (row[c] ?? 0) + (a[r] ?? 0) * value)); });
    }
    return m;
  };
  const normals = sums(({ n }) => n, ({ n }) => n);
  const mixed = sums(({ n }) => n, ({ moment }) => moment);
  const form = sums(({ moment }) => moment, ({ moment }) => moment);
  normals.forEach((row, r) => (row[r] = (row[r] ?? 0) + 1e-6 * lines.length));
  const answers = [0, 1, 2].map((c) => solve(normals, mixed.map((row) => row[c] ?? 0)));
  form.forEach((row, r) => {
    row.forEach((value, c) => (row[c] = value - [0, 1, 2].reduce((sum, k) => sum + (mixed[k]?.[r] ?? 0) * (answers[c]?.[k] ?? 0), 0)));
    row[r] = (row[r] ?? 0) + 1e-9;
  });
  if (answers.includes(null)) return null;
  let axis: Vec3 = [0.36, 0.48, 0.8];
  for (let i = 0; i < 40; i += 1) {
    const step = solve(form, axis);
    if (!step) return null;
    axis = unit(step as Vec3);
  }
  return { axis, moment: [0, 1, 2].map((k) => -axis.reduce((sum, value, c) => sum + (answers[c]?.[k] ?? 0) * value, 0)) as Vec3 };
}

/** Brings an axis to where the part, turned by quarters about it, lies best on itself. */
function fitAxis(scan: ScanSurfaceTree, places: Place[], axis: Vec3, through: Vec3): { axis: Vec3; through: Vec3 } {
  let band = scan.size * 0.02;
  const nudge = 1e-4;
  for (let round = 0; round < 15; round += 1) {
    const [u, v] = across(axis);
    const ways = [90, 180, 270].map((degrees) => ({
      motion: turned(axis, through, degrees),
      moved: [turned(axis, add(through, u, nudge), degrees), turned(axis, add(through, v, nudge), degrees), turned(unit(add(axis, u, nudge)), through, degrees), turned(unit(add(axis, v, nudge)), through, degrees)],
    }));
    const step = leastSquares(4, places, ({ p, n }, i) => {
      const way = ways[i % 3];
      if (!way) return null;
      const image = way.motion.to(p);
      const near = scan.near(image, band);
      if (!near) return null;
      const facing = scan.normal(near.triangle);
      if (dot(facing, way.motion.turn(n)) < 0.7) return null;
      return { slopes: way.moved.map(({ to }) => dot(facing, sub(to(p), image)) / nudge), off: dot(facing, sub(image, near.at)) };
    });
    if (!step) break;
    through = add(add(through, u, step[0]), v, step[1]);
    axis = unit(add(add(axis, u, step[2]), v, step[3]));
    band = Math.max(TOLERANCE * 2, band * 0.75);
  }
  return { axis, through };
}

/** Repeats of a round body with ears, screws or a lever: every angle fits what is round, so only the rest is compared. */
function unevenly(scan: ScanSurfaceTree, axis: Vec3, through: Vec3): Repeat[] {
  const ways = [47, 101, 163, 229, 307].map((degrees) => turned(axis, through, degrees));
  const odd = scan.sample(8000, 11).filter((place) => ways.filter((way) => likeness(scan, [place], way) > 0).length < 2).slice(0, 1500);
  if (odd.length < 80) return [];
  const [u, v] = across(axis);
  const mirror = (degrees: number) => {
    const normal = add(add([0, 0, 0], u, Math.cos((degrees * Math.PI) / 180)), v, Math.sin((degrees * Math.PI) / 180));
    return mirrored(normal, dot(normal, through));
  };
  const turn = (degrees: number) => turned(axis, through, degrees);
  return ([['mirror', mirror, 0, 180], ['turn', turn, 10, 350]] as const)
    .flatMap(([kind, motionAt, first, last]) => {
      const rough = Array.from({ length: (last - first) / 2 }, (_, i) => first + i * 2).map((degrees) => ({ degrees, like: likeness(scan, odd.slice(0, 500), motionAt(degrees)) })).sort((a, b) => b.like - a.like);
      return rough
        .filter(({ degrees }, i) => rough.slice(0, i).every((other) => Math.abs(other.degrees - degrees) > 6))
        .slice(0, 2)
        .map(({ degrees }) => {
          const near = Array.from({ length: 21 }, (_, i) => degrees - 2 + i * 0.2).map((at) => ({ at, like: likeness(scan, odd, motionAt(at)) }));
          const best = near.reduce((a, b) => (b.like > a.like ? b : a));
          return { kind, like: best.like, motion: motionAt(best.at) };
        });
    })
    .filter(({ like }) => like > 0.2)
    .sort((a, b) => b.like - a.like)
    .slice(0, 3)
    .map(({ kind, motion }): Repeat => (kind === 'mirror' ? { kind, motions: [motion] } : { kind, count: 1, motions: [motion] }));
}
