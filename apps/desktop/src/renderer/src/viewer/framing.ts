import { Vector3, type Box3, type Sphere } from 'three';

/** Room the design may take beyond the framed sphere before the camera frames it again. */
const GROWTH_ALLOWANCE = 1.05;
/** Below this share of the framed radius the design looks lost in the view and is framed again. */
const SHRINK_LIMIT = 0.4;

/**
 * Whether a design whose bounds are now `bounds` no longer fits the view framed for `framed`:
 * it grew out of it (or moved away), or it shrank to a small part of it.
 */
export function needsReframe(framed: Sphere | null, bounds: Sphere): boolean {
  if (bounds.radius <= 0) return false;
  if (!framed || framed.radius <= 0) return true;
  const reach = framed.center.distanceTo(bounds.center) + bounds.radius;
  if (reach > framed.radius * GROWTH_ALLOWANCE) return true;
  return bounds.radius < framed.radius * SHRINK_LIMIT;
}

/**
 * The grid cell for a part of this radius in mm: about a sixth of it, rounded up to 1, 2 or 5 times
 * a power of ten, never below 1 mm. A 40 mm clip gets 5 mm cells, a 300 mm housing 50 mm cells.
 */
export function gridStep(radius: number): number {
  const raw = Math.max(1, radius / 6);
  const power = 10 ** Math.floor(Math.log10(raw));
  const factor = [1, 2, 5, 10].find((step) => step * power >= raw - 1e-9) ?? 10;
  return factor * power;
}

/** How the feature edges of a part this far out are drawn: their share of the full opacity and of the full width. */
export interface EdgeLook {
  opacity: number;
  width: number;
}

/**
 * The feature edges for a part this many pixels in radius: full from 220 px up, then fading to 40 % opacity and half
 * width at 70 px, where the ribs of a wall lie a few pixels apart (Rollwagen, 11.12.2026), and gone at 30 px and below.
 * Opacity alone took them all away at 100 px and left the part flat (measured at 59 px); both lowered together keep the
 * ribs as a faint texture. A part a few dozen pixels across showed them closest to the curtain of stripes Manuel saw on
 * his GPU, so there only the outline (silhouette) stays. In steps of 0.05, like `lineScaleFor`.
 */
export function edgeLookFor(radiusPixels: number): EdgeLook {
  const t = Math.min(1, Math.max(0, (radiusPixels - 70) / 150));
  const gone = Math.min(1, Math.max(0, (radiusPixels - 30) / 40));
  const step = (value: number) => Math.round(value * 20) / 20;
  return { opacity: step((0.4 + 0.6 * t) * gone), width: step(0.5 + 0.5 * t) };
}

/**
 * How wide lines may be for the part's size on screen: full width from about 220 px of radius,
 * down to half for a part zoomed far out, where fixed-width lines ran together into a black mass.
 * Reported in steps of 0.05, so zooming re-renders only now and then.
 */
export function lineScaleFor(radiusPixels: number): number {
  return Math.round(Math.min(1, Math.max(0.5, radiusPixels / 220)) * 20) / 20;
}

/** A region of the view the buttons cover, in normalised view coordinates (x right, y up, both from -1 to 1). */
export interface Cover {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The most the camera backs off to clear the buttons, and the step it does so in. */
const CLEAR_STEPS = 10;
const CLEAR_STEP = 0.04;

/**
 * The distance to look at `box` from (the camera sits at `centre` + `direction` * distance) so no edge of it reaches under
 * a cover: the exploded view pushed a part under the camera switch below the cube (Rollwagen, 11.12.2026). Backs off in
 * 4 % steps, at most 40 % farther; a box that clears from the start keeps the distance it came with.
 */
export function clearOfCovers(
  camera: { fov: number; aspect: number; up: Vector3 },
  box: Box3,
  centre: Vector3,
  direction: Vector3,
  distance: number,
  covers: Cover[],
): number {
  if (covers.length === 0 || box.isEmpty()) return distance;
  const toward = direction.clone().normalize();
  const right = toward.clone().negate().cross(camera.up).normalize();
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  const up = right.clone().cross(toward.clone().negate()).normalize();
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  // The twelve edges, in nine points each: a corner may lie clear while an edge cuts across a cover.
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(centre));
  const points: Vector3[] = [];
  for (let a = 0; a < 8; a += 1) {
    for (let b = a + 1; b < 8; b += 1) {
      if (((a ^ b) & ((a ^ b) - 1)) !== 0) continue;
      const [from, to] = [corners[a], corners[b]];
      if (from && to) for (let k = 0; k <= 8; k += 1) points.push(from.clone().lerp(to, k / 8));
    }
  }
  for (let step = 0; step <= CLEAR_STEPS; step += 1) {
    const d = distance * (1 + CLEAR_STEP * step);
    const clear = points.every((v) => {
      const depth = d - v.dot(toward);
      if (depth <= 0) return true;
      const x = v.dot(right) / (depth * tanH);
      const y = v.dot(up) / (depth * tanV);
      return !covers.some((c) => x > c.minX && x < c.maxX && y > c.minY && y < c.maxY);
    });
    if (clear) return d;
  }
  return distance * (1 + CLEAR_STEP * CLEAR_STEPS);
}
