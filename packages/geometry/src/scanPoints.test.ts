import { describe, expect, it } from 'vitest';

import { parseScan } from './scan';
import { ScanSurfaceTree } from './scanSurface';
import { bracket, scannedFrom, solidMesh } from './testShapes';

/** A scan as a scanner exports its points: a PLY with normals and colours, but no triangles. */
function pointsPly(count: number, normals = true): { bytes: Uint8Array; part: ScanSurfaceTree } {
  const part = new ScanSurfaceTree(scannedFrom(solidMesh(bracket, [20, 11, 10]), [0.1, 0.15, 0.98], 5));
  const lines = part.sample(count, 3).map(({ p, n }) => [...p, ...(normals ? n : []), 255, 0, 0].join(' '));
  const head = ['ply', 'format ascii 1.0', `element vertex ${count}`, ...['x', 'y', 'z', ...(normals ? ['nx', 'ny', 'nz'] : [])].map((name) => `property float ${name}`), ...['red', 'green', 'blue'].map((name) => `property uchar ${name}`), 'end_header'];
  return { bytes: new TextEncoder().encode([...head, ...lines, ''].join('\n')), part };
}

describe('a scan of points', () => {
  it('gets a surface through them, open where none are', () => {
    const { bytes, part } = pointsPly(60_000);
    const mesh = parseScan(bytes, 'ply');
    // Three million points gave nine million triangles once, too many to work with.
    expect(mesh.index.length / 3).toBeLessThan(60_000 * 1.1);
    const made = new ScanSurfaceTree(mesh);
    const off = (from: ScanSurfaceTree, to: ScanSurfaceTree) => from.sample(4000, 7).map(({ p }) => to.near(p)?.distance ?? Infinity).sort((a, b) => a - b);
    const [stray, missed] = [off(made, part), off(part, made)];
    expect(stray[2000]).toBeLessThan(0.03);
    // An edge is rounded by up to the grid, 0.3 mm here.
    expect(stray[3800]).toBeLessThan(0.25);
    // The underside was not scanned: nothing is made up there beyond a rim.
    expect(stray.at(-1)).toBeLessThan(1);
    expect(missed[3800]).toBeLessThan(0.1);
    // It faces outwards, as the points do.
    expect(made.sample(500, 9).filter(({ p, n }) => { const near = part.near(p); return near && part.normal(near.triangle).reduce((sum, value, k) => sum + value * (n[k] ?? 0), 0) > 0; }).length).toBeGreaterThan(450);
    expect([...(mesh.colors ?? [])].slice(0, 3).map((value) => Math.round(value * 100) / 100)).toEqual([1, 0, 0]);
  });

  it('is refused without the way the points face', () => {
    expect(() => parseScan(pointsPly(100, false).bytes, 'ply')).toThrow(expect.objectContaining({ reason: 'points' }) as Error);
  });
});
