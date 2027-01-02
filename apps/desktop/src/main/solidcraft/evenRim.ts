import { curvePolyline, sketchFromInspect } from '@partbuddy/geometry';

type Vec2 = [number, number];
/** The face is looked over in this many steps along its longer side. */
const STEPS = 120;
/** How far a curve's chords may leave it, mm; a hole seems that much further off, so the field keeps as much more than the rim. */
const CHORD = 0.05;

/**
 * A point in each part of a face that keeps `rim` from its whole outline, holes too: the deepest one, in the sketch's own
 * coordinates; none where the face is too narrow. `sketch` is the sketch.inspect answer of the face's outline. Where a
 * hole's rim runs into the edge's, SolidCraft's own choice of profiles takes the hole's rim as field too, and the cells
 * open into the hole (0.79.0, 2027-01-01), so the field is named by these points.
 * shortcut: a part narrower than a step of the look-over gets no point and stays closed; refine the grid if that turns up.
 */
export function fieldPoints(sketch: unknown, rim: number): Vec2[] {
  const { curves, skipped } = sketchFromInspect(sketch);
  const segments = curves.flatMap((curve) => {
    // Ends that meet only to the last digit (a circle's own) would let the inside run out on that height.
    const line = curvePolyline(curve, { tolerance: CHORD }).map(([x, y]): Vec2 => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6]);
    return line.slice(1).map((end, i) => [line[i] as Vec2, end] as const);
  });
  // A curve that cannot be followed could be the one a cell would touch.
  if (skipped > 0 || segments.length === 0) return [];
  const [xs, ys] = [0, 1].map((axis) => segments.flatMap((ends) => ends.map((end) => end[axis as 0 | 1]))) as [number[], number[]];
  const low = (values: number[]) => values.reduce((a, b) => Math.min(a, b));
  const high = (values: number[]) => values.reduce((a, b) => Math.max(a, b));
  const [x0, y0] = [low(xs), low(ys)];
  const step = Math.max(high(xs) - x0, high(ys) - y0) / STEPS;
  const columns = Math.ceil((high(xs) - x0) / step);
  const rows = Math.ceil((high(ys) - y0) / step);
  const at = (cell: number): Vec2 => [x0 + ((cell % columns) + 0.5) * step, y0 + (Math.floor(cell / columns) + 0.5) * step];
  const ends = Float64Array.from(segments.flat(2));
  const least = rim + CHORD;
  // How far a point is from the outline; 0 off the face and within the rim. No Math.hypot: a plate of 300 holes took 5 s with it.
  const roomAt = ([x, y]: Vec2): number => {
    let inside = false;
    let near = Infinity;
    for (let i = 0; i < ends.length; i += 4) {
      const [ax, ay, bx, by] = [ends[i] as number, ends[i + 1] as number, ends[i + 2] as number, ends[i + 3] as number];
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) inside = !inside;
      const dx = bx - ax;
      const dy = by - ay;
      const along = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      const ox = x - ax - along * dx;
      const oy = y - ay - along * dy;
      near = Math.min(near, ox * ox + oy * oy);
      if (near <= least * least) return 0;
    }
    return inside ? Math.sqrt(near) : 0;
  };
  const room = Array.from({ length: columns * rows }, (_, cell) => roomAt(at(cell)));
  // Two cells may face each other across a neck exactly twice the rim wide, where the field ends: look between them too.
  const joined = (a: number, b: number): boolean => {
    if (Math.min(room[a] as number, room[b] as number) - step / 2 > least) return true;
    const [[ax, ay], [bx, by]] = [at(a), at(b)];
    return roomAt([(ax + bx) / 2, (ay + by) / 2]) > 0;
  };
  const points: Vec2[] = [];
  const seen = new Set<number>();
  for (let first = 0; first < room.length; first += 1) {
    if (!room[first] || seen.has(first)) continue;
    let deepest = first;
    seen.add(first);
    for (const open = [first]; open.length > 0; ) {
      const cell = open.pop() as number;
      if ((room[cell] ?? 0) > (room[deepest] ?? 0)) deepest = cell;
      const column = cell % columns;
      for (const next of [column > 0 ? cell - 1 : -1, column < columns - 1 ? cell + 1 : -1, cell - columns, cell + columns]) {
        if (!room[next] || seen.has(next) || !joined(cell, next)) continue;
        seen.add(next);
        open.push(next);
      }
    }
    points.push(at(deepest));
  }
  return points;
}
