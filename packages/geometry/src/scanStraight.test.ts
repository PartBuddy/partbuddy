import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';

import type { ScanMesh } from './scan';
import { facetsOf, movedScan } from './scanEdit';
import { leanOf, straight } from './scanStraight';
import { boxOnTable, noisyLever, solidMesh, wavySheet } from './testShapes';

const tilt = new Matrix4().makeRotationX(0.7).multiply(new Matrix4().makeRotationY(-0.4)).multiply(new Matrix4().makeRotationZ(1.1)).setPosition(5, -30, 12);
const box = (mesh: ScanMesh) =>
  [0, 1, 2].map((axis) => {
    const values = Array.from(mesh.index, (v) => mesh.positions[v * 3 + axis] ?? 0);
    return [values.reduce((a, b) => Math.min(a, b)), values.reduce((a, b) => Math.max(a, b))] as const;
  });
const stood = async (mesh: ScanMesh) => {
  const by = await straight(mesh, facetsOf(mesh));
  expect(by.determinant()).toBeCloseTo(1, 5);
  return box(movedScan(mesh, by));
};
const long = ([low, high]: readonly [number, number] = [0, 0]) => high - low;

/** An egg shape longer one way than the other: no flat face, only mirror planes. */
function egg(x: number, y: number, z: number): ScanMesh {
  return wavySheet(90, 60, (u, v) => [x * Math.cos(u * 2 * Math.PI) * Math.sin(v * Math.PI), y * Math.sin(u * 2 * Math.PI) * Math.sin(v * Math.PI), z * Math.cos(v * Math.PI)], true);
}

/** A bent, uneven sausage: 12 mm thick, longer and wider the other ways. */
const bent = wavySheet(120, 40, (u, v) => {
  const [turn, thick] = [v * 2 * Math.PI, 6 * Math.sin(Math.PI * (0.02 + 0.96 * u)) ** 0.5];
  const [x, y] = [u * 90 + thick * Math.cos(turn) * 0.4, 30 * u * u * (1 + u) + thick * Math.cos(turn)];
  return [x, y, thick * Math.sin(turn)];
}, false);

describe('standing a scan straight on its own', () => {
  it('lays a tilted lever flat, its long side from left to right', async () => {
    const [x, y, z] = await stood(movedScan(noisyLever(), tilt));
    expect(z?.[0]).toBeCloseTo(0, 4);
    // 12.08 mm as it was modelled; a tenth of a degree more or less over its 70 mm.
    expect(Math.abs(long(z) - 12.08)).toBeLessThan(0.12);
    expect(long(x)).toBeGreaterThan(68);
    expect(long(y)).toBeLessThan(33.5);
  });

  it('stands a scan with its table on the table', async () => {
    const mesh = boxOnTable();
    const by = await straight(movedScan(mesh, tilt), facetsOf(movedScan(mesh, tilt)));
    // Whatever was up stays up: the way back and this one differ by a turn about Z only.
    expect(by.multiply(tilt).elements[10]).toBeCloseTo(1, 4);
  });

  it('goes by the mirror plane where nothing is flat', async () => {
    const [x, y, z] = (await stood(movedScan(egg(40, 22, 9), tilt))).map(long);
    expect(x).toBeCloseTo(80, 0);
    expect(y).toBeCloseTo(44, 0);
    expect(z).toBeCloseTo(18, 0);
  });

  it('lays a part without flat faces or a mirror plane on its broad side', async () => {
    const [x, y, z] = (await stood(movedScan(bent, tilt))).map(long);
    expect(x).toBeGreaterThan(y ?? 0);
    expect(z).toBeLessThan(13);
  });

  it('leaves a scan that stands straight as it is', async () => {
    const mesh = noisyLever();
    const elements = (await straight(mesh, facetsOf(mesh))).elements;
    expect(elements[0]).toBeCloseTo(1, 3);
    expect(elements[5]).toBeCloseTo(1, 3);
    expect(elements[10]).toBeCloseTo(1, 3);
  });

  it('does not set a part that lies on its two grips on its flat back edge', async () => {
    // A plate of 80 × 36 × 6 mm on two balls: its underside touches nothing, its back edge is the largest flat place it could stand on.
    const pad = solidMesh(([x, y, z]) => Math.min(Math.max(Math.abs(x) - 40, Math.abs(y) - 18, Math.abs(z) - 3), Math.hypot(Math.abs(x) - 26, y + 10, z + 2) - 14), [43, 27, 19], 0.8);
    const [x, , z] = (await stood(movedScan(pad, new Matrix4().makeRotationX(0.02)))).map(long);
    expect(x).toBeCloseTo(80, 0);
    expect(z).toBeCloseTo(28, 0);
  });

  it('tells how far a moulded part leans, and nothing of its drafted walls when it stands straight', async () => {
    // A block of 40 × 24 × 20 mm whose walls all lean inwards by 3.3°: most of its faces lean, the part does not.
    const draft = Math.tan((3.3 * Math.PI) / 180);
    const block = solidMesh(([x, y, z]) => Math.max(Math.abs(x) - 20 + draft * (z + 10), Math.abs(y) - 12 + draft * (z + 10), Math.abs(z) - 10), [23, 15, 13], 0.8);
    const leaning = async (degrees: number) => {
      const mesh = movedScan(block, new Matrix4().makeRotationX((degrees * Math.PI) / 180));
      return leanOf(mesh, facetsOf(mesh));
    };
    expect(await leaning(0)).toBeLessThan(0.3);
    expect(Math.abs((await leaning(2.5)) - 2.5)).toBeLessThan(0.3);
    expect(await leaning(90)).toBeLessThan(0.3);
  });
});
