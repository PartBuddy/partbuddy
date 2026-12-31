import { Matrix4, Vector3 } from 'three';

import type { ScanMesh } from './scan';
import { random, ScanSurfaceTree, type Place } from './scanSurface';
import { leastSquares } from './scanSymmetry';
import { across, add, cross, dot, norm, solve, sub, unit, type Vec3 } from './scanVec';

/**
 * Lays one scan of a part onto another. Two scans share only a strip of the surface, so nothing whole (middle, main axes)
 * can be compared: pairs of places that look alike in both vote for a pose, the best poses are fitted, and how well they
 * agree where both scans have surface is measured. Where two poses fit about as well, the user has to say which.
 */

/** Up to four thousand places tell the pose to some hundredths of a millimetre. */
const PLACES = 4000;
/** The voting looks at the part this coarsely, as a share of its size. */
const COARSE = 0.025;
const ANGLES = 15;
const TURNS = 30;
/** Poses that are fitted. */
const TRIES = 40;
/** So many like pairs are asked at most for one. */
const LIKE = 300;
/** A place agrees when the other scan is this near (mm); a merged part that is further off prints wrong. */
export const AGREES = 0.3;
/** Less of the smaller scan than this in both says too little about the pose. */
const SHARED = 0.08;
/** More places than this inside the other scan's part, and the pose is wrong: right ones had none, a pair of real scans 0.016, wrong ones 0.024 and more. */
const INSIDE = 0.02;
/** More than this, and the second scan shows the same side again, or its back was laid on the front of a flat part. */
const SAME = 0.8;
/** A pose this good beside the best (share of its value) might be the right one as well: front and back of a flat part share only the edge. */
const RIVAL = 0.4;
/** How firmly the shared surface holds the pose: below it the scans slide or turn on one another, as on a plane or a cylinder. */
const FIRM = 0.003;

export interface ScanFit {
  /** The share of the moved scan's surface the other one has too. */
  shared: number;
  /** How far apart the two are there (mm): the middle, and what nine in ten places keep. */
  off: number;
  most: number;
  /** The share of the places seen by both that agree. */
  agree: number;
  /** The share of places of either scan that would lie inside the part the other one shows. */
  hidden: number;
  /** Why the two must not be joined without asking; null when they fit. */
  problem: 'little-shared' | 'slides' | 'apart' | 'same-side' | null;
}

export interface Alignment {
  /** Takes the second scan to its place on the first. */
  motion: Matrix4;
  fit: ScanFit;
}

/** A scan prepared for asking: which of its corners lie at a rim, where the nearest place says nothing about what is beyond. */
export class ScanSide {
  readonly tree: ScanSurfaceTree;
  /** Per corner the way along the surface to the nearest rim (mm), at most `RIM`. */
  readonly rim: Float32Array;
  readonly places: Place[];
  /** Fewer, with calm normals. */
  readonly calm: Place[];
  /** Per corner the neighbour furthest from the rim. */
  private inner: Int32Array | null = null;

  constructor(readonly scan: ScanMesh) {
    this.tree = new ScanSurfaceTree(scan);
    this.rim = rimDistances(scan);
    this.places = this.tree.sample(PLACES, 17).map(({ p, triangle }) => ({ p, n: this.facing(triangle) }));
    this.calm = calmPlaces(this.tree, this.tree.size * COARSE, 1500);
  }

  /** The way the surface faces round a triangle. */
  private facing(triangle: number): Vec3 {
    return unit([0, 1, 2].reduce<Vec3>((sum, k) => add(sum, this.tree.cornerNormal(this.tree.corner(triangle, k))), [0, 0, 0]));
  }

  /** Whether this scan has the surface near `p` too and further from its rim than `rim`, unless it is the back of a thin wall. */
  covers(p: Vec3, n: Vec3, most: number, rim: number): boolean {
    const near = this.tree.near(p, most);
    return near !== null && dot(this.facing(near.triangle), n) > -0.2 && Math.min(...[0, 1, 2].map((k) => this.rim[this.tree.corner(near.triangle, k)] ?? 0)) > rim;
  }

