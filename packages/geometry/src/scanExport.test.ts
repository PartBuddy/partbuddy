import { describe, expect, it } from 'vitest';

import { withoutTriangles } from './scanEdit';
import { smallerScan, write3mf } from './scanExport';
import { parseScan3mf } from './scan';
import { ScanSurfaceTree } from './scanSurface';
import { noisyLever } from './testShapes';

describe('giving a scan to other programs', () => {
  const lever = noisyLever();

  it('makes it smaller and says how far off it really is', async () => {
    const before = structuredClone(lever);
    const [fine, coarse] = [await smallerScan(lever, 0.05), await smallerScan(lever, 0.2)];
    expect(fine.mesh.index.length).toBeLessThan(lever.index.length);
    expect(coarse.mesh.index.length).toBeLessThan(fine.mesh.index.length / 2);
    for (const { mesh, usual, most } of [fine, coarse]) {
      const tree = new ScanSurfaceTree(mesh);
      const off = [...new Set(lever.index)].map((v) => tree.near([lever.positions[v * 3] ?? 0, lever.positions[v * 3 + 1] ?? 0, lever.positions[v * 3 + 2] ?? 0])?.distance ?? Infinity);
      expect(Math.max(...off)).toBeCloseTo(most, 6);
      expect(off.filter((value) => value <= usual + 1e-6).length / off.length).toBeGreaterThanOrEqual(0.95);
      expect(usual).toBeLessThan(most);
    }
    // The corners left move: where they stay put, as many triangles lie 0.047 and 0.064 mm off.
    expect(fine.usual).toBeLessThan(0.04);
    expect(coarse.usual).toBeLessThan(0.056);
    expect(lever).toEqual(before);
  });

  it('writes a 3MF that reads back as the same mesh, without the corners cut away', () => {
    const half = withoutTriangles(lever, Uint32Array.from({ length: lever.index.length / 6 }, (_, i) => i));
    const { mesh } = parseScan3mf(write3mf(half));
    expect(mesh.index.length).toBe(half.index.length);
    expect(mesh.positions.length / 3).toBe(new Set(half.index).size);
    for (let i = 0; i < half.index.length; i += 997) for (let k = 0; k < 3; k += 1) expect(mesh.positions[(mesh.index[i] ?? 0) * 3 + k]).toBeCloseTo(half.positions[(half.index[i] ?? 0) * 3 + k] ?? 0, 3);
  });
});
