import { Box3, Vector3, type Sphere } from 'three';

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
 * The feature edges for a part this many pixels in radius: full from 220 px up, then fainter and thinner, and gone at
 * 110 px and below, where only the outline (silhouette, kept at SILHOUETTE_MIN_SCALE) shapes the part. Faint sub-pixel
 * edges down to 30 px still showed as stripes on Manuel's GPU at about 80 px (Rollwagen, 11.12.2026, after #788).
 * In steps of 0.05, like `lineScaleFor`.
 */
export function edgeLookFor(radiusPixels: number): EdgeLook {
  const t = Math.min(1, Math.max(0, (radiusPixels - 70) / 150));
  const gone = Math.min(1, Math.max(0, (radiusPixels - 110) / 50));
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

/** A region of the view in normalised view coordinates (x right, y up, both from -1 to 1). */
export interface Region {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Room left at the rim of the view, in view coordinates. */
const RIM = 0.05;
/** Below this share of the view's width or height a free region is no use to frame parts in. */
const LEAST_FREE = 0.35;

/**
 * The regions left free by what covers the view (toolbar, panels, cube, axes): a cover in a corner leaves the view beside
 * it or the view below (above) it, one across the middle the latter and what is wide enough on either side. The whole view where nothing usable is left.
 */
export function freeRegions(covers: readonly Region[]): Region[] {
  const whole: Region = { minX: RIM - 1, maxX: 1 - RIM, minY: RIM - 1, maxY: 1 - RIM };
  const usable = ({ minX, maxX, minY, maxY }: Region) => maxX - minX >= 2 * LEAST_FREE && maxY - minY >= 2 * LEAST_FREE;
  let regions = [whole];
  for (const cover of covers) {
    regions = regions.flatMap((region) => {
      const level = cover.minY + cover.maxY > 0 ? { ...region, maxY: Math.min(region.maxY, cover.minY) } : { ...region, minY: Math.max(region.minY, cover.maxY) };
      const left = { ...region, maxX: Math.min(region.maxX, cover.minX) };
      const right = { ...region, minX: Math.max(region.minX, cover.maxX) };
      return [level, ...(cover.maxX > 0 ? [left] : []), ...(cover.minX < 0 ? [right] : [])].filter(usable);
    });
  }
  return regions.length > 0 ? regions : [whole];
}

/** The same without perspective: how many world units a pixel is, and where to look so the boxes stand in the middle of the largest free region. */
export function fitFlat(view: { width: number; height: number }, boxes: readonly Box3[], direction: Vector3, regions: readonly Region[]): { target: Vector3; pixel: number } {
  const toward = direction.clone().normalize();
  const right = new Vector3(0, 0, 1).cross(toward).normalize();
  const up = toward.clone().cross(right);
  const target = boxes.reduce((all, box) => all.union(box), new Box3()).getCenter(new Vector3());
  const reach = (axis: Vector3) => {
    const at = boxes.flatMap((box) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target).dot(axis)));
    return [Math.min(...at), Math.max(...at)] as const;
  };
  const [[x0, x1], [y0, y1]] = [reach(right), reach(up)];
  const fits = regions.map((region) => ({ region, pixel: Math.max((2 * (x1 - x0)) / ((region.maxX - region.minX) * view.width), (2 * (y1 - y0)) / ((region.maxY - region.minY) * view.height)) }));
  const { region, pixel } = fits.reduce((best, fit) => (fit.pixel < best.pixel ? fit : best));
  target.addScaledVector(right, (x0 + x1) / 2 - ((region.minX + region.maxX) / 4) * view.width * pixel).addScaledVector(up, (y0 + y1) / 2 - ((region.minY + region.maxY) / 4) * view.height * pixel);
  return { target, pixel };
}

/**
 * How a perspective camera looking along -`direction` must stand to see every box in the free region that shows them
 * largest: its distance from `target`, the middle of their common box, and how far it moves aside (right, up) so they
 * sit in that region. Fitted to the parts' own corners: their common box has empty corners, which left the parts a
 * third of the view (Rollwagen, 12.12.2026).
 */
export function fitBoxes(camera: { fov: number; aspect: number; up: Vector3 }, boxes: readonly Box3[], direction: Vector3, regions: readonly Region[] = freeRegions([])): { target: Vector3; distance: number; aside: [number, number] } {
  const toward = direction.clone().normalize();
  const right = toward.clone().negate().cross(camera.up).normalize();
  if (right.lengthSq() < 1e-9) right.set(1, 0, 0);
  const up = right.clone().cross(toward.clone().negate()).normalize();
  const tanV = Math.tan((camera.fov * Math.PI) / 360);
  const tanH = tanV * camera.aspect;
  const target = boxes.reduce((all, box) => all.union(box), new Box3()).getCenter(new Vector3());
  // Per corner: how far right, up and toward the camera it lies.
  const corners = boxes.flatMap((box) =>
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const v = new Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
      return [v.dot(right), v.dot(up), v.dot(toward)] as const;
    }),
  );
  // A corner lies between low and high (tangents) when low * (d - t) <= x - aside <= high * (d - t); the tightest on each side decides.
  const most = (of: (corner: (typeof corners)[number]) => number) => corners.reduce((max, corner) => Math.max(max, of(corner)), -Infinity);
  const along = (axis: 0 | 1, low: number, high: number) => {
    const above = most((c) => c[axis] + high * c[2]);
    const below = most((c) => -c[axis] - low * c[2]);
    const distance = (above + below) / (high - low);
    // Farther back than this axis needs, the parts stay in the middle of the region.
    return { distance, aside: (d: number) => (above - below - (high + low) * d) / 2 };
  };
  const near = most((c) => c[2]) + 1;
  const fits = regions.map((region) => {
    const h = along(0, region.minX * tanH, region.maxX * tanH);
    const v = along(1, region.minY * tanV, region.maxY * tanV);
    const distance = Math.max(near, h.distance, v.distance);
    return { target, distance, aside: [h.aside(distance), v.aside(distance)] as [number, number] };
  });
  return fits.reduce((best, fit) => (fit.distance < best.distance ? fit : best));
}
