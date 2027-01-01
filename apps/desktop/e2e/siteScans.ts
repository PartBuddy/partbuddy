import { writePly } from '../../../packages/geometry/src/scanEdit';
import { surfaceOf } from '../../../packages/geometry/src/scanHull';

// The scans of the website pictures: computed here, never a real scan, and named so on the website.
type Vec3 = [number, number, number];

/** A solid given by its distance (negative inside) as a scan of `step` mm, with a scanner's noise of ±`rough` / 2 mm. */
function scanOf(from: Vec3, to: Vec3, step: number, rough: number, distance: (p: Vec3) => number): Buffer {
  const counts = from.map((low, axis) => Math.ceil(((to[axis] ?? 0) - low) / step) + 1) as Vec3;
  const layer = counts[0] * counts[1];
  const inside = Float32Array.from({ length: layer * counts[2] }, (_, i) =>
    distance([from[0] + (i % counts[0]) * step, from[1] + (Math.floor(i / counts[0]) % counts[1]) * step, from[2] + Math.floor(i / layer) * step]),
  );
  const mesh = surfaceOf({ origin: from, counts, layer, step, inside }, 0);
  let seed = 11;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * rough;
  };
  return Buffer.from(writePly({ ...mesh, positions: mesh.positions.map((value) => value + noise()) }));
}

const box = ([x, y, z]: Vec3, [mx, my, mz]: Vec3, [hx, hy, hz]: Vec3) => Math.max(Math.abs(x - mx) - hx, Math.abs(y - my) - hy, Math.abs(z - mz) - hz);
const ball = ([x, y, z]: Vec3, [mx, my, mz]: Vec3, radius: number) => Math.hypot(x - mx, y - my, z - mz) - radius;

/** A lever of 69 × 32 × 12 mm with a hole in each end; `worn`: its top chipped at the small end and dented at the large one, a bump on its side.
 * The whole one lies 4 mm up, on the floor of the pocket in its holder. */
export function leverScan(worn: boolean): Buffer {
  const [large, small, reach] = [16, 9, 44];
  const slope = (large - small) / reach;
  const across = Math.sqrt(1 - slope * slope);
  const up = worn ? 0 : 4;
  return scanOf([-17.5, -17.5, up - 1.5], [54.5, 17.5, up + 13.5], 0.6, 0.04, (p) => {
    const [x, y, z] = [p[0], Math.abs(p[1]), p[2] - up];
    const along = across * x - slope * y;
    const outline = along < 0 ? Math.hypot(x, y) - large : along > across * reach ? Math.hypot(x - reach, y) - small : slope * x + across * y - large;
    const lever = Math.max(outline, Math.abs(z - 6) - 6, 6 - Math.hypot(x, y), 3.5 - Math.hypot(x - reach, y));
    return worn ? Math.min(Math.max(lever, -ball(p, [50, -8, 14], 6), -ball(p, [-4, -14, 17], 7)), Math.hypot((x - 22) / 2.5, p[1] + 12, z - 9.3) - 2.6) : lever;
  });
}

/** A plate with two ears, the right one broken off aslant at half its height (as in scan.contract.spec.ts). */
export function brokenBracketScan(): Buffer {
  return scanOf([-20.04, -11.04, -0.54], [20.6, 11.4, 20.5], 0.7, 0, (p) => {
    const ear = Math.max(box(p, [14, 0, 10], [2.5, 9, 9]), (p[2] - 11 + 0.2 * (p[0] - 14)) / 1.02 + 0.3 * Math.sin(p[1] * 0.9));
    return Math.min(box(p, [0, 0, 3], [18, 9, 2]), box(p, [-14, 0, 10], [2.5, 9, 9]), ear);
  });
}
