/**
 * Measures read from the mirrored geometry (viewport CAD round, 2026-11-07): the radius of a round
 * edge, and distance and angle between two picks while SolidCraft's exact measure is on its way
 * or unavailable (offline, rebuilding). SolidCraft's answer replaces these as soon as it comes.
 * Pure functions, so tests run without WebGL.
 */

export type Vec3 = [number, number, number];
export interface Point2 {
  x: number;
  y: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

export interface Circle {
  center: Vec3;
  radius: number;
  normal: Vec3;
}

/** The points of one B-rep edge in order: the start of each segment and the end of the last. */
export function edgePoints(segments: ArrayLike<number>, ranges: ArrayLike<number>, edge: number): Vec3[] {
  const first = ranges[edge * 2] ?? 0;
  const count = ranges[edge * 2 + 1] ?? 0;
  const points: Vec3[] = [];
  for (let s = first; s < first + count; s += 1) points.push([segments[s * 6] ?? 0, segments[s * 6 + 1] ?? 0, segments[s * 6 + 2] ?? 0]);
  if (count > 0) {
    const e = (first + count - 1) * 6;
    points.push([segments[e + 3] ?? 0, segments[e + 4] ?? 0, segments[e + 5] ?? 0]);
  }
  return points;
}

/**
 * The circle through the points of an edge, when they lie on one within `tolerance` mm (an arc or a
 * full circle); null for a straight or free curve. The circle runs through the first, a middle and
 * the last point (the first and the middle of a closed loop's three spread points).
 */
export function circleOf(points: readonly Vec3[], tolerance = 0.02): Circle | null {
  if (points.length < 4) return null;
  const a = points[0] as Vec3;
  const b = points[Math.floor(points.length / 3)] as Vec3;
  const c = points[Math.floor((points.length * 2) / 3)] as Vec3;
  const ab = sub(b, a);
  const ac = sub(c, a);
  const normal = cross(ab, ac);
  const n2 = dot(normal, normal);
  if (n2 < 1e-12) return null;
  // Circumcentre of a, b, c.
  const term = add(scale(cross(normal, ab), dot(ac, ac)), scale(cross(ac, normal), dot(ab, ab)));
  const center = add(a, scale(term, 1 / (2 * n2)));
  const radius = length(sub(a, center));
  const unit = scale(normal, 1 / Math.sqrt(n2));
  for (const point of points) {
    const offset = sub(point, center);
    if (Math.abs(length(offset) - radius) > tolerance || Math.abs(dot(offset, unit)) > tolerance) return null;
  }
  return { center, radius, normal: unit };
}

/** A pick as the local measure sees it: where it was picked, and a face's normal or a straight edge's direction. */
export interface MeasurePick {
  point: Vec3;
  normal?: Vec3 | undefined;
  direction?: Vec3 | undefined;
}

/** The direction of a straight edge, or undefined for a curved one. */
export function lineDirection(points: readonly Vec3[], tolerance = 0.02): Vec3 | undefined {
  if (points.length < 2) return undefined;
  const a = points[0] as Vec3;
  const span = sub(points[points.length - 1] as Vec3, a);
  const len = length(span);
  if (len < 1e-9) return undefined;
  const unit = scale(span, 1 / len);
  for (const point of points) {
    const offset = sub(point, a);
    if (length(sub(offset, scale(unit, dot(offset, unit)))) > tolerance) return undefined;
  }
  return unit;
}

const degrees = (cos: number) => (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;

/**
 * Distance and angle between two picks: two parallel faces measure plane to plane, anything else
 * from point to point; the angle (0 to 90°) between faces, straight edges or one of each, null
 * when a pick has no direction.
 */
export function localMeasure(a: MeasurePick, b: MeasurePick): { distance: number; angle: number | null } {
  let angle: number | null = null;
  if (a.normal && b.normal) angle = degrees(Math.abs(dot(a.normal, b.normal)));
  else if (a.direction && b.direction) angle = degrees(Math.abs(dot(a.direction, b.direction)));
  else if ((a.normal && b.direction) || (a.direction && b.normal)) angle = 90 - degrees(Math.abs(dot((a.normal ?? a.direction) as Vec3, (b.normal ?? b.direction) as Vec3)));
  const parallelFaces = a.normal && b.normal && angle !== null && angle < 0.01;
  const distance = parallelFaces && a.normal ? Math.abs(dot(sub(b.point, a.point), a.normal)) : length(sub(b.point, a.point));
  return { distance, angle: angle === null ? null : Math.round(angle * 1000) / 1000 };
}

/** Where a measure point snaps to (UI 2027 B11): a corner, a round edge's centre, a straight edge's middle, on an edge, on a face. */
export type SnapKind = 'vertex' | 'center' | 'middle' | 'edge' | 'face';

/** Within this share of a straight edge's length around its middle, a point on it snaps to the middle. */
const MIDDLE_SHARE = 0.15;

/**
 * The point a measure takes from a pick: a corner as it is; on a round edge its centre (as CAD tools snap to a hole's
 * centre); on a straight edge its middle when the pick lies near it, else the picked point; on a face the picked point.
 * `points` are the edge's points in order (edgePoints), for an edge pick.
 */
export function snapOf(kind: 'vertex' | 'edge' | 'face', point: Vec3, points: readonly Vec3[] = []): { point: Vec3; kind: SnapKind } {
  if (kind !== 'edge') return { point, kind };
  const circle = circleOf(points);
  if (circle) return { point: circle.center, kind: 'center' };
  if (points.length >= 2 && lineDirection(points)) {
    const a = points[0] as Vec3;
    const b = points[points.length - 1] as Vec3;
    const middle = scale(add(a, b), 0.5);
    if (length(sub(point, middle)) <= length(sub(b, a)) * MIDDLE_SHARE) return { point: middle, kind: 'middle' };
  }
  return { point, kind: 'edge' };
}

/** Distance and its parts along X, Y and Z from `a` to `b` (mm). */
export function spanOf(a: Vec3, b: Vec3): { distance: number; dx: number; dy: number; dz: number } {
  const d = sub(b, a);
  return { distance: length(d), dx: d[0], dy: d[1], dz: d[2] };
}

/** The angle at `vertex` between the legs to `a` and to `b` (0 to 180°); 0 when a leg has no length. */
export function angleOf(a: Vec3, vertex: Vec3, b: Vec3): number {
  const u = sub(a, vertex);
  const v = sub(b, vertex);
  const lengths = length(u) * length(v);
  return lengths < 1e-12 ? 0 : degrees(dot(u, v) / lengths);
}

/**
 * `point` on the segment p–q, moved along it out of the circle at `centre` to the nearer crossing that still lies on
 * the segment; as it is when outside, or when neither crossing does. Screen pixels (B11: a distance's leader clear of an arc).
 */
export function outOfCircle(point: Point2, p: Point2, q: Point2, centre: Point2, radius: number): Point2 {
  if (Math.hypot(point.x - centre.x, point.y - centre.y) >= radius) return point;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const a = dx * dx + dy * dy;
  if (a < 1e-9) return point;
  // |p + s·d − centre|² = radius², solved for s.
  const fx = p.x - centre.x;
  const fy = p.y - centre.y;
  const b = 2 * (fx * dx + fy * dy);
  const root = Math.sqrt(Math.max(0, b * b - 4 * a * (fx * fx + fy * fy - radius * radius)));
  const now = ((point.x - p.x) * dx + (point.y - p.y) * dy) / a;
  const s = [(-b - root) / (2 * a), (-b + root) / (2 * a)].filter((v) => v >= 0 && v <= 1).sort((u, v) => Math.abs(u - now) - Math.abs(v - now))[0];
  return s === undefined ? point : { x: p.x + s * dx, y: p.y + s * dy };
}

/**
 * The pieces of the segment p–q outside every circle, in order; none where it lies inside them all. Screen pixels (B11:
 * a distance's leader starts on its line, never inside an angle's arc).
 */
export function outsideCircles(p: Point2, q: Point2, circles: readonly { centre: Point2; radius: number }[]): [Point2, Point2][] {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const a = dx * dx + dy * dy;
  if (a < 1e-9) return [];
  let free: [number, number][] = [[0, 1]];
  for (const { centre, radius } of circles) {
    // |p + s·d − centre|² = radius², solved for s: inside between the two roots.
    const fx = p.x - centre.x;
    const fy = p.y - centre.y;
    const b = 2 * (fx * dx + fy * dy);
    const root = b * b - 4 * a * (fx * fx + fy * fy - radius * radius);
    if (root <= 0) continue;
    const enter = (-b - Math.sqrt(root)) / (2 * a);
    const leave = (-b + Math.sqrt(root)) / (2 * a);
    free = free.flatMap(([u, v]) => {
      const pieces: [number, number][] = [
        [u, Math.min(v, enter)],
        [Math.max(u, leave), v],
      ];
      return pieces.filter(([m, n]) => n > m);
    });
  }
  return free.map(([u, v]) => [{ x: p.x + u * dx, y: p.y + u * dy }, { x: p.x + v * dx, y: p.y + v * dy }]);
}

/**
 * The arc that marks an angle on screen (B11): from the vertex's leg towards `a` to the one towards `c` the short way,
 * at `radius` px or 0.4 of the shorter leg, so it is round from any side and stays clear of the legs' ends. Screen
 * pixels with y down; angles as `Math.atan2` gives them there. Null when a leg is under a pixel long on screen.
 */
export function screenArc(vertex: Point2, a: Point2, c: Point2, radius: number): { start: number; sweep: number; radius: number } | null {
  const la = Math.hypot(a.x - vertex.x, a.y - vertex.y);
  const lc = Math.hypot(c.x - vertex.x, c.y - vertex.y);
  if (la < 1 || lc < 1) return null;
  const start = Math.atan2(a.y - vertex.y, a.x - vertex.x);
  let sweep = Math.atan2(c.y - vertex.y, c.x - vertex.x) - start;
  if (sweep > Math.PI) sweep -= 2 * Math.PI;
  if (sweep <= -Math.PI) sweep += 2 * Math.PI;
  return { start, sweep, radius: Math.min(radius, 0.4 * Math.min(la, lc)) };
}

/**
 * The radius an angle's arc keeps so no other line cuts it (B11: measuring a triangle, the distance across the angle ran
 * through its arc): `gap` inside the point nearest the vertex of every segment within the angle. A segment through the
 * vertex (a leg, a distance from it) does not count; no radius would clear it. Screen pixels, as `screenArc` gives them.
 */
export function arcInside(vertex: Point2, { start, sweep, radius }: { start: number; sweep: number; radius: number }, segments: readonly (readonly [Point2, Point2])[], gap: number): number {
  const from = (p: Point2) => Math.hypot(p.x - vertex.x, p.y - vertex.y);
  const within = (p: Point2) => {
    const turn = Math.atan2(p.y - vertex.y, p.x - vertex.x) - start;
    const into = Math.atan2(Math.sin(turn), Math.cos(turn)) * (Math.sign(sweep) || 1);
    return into >= -1e-9 && into <= Math.abs(sweep) + 1e-9;
  };
  let fit = radius;
  for (const [p, q] of segments) {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const span = dx * dx + dy * dy;
    const s = span < 1e-9 ? 0 : Math.min(1, Math.max(0, ((vertex.x - p.x) * dx + (vertex.y - p.y) * dy) / span));
    const nearest = { x: p.x + s * dx, y: p.y + s * dy };
    if (from(nearest) < 1) continue;
    // Distance from the vertex is convex along the segment: its least inside the angle lies at the nearest point, an end
    // or where the segment meets a leg.
    const onLegs = [start, start + sweep].flatMap((angle) => {
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      // p + s·d = vertex + t·u, solved for s and t.
      const det = ux * dy - uy * dx;
      if (Math.abs(det) < 1e-9) return [];
      const wx = vertex.x - p.x;
      const wy = vertex.y - p.y;
      const along = (ux * wy - uy * wx) / det;
      const t = (dx * wy - dy * wx) / det;
      return along >= 0 && along <= 1 && t >= 0 ? [t] : [];
    });
    const least = Math.min(...[nearest, p, q].filter(within).map(from), ...onLegs);
    if (least < fit + gap) fit = least - gap;
  }
  return fit;
}
