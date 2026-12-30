import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf } from './scanEdit';
import { mainFaces, openSide } from './scanFace';
import { sectionOf } from './scanSection';
import { boxOnTable, wavySheet } from './testShapes';

describe('sectionOf', () => {
  it('closes round a pin, and stays open where the scan has a gap', () => {
    // The seam of the sheet is not joined: its two ends lie at the same place, within the noise.
    const pin = wavySheet(160, 40, (u, v) => [10 * Math.cos(u * Math.PI * 2), 10 * Math.sin(u * Math.PI * 2), v * 40], false);
    const [outline, ...others] = sectionOf(pin, 2, 20.1);
    expect(others).toHaveLength(0);
    expect(outline?.closed).toBe(false);
    expect(outline?.length).toBeCloseTo(20 * Math.PI, 0);
  });

  it('follows every wall of a box', () => {
    const outlines = sectionOf(boxOnTable(), 2, 10.3);
    // Four walls whose edges are not joined.
    expect(outlines.map((outline) => Math.round(outline.length)).slice(0, 4)).toEqual([40, 40, 20, 20]);
    expect(sectionOf(boxOnTable(), 2, 99)).toEqual([]);
  });
});

describe('openSide', () => {
  /** A cube of 10 mm; without its last two triangles nothing faces +y. */
  const corners = Float32Array.from([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10, 10, 10, 10, 0, 10, 10]);
  const sides = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [0, 4, 7], [0, 7, 3], [3, 7, 6], [3, 6, 2]];
  const cube = (count: number): ScanMesh => ({ positions: corners, index: Uint32Array.from(sides.slice(0, count).flat()), colors: null });

  it('says which side is missing, and nothing of a whole part', () => {
    const open = openSide(facetsOf(cube(10)));
    expect(open?.area).toBeCloseTo(100, 3);
    [0, 1, 0].forEach((want, k) => {
      expect(open?.facing[k]).toBeCloseTo(want, 5);
    });
    expect(openSide(facetsOf(cube(12)))).toBeNull();
  });
});

describe('mainFaces', () => {
  it('names a small hole beside the large faces', () => {
    const box = boxOnTable();
    const hole = wavySheet(60, 25, (u, v) => [60 + 4 * Math.cos(u * Math.PI * 2), 4 * Math.sin(u * Math.PI * 2), v * 10], true);
    const both: ScanMesh = { positions: Float32Array.from([...box.positions, ...hole.positions]), index: Uint32Array.from([...box.index, ...Array.from(hole.index, (v) => v + box.positions.length / 3)]), colors: null };
    const faces = mainFaces(both, facetsOf(both), 6);
    expect(faces.at(-1)).toMatchObject({ hollow: true, surface: { kind: 'cylinder', radius: expect.closeTo(4, 1) as number } });
  }, 30_000);


  it('finds the large faces of a box on its table, largest first, each once', () => {
    const box = boxOnTable();
    const faces = mainFaces(box, facetsOf(box), 6);
    expect(faces).toHaveLength(6);
    expect(faces.every((face) => face.surface.kind === 'plane')).toBe(true);
    const areas = faces.map((face) => Math.round(face.area));
    expect(areas).toEqual([...areas].sort((a, b) => b - a));
    // Table 10,000 less the box's 800; two walls of 1,200, the top of 800, two walls of 600.
    expect(areas[0]).toBeGreaterThan(8500);
    expect(areas[5]).toBeGreaterThan(450);
  }, 30_000);
});
