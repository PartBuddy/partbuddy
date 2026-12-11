import { Sphere, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { gridStep, needsReframe } from '../src/renderer/src/viewer/framing';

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
    expect(edgeLookFor(145)).toEqual({ opacity: 0.7, width: 0.75 });
    expect(edgeLookFor(70)).toEqual({ opacity: 0.4, width: 0.5 });
    expect(edgeLookFor(50)).toEqual({ opacity: 0.2, width: 0.5 });
    expect(edgeLookFor(30)).toEqual({ opacity: 0, width: 0.5 });
    expect(edgeLookFor(10)).toEqual({ opacity: 0, width: 0.5 });
  });
});