  /**
   * Whether a corner near this scan's rim lies past an outer edge of the part: a scanner sees its rim at a flat angle, and
   * draws the surface on beyond the edge there. The other scan has the far side of the edge, and the corner lies in front of
   * that. What each has further in tells an outer edge, where it lies behind the other, from an inner corner.
   */
  past(v: number, other: ScanSide): boolean {
    const [here, within] = [this.tree.at(v), this.inland(v)];
    const near = other.tree.near(here, RIM);
    if (!near) return false;
    const beyond = other.inland(other.tree.corner(near.triangle, 0));
    const [n, m] = [this.tree.cornerNormal(within), other.tree.cornerNormal(beyond)];
    const [p, q] = [this.tree.at(within), other.tree.at(beyond)];
    return dot(n, m) < 0.5 && dot(sub(q, p), n) < 0 && dot(sub(p, q), m) < 0 && Math.max(dot(sub(here, q), m), dot(sub(here, near.at), other.facing(near.triangle))) > BESIDE;
  }

  /** The corner some two millimetres further in from the rim. */
  private inland(v: number): number {
    if (!this.inner) {
      const inner = Int32Array.from({ length: this.rim.length }, (_, i) => i);
      const better = (a: number, b: number) => {
        if ((this.rim[b] ?? 0) > (this.rim[inner[a] ?? a] ?? 0)) inner[a] = b;
      };
      this.scan.index.forEach((a, i) => {
        const b = this.scan.index[i % 3 === 2 ? i - 2 : i + 1] ?? a;
        better(a, b);
        better(b, a);
      });
      this.inner = inner;
    }
    for (let step = 0, next = this.inner[v] ?? v; step < 20 && next !== v; step += 1) [v, next] = [next, this.inner[next] ?? next];
    return v;
  }

  /** The place of this scan opposite `p`, facing as `n` does and no further than `most`, none past its rim; `rim` is how far inside the scan it lies. */
  opposite(p: Vec3, n: Vec3, most: number): { at: Vec3; n: Vec3; distance: number; rim: number } | null {
    const near = this.tree.near(p, most);
    if (!near) return null;
    const facing = this.facing(near.triangle);
    if (dot(facing, n) < 0.6) return null;
    const rim = Math.min(...[0, 1, 2].map((k) => this.rim[this.tree.corner(near.triangle, k)] ?? 0));
    const away = sub(p, near.at);
    if (rim === 0 && norm(add(away, facing, -dot(away, facing))) > BESIDE) return null;
    return { at: near.at, n: facing, distance: near.distance, rim };
  }
}

/** A place this far (mm) beside the rim lies past it. */
const BESIDE = 0.1;
/** Over this way (mm) a scan fades out towards its rim, where it is least exact. */
export const RIM = 2;

function rimDistances({ positions, index }: ScanMesh): Float32Array {
  const count = positions.length / 3;
  const sides = new Map<number, number>();
  const each = (use: (a: number, b: number) => void) => {
    for (let i = 0; i < index.length; i += 1) use(index[i] ?? 0, index[i % 3 === 2 ? i - 2 : i + 1] ?? 0);
  };
  each((a, b) => {
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (!sides.delete(key)) sides.set(key, 1);
  });
  const away = new Float32Array(count).fill(RIM);
  for (const key of sides.keys()) {
    away[key % count] = 0;
    away[Math.floor(key / count)] = 0;
  }
  for (let changed = sides.size > 0; changed; ) {
    changed = false;
    each((a, b) => {
      const from = away[a] ?? 0;
      const to = away[b] ?? 0;
      if (from >= RIM && to >= RIM) return;
      const length = Math.hypot(...[0, 1, 2].map((k) => (positions[a * 3 + k] ?? 0) - (positions[b * 3 + k] ?? 0)));
      // The slack keeps rounding from going round for ever.
      if (from + length < to - 1e-4) [away[b], changed] = [from + length, true];
      else if (to + length < from - 1e-4) [away[a], changed] = [to + length, true];
    });
  }
  return away;
}

