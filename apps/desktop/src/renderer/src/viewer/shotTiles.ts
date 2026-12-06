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
 * The tiles of a picture `factor` times the view's size, each as large as the view, row by row from the top left. Each
 * is drawn on its own with the camera's view offset: one picture of four times the size would need composer buffers
 * (MSAA, occlusion) of over a gigabyte.
 */
export function tilesOf(width: number, height: number, factor: number): Tile[] {
  const tiles: Tile[] = [];
  for (let row = 0; row < factor; row += 1) for (let column = 0; column < factor; column += 1) tiles.push({ x: column * width, y: row * height, width, height });
  return tiles;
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
