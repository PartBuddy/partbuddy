import { Box3, Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { fitBoxes, freeRegions, gridStep, needsReframe } from '../src/renderer/src/viewer/framing';

const sphere = (x: number, y: number, z: number, radius: number) => new Sphere(new Vector3(x, y, z), radius);

describe('needsReframe', () => {
  it('frames a design that has not been framed yet', () => {
    expect(needsReframe(null, sphere(0, 0, 0, 10))).toBe(true);
  });

  it('frames again when the design grows out of the framed view', () => {
    // A 20 mm sketch first, then the 60 mm body built from it.
    expect(needsReframe(sphere(0, 0, 0, 10), sphere(0, 0, 20, 30))).toBe(true);
  });

  it('frames again when the design moves away from the framed view', () => {
    expect(needsReframe(sphere(0, 0, 0, 30), sphere(50, 0, 0, 10))).toBe(true);
  });

  it('keeps the view while the design stays inside it', () => {
    expect(needsReframe(sphere(0, 0, 0, 30), sphere(2, 0, 0, 29))).toBe(false);
    // A fillet that adds a hair stays within the allowance.
    expect(needsReframe(sphere(0, 0, 0, 30), sphere(0, 0, 0, 31))).toBe(false);
  });

  it('frames again when the design shrinks to a small part of the view', () => {
    expect(needsReframe(sphere(0, 0, 0, 30), sphere(0, 0, 0, 10))).toBe(true);
  });

  it('ignores an empty design', () => {
    expect(needsReframe(sphere(0, 0, 0, 30), new Sphere())).toBe(false);
  });
});

describe('gridStep', () => {
  it('rounds a sixth of the radius up to 1, 2 or 5 times a power of ten', () => {
    expect(gridStep(20)).toBe(5);
    expect(gridStep(40)).toBe(10);
    expect(gridStep(150)).toBe(50);
    expect(gridStep(700)).toBe(200);
  });

  it('never goes below 1 mm', () => {
    expect(gridStep(0.5)).toBe(1);
    expect(gridStep(6)).toBe(1);
  });
});

describe('lineScaleFor', () => {
  it('keeps full lines for a part that fills the view and halves them for a tiny one, in steps', async () => {
    const { lineScaleFor } = await import('../src/renderer/src/viewer/framing');
    expect(lineScaleFor(400)).toBe(1);
    expect(lineScaleFor(110)).toBe(0.5);
    expect(lineScaleFor(20)).toBe(0.5);
    expect(lineScaleFor(165)).toBe(0.75);
  });
});

describe('edgeLookFor', () => {
  it('draws a large part fully, a small one faint and thin, a tiny one without edges, and eases between', async () => {
    const { edgeLookFor } = await import('../src/renderer/src/viewer/framing');
    expect(edgeLookFor(400)).toEqual({ opacity: 1, width: 1 });
    expect(edgeLookFor(220)).toEqual({ opacity: 1, width: 1 });
    expect(edgeLookFor(160)).toEqual({ opacity: 0.75, width: 0.8 });
    expect(edgeLookFor(145)).toEqual({ opacity: 0.5, width: 0.75 });
    expect(edgeLookFor(110)).toEqual({ opacity: 0, width: 0.65 });
    expect(edgeLookFor(90)).toEqual({ opacity: 0, width: 0.55 });
    expect(edgeLookFor(70)).toEqual({ opacity: 0, width: 0.5 });
    expect(edgeLookFor(10)).toEqual({ opacity: 0, width: 0.5 });
  });
});

describe('freeRegions', () => {
  it('leaves the view beside or below a cover in a corner, and only below one across the middle', () => {
    const cube = { minX: 0.5, maxX: 1, minY: 0.4, maxY: 1 };
    const bar = { minX: -0.8, maxX: 0.4, minY: 0.9, maxY: 1 };
    expect(freeRegions([cube, bar])).toEqual([
      { minX: -0.95, maxX: 0.95, minY: -0.95, maxY: 0.4 },
      { minX: -0.95, maxX: 0.5, minY: -0.95, maxY: 0.9 },
    ]);
  });

  it('leaves the view beside a tall panel that reaches past the middle of a narrow one', () => {
    // The scan panel in a window of 1024 × 768 with the project panel open.
    expect(freeRegions([{ minX: -1, maxX: 0.05, minY: -0.6, maxY: 0.9 }])).toEqual([{ minX: 0.05, maxX: 0.95, minY: -0.95, maxY: 0.95 }]);
  });

  it('gives the whole view where nothing usable is left', () => {
    expect(freeRegions([{ minX: -1, maxX: 1, minY: -1, maxY: 1 }])).toEqual([{ minX: -0.95, maxX: 0.95, minY: -0.95, maxY: 0.95 }]);
  });
});

describe('fitBoxes', () => {
  const camera = { fov: 90, aspect: 1, up: new Vector3(0, 0, 1) };
  const from = new Vector3(1, 0, 0);
  const whole = [{ minX: -1, maxX: 1, minY: -1, maxY: 1 }];
  const box = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
  /** Where the corners of the boxes show, in view coordinates. */
  const shown = (boxes: Box3[], fit: ReturnType<typeof fitBoxes>) =>
    boxes.flatMap((b) => [b.min.x, b.max.x].flatMap((x) => [b.min.y, b.max.y].flatMap((y) => [b.min.z, b.max.z].map((z) => {
      const depth = fit.distance - (x - fit.target.x);
      return [(y - fit.target.y - fit.aside[0]) / depth, (z - fit.target.z - fit.aside[1]) / depth] as const;
    }))));

  it('stands back just far enough to see every corner', () => {
    // Seen from +X at 90 degrees: the near corners (x = 1) sit 1 off the axis, so 1 + 1 back from the centre.
    const { distance, aside } = fitBoxes(camera, [box], from, whole);
    expect(distance).toBeCloseTo(2);
    expect(Math.hypot(...aside)).toBeCloseTo(0);
    // A wide view needs no more room sideways; the height decides.
    expect(fitBoxes({ ...camera, aspect: 2 }, [box], from, whole).distance).toBeCloseTo(2);
  });

  it('fits what the parts cover, not the empty corners of their common box, into the free region', () => {
    const parts = [box, new Box3(new Vector3(-9, 5, 0), new Vector3(-8, 6, 1))];
    const region = { minX: -1, maxX: 0.5, minY: -0.6, maxY: 0.9 };
    const points = shown(parts, fitBoxes(camera, parts, from, [region]));
    expect(Math.min(...points.map(([x]) => x))).toBeCloseTo(region.minX);
    expect(Math.max(...points.map(([x]) => x))).toBeCloseTo(region.maxX);
    expect(points.every(([, y]) => y >= region.minY && y <= region.maxY)).toBe(true);
  });

  it('takes the region that shows the parts largest', () => {
    const flat = [new Box3(new Vector3(-1, -4, -1), new Vector3(1, 4, 1))];
    const [below, beside] = [{ minX: -1, maxX: 1, minY: -1, maxY: 0.2 }, { minX: -1, maxX: 0.3, minY: -1, maxY: 1 }];
    expect(fitBoxes(camera, flat, from, [beside, below]).distance).toBeCloseTo(fitBoxes(camera, flat, from, [below]).distance);
  });
});