export const moving = ({ elements: e }: Matrix4): { to: (p: Vec3) => Vec3; turn: (n: Vec3) => Vec3 } => {
  const turn = (n: Vec3) => [0, 1, 2].map((r) => (e[r as 0] * n[0]) + (e[(r + 4) as 4] * n[1]) + (e[(r + 8) as 8] * n[2])) as Vec3;
  return { turn, to: (p) => add(turn(p), [e[12], e[13], e[14]]) };
};

/**
 * The poses the second scan may have on the first, the best first. One: it is clear. Several: about as good as each
 * other, so `alignByPoints` has to be asked. As the files lie comes first where that already fits: a scanner that
 * joined them itself keeps their places.
 */
export function alignScans(first: ScanSide, second: ScanSide): Alignment[] {
  const lying = fitted(first, second, new Matrix4(), first.tree.size * 0.02);
  if (lying && lying.fit.problem === null) return [lying];
  const found: Alignment[] = [];
  for (const pose of likelyPoses(first, second)) {
    const rough = refine(first, second.places.slice(0, 400), pose, first.tree.size * 0.05, 14);
    const like = found.find((other) => samePose(other.motion, rough, second.tree));
    if (!like) found.push({ motion: rough, fit: fitOf(first, second, rough, 1200) });
  }
  const best = found
    .sort((a, b) => valueOf(b.fit) - valueOf(a.fit))
    .slice(0, 6)
    .flatMap(({ motion }) => fitted(first, second, motion, first.tree.size * 0.01) ?? [])
    .sort((a, b) => valueOf(b.fit) - valueOf(a.fit));
  const top = valueOf(best[0]?.fit);
  return best.filter((one, i) => valueOf(one.fit) >= top * RIVAL && best.slice(0, i).every((other) => !samePose(other.motion, one.motion, second.tree)));
}

/** The pose three pairs of the user say, fitted; null when the three points of a scan lie on a line. */
export function alignByPoints(first: ScanSide, second: ScanSide, pairs: readonly [on: Vec3, of: Vec3][]): Alignment | null {
  const frame = (points: Vec3[]) => {
    const [a, b, c] = points;
    if (!a || !b || !c) return null;
    const x = unit(sub(b, a));
    const up = cross(x, sub(c, a));
    if (norm(up) < 0.05 * norm(sub(b, a))) return null;
    const z = unit(up);
    const middle = add(add(a, sub(b, a), 1 / 3), sub(c, a), 1 / 3);
    return new Matrix4().makeBasis(new Vector3(...x), new Vector3(...cross(z, x)), new Vector3(...z)).setPosition(...middle);
  };
  const [to, from] = [frame(pairs.map(([on]) => on)), frame(pairs.map(([, of]) => of))];
  if (!to || !from) return null;
  return fitted(first, second, to.multiply(from.invert()), first.tree.size * 0.04);
}

function fitted(first: ScanSide, second: ScanSide, pose: Matrix4, band: number): Alignment | null {
  const motion = refine(first, second.places, pose, band, 120);
  const fit = fitOf(first, second, motion);
  return fit.shared > 0 ? { motion, fit } : null;
}

/** Many shared places count, and much more that no place seen by both contradicts them: a front laid on a back shares a lot. */
const valueOf = (fit?: ScanFit) => (fit ? fit.shared * fit.agree ** 4 * Math.max(0, 1 - 20 * fit.hidden) : 0);

