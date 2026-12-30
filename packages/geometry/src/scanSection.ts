import type { ScanMesh } from './scan';

/**
 * Cuts through a scan as outlines: where a plane across an axis meets the triangles. A scan has holes, so an outline may be
 * open; its ends then lie at the hole's edge.
 */

type Point = [number, number];
export interface ScanOutline {
  /** The two coordinates besides the axis, in the order x, y, z. */
  points: Point[];
  closed: boolean;
  /** Along the outline, in mm. */
  length: number;
}

const between = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lengthOf = (points: Point[]) => points.reduce((sum, point, i) => sum + (i > 0 ? between(points[i - 1] ?? point, point) : 0), 0);

/** The outlines of the scan at `at` mm on an axis (0 x, 1 y, 2 z), longest first. */
export function sectionOf({ positions, index }: ScanMesh, axis: 0 | 1 | 2, at: number): ScanOutline[] {
  const [u, v] = [axis === 0 ? 1 : 0, axis === 2 ? 1 : 2];
  const corners = positions.length / 3;
  const height = (vertex: number) => (positions[vertex * 3 + axis] ?? 0) - at;
  // Each crossed edge is one point; a triangle joins two of them.
  const places = new Map<number, Point>();
  const joined = new Map<number, number[]>();
  const place = (a: number, b: number): number => {
    const [low, high] = a < b ? [a, b] : [b, a];
    const key = low * corners + high;
    if (!places.has(key)) {
      const [from, to] = [height(low), height(high)];
      const w = from / (from - to);
      const mix = (k: number) => (positions[low * 3 + k] ?? 0) * (1 - w) + (positions[high * 3 + k] ?? 0) * w;
      places.set(key, [mix(u), mix(v)]);
      joined.set(key, []);
    }
    return key;
  };
  for (let t = 0; t < index.length; t += 3) {
    const [a = 0, b = 0, c = 0] = [index[t], index[t + 1], index[t + 2]];
    const above = [height(a) >= 0, height(b) >= 0, height(c) >= 0] as const;
    if (above[0] === above[1] && above[1] === above[2]) continue;
    const ends = ([[a, b, 0, 1], [b, c, 1, 2], [c, a, 2, 0]] as const).filter(([, , i, j]) => above[i] !== above[j]).map(([from, to]) => place(from, to));
    const [p = 0, q = 0] = ends;
    joined.get(p)?.push(q);
    joined.get(q)?.push(p);
  }
  const outlines: ScanOutline[] = [];
  const seen = new Set<number>();
  const walk = (start: number) => {
    const points: Point[] = [];
    let here: number | undefined = start;
    let last = start;
    while (here !== undefined) {
      seen.add(here);
      last = here;
      const point = places.get(here);
      if (point) points.push(point);
      here = joined.get(here)?.find((next) => !seen.has(next));
    }
    const closed = points.length > 2 && (joined.get(last)?.includes(start) ?? false);
    if (closed && points[0]) points.push(points[0]);
    if (points.length > 1) outlines.push({ points, closed, length: lengthOf(points) });
  };
  // Open ones from an end, so none is found in two halves; then the closed ones from anywhere.
  for (const [key, next] of joined) if (next.length === 1 && !seen.has(key)) walk(key);
  for (const key of joined.keys()) if (!seen.has(key)) walk(key);
  return outlines.sort((a, b) => b.length - a.length);
}

/** An outline with at most `most` points, and how far it then strays from the scan in mm (Douglas and Peucker). */
export function fewerPoints(points: Point[], most: number): { points: Point[]; stray: number } {
  for (let stray = 0.05; ; stray *= 1.5) {
    const kept = new Uint8Array(points.length);
    kept[0] = kept[points.length - 1] = 1;
    // A closed outline ends where it starts: split at its furthest point first, or all of it would be one place.
    const parts: [number, number][] = [[0, points.length - 1]];
    for (let part = parts.pop(); part; part = parts.pop()) {
      const [from, to] = part;
      const [a, b] = [points[from], points[to]];
      if (!a || !b) continue;
      const chord = between(a, b);
      let [far, worst] = [-1, stray];
      for (let i = from + 1; i < to; i += 1) {
        const p = points[i] ?? a;
        const along = chord > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / chord ** 2)) : 0;
        const off = between(p, [a[0] + (b[0] - a[0]) * along, a[1] + (b[1] - a[1]) * along]);
        if (off > worst) [far, worst] = [i, off];
      }
      if (far < 0) continue;
      kept[far] = 1;
      parts.push([from, far], [far, to]);
    }
    const left = points.filter((_, i) => kept[i]);
    if (left.length <= most) return { points: left, stray };
  }
}
