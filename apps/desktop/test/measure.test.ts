import { describe, expect, it } from 'vitest';

import { angleOf, arcInside, circleOf, edgePoints, lineDirection, localMeasure, snapOf, outOfCircle, outsideCircles, screenArc, spanOf, type Vec3 } from '../src/renderer/src/viewer/measure';

/** Points of an arc of radius r around (cx, cy) at height z, from a0 to a1 (radians). */
const arc = (r: number, cx: number, cy: number, z: number, a0: number, a1: number, n = 12): Vec3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a), z];
  });

describe('circleOf', () => {
  it('finds the radius and centre of an arc', () => {
    const circle = circleOf(arc(3, 10, 5, 2, 0, Math.PI / 2));
    expect(circle?.radius).toBeCloseTo(3, 6);
    expect(circle?.center[0]).toBeCloseTo(10, 6);
    expect(circle?.center[1]).toBeCloseTo(5, 6);
    expect(Math.abs(circle?.normal[2] ?? 0)).toBeCloseTo(1, 6);
  });

  it('finds a full circle', () => {
    expect(circleOf(arc(4, 0, 0, 0, 0, Math.PI * 2, 24))?.radius).toBeCloseTo(4, 6);
  });

  it('refuses a straight edge and a free curve', () => {
    expect(circleOf([[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]])).toBeNull();
    expect(circleOf([[0, 0, 0], [1, 1, 0], [2, 0, 0], [3, 3, 0], [4, 0, 0]])).toBeNull();
  });
});

describe('edgePoints and lineDirection', () => {
  it('lists the points of an edge in order and tells a straight edge its direction', () => {
    const segments = [9, 9, 9, 9, 9, 9, 0, 0, 0, 2, 0, 0, 2, 0, 0, 4, 0, 0];
    const points = edgePoints(segments, [0, 1, 1, 2], 1);
    expect(points).toEqual([[0, 0, 0], [2, 0, 0], [4, 0, 0]]);
    expect(lineDirection(points)).toEqual([1, 0, 0]);
    expect(lineDirection(arc(3, 0, 0, 0, 0, 1))).toBeUndefined();
  });
});

describe('localMeasure', () => {
  it('measures parallel faces plane to plane, with angle 0', () => {
    const result = localMeasure({ point: [0, 0, 0], normal: [0, 0, 1] }, { point: [5, 7, 3], normal: [0, 0, -1] });
    expect(result).toEqual({ distance: 3, angle: 0 });
  });

  it('measures the angle between faces, between edges and between a face and an edge', () => {
    expect(localMeasure({ point: [0, 0, 0], normal: [0, 0, 1] }, { point: [1, 0, 0], normal: [1, 0, 0] }).angle).toBe(90);
    expect(localMeasure({ point: [0, 0, 0], direction: [1, 0, 0] }, { point: [0, 1, 0], direction: [Math.SQRT1_2, Math.SQRT1_2, 0] }).angle).toBe(45);
    // An edge lying in a face is at 0° to it; one along the face normal at 90°.
    expect(localMeasure({ point: [0, 0, 0], normal: [0, 0, 1] }, { point: [0, 0, 0], direction: [1, 0, 0] }).angle).toBe(0);
    expect(localMeasure({ point: [0, 0, 0], normal: [0, 0, 1] }, { point: [0, 0, 0], direction: [0, 0, 1] }).angle).toBe(90);
  });

  it('measures point to point without an angle for vertices', () => {
    expect(localMeasure({ point: [0, 0, 0] }, { point: [3, 4, 0] })).toEqual({ distance: 5, angle: null });
  });
});

describe('measure snapping (UI 2027, B11)', () => {
  const line: Vec3[] = [[0, 0, 0], [5, 0, 0], [10, 0, 0]];
  it('keeps corners and face points as picked', () => {
    expect(snapOf('vertex', [1, 2, 3])).toEqual({ point: [1, 2, 3], kind: 'vertex' });
    expect(snapOf('face', [4, 5, 6])).toEqual({ point: [4, 5, 6], kind: 'face' });
  });
  it('snaps a round edge to its centre', () => {
    const snap = snapOf('edge', [13, 5, 2], arc(3, 10, 5, 2, 0, Math.PI * 2, 24));
    expect(snap.kind).toBe('center');
    expect(snap.point[0]).toBeCloseTo(10, 6);
    expect(snap.point[1]).toBeCloseTo(5, 6);
  });
  it('snaps a straight edge to its middle when picked near it, else keeps the point', () => {
    expect(snapOf('edge', [5.9, 0, 0], line)).toEqual({ point: [5, 0, 0], kind: 'middle' });
    expect(snapOf('edge', [8, 0, 0], line)).toEqual({ point: [8, 0, 0], kind: 'edge' });
  });
  it('gives the distance and its parts along the axes', () => {
    expect(spanOf([0, 0, 0], [3, -4, 12])).toEqual({ distance: 13, dx: 3, dy: -4, dz: 12 });
  });
});