function samePose(a: Matrix4, b: Matrix4, { centre, size }: ScanSurfaceTree): boolean {
  const [one, other] = [moving(a), moving(b)];
  return ([[0, 0, 0], [size / 2, 0, 0], [0, size / 2, 0], [0, 0, size / 2]] as Vec3[]).every((away) => norm(sub(one.to(add(centre, away)), other.to(add(centre, away)))) < size * 0.02);
}

/** Point to plane, looking less far each round; what lies at a rim of the first scan has no partner there. */
function refine(first: ScanSide, places: Place[], pose: Matrix4, band: number, rounds: number): Matrix4 {
  let motion = pose;
  for (let round = 0; round < rounds; round += 1) {
    const { to, turn } = moving(motion);
    const middle = to(places[0]?.p ?? [0, 0, 0]);
    const pairs = places.flatMap(({ p, n }) => {
      const image = to(p);
      const other = first.opposite(image, turn(n), band);
      return other ? [{ p: image, n: other.n, off: dot(other.n, sub(image, other.at)) }] : [];
    });
    if (pairs.length < 12) break;
    const step = leastSquares(6, pairs, ({ p, n }, i) => ({ slopes: [...cross(sub(p, middle), n), ...n], off: pairs[i]?.off ?? 0 }));
    if (!step) break;
    const spin = step.slice(0, 3) as Vec3;
    const angle = norm(spin);
    const by = new Matrix4().makeRotationAxis(new Vector3(...unit(spin)), Math.min(angle, 0.3));
    const target = add(middle, step.slice(3) as Vec3);
    motion = new Matrix4().makeTranslation(...target).multiply(by).multiply(new Matrix4().makeTranslation(-middle[0], -middle[1], -middle[2])).multiply(motion);
    if (band <= 2 * AGREES && norm(step.slice(3) as Vec3) + angle * first.tree.size < 1e-4) break;
    band = Math.max(2 * AGREES, band * 0.85);
  }
  return motion;
}

/** Looks where both scans have surface how far they are apart. */
export function fitOf(first: ScanSide, second: ScanSide, motion: Matrix4, count = PLACES): ScanFit {
  const { to, turn } = moving(motion);
  const places = second.places.slice(0, count);
  const reach = Math.max(3 * AGREES, first.tree.size * 0.03);
  const seen = places.flatMap(({ p, n }) => {
    const image = to(p);
    const other = first.opposite(image, turn(n), reach);
    return other ? [other.distance] : [];
  });
  const off = seen.toSorted((a, b) => a - b);
  const close = seen.filter((distance) => distance <= AGREES).length;
  const shared = close / places.length;
  const [middle, most] = [off[off.length >> 1] ?? Infinity, off[Math.floor(off.length * 0.9)] ?? Infinity];
  const hidden = (hiddenIn(first, second, motion, count) + hiddenIn(second, first, motion.clone().invert(), count)) / 2;
  const problem = shared < SHARED ? 'little-shared' : most > AGREES || hidden > INSIDE ? 'apart' : firmness(first, second, motion) < FIRM ? 'slides' : shared > SAME ? 'same-side' : null;
  return { shared, off: middle, most, agree: close / (seen.length || 1), hidden, problem };
}

/** The share of a scan's places the other scan covers from behind: a scanner sees none that lies inside the part. */
function hiddenIn({ tree }: ScanSide, { tree: own, places }: ScanSide, motion: Matrix4, count: number): number {
  const { to, turn } = moving(motion);
  const some = places.slice(0, count);
  const covered = some.filter(({ p, n }) => {
    const way = turn(n);
    const ahead = tree.ahead(add(to(p), way, 3 * AGREES), way);
    if (!ahead || dot(tree.normal(ahead.triangle), way) <= 0) return false;
    // Across a slot the way goes into the part again, through a side the other scan did not see.
    const before = own.ahead(add(p, n, 3 * AGREES), n);
    return !before || before.distance > ahead.distance;
  });
  return covered.length / some.length;
}
/**
 * The least part of a small move that goes across the shared surface, over all moves (0 to 1): near zero where the scan
 * slides or turns along it, which no distance between the two tells.
 */
