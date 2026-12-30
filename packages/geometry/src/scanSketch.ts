import type { ScanOutline } from './scanSection';

/**
 * A cut through a scan as a sketch: closed loops of lines, arcs and circles, to extrude. The outlines of a scan are noisy
 * and have gaps where nothing was scanned; the ends are joined to the nearest ones, and each outline is split into the
 * fewest lines and arcs that follow it (the split of least cost, by dynamic programming).
 */

type Point = [number, number];
/** `guess`: it follows no scan, or runs over a gap wider than what of it was scanned. */
export type ScanCurve = { guess?: true } & (
  | { kind: 'line'; from: Point; to: Point }
  /** `through` lies half way along. */
  | { kind: 'arc'; from: Point; through: Point; to: Point }
  | { kind: 'circle'; centre: Point; radius: number }
);
export interface SketchLoop {
  curves: ScanCurve[];
  /** Where the scan had nothing and the loop was closed: the two ends that were joined. */
  gaps: { from: Point; to: Point; length: number }[];
}
export interface ScanSketch {
  loops: SketchLoop[];
  /** How far the outlines lie from the curves, in mm: at most, and at 95 % of the places. */
  stray: number;
  usual: number;
}

const between = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (points: Point[]) => points.reduce((sum, point, i) => sum + (i > 0 ? between(points[i - 1] ?? point, point) : 0), 0);
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Ends closer than this (mm) are neighbours whose triangles are not joined, not a gap of the scan. */
const SEAM = 0.3;
/** A loop shorter than this (mm), or on average thinner, is a crumb or one wall scanned from both sides. */
const CRUMB = { length: 3, width: 0.4 } as const;
/** The most places along one loop the split looks at. */
const PLACES = 700;
/** A deviation of this much (mm) over a millimetre costs one. */
const TOLERANCE = 0.1;
/** What one more line or arc costs: an arc has more freedom, so it must explain more. */
const PRICE = { line: 2, arc: 2.6, gap: 1 } as const;
/** What a gap costs a piece that runs over it, for each time it is as wide as what of the piece was scanned. */
const GUESS = 2;
/** Arcs outside of this (mm) are noise or straight. */
const RADIUS = { least: 0.3, most: 400 } as const;

/** Joins open outlines at their nearest ends until all are closed. Answers the points and after which of them a gap follows. */
function closed(outlines: ScanOutline[]): { points: Point[]; gaps: number[] }[] {
  const whole = outlines.filter((outline) => outline.closed).map(({ points }) => ({ points: points.slice(0, -1), gaps: [] as number[] }));
  let open = outlines.filter((outline) => !outline.closed && outline.points.length > 1).map(({ points }) => ({ points, gaps: [] as number[] }));
  while (open.length > 0) {
    let best = { apart: Infinity, i: 0, j: 0, turnI: false, turnJ: false };
    open.forEach((a, i) => {
      const [start, end] = [a.points[0], a.points.at(-1)];
      if (!start || !end) return;
      // A nearly straight piece is part of a longer way round: closed on itself it would enclose nothing.
      const straight = between(start, end) > lengthOf(a.points) / 2;
      if (between(start, end) < best.apart && (!straight || open.length === 1)) best = { apart: between(start, end), i, j: i, turnI: false, turnJ: false };
      for (let j = i + 1; j < open.length; j += 1) {
        const b = open[j];
        const [first, last] = [b?.points[0], b?.points.at(-1)];
        if (!first || !last) continue;
        for (const [from, to, turnI, turnJ] of [[end, first, false, false], [end, last, false, true], [start, first, true, false], [start, last, true, true]] as const)
          if (between(from, to) < best.apart) best = { apart: between(from, to), i, j, turnI, turnJ };
      }
    });
    const a = open[best.i];
    const b = open[best.j];
    if (!a || !b) break;
    const turned = (piece: typeof a) => ({ points: [...piece.points].reverse(), gaps: piece.gaps.map((gap) => piece.points.length - 2 - gap) });
    if (best.i === best.j) {
      if (best.apart > SEAM) a.gaps.push(a.points.length - 1);
      whole.push(a);
      open = open.filter((piece) => piece !== a);
      continue;
    }
    const first = best.turnI ? turned(a) : a;
    const second = best.turnJ ? turned(b) : b;
    const count = first.points.length;
    const joined = { points: [...first.points, ...second.points], gaps: [...first.gaps, ...(best.apart > SEAM ? [count - 1] : []), ...second.gaps.map((gap) => gap + count)] };
    open = [...open.filter((piece) => piece !== a && piece !== b), joined];
  }
  return whole;
}

