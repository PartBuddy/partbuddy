import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf, movedScan } from './scanEdit';
import { straight } from './scanStraight';
import { boxOnTable, noisyLever, wavySheet } from './testShapes';

const tilt = new Matrix4().makeRotationX(0.7).multiply(new Matrix4().makeRotationY(-0.4)).multiply(new Matrix4().makeRotationZ(1.1)).setPosition(5, -30, 12);
const box = (mesh: ScanMesh) =>
  [0, 1, 2].map((axis) => {
    const values = Array.from(mesh.index, (v) => mesh.positions[v * 3 + axis] ?? 0);
    return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))] as const;
  });
const stood = (mesh: ScanMesh) => {
  const by = straight(mesh, facetsOf(mesh));
  if (!by) throw new Error('nothing told a direction');
  expect(by.determinant()).toBeCloseTo(1, 5);
  return box(movedScan(mesh, by));
};
const long = ([low, high]: readonly [number, number] = [0, 0]) => high - low;

/** An egg shape longer one way than the other: no flat face, only mirror planes. */
function egg(x: number, y: number, z: number): ScanMesh {
  return wavySheet(90, 60, (u, v) => [x * Math.cos(u * 2 * Math.PI) * Math.sin(v * Math.PI), y * Math.sin(u * 2 * Math.PI) * Math.sin(v * Math.PI), z * Math.cos(v * Math.PI)], true);
}

describe('standing a scan straight on its own', () => {
  it('lays a tilted lever flat, its long side from left to right', () => {
    const [x, y, z] = stood(movedScan(noisyLever(), tilt));
    expect(z?.[0]).toBeCloseTo(0, 4);
    expect(long(z)).toBeCloseTo(12.08, 1);
    expect(long(x)).toBeGreaterThan(68);
    expect(long(y)).toBeLessThan(33.5);
  });

  it('stands a scan with its table on the table', () => {
    const mesh = boxOnTable();
    const by = straight(movedScan(mesh, tilt), facetsOf(movedScan(mesh, tilt)));
    // Whatever was up stays up: the way back and this one differ by a turn about Z only.
    expect(by?.multiply(tilt).elements[10]).toBeCloseTo(1, 4);
  });

  it('goes by the mirror plane where nothing is flat', () => {
    const [x, y, z] = stood(movedScan(egg(40, 22, 9), tilt)).map(long);
    expect(x).toBeCloseTo(80, 0);
    expect(y).toBeCloseTo(44, 0);
    expect(z).toBeCloseTo(18, 0);
  });

  it('leaves a scan that stands straight as it is', () => {
    const mesh = noisyLever();
    const elements = straight(mesh, facetsOf(mesh))?.elements ?? [];
    expect(elements[0]).toBeCloseTo(1, 3);
    expect(elements[5]).toBeCloseTo(1, 3);
    expect(elements[10]).toBeCloseTo(1, 3);
  });
});