function firmness(first: ScanSide, second: ScanSide, motion: Matrix4): number {
  const { to, turn } = moving(motion);
  const places = second.calm.map(({ p, n }) => ({ p: to(p), n: turn(n) })).filter(({ p, n }) => first.opposite(p, n, AGREES));
  const half = first.tree.size / 2;
  const middle = places.reduce<Vec3>((sum, { p }) => add(sum, p, 1 / places.length), [0, 0, 0]);
  const empty = () => Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (_value, c): number => (r === c ? 1e-9 : 0)));
  const [acrossIt, whole] = [empty(), empty()];
  const count = (form: number[][], arm: Vec3, way: Vec3) => {
    const row = [...cross(arm, way), ...way];
    form.forEach((line, r) => {
      row.forEach((value, c) => (line[c] = (line[c] ?? 0) + (row[r] ?? 0) * value));
    });
  };
  // The noise left in a normal looks like hold, so it is averaged with its neighbours'.
  const around = 3 * COARSE * second.tree.size;
  for (const { p, n: own } of places) {
    const n = unit(places.reduce<Vec3>((sum, other) => (dot(other.n, own) > 0.9 && norm(sub(other.p, p)) < around ? add(sum, other.n) : sum), [0, 0, 0]));
    const arm = add([0, 0, 0], sub(p, middle), 1 / half);
    count(acrossIt, arm, n);
    for (const way of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]) count(whole, arm, way);
  }
  // The smallest value of the quotient of the two forms, by inverse iteration.
  let move = [0.5, 0.3, 0.4, 0.35, 0.45, 0.4];
  let size = 0;
  for (let i = 0; i < 40; i += 1) {
    const next = solve(acrossIt, whole.map((line) => line.reduce((sum, value, c) => sum + value * (move[c] ?? 0), 0)));
    if (!next) return 0;
    size = Math.hypot(...next);
    move = next.map((value) => value / size);
  }
  return 1 / size;
}

/** Places a voxel apart, with the mean normal there: single triangles of a scan point anywhere. Edges, where it is none, are left out. */
function calmPlaces(tree: ScanSurfaceTree, voxel: number, most: number): Place[] {
  const cells = new Map<string, { p: Vec3; n: Vec3; count: number }>();
  for (const { p, n } of tree.sample(60_000, 23)) {
    const key = p.map((value) => Math.floor(value / voxel)).join();
    const cell = cells.get(key) ?? { p: [0, 0, 0], n: [0, 0, 0], count: 0 };
    cells.set(key, { p: add(cell.p, p), n: add(cell.n, n), count: cell.count + 1 });
  }
  const places = [...cells.values()].filter(({ n, count }) => count > 2 && norm(n) > 0.85 * count).map(({ p, n, count }): Place => ({ p: add([0, 0, 0], p, 1 / count), n: unit(n) }));
  const next = random(29);
  return places.map((place) => ({ place, at: next() })).sort((a, b) => a.at - b.at).slice(0, most).map(({ place }) => place);
}

/** What two places look like to each other: how far apart, and how their normals stand to the way between and to one another. */
function lookOf(a: Place, b: Place, step: number): number | null {
  const way = sub(b.p, a.p);
  const apart = norm(way);
  if (apart < 4 * step || apart > 40 * step) return null;
  const angle = (cosine: number) => Math.min(ANGLES - 1, Math.floor((Math.acos(Math.max(-1, Math.min(1, cosine))) / Math.PI) * ANGLES));
  const [first, second, both] = [dot(a.n, way) / apart, dot(b.n, way) / apart, dot(a.n, b.n)];
  // Two places on one plane are everywhere.
  if (both > 0.97 && Math.abs(first) < 0.1) return null;
  return ((Math.floor(apart / step) * ANGLES + angle(first)) * ANGLES + angle(second)) * ANGLES + angle(both);
}