/** Places at even steps along a loop; a gap stays one long step. */
function even({ points, gaps }: { points: Point[]; gaps: number[] }): { points: Point[]; gaps: Set<number>; step: number } {
  const apart = new Set(gaps);
  const n = points.length;
  let length = 0;
  for (let i = 0; i < n; i += 1) if (!apart.has(i)) length += between(points[i] ?? [0, 0], points[(i + 1) % n] ?? [0, 0]);
  const step = Math.max(length / PLACES, 0.1);
  const places: Point[] = [];
  const after = new Set<number>();
  let left = 0;
  for (let i = 0; i < n; i += 1) {
    const [a, b] = [points[i], points[(i + 1) % n]];
    if (!a || !b) continue;
    if (apart.has(i)) {
      if (left > 1e-9) places.push(a);
      after.add(places.length - 1);
      left = 0;
      continue;
    }
    const long = between(a, b);
    let at = left;
    for (; at < long; at += step) places.push([a[0] + ((b[0] - a[0]) * at) / long, a[1] + ((b[1] - a[1]) * at) / long]);
    left = at - long;
  }
  return { points: places, gaps: after, step };
}

type Shape = { kind: 'line'; at: Point; along: Point } | { kind: 'arc'; centre: Point; radius: number };
/** Sums over the first places of a loop, so any stretch of it is fitted without going over its places again. */
class Sums {
  private readonly sums: Float64Array;
  constructor(points: Point[]) {
    this.sums = new Float64Array((points.length + 1) * 9);
    points.forEach(([x, y], i) => {
      const z = x * x + y * y;
      [1, x, y, x * x, x * y, y * y, x * z, y * z, z * z].forEach((value, k) => {
        this.sums[(i + 1) * 9 + k] = (this.sums[i * 9 + k] ?? 0) + value;
      });
    });
  }

  private of(from: number, to: number, k: number): number {
    return (this.sums[(to + 1) * 9 + k] ?? 0) - (this.sums[from * 9 + k] ?? 0);
  }

  /** The best line through the places `from` to `to`, and the sum of the squared distances. */
  line(from: number, to: number): { shape: Shape; off: number } {
    const n = to - from + 1;
    const [x, y] = [this.of(from, to, 1) / n, this.of(from, to, 2) / n];
    const [xx, xy, yy] = [this.of(from, to, 3) - n * x * x, this.of(from, to, 4) - n * x * y, this.of(from, to, 5) - n * y * y];
    const angle = Math.atan2(2 * xy, xx - yy) / 2;
    return { shape: { kind: 'line', at: [x, y], along: [Math.cos(angle), Math.sin(angle)] }, off: Math.max(0, (xx + yy - Math.hypot(xx - yy, 2 * xy)) / 2) };
  }

