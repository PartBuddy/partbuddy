import { Euler, Matrix4, Vector3 } from 'three';
import { expect, it } from 'vitest';

import { faceMarks, faceMotion } from './bodyMotion';
import type { FaceInfo } from './faceTable';

const face = (name: string, area: number, centroid: [number, number, number], planeNormal?: [number, number, number]): FaceInfo => ({ index: 0, name, exact: true, area, centroid, point: centroid, ...(planeNormal ? { planeNormal } : {}) });
/** A holder of 60 × 40 × 30 with a round place in it. */
const HOLDER = [
  face('F1:+x', 1200, [30, 0, 15], [1, 0, 0]),
  face('F1:-x', 1200, [-30, 0, 15], [-1, 0, 0]),
  face('F1:+y', 1800, [0, 20, 15], [0, 1, 0]),
  face('F1:-y', 1800, [0, -20, 15], [0, -1, 0]),
  face('F1:-z', 2400, [0, 0, 0], [0, 0, -1]),
  face('F2:a', 90, [3, 4, 12]),
  face('F2:b', 80, [-5, 2, 11], [0, 0, 1]),
];
const ROUND = { min: [-10, -10, 5], max: [10, 10, 30] };
const moved = (faces: FaceInfo[], by: Matrix4): FaceInfo[] =>
  faces.map((one) => ({ ...one, centroid: new Vector3(...one.centroid).applyMatrix4(by).toArray(), ...(one.planeNormal ? { planeNormal: new Vector3(...one.planeNormal).transformDirection(by).toArray() } : {}) }));
const apart = (a: Matrix4, b: Matrix4) => Math.max(...a.elements.map((value, i) => Math.abs(value - (b.elements[i] ?? 0))));

it('finds how a body was turned and moved, also after another face of it was changed', () => {
  const by = new Matrix4().makeRotationFromEuler(new Euler(1, 2, 0.3)).setPosition(4, 14, 44);
  const marks = faceMarks(HOLDER, ROUND);
  expect(marks.slice(0, 2).map(({ name }) => name)).toEqual(['F2:a', 'F2:b']);
  const now = moved(HOLDER, by).map((one) => (one.name === 'F1:+x' ? { ...one, area: 900, centroid: [0, 0, 0] as [number, number, number] } : one));
  const found = faceMotion(marks, now);
  expect(found?.agree).toBe(6);
  expect(apart(found?.motion ?? new Matrix4(), by)).toBeLessThan(1e-6);
});

it('leaves a body where it is when only one end of it was moved, and says nothing of another body', () => {
  const longer = HOLDER.map((one) => (one.name === 'F1:+x' ? { ...one, centroid: [50, 0, 15] as [number, number, number] } : one));
  expect(faceMotion(faceMarks(HOLDER, ROUND), longer)).toMatchObject({ agree: 6, motion: { elements: new Matrix4().elements } });
  expect(faceMotion(faceMarks(HOLDER, ROUND), [face('F9:+x', 1200, [30, 0, 15])])).toBeNull();
});

it('still tells where a turned body lies when the pocket it was marked with is taken back', () => {
  const body = HOLDER.slice(0, 5);
  const pocket = Array.from({ length: 300 }, (_, i) => face(`F3:${String(i)}`, 1 + i / 100, [Math.cos(i) * 8, Math.sin(i) * 8, 6 + i / 20]));
  const by = new Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 15, 0);
  const marks = faceMarks([...body, ...pocket], ROUND);
  expect(marks.length).toBeLessThanOrEqual(100);
  expect(apart(faceMotion(marks, moved(body, by))?.motion ?? new Matrix4(), by)).toBeLessThan(1e-6);
});