describe('angle measure (UI 2027, W5)', () => {
  it('measures the angle at the middle point', () => {
    expect(angleOf([10, 0, 0], [0, 0, 0], [0, 5, 0])).toBeCloseTo(90, 9);
    expect(angleOf([1, 0, 0], [0, 0, 0], [1, 1, 0])).toBeCloseTo(45, 9);
    expect(angleOf([1, 0, 0], [0, 0, 0], [-1, 0, 0])).toBeCloseTo(180, 9);
    expect(angleOf([0, 0, 0], [0, 0, 0], [1, 0, 0])).toBe(0);
  });

  it('moves a point along its segment out of a circle, to the nearer side (B11)', () => {
    const p = { x: 0, y: 0 };
    const q = { x: 100, y: 0 };
    expect(outOfCircle({ x: 55, y: 0 }, p, q, { x: 50, y: 0 }, 20)).toEqual({ x: 70, y: 0 });
    expect(outOfCircle({ x: 10, y: 0 }, p, q, { x: 50, y: 0 }, 20)).toEqual({ x: 10, y: 0 });
    // The nearer crossing lies past the segment's end: the other one.
    expect(outOfCircle({ x: 95, y: 0 }, p, q, { x: 90, y: 0 }, 20)).toEqual({ x: 70, y: 0 });
  });

  it('draws the arc on screen from one leg to the other the short way, at most 0.4 of the shorter leg (B11)', () => {
    const v = { x: 100, y: 100 };
    // Right, then up (y down on screen): a quarter turn the negative way.
    expect(screenArc(v, { x: 200, y: 100 }, { x: 100, y: 0 }, 40)).toEqual({ start: 0, sweep: -Math.PI / 2, radius: 40 });
    // Across ±180°: still the short way, 90°, not 270°.
    const back = screenArc(v, { x: 0, y: 90 }, { x: 0, y: 110 }, 40);
    expect(back?.sweep).toBeCloseTo(-2 * Math.atan2(10, 100), 9);
    // A short leg on screen shortens the arc.
    expect(screenArc(v, { x: 120, y: 100 }, { x: 100, y: 0 }, 40)?.radius).toBeCloseTo(8, 9);
    expect(screenArc(v, { x: 100.5, y: 100 }, { x: 100, y: 0 }, 40)).toBeNull();
  });

  it('cuts a line where it runs through circles, keeping the pieces outside (B11)', () => {
    const p = { x: 0, y: 0 };
    const q = { x: 100, y: 0 };
    expect(outsideCircles(p, q, [{ centre: { x: 50, y: 0 }, radius: 10 }])).toEqual([
      [p, { x: 40, y: 0 }],
      [{ x: 60, y: 0 }, q],
    ]);
    // A circle round one end, and one away from the line.
    expect(outsideCircles(p, q, [{ centre: q, radius: 20 }, { centre: { x: 50, y: 50 }, radius: 10 }])).toEqual([[p, { x: 80, y: 0 }]]);
    expect(outsideCircles(p, q, [{ centre: { x: 50, y: 0 }, radius: 80 }])).toEqual([]);
  });

  it('shrinks the arc inside a triangle so the distance across the angle does not cut it (B11)', () => {
    // The start view's triangle: the angle at v opens upwards, the distance a–c passes 17 px above it.
    const v = { x: 0, y: 0 };
    const a = { x: -150, y: -17 };
    const c = { x: 150, y: -17 };
    const arc = screenArc(v, a, c, 40);
    if (!arc) throw new Error('no arc');
    expect(arcInside(v, arc, [[a, c]], 3)).toBeCloseTo(14, 9);
    // The legs themselves, a distance from the vertex and a line on the far side of it leave the arc as it is.
    expect(arcInside(v, arc, [[v, a], [c, v], [{ x: -100, y: 30 }, { x: 100, y: 30 }]], 3)).toBe(40);
    // A line ending inside the angle: its end is the nearest point there.
    expect(arcInside(v, arc, [[{ x: -200, y: -10 }, { x: -20, y: -10 }]], 3)).toBeCloseTo(Math.hypot(20, 10) - 3, 9);
    // One crossing a leg, nearest the vertex outside the angle: where it meets the leg counts.
    expect(arcInside(v, arc, [[{ x: -30, y: 10 }, { x: -30, y: -40 }]], 3)).toBeCloseTo(Math.hypot(30, 3.4) - 3, 9);
  });
});
