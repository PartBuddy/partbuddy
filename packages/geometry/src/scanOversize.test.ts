import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf } from './scanEdit';
import { betweenFaces, faceAt } from './scanFace';
import { layerSides, oversizeOf, rightSized, type SizeCheck } from './scanOversize';
import { ScanSurfaceTree } from './scanSurface';
import type { Vec3 } from './scanVec';
import { solidMesh, type Shape } from './testShapes';

/** A bar of 100 × 12 × 10 mm with a hole of 6 mm through its height, as a scan with ripples of ±0.03 mm. */
const bar: Shape = ([x, y, z]) => Math.max(Math.abs(x) - 50, Math.abs(y) - 6, Math.abs(z) - 5, 3 - Math.hypot(x - 20, y));
function scanned(layer: number, scale: number): ScanMesh {
  // Moved out by the layer as a distance, then scaled: the way a scanner would have it.
  const mesh = solidMesh((p) => bar(p) - layer, [53, 9, 8], 0.7);
  return { ...mesh, positions: mesh.positions.map((value, i) => value * scale + 0.03 * Math.sin((mesh.positions[i - (i % 3)] ?? 0) * 1.7 + (mesh.positions[i - (i % 3) + 1] ?? 0) * 2.3 + (mesh.positions[i - (i % 3) + 2] ?? 0) * 1.1 + i % 3)) };
}
function sizeOf(mesh: ScanMesh, real: number, ...points: Vec3[]): SizeCheck {
  const facets = facetsOf(mesh);
  const surface = new ScanSurfaceTree(mesh);
  const [a, b] = points.map((point) => faceAt(mesh, facets, surface.near(point)?.at ?? point));
  if (!a) throw new Error('no face');
  const scan = b ? betweenFaces(a, b).distance : 'radius' in a.surface ? a.surface.radius * 2 : undefined;
  if (scan === undefined) throw new Error('no size');
  return { scan, real, sides: layerSides(a, b ?? undefined) };
}
const width = (mesh: ScanMesh) => sizeOf(mesh, 12, [-20, 6, 0], [-20, -6, 0]);
const length = (mesh: ScanMesh) => sizeOf(mesh, 100, [50, 0, 0], [-50, 0, 0]);
const hole = (mesh: ScanMesh) => sizeOf(mesh, 6, [23, 0, 0]);
/** How far (mm) the scan lies off the true bar, for 95 % of its places. */
function astray(mesh: ScanMesh): number {
  const truth = new ScanSurfaceTree(solidMesh(bar, [53, 9, 8], 0.4));
  return new ScanSurfaceTree(mesh).sample(3000, 5).map(({ p }) => truth.near(p)?.distance ?? Infinity).sort((a, b) => a - b)[2850] ?? Infinity;
}

describe('a scan that is too large', { timeout: 60_000 }, () => {
  it('knows which sizes a layer adds to', () => {
    const mesh = scanned(0, 1);
    expect(width(mesh).sides).toBe(2);
    expect(hole(mesh).sides).toBe(-2);
    // From the bar's end to the hole's axis: one side.
    const facets = facetsOf(mesh);
    const [end, round] = [faceAt(mesh, facets, [50, 0, 0]), faceAt(mesh, facets, [23, 0, 0])];
    expect(end && round && layerSides(end, round)).toBe(1);
  });

  it.each([[0.2, 1], [-0.15, 1], [0, 1.02], [0.2, 1.01], [0.15, 0.985]])('tells a layer of %f mm and a scale of %f apart by two sizes, and takes both off', (layer, scale) => {
    const mesh = scanned(layer, scale);
    const found = oversizeOf(width(mesh), length(mesh));
    if (typeof found === 'string') throw new Error(`${found} ${JSON.stringify([width(mesh), length(mesh)])}`);
    expect(found.told).toBe(true);
    // The layer was scaled with the part.
    expect(Math.abs(found.layer - layer * scale)).toBeLessThan(0.02);
    expect(Math.abs(found.scale - scale)).toBeLessThan(0.0006);
    expect(astray(rightSized(mesh, found))).toBeLessThan(0.08);
  });

  it('assumes a layer from one size, a hole growing when it goes, and the scale where no layer is that thick', () => {
    const mesh = scanned(0.2, 1);
    const found = oversizeOf(hole(mesh));
    expect(found).toMatchObject({ scale: 1, told: false });
    expect(typeof found === 'string' ? NaN : found.layer).toBeCloseTo(0.2, 1);
    expect(oversizeOf({ scan: 25.4, real: 1, sides: 2 })).toEqual({ layer: 0, scale: 25.4, told: false });
    expect(oversizeOf({ scan: 20.2, real: 20, sides: 0 })).toEqual({ layer: 0, scale: 1.01, told: false });
  });

  it('says when two sizes tell nothing', () => {
    expect(oversizeOf({ scan: 12.4, real: 12, sides: 2 }, { scan: 15.4, real: 15, sides: 2 })).toBe('alike');
    expect(oversizeOf({ scan: 12.4, real: 12, sides: 2 }, { scan: 60, real: 100, sides: 2 })).toBe('twisted');
    // A hole and a pin of one size: the layer works against each.
    expect(oversizeOf({ scan: 10.4, real: 10, sides: 2 }, { scan: 9.6, real: 10, sides: -2 })).toMatchObject({ layer: 0.2, scale: 1 });
  });
});
