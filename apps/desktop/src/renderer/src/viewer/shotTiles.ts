import { Vector3, type OrthographicCamera, type PerspectiveCamera } from 'three';

/** A part of a picture of the view (UI 2027 B13), in its pixels from the top left. */
export interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The longest side a 2D canvas takes in Chromium (pixels); a larger factor is lowered to fit. */
const MAX_SIDE = 16_384;

/**
 * The tiles of a picture `factor` times the view's size, row by row from the top left. Each is drawn on its own with
 * the camera's view offset: one picture of four times the size would need composer buffers (MSAA, occlusion) of over a
 * gigabyte. The view draws a tile with `overlap` pixels more on every side and only the inner part is kept: the
 * occlusion near a tile's edge then sees what lies beyond it (no seams). The last row and column move back inside the
 * picture, so every tile has the view's size less the overlap; they cover the picture without a gap.
 */
export function tilesOf(width: number, height: number, factor: number, overlap = 0): Tile[] {
  const tiles: Tile[] = [];
  const along = (size: number) => {
    const full = size * factor;
    const step = size - 2 * overlap;
    return Array.from({ length: Math.ceil(full / step) }, (_, index) => Math.min(index * step, full - step));
  };
  for (const y of along(height)) for (const x of along(width)) tiles.push({ x, y, width: width - 2 * overlap, height: height - 2 * overlap });
  return tiles;
}

/** What the occlusion reaches: the model's bounding sphere and the occlusion radius, in model units (mm). */
export interface Reach {
  center: Vector3;
  radius: number;
  ao: number;
}

/** Overlap over the occlusion's reach in pixels: a margin for the slant of a perspective edge and rounding. */
const OVERLAP_SAFETY = 1.25;
/** N8AO's blur of the occlusion (Medium: 12 px, two passes), in pixels of the picture. */
const DENOISE_PX = 24;

/**
 * The overlap a tile of a picture `fullHeight` pixels high needs, so the occlusion near its edge sees everything it
 * samples: the occlusion radius as large as it appears on the model's nearest point, plus the blur. At most a third of
 * the tile's shorter side: more would cost many tiles for the occlusion's farthest samples (no seam left at 4× with it,
 * B13 measurement); none without occlusion.
 */
export function overlapOf(camera: PerspectiveCamera | OrthographicCamera, fullHeight: number, reach: Reach | null, tile: { width: number; height: number }): number {
  if (!reach || reach.ao <= 0) return 0;
  let perUnit: number;
  if ('isOrthographicCamera' in camera) perUnit = (fullHeight * camera.zoom) / (camera.top - camera.bottom);
  else {
    // The nearest depth of the sphere along the view: the centre's depth less the radius.
    const depth = reach.center.clone().sub(camera.getWorldPosition(new Vector3())).dot(camera.getWorldDirection(new Vector3())) - reach.radius;
    perUnit = (fullHeight * camera.zoom) / (2 * Math.max(camera.near, depth) * Math.tan((camera.fov * Math.PI) / 360));
  }
  const wanted = Math.ceil(OVERLAP_SAFETY * reach.ao * perUnit + DENOISE_PX);
  return Math.min(wanted, Math.floor(Math.min(tile.width, tile.height) / 3));
}

/** The largest factor up to `wanted` whose picture a 2D canvas still holds. */
export function fittingFactor(width: number, height: number, wanted: number): number {
  return Math.max(1, Math.min(wanted, Math.floor(MAX_SIDE / Math.max(width, height, 1))));
}

/** The part of a camera's whole picture a tile shows (three's `camera.view`). */
interface ViewOffset {
  enabled: boolean;
  fullHeight: number;
  offsetY: number;
  height: number;
}

/**
 * Where a tile lies in the whole picture's height, as an offset and a scale from its bottom edge (0) to its top (1):
 * a background gradient drawn per tile follows the whole picture instead of starting anew in each row. A camera
 * without an offset gets [0, 1].
 */
export function viewBand(view: ViewOffset | null | undefined): [number, number] {
  if (!view?.enabled || view.fullHeight <= 0) return [0, 1];
  return [(view.fullHeight - view.offsetY - view.height) / view.fullHeight, view.height / view.fullHeight];
}
