import { Box3, Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { clearOfCovers, gridStep, needsReframe } from '../src/renderer/src/viewer/framing';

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

describe('clearOfCovers', () => {
  const camera = { fov: 50, aspect: 1, up: new Vector3(0, 0, 1) };
  const box = new Box3(new Vector3(-100, -100, -100), new Vector3(100, 100, 100));
  const from = new Vector3(0, -1, 0);
  const corner = { minX: 0.5, maxX: 1, minY: 0.5, maxY: 1 };

  it('keeps the distance when nothing is covered or the box is clear', () => {
    expect(clearOfCovers(camera, box, new Vector3(), from, 1000, [])).toBe(1000);
    expect(clearOfCovers(camera, box, new Vector3(), from, 1000, [corner])).toBe(1000);
  });

  it('backs off until the box leaves the covered corner, but not without end', () => {
    const near = clearOfCovers(camera, box, new Vector3(), from, 300, [corner]);
    expect(near).toBeGreaterThan(300);
    expect(near).toBeLessThanOrEqual(300 * 1.4 + 1e-6);
    // The whole view covered: stops at the limit instead of running away.
    expect(clearOfCovers(camera, box, new Vector3(), from, 300, [{ minX: -1, maxX: 1, minY: -1, maxY: 1 }])).toBeCloseTo(420);
  });
});