  /** The best circle (least squares of the squared distances), null where the places lie straight. */
  arc(from: number, to: number): { shape: Shape & { kind: 'arc' }; off: number } | null {
    const n = to - from + 1;
    const [x, y] = [this.of(from, to, 1) / n, this.of(from, to, 2) / n];
    const [xx, xy, yy] = [this.of(from, to, 3), this.of(from, to, 4), this.of(from, to, 5)];
    const [cxx, cxy, cyy] = [xx - n * x * x, xy - n * x * y, yy - n * y * y];
    const z = xx + yy;
    const [zx, zy] = [this.of(from, to, 6) - z * x, this.of(from, to, 7) - z * y];
    const det = cxx * cyy - cxy * cxy;
    if (det < 1e-9 * n * n) return null;
    // x² + y² = a·x + b·y + c
    const [a, b] = [(zx * cyy - zy * cxy) / det, (zy * cxx - zx * cxy) / det];
    const c = z / n - a * x - b * y;
    const radius = Math.sqrt(c + (a * a + b * b) / 4);
    if (!(radius >= RADIUS.least && radius <= RADIUS.most)) return null;
    const off = this.of(from, to, 8) - (z * z) / n - a * zx - b * zy;
    return { shape: { kind: 'arc', centre: [a / 2, b / 2], radius }, off: Math.max(0, off / (4 * radius * radius)) };
  }
}

interface Piece {
  /** How much more of it is gap than scan: 1 for as much. */
  blank: number;
  from: number;
  to: number;
  shape: Shape;
}

/** The fewest pieces that follow the places from the first to the last. */
function split(points: Point[], gaps: Set<number>, step: number): Piece[] {
  // About their middle: the fourth powers of far places would drown the noise.
  const mean = points.reduce<Point>((sum, p) => [sum[0] + p[0] / points.length, sum[1] + p[1] / points.length], [0, 0]);
  const sums = new Sums(points.map((p) => [p[0] - mean[0], p[1] - mean[1]]));
  const n = points.length;
  const cost = new Float64Array(n).fill(Infinity);
  const back: ({ from: number; shape: Shape | null } | undefined)[] = new Array<undefined>(n);
  cost[0] = 0;
  const weight = step / TOLERANCE ** 2;
  // How much of the way up to each place was not scanned: a piece that is mostly a gap is a guess.
  const blank = new Float64Array(n);
  for (let i = 1; i < n; i += 1) blank[i] = (blank[i - 1] ?? 0) + (gaps.has(i - 1) ? between(points[i - 1] ?? [0, 0], points[i] ?? [0, 0]) : 0);
  const guessed = (from: number, to: number) => (GUESS * ((blank[to] ?? 0) - (blank[from] ?? 0))) / ((to - from) * step);
  for (let to = 1; to < n; to += 1) {
    if (gaps.has(to - 1)) {
      cost[to] = (cost[to - 1] ?? 0) + PRICE.gap;
      back[to] = { from: to - 1, shape: null };
    }
    for (let from = to - 1; from >= 0; from -= 1) {
      const before = cost[from] ?? 0;
      if (before + PRICE.line >= (cost[to] ?? 0)) continue;
      const line = sums.line(from, to);
      const guess = guessed(from, to);
      const straight = before + PRICE.line + guess + line.off * weight;
      if (straight < (cost[to] ?? 0)) {
        cost[to] = straight;
        back[to] = { from, shape: line.shape };
      }
      if (to - from < 4 || before + PRICE.arc >= (cost[to] ?? 0)) continue;
      const arc = sums.arc(from, to);
      const round = arc ? before + PRICE.arc + guess + arc.off * weight : Infinity;
      if (arc && round < (cost[to] ?? 0)) {
        cost[to] = round;
        back[to] = { from, shape: arc.shape };
      }
    }
  }
  const pieces: Piece[] = [];
  for (let to = n - 1; to > 0; ) {
    const step = back[to];
    if (!step) break;
    const { shape } = step;
    if (shape) {
      const moved: Shape = shape.kind === 'line' ? { ...shape, at: [shape.at[0] + mean[0], shape.at[1] + mean[1]] } : { ...shape, centre: [shape.centre[0] + mean[0], shape.centre[1] + mean[1]] };
      pieces.unshift({ from: step.from, to, shape: moved, blank: guessed(step.from, to) / GUESS });
    }
    to = step.from;
  }
  return pieces;
}

