import { describe, expect, it } from 'vitest';

import { viewImageSchema } from '../src/shared/contract';
import { fittingFactor, tilesOf, viewBand } from '../src/renderer/src/viewer/shotTiles';

const png = (size: number) => {
  const bytes = new Uint8Array(size);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
};

describe('a picture of the view (UI 2027 B13)', () => {
  it('cuts a picture of twice the size into four tiles of the view, row by row from the top left', () => {
    expect(tilesOf(800, 600, 1)).toEqual([{ x: 0, y: 0, width: 800, height: 600 }]);
    expect(tilesOf(800, 600, 2)).toEqual([
      { x: 0, y: 0, width: 800, height: 600 },
      { x: 800, y: 0, width: 800, height: 600 },
      { x: 0, y: 600, width: 800, height: 600 },
      { x: 800, y: 600, width: 800, height: 600 },
    ]);
    const four = tilesOf(1000, 500, 4);
    expect(four).toHaveLength(16);
    // Together they cover the picture once: no gap, no overlap.
    expect(four.reduce((sum, tile) => sum + tile.width * tile.height, 0)).toBe(4000 * 2000);
    expect(four.at(-1)).toEqual({ x: 3000, y: 1500, width: 1000, height: 500 });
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
