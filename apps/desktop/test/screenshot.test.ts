import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { viewImageSchema } from '../src/shared/contract';
import { fittingFactor, overlapOf, tileScale, tilesOf, viewBand } from '../src/renderer/src/viewer/shotTiles';

const png = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
};

describe('a picture of the view (UI 2027 B13)', () => {
  it('cuts a picture of twice the size into four tiles of the view, row by row from the top left', () => {
    const view = { width: 800, height: 600 };
    expect(tilesOf(view, view)).toEqual([{ x: 0, y: 0, width: 800, height: 600 }]);
    expect(tilesOf({ width: 1600, height: 1200 }, view)).toEqual([
      { x: 0, y: 0, width: 800, height: 600 },
      { x: 800, y: 0, width: 800, height: 600 },
      { x: 0, y: 600, width: 800, height: 600 },
      { x: 800, y: 600, width: 800, height: 600 },
    ]);
    const four = tilesOf({ width: 4000, height: 2000 }, { width: 1000, height: 500 });
    expect(four).toHaveLength(16);
    // Together they cover the picture once: no gap, no overlap.
    expect(four.reduce((sum, tile) => sum + tile.width * tile.height, 0)).toBe(4000 * 2000);
    expect(four.at(-1)).toEqual({ x: 3000, y: 1500, width: 1000, height: 500 });
  });

  it('lets overlapping tiles keep only their inner part and still cover the picture without a gap', () => {
    // The view 1000 × 500, overlap 100: each tile keeps 800 × 300; the last row and column move back inside.
    const tiles = tilesOf({ width: 2000, height: 1000 }, { width: 1000, height: 500 }, 100);
    expect(tiles.map((tile) => tile.x).slice(0, 3)).toEqual([0, 800, 1200]);
    expect([...new Set(tiles.map((tile) => tile.y))]).toEqual([0, 300, 600, 700]);
    expect(tiles).toHaveLength(12);
    for (const tile of tiles) expect(tile).toMatchObject({ width: 800, height: 300 });
    // Every pixel of the 2000 × 1000 picture lies in a tile.
    const covered = (x: number, y: number) => tiles.some((tile) => x >= tile.x && x < tile.x + tile.width && y >= tile.y && y < tile.y + tile.height);
    for (let y = 0; y < 1000; y += 7) for (let x = 0; x < 2000; x += 7) expect(covered(x, y)).toBe(true);
    expect(covered(1999, 999)).toBe(true);
  });

  it('draws a canvas as large as the picture in one tile, a larger one cut back to the picture', () => {
    expect(tilesOf({ width: 2432, height: 1952 }, { width: 2432, height: 1952 })).toEqual([{ x: 0, y: 0, width: 2432, height: 1952 }]);
    // One pixel more (a resolution that rounds up): still one tile at the corner, the rest falls outside the picture.
    expect(tilesOf({ width: 2432, height: 1952 }, { width: 2433, height: 1953 })).toEqual([{ x: 0, y: 0, width: 2433, height: 1953 }]);
  });

  it('draws the tiles as large as the picture, at most a 4K view and the longest side the GPU takes', () => {
    const view = { width: 1216, height: 976 };
    expect(tileScale(view, 1, 16_384)).toBe(1);
    // 2×: the whole picture in one canvas; 4×: as many pixels as a 4K view.
    expect(tileScale(view, 2, 16_384)).toBe(2);
    expect(tileScale(view, 4, 16_384)).toBeCloseTo(Math.sqrt((3840 * 2160) / (1216 * 976)), 6);
    expect(tileScale(view, 4, 2432)).toBe(2);
    // A view as large as 4K already: as large as it is.
    expect(tileScale({ width: 3840, height: 2160 }, 4, 16_384)).toBe(1);
  });

  it('overlaps the tiles by the occlusion radius as large as it appears, plus the blur, at most a third of the view', () => {
    const tile = { width: 1216, height: 976 };
    // Parallel: 100 mm high in a picture of 2000 px are 20 px per mm; 10 mm occlusion: 1.25 × 200 + 24.
    const parallel = new OrthographicCamera(-50, 50, 50, -50);
    expect(overlapOf(parallel, 2000, { center: new Vector3(), radius: 30, ao: 10 }, tile)).toBe(274);
    expect(overlapOf(parallel, 2000, null, tile)).toBe(0);
    // Twice the zoom, twice the pixels; too much is held at a third of the shorter side.
    parallel.zoom = 2;
    expect(overlapOf(parallel, 2000, { center: new Vector3(), radius: 30, ao: 10 }, tile)).toBe(325);
    // Perspective, 90°: the sphere's nearest point 50 mm ahead, 1000 px high: 10 px per mm there; 4 mm: 1.25 × 40 + 24.
    const perspective = new PerspectiveCamera(90, 1, 0.1, 1000);
    perspective.position.set(0, 0, 100);
    perspective.lookAt(0, 0, 0);
    perspective.updateMatrixWorld();
    expect(overlapOf(perspective, 1000, { center: new Vector3(), radius: 50, ao: 4 }, tile)).toBe(74);
    // The camera inside the sphere: the nearest point is the near plane, the overlap the largest allowed.
    expect(overlapOf(perspective, 1000, { center: new Vector3(), radius: 200, ao: 4 }, tile)).toBe(325);
  });

  it('lowers the factor where the picture would be wider than a canvas holds', () => {
    expect(fittingFactor(2400, 1350, 4)).toBe(4);
    expect(fittingFactor(5120, 1440, 4)).toBe(3);
    expect(fittingFactor(20_000, 100, 2)).toBe(1);
  });

  it('places a tile in the height of the whole picture, so the background gradient runs across the tiles', () => {
    expect(viewBand(null)).toEqual([0, 1]);
    expect(viewBand({ enabled: false, fullHeight: 1200, offsetY: 600, height: 600 })).toEqual([0, 1]);
    // The top row of two: its bottom edge lies halfway up, it covers the upper half.
    expect(viewBand({ enabled: true, fullHeight: 1200, offsetY: 0, height: 600 })).toEqual([0.5, 0.5]);
    expect(viewBand({ enabled: true, fullHeight: 2400, offsetY: 1800, height: 600 })).toEqual([0, 0.25]);
  });

  it('takes a PNG from the view and refuses other bytes, an empty picture and one over 256 MB', () => {
    expect(viewImageSchema.safeParse({ png: png(5_000_000) }).success).toBe(true);
    expect(viewImageSchema.safeParse({ png: png(8) }).success).toBe(false);
    expect(viewImageSchema.safeParse({ png: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5]) }).success).toBe(false);
    expect(viewImageSchema.safeParse({ png: png(256 * 1024 * 1024 + 1) }).success).toBe(false);
    expect(viewImageSchema.safeParse({ png: png(100), name: 'elsewhere.png' }).success).toBe(false);
  });
});
