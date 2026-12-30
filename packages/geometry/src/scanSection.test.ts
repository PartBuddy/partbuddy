import { describe, expect, it } from 'vitest';

import { facetsOf } from './scanEdit';
import { mainFaces } from './scanFace';
import { fewerPoints, sectionOf } from './scanSection';
import { boxOnTable, wavySheet } from './testShapes';

describe('sectionOf', () => {
  it('closes round a pin, and stays open where the scan has a gap', () => {
    // The seam of the sheet is not joined: its two ends lie at the same place, within the noise.
    const pin = wavySheet(160, 40, (u, v) => [10 * Math.cos(u * Math.PI * 2), 10 * Math.sin(u * Math.PI * 2), v * 40], false);
    const [outline, ...others] = sectionOf(pin, 2, 20.1);
    expect(others).toHaveLength(0);
    expect(outline?.closed).toBe(false);
    expect(outline?.length).toBeCloseTo(20 * Math.PI, 0);
    const { points, stray } = fewerPoints(outline?.points ?? [], 24);
    expect(points.length).toBeLessThanOrEqual(24);
    expect(stray).toBeLessThan(0.5);
    for (const [x, y] of points) expect(Math.hypot(x, y)).toBeCloseTo(10, 0);
  });

  it('follows every wall of a box', () => {
    const outlines = sectionOf(boxOnTable(), 2, 10.3);
    // Four walls whose edges are not joined.
    expect(outlines.map((outline) => Math.round(outline.length)).slice(0, 4)).toEqual([40, 40, 20, 20]);
    expect(sectionOf(boxOnTable(), 2, 99)).toEqual([]);
  });
});

describe('mainFaces', () => {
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
  });
});
