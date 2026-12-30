import { describe, expect, it } from 'vitest';

import { scanDeviation } from './scanDeviation';
import { boxesBody, wavySheet } from './testShapes';

const block = () => {
  const { geometry } = boxesBody('Block', [[[0, 0, 0], [40, 20, 10]]]).model;
  return { positions: Float32Array.from(geometry.getAttribute('position').array), index: Uint32Array.from(geometry.index?.array ?? []) };
};
/** The top of the block as scanned, with a bump of 1 mm at one place and a dent of 0.6 mm at another. */
const top = (lift = 0) =>
  wavySheet(120, 60, (u, v) => {
    const [x, y] = [u * 40, v * 20];
    const near = (cx: number, cy: number) => Math.max(0, 1 - Math.hypot(x - cx, y - cy) / 3);
    return [x, y, 10 + lift + (near(10, 10) > 0 ? 1 : 0) - (near(30, 10) > 0 ? 0.6 : 0)];
  }, false);

describe('scanDeviation', () => {
  it('says how far a scan stands out of the part or lies in it, and where the most', () => {
    const found = scanDeviation(top(), block());
    expect(found?.middle).toBeCloseTo(0, 1);
    expect(found?.usual).toBeGreaterThan(0.5);
    expect(found?.within.tenth).toBeGreaterThan(0.85);
    expect(found?.apart).toBe(0);
    const [bump, dent] = [found?.worst.find((place) => place.off > 0.9), found?.worst.find((place) => place.off < -0.5)];
    expect(found?.worst[0]).toBe(bump);
    // A bump of 3 mm radius, looking up.
    expect(bump?.area).toBeGreaterThan(15);
    expect(bump?.area).toBeLessThan(45);
    expect(bump?.facing[2]).toBeGreaterThan(0.95);
    expect(Math.hypot((bump?.at[0] ?? 0) - 10, (bump?.at[1] ?? 0) - 10)).toBeLessThan(3.2);
    expect(Math.hypot((dent?.at[0] ?? 0) - 30, (dent?.at[1] ?? 0) - 10)).toBeLessThan(3.2);
  });

  it('takes no single spike for one of the worst places', () => {
    const scan = top();
    scan.positions[30 * 121 * 3 + 60 * 3 + 2] = 12.5;
    expect(scanDeviation(scan, block())?.worst[0]?.off).toBeLessThan(1.2);
  });

  it('lists nothing that is only the noise of the scan', () => {
    expect(scanDeviation(wavySheet(120, 60, (u, v) => [u * 40, v * 20, 10], false), block())?.worst).toEqual([]);
  });

  it('counts nothing that lies far off, and compares nothing with a body elsewhere', () => {
    expect(scanDeviation(top(50), block())).toBeNull();
    const half = wavySheet(100, 40, (u, v) => [u * 80, v * 20, 10], false);
    const found = scanDeviation(half, block());
    expect(found?.apart).toBeCloseTo(0.46, 1);
  });

  it('measures 70,000 places in under a second', () => {
    const scan = wavySheet(300, 233, (u, v) => [u * 40, v * 20, 10], false);
    const started = performance.now();
    scanDeviation(scan, block());
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