/** What a split costs, as `split` counts it, the gaps aside. */
function costOf(pieces: Piece[], points: Point[], step: number): number {
  const off = ({ from, to, shape }: Piece) => {
    let sum = 0;
    for (let i = from; i <= to; i += 1) {
      const p = points[i % points.length] ?? [0, 0];
      sum += between(p, foot(shape, p)) ** 2;
    }
    return sum;
  };
  return pieces.reduce((sum, piece) => sum + PRICE[piece.shape.kind] + GUESS * piece.blank + (off(piece) * step) / TOLERANCE ** 2, 0);
}

/** The place on a shape nearest to `p`. */
function foot(shape: Shape, p: Point): Point {
  if (shape.kind === 'line') {
    const along = (p[0] - shape.at[0]) * shape.along[0] + (p[1] - shape.at[1]) * shape.along[1];
    return [shape.at[0] + shape.along[0] * along, shape.at[1] + shape.along[1] * along];
  }
  const away = between(p, shape.centre) || 1;
  return [shape.centre[0] + ((p[0] - shape.centre[0]) * shape.radius) / away, shape.centre[1] + ((p[1] - shape.centre[1]) * shape.radius) / away];
}

/** Where two shapes meet, nearest to `p`. */
function meeting(a: Shape, b: Shape, p: Point): Point | null {
  const found: Point[] = [];
  if (a.kind === 'line' && b.kind === 'line') {
    const cross = a.along[0] * b.along[1] - a.along[1] * b.along[0];
    if (Math.abs(cross) < 0.02) return null;
    const t = ((b.at[0] - a.at[0]) * b.along[1] - (b.at[1] - a.at[1]) * b.along[0]) / cross;
    found.push([a.at[0] + a.along[0] * t, a.at[1] + a.along[1] * t]);
  } else if (a.kind === 'arc' && b.kind === 'arc') {
    const apart = between(a.centre, b.centre);
    if (apart < 1e-6) return null;
    const along = (apart * apart + a.radius ** 2 - b.radius ** 2) / (2 * apart);
    const high = a.radius ** 2 - along * along;
    if (high < 0) return null;
    const [ux, uy] = [(b.centre[0] - a.centre[0]) / apart, (b.centre[1] - a.centre[1]) / apart];
    for (const side of [1, -1]) found.push([a.centre[0] + ux * along - uy * Math.sqrt(high) * side, a.centre[1] + uy * along + ux * Math.sqrt(high) * side]);
  } else {
    const line = a.kind === 'line' ? a : b;
    const arc = a.kind === 'arc' ? a : b;
    if (line.kind !== 'line' || arc.kind !== 'arc') return null;
    const near = foot(line, arc.centre);
    const high = arc.radius ** 2 - between(near, arc.centre) ** 2;
    if (high < 0) return null;
    for (const side of [1, -1]) found.push([near[0] + line.along[0] * Math.sqrt(high) * side, near[1] + line.along[1] * Math.sqrt(high) * side]);
  }
  return found.reduce<Point | null>((best, point) => (best === null || between(point, p) < between(best, p) ? point : best), null);
}

function distanceTo(curve: ScanCurve, p: Point): number {
  if (curve.kind === 'circle') return Math.abs(between(p, curve.centre) - curve.radius);
  if (curve.kind === 'line') {
    const long = between(curve.from, curve.to) ** 2;
    const t = long > 0 ? Math.max(0, Math.min(1, ((p[0] - curve.from[0]) * (curve.to[0] - curve.from[0]) + (p[1] - curve.from[1]) * (curve.to[1] - curve.from[1])) / long)) : 0;
    return between(p, [curve.from[0] + (curve.to[0] - curve.from[0]) * t, curve.from[1] + (curve.to[1] - curve.from[1]) * t]);
  }
  const line = curvePoints(curve, 24);
  return Math.min(...line.slice(1).map((to, i) => distanceTo({ kind: 'line', from: line[i] ?? to, to }, p)));
}

