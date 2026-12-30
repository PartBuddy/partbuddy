import { Vector3, type OrthographicCamera, type PerspectiveCamera } from 'three';

/** A part of a picture of the view (UI 2027 B13), in its pixels from the top left. */
export interface Tile {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** The longest side a 2D canvas takes in Chromium (pixels); a larger factor is lowered to fit. */
const MAX_SIDE = 16_384;
/**
 * The most pixels a tile is drawn with: a 4K view's, whose composer buffers (MSAA, occlusion) a GPU driving such a
 * display holds anyway. The whole picture at once would need over a gigabyte at 4×.
 */
const TILE_PIXELS = 3840 * 2160;

/**
 * How many times the view's resolution the tiles of a picture `factor` times its size are drawn at: as large as the
 * picture, at most TILE_PIXELS and the GPU's longest side. Larger tiles draw the overlap fewer times: every frame costs
 * by its pixels, on the UHD 770 108 tiles of the view's size took 13.5 s at 4× (B13).
 */
export function tileScale(view: Size, factor: number, maxSide: number): number {
  return Math.max(1, Math.min(factor, Math.sqrt(TILE_PIXELS / Math.max(1, view.width * view.height)), maxSide / Math.max(1, view.width, view.height)));
}

/**
 * The tiles of a picture of size `full`, row by row from the top left. Each is drawn on its own with the camera's view
 * offset in the view's canvas of size `tile`. The view draws a tile with `overlap` pixels more on every side and only
 * the inner part is kept: the occlusion near a tile's edge then sees what lies beyond it (no seams). The last row and
 * column move back inside the picture, so every tile has the canvas's size less the overlap; they cover the picture
 * without a gap. A canvas as large as the picture draws it in one tile.
 */
export function tilesOf(full: Size, tile: Size, overlap = 0): Tile[] {
  const tiles: Tile[] = [];
  const along = (whole: number, size: number) => {
    const step = size - 2 * overlap;
    return Array.from({ length: Math.ceil(whole / step) }, (_, index) => Math.max(0, Math.min(index * step, whole - step)));
  };
  for (const y of along(full.height, tile.height)) for (const x of along(full.width, tile.width)) tiles.push({ x, y, width: tile.width - 2 * overlap, height: tile.height - 2 * overlap });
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
 * the view's shorter side, also when the tiles are drawn larger: more would cost many tiles for the occlusion's farthest
 * samples (no seam left at 4× with it, B13 measurement); none without occlusion.
 */
export function overlapOf(camera: PerspectiveCamera | OrthographicCamera, fullHeight: number, reach: Reach | null, view: Size): number {
  if (!reach || reach.ao <= 0) return 0;
  let perUnit: number;
  if ('isOrthographicCamera' in camera) perUnit = (fullHeight * camera.zoom) / (camera.top - camera.bottom);
  else {
    // The nearest depth of the sphere along the view: the centre's depth less the radius.
    const depth = reach.center.clone().sub(camera.getWorldPosition(new Vector3())).dot(camera.getWorldDirection(new Vector3())) - reach.radius;
    perUnit = (fullHeight * camera.zoom) / (2 * Math.max(camera.near, depth) * Math.tan((camera.fov * Math.PI) / 360));
  }
  const wanted = Math.ceil(OVERLAP_SAFETY * reach.ao * perUnit + DENOISE_PX);
  return Math.min(wanted, Math.floor(Math.min(view.width, view.height) / 3));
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