/** The angle of `to` round the normal of a place, from a fixed direction there. */
function angleRound({ p, n }: Place, to: Vec3): number {
  const [u, v] = across(n);
  const way = sub(to, p);
  return Math.atan2(dot(v, way), dot(u, way));
}

const frameAt = ({ p, n }: Place) => {
  const [u, v] = across(n);
  return new Matrix4().makeBasis(new Vector3(...u), new Vector3(...v), new Vector3(...n)).setPosition(...p);
};

/**
 * Poses by voting (point pair features, Drost et al. 2010): a place of the second scan with its normal, laid on one of the
 * first, leaves one angle open, and every further place that looks the same from both votes for it.
 */
function likelyPoses(first: ScanSide, second: ScanSide): Matrix4[] {
  const step = Math.max(first.tree.size, second.tree.size) * COARSE;
  const model = first.calm;
  const scene = second.calm;
  const looks = new Map<number, number[]>();
  // The places come in no order, so the pairs kept are as good as any.
  const total = new Map<number, number>();
  model.forEach((a, i) => {
    model.forEach((b, j) => {
      const look = i === j ? null : lookOf(a, b, step);
      if (look === null) return;
      total.set(look, (total.get(look) ?? 0) + 1);
      const list = looks.get(look);
      if (list) {
        if (list.length < 2 * LIKE) list.push(i, angleRound(a, b.p));
      }
      else looks.set(look, [i, angleRound(a, b.p)]);
    });
  });
  const poses: { pose: Matrix4; votes: number }[] = [];
  const votes = new Float32Array(model.length * TURNS);
  for (const a of scene.slice(0, 250)) {
    votes.fill(0);
    for (const b of scene) {
      const look = a === b ? null : lookOf(a, b, step);
      const list = look === null ? undefined : looks.get(look);
      if (!list) continue;
      const own = angleRound(a, b.p);
      // What looks like much of the part says little.
      const weight = 1 / (20 + list.length);
      for (let k = 0; k < list.length; k += 2) {
        const turn = ((((list[k + 1] ?? 0) - own) / (2 * Math.PI)) * TURNS + 2 * TURNS) % TURNS;
        const slot = (list[k] ?? 0) * TURNS + (Math.floor(turn) % TURNS);
        votes[slot] = (votes[slot] ?? 0) + weight;
      }
    }
    for (let peak = 0; peak < 3; peak += 1) {
      let best = 0;
      for (let slot = 1; slot < votes.length; slot += 1) if ((votes[slot] ?? 0) > (votes[best] ?? 0)) best = slot;
      const on = model[Math.floor(best / TURNS)];
      if (!on || !votes[best]) break;
      const angle = (((best % TURNS) + 0.5) / TURNS) * 2 * Math.PI;
      poses.push({ pose: frameAt(on).multiply(new Matrix4().makeRotationZ(angle)).multiply(frameAt(a).invert()), votes: votes[best] ?? 0 });
      votes[best] = 0;
    }
  }
  // Right poses come from many places, wrong ones from one: those near each other count together.
  const { centre, size } = second.tree;
  const corners = [centre, ...([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vec3[]).map((axis) => add(centre, axis, size / 3))];
  const laid = poses.map(({ pose, votes: count }) => ({ pose, votes: count, at: corners.map(moving(pose).to) }));
  const alike = (a: Vec3[], b: Vec3[]) => a.every((p, k) => norm(sub(p, b[k] ?? p)) < 4 * step);
  const ranked = laid.map((one) => ({ ...one, sum: laid.reduce((sum, other) => sum + (alike(one.at, other.at) ? other.votes : 0), 0) })).sort((a, b) => b.sum - a.sum);
  const kept: typeof ranked = [];
  for (const one of ranked) if (kept.length < TRIES && kept.every((other) => !alike(one.at, other.at))) kept.push(one);
  return kept.map(({ pose }) => pose);
}