/** The circle through an arc's three points. */
export function arcCircle({ from, through, to }: { from: Point; through: Point; to: Point }): { centre: Point; radius: number } | null {
  const [bx, by, cx, cy] = [through[0] - from[0], through[1] - from[1], to[0] - from[0], to[1] - from[1]];
  const d = 2 * (bx * cy - by * cx);
  if (Math.abs(d) < 1e-9) return null;
  const [b, c] = [bx * bx + by * by, cx * cx + cy * cy];
  const [x, y] = [(cy * b - by * c) / d, (bx * c - cx * b) / d];
  return { centre: [from[0] + x, from[1] + y], radius: Math.hypot(x, y) };
}

/** A curve as places along it, both ends included, to draw it. */
export function curvePoints(curve: ScanCurve, steps = 48): Point[] {
  if (curve.kind === 'line') return [curve.from, curve.to];
  const circle = curve.kind === 'circle' ? curve : arcCircle(curve);
  if (!circle) return curve.kind === 'arc' ? [curve.from, curve.to] : [];
  const { centre, radius } = circle;
  let [start, turn] = [0, 2 * Math.PI];
  if (curve.kind === 'arc') {
    const angle = (p: Point) => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
    const round = (value: number) => ((value % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    start = angle(curve.from);
    turn = round(angle(curve.to) - start);
    if (round(angle(curve.through) - start) > turn) turn -= 2 * Math.PI;
  }
  return Array.from({ length: steps + 1 }, (_, i): Point => [centre[0] + radius * Math.cos(start + (turn * i) / steps), centre[1] + radius * Math.sin(start + (turn * i) / steps)]);
}

/** The place half way along an arc from `from` to `to`, the way round its places go; null where the ends have passed each other and leave no arc. */
function half({ centre, radius }: Shape & { kind: 'arc' }, from: Point, to: Point, points: Point[], piece: Piece): Point | null {
  const angle = (p: Point) => Math.atan2(p[1] - centre[1], p[0] - centre[0]);
  const wrap = (value: number) => value - 2 * Math.PI * Math.floor((value + Math.PI) / (2 * Math.PI));
  let turned = 0;
  for (let i = piece.from; i < piece.to; i += 1) turned += wrap(angle(points[(i + 1) % points.length] ?? from) - angle(points[i % points.length] ?? from));
  // The ends moved a little from where the places end: never by half a turn.
  const turn = turned + wrap(angle(to) - angle(from) - turned);
  if (turn * turned <= 0) return null;
  const at = angle(from) + turn / 2;
  return [centre[0] + radius * Math.cos(at), centre[1] + radius * Math.sin(at)];
}

/** The least lines and arcs that follow a loop. */
function fit(loop: { points: Point[]; gaps: number[] }): ScanCurve[] {
  let { points, gaps } = even(loop);
  const { step } = even(loop);
  if (points.length < 6) return [];
  const n = points.length;
  const whole = new Sums(points).arc(0, n - 1);
  // The loop begins where it happens to; the first split finds a corner to begin at.
  const turned = (by: number) => {
    points = [...points.slice(by), ...points.slice(0, by)];
    gaps = new Set([...gaps].map((gap) => (gap - by + n) % n));
  };
  const round = () => split([...points, points[0] ?? [0, 0]], gaps, step);
  const first = round();
  turned((first[Math.floor(first.length / 2)]?.from ?? 0) % n);
  const pieces = round();
  const blank = loop.gaps.reduce((sum, gap) => sum + between(loop.points[gap] ?? [0, 0], loop.points[(gap + 1) % loop.points.length] ?? [0, 0]), 0) / (n * step);
  // Two short walls facing each other lie on a circle too: one that is mostly gap is none.
  if (whole && blank < 1 && (pieces.length < 2 || whole.off * (step / TOLERANCE ** 2) + PRICE.arc + GUESS * blank <= costOf(pieces, points, step))) return [{ kind: 'circle', centre: whole.shape.centre, radius: whole.shape.radius }];
  if (pieces.length < 2) return [];

  // The corner between each piece and the next: where they meet, or halfway where they run into each other.
  const corners = pieces.map((piece, i): [Point, Point] => {
    const next = pieces[(i + 1) % pieces.length] ?? piece;
    const end: Point = points[piece.to % n] ?? [0, 0];
    const start: Point = points[next.from % n] ?? [0, 0];
    const apart = between(end, start);
    const spot = middle(end, start);
    const met = meeting(piece.shape, next.shape, spot);
    // Past a gap both run on until they meet, if that is not far and neither is mostly the run: a little of an arc leads
    // far out of the part. Else a line closes it.
    const reaches = (from: Point, { from: first, to: last }: Piece) => met !== null && between(met, from) <= (last - first) * step;
    if (met && between(met, spot) < (apart > SEAM ? apart : Math.max(0.5, step * 4)) && (apart <= SEAM || (reaches(end, piece) && reaches(start, next)))) return [met, met];
    if (apart > SEAM) return [foot(piece.shape, end), foot(next.shape, start)];
    const joint = middle(foot(piece.shape, spot), foot(next.shape, spot));
    return [joint, joint];
  });
  const curves: ScanCurve[] = [];
  pieces.forEach((piece, i) => {
    const from: Point = corners[(i + pieces.length - 1) % pieces.length]?.[1] ?? [0, 0];
    const [to, next] = corners[i] ?? [from, from];
    if (between(from, to) > 1e-3) {
      const through = piece.shape.kind === 'arc' ? half(piece.shape, from, to, points, piece) : null;
      curves.push({ ...(through ? { kind: 'arc', from, through, to } : { kind: 'line', from, to }), ...(piece.blank > 1 ? { guess: true } : {}) });
    }
    if (next !== to) curves.push({ kind: 'line', from: to, to: next, guess: true });
  });
  return curves;
}

/** Twice the area inside a loop of points. */
const area = (points: Point[]) => Math.abs(points.reduce((sum, [x, y], i) => sum + x * (points[(i + 1) % points.length]?.[1] ?? 0) - y * (points[(i + 1) % points.length]?.[0] ?? 0), 0));

/** The outlines of a cut (`sectionOf`) as closed loops of lines, arcs and circles, largest first. */
export function sketchOf(outlines: ScanOutline[]): ScanSketch {
  const offs: number[] = [];
  const loops = closed(outlines)
    .filter(({ points }) => {
      const round = lengthOf([...points, points[0] ?? [0, 0]]);
      return round > CRUMB.length && area(points) / round > CRUMB.width;
    })
    .sort((a, b) => area(b.points) - area(a.points))
    .flatMap((loop): SketchLoop[] => {
      const curves = fit(loop);
      if (curves.length === 0) return [];
      const n = loop.points.length;
      const gaps = loop.gaps.flatMap((gap) => {
        const [from, to] = [loop.points[gap], loop.points[(gap + 1) % n]];
        return from && to ? [{ from, to, length: between(from, to) }] : [];
      });
      const { points } = even(loop);
      for (const p of points) offs.push(Math.min(...curves.map((curve) => distanceTo(curve, p))));
      // And back: no curve may lead where nothing was scanned, but over a gap.
      const across = gaps.map(({ from, to, length }) => ({ at: middle(from, to), length }));
      for (const curve of curves)
        for (const p of curvePoints(curve, 24)) if (!across.some(({ at, length }) => between(at, p) < length)) offs.push(points.reduce((least, q) => Math.min(least, between(p, q)), Infinity));
      return [{ curves, gaps }];
    });
  offs.sort((a, b) => a - b);
  return { loops, stray: offs.at(-1) ?? 0, usual: offs[Math.floor(offs.length * 0.95)] ?? 0 };
}
