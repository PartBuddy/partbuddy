import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { movedScan } from './scanEdit';
import { seatScan } from './scanSeat';
import { solidMesh } from './testShapes';

const block = ([x, y, z]: readonly number[], [mx, my, mz]: readonly number[], [hx, hy, hz]: readonly number[]) => Math.max(Math.abs((x ?? 0) - (mx ?? 0)) - (hx ?? 0), Math.abs((y ?? 0) - (my ?? 0)) - (hy ?? 0), Math.abs((z ?? 0) - (mz ?? 0)) - (hz ?? 0));
/** A phone as it was scanned: flat, its screen up and its top to the back. */
const phone = solidMesh((p) => block(p, [0, 0, 0], [30, 60, 4]), [32, 62, 6], 2);
/** A floor with a lip in front and a back that leans by 20°, 8 mm behind the lip at the floor. */
const [cos, sin] = [Math.cos(Math.PI / 9), Math.sin(Math.PI / 9)];
const stand = solidMesh(
  (p) => {
    const [x, y, z] = p;
    const [along, across] = [(y - 2) * sin + (z + 25) * cos, (y - 2) * cos - (z + 25) * sin];
    return Math.min(block(p, [0, 0, -27], [20, 30, 2.5]), block(p, [0, -8, -22], [20, 2, 5]), Math.max(block([x, across, along], [0, 2, 25], [20, 2, 27]), -29.5 - z));
  },
  [22, 34, 32],
  1,
);
const boxOf = ({ positions }: { positions: Float32Array }) => new Box3().setFromArray(positions);
const wish = { up: [0, 1, 0.2] as [number, number, number], front: [0, 0, 1] as [number, number, number] };

describe('a scanned thing in its holder', () => {
  it('sinks from roughly where it is meant to sit onto the floor and against the back', () => {
    const seat = seatScan(phone, stand, { ...wish, point: [0, 14, 36] });
    expect(seat).not.toBeNull();
    if (!seat) return;
    const laid = boxOf(movedScan(phone, seat.motion));
    // On the floor at -24.5, its top leaning back; nothing holds it sideways, so it stays in the middle.
    expect(laid.min.z).toBeGreaterThan(-24.8);
    expect(laid.min.z).toBeLessThan(-24);
    expect(Math.abs(laid.min.x + laid.max.x) / 2).toBeLessThan(1);
    const top = new Vector3(0, 1, 0).transformDirection(seat.motion);
    const lean = (Math.atan2(top.y, top.z) * 180) / Math.PI;
    expect(lean).toBeGreaterThan(17);
    expect(lean).toBeLessThan(23);
    // The screen still looks to the front.
    expect(new Vector3(0, 0, 1).transformDirection(seat.motion).y).toBeLessThan(-0.9);
    expect(seat.least).toBeGreaterThan(-0.25);
    expect(seat.least).toBeLessThan(0.3);
  });

  it('hangs from a thin arm a little above the lower end, where a table would be in the way', () => {
    // A ring of 2 mm on a wall plate, and a pin of 10 mm with a collar that lies on it, its tip 6 mm under the plate.
    const ring = solidMesh(([x, y, z]) => Math.min(Math.max(Math.abs(z) - 1, Math.hypot(x, y) - 20, 8 - Math.hypot(x, y)), Math.max(Math.abs(x) - 15, Math.abs(y - 20) - 2, z - 10, -20 - z)), [22, 24, 24], 0.5);
    const pin = solidMesh(([x, y, z]) => Math.max(Math.hypot(x, y) - (z > 0 ? 12 : 5), Math.abs(z) - 27), [14, 14, 29], 1);
    const seat = seatScan(pin, ring, { up: [0, 0, 1], front: [0, -1, 0], point: [1, 1, 3] });
    expect(seat).not.toBeNull();
    // The collar begins in the pin's middle and lies on the ring's top at 1 mm.
    if (seat) expect(Math.abs(boxOf(movedScan(pin, seat.motion)).min.z + 26)).toBeLessThan(0.8);
  });

  it('slides into a pocket cut with 0.4 mm of room, from a little beside and askew', () => {
    // The phone stands 30 mm deep in a block, its floor at -30.
    const pocket = solidMesh((p) => Math.max(block(p, [0, 0, -17.5], [38, 15, 17.5]), -block(p, [0, 0, 0], [30.4, 4.4, 30])), [40, 17, 37], 0.5);
    for (const [up, point] of [[[0, 1, 0], [0, 0, 32]], [[0, 1, 0], [4, 3, 38]], [[0.06, 1, 0.1], [-3, 2, 36]], [[0, 1, -0.17], [2, -4, 30]]] as [[number, number, number], [number, number, number]][]) {
      const seat = seatScan(phone, pocket, { up, front: [0, 0, 1], point });
      const laid = seat && boxOf(movedScan(phone, seat.motion));
      expect(laid?.min.z, `${String(up)} ${String(point)}`).toBeLessThan(-29);
      expect(seat?.least).toBeGreaterThan(-0.25);
    }
  });

  it('is not seated where the holder is not, nor by two ways that are one', () => {
    expect(seatScan(phone, stand, { ...wish, point: [0, 90, 42] })).toBeNull();
    expect(() => seatScan(phone, stand, { up: [0, 1, 0], front: [0, 1, 0], point: [0, 0, 0] })).toThrow('two different ways');
  });
});
