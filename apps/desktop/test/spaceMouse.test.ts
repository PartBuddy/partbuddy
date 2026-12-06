import { describe, expect, it } from 'vitest';

import { spaceMouseOf } from '../src/shared/spaceMouse';
import { axis, cameraStep, DEAD_ZONE, FULL_SCALE, pressedCommands, readReport, type Triple } from '../src/renderer/src/viewer/spaceMouse';

/** A report's data as WebHID hands it: the bytes after the report id. */
const data = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
const feel = { speed: 'normal' as const, invertRotate: false, invertPan: false };
const rest: Triple = [0, 0, 0];

describe('3D mouse reports (B15)', () => {
  it('reads translation and rotation as little-endian 16-bit counts', () => {
    // Report 1 of a SpaceNavigator: x = 350, y = -350, z = 1; report 2: rx = -1, ry = 0, rz = 256.
    expect(readReport(1, data(0x5e, 0x01, 0xa2, 0xfe, 0x01, 0x00))).toEqual({ translation: [350, -350, 1] });
    expect(readReport(2, data(0xff, 0xff, 0x00, 0x00, 0x00, 0x01))).toEqual({ rotation: [-1, 0, 256] });
  });

  it('reads the six axes of newer devices from report 1 alone', () => {
    expect(readReport(1, data(0x0a, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xf6, 0xff))).toEqual({ translation: [10, 0, 0], rotation: [0, 0, -10] });
  });

  it('reads the keys as bits and ignores what it does not know', () => {
    expect(readReport(3, data(0x02, 0x00))).toEqual({ buttons: 2 });
    expect(readReport(3, data(0x00, 0x04, 0x00, 0x00, 0xff))).toEqual({ buttons: 1 << 10 });
    // Too short, a battery report (23), an empty key report: nothing.
    expect(readReport(1, data(0x01, 0x00, 0x02))).toBeNull();
    expect(readReport(2, data())).toBeNull();
    expect(readReport(23, data(0x50))).toBeNull();
    expect(readReport(3, data())).toBeNull();
  });

  it('runs a command once when a key goes down', () => {
    expect(pressedCommands(0, 0b01, false)).toEqual(['view.fit']);
    expect(pressedCommands(0, 0b10, false)).toEqual(['view.iso']);
    expect(pressedCommands(0b01, 0b11, false)).toEqual(['view.iso']);
    expect(pressedCommands(0b11, 0b00, false)).toEqual([]);
    // The Pro family: Menu (bit 0) is not taken, Fit (bit 1) fits.
    expect(pressedCommands(0, 0b11, true)).toEqual(['view.fit']);
  });
});

describe('3D mouse motion (B15)', () => {
  it('keeps still inside the dead zone and starts at its edge', () => {
    expect(axis(DEAD_ZONE * FULL_SCALE)).toBe(0);
    expect(axis(-DEAD_ZONE * FULL_SCALE)).toBe(0);
    expect(axis(DEAD_ZONE * FULL_SCALE + 1)).toBeGreaterThan(0);
    expect(axis(DEAD_ZONE * FULL_SCALE + 1)).toBeLessThan(0.01);
    expect(axis(FULL_SCALE)).toBe(1);
    // Beyond the logical range (a faulty or foreign report): clipped.
    expect(axis(-32768)).toBe(-1);
    expect(cameraStep([10, -10, 5], [0, 15, -20], 0.016, feel)).toBeNull();
  });

  it('moves as far as the time passed, scaled by the speed', () => {
    const turn = (seconds: number, speed: 'slow' | 'normal' | 'fast' = 'normal') => cameraStep(rest, [0, 0, FULL_SCALE], seconds, { ...feel, speed })?.azimuth ?? 0;
    expect(turn(0.02)).toBeCloseTo(2 * turn(0.01));
    expect(turn(0.01, 'fast')).toBeCloseTo(2 * turn(0.01));
    expect(turn(0.01, 'slow')).toBeCloseTo(turn(0.01) / 2);
    expect(turn(0)).toBe(0);
  });

  it('moves the part with the cap, and the other way when reversed', () => {
    const step = cameraStep([FULL_SCALE, FULL_SCALE, -FULL_SCALE], [FULL_SCALE, 0, FULL_SCALE], 0.1, feel);
    // Right: the camera trucks left; pulled toward the user: closer; lifted: the camera goes down (truck's y points down).
    expect(step?.truckX).toBeLessThan(0);
    expect(step?.zoom).toBeGreaterThan(0);
    expect(step?.truckY).toBeGreaterThan(0);
    expect(step?.azimuth).toBeGreaterThan(0);
    expect(step?.polar).toBeLessThan(0);
    const reversed = cameraStep([FULL_SCALE, FULL_SCALE, -FULL_SCALE], [FULL_SCALE, 0, FULL_SCALE], 0.1, { ...feel, invertRotate: true, invertPan: true });
    expect(reversed?.truckX).toBeCloseTo(-(step?.truckX ?? 0));
    expect(reversed?.zoom).toBeCloseTo(-(step?.zoom ?? 0));
    expect(reversed?.azimuth).toBeCloseTo(-(step?.azimuth ?? 0));
    expect(reversed?.polar).toBeCloseTo(-(step?.polar ?? 0));
  });
});

describe('3D mouse devices of the main process (B15)', () => {
  it('lets in 3Dconnexion 3D mice and nothing else', () => {
    expect(spaceMouseOf({ vendorId: 0x046d, productId: 0xc626 })).toBeDefined(); // SpaceNavigator
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc635 })).toBeDefined(); // SpaceMouse Compact
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc62b })).toBeUndefined(); // a Logitech id under 3Dconnexion's vendor
    expect(spaceMouseOf({ vendorId: 0x046d, productId: 0xc52b })).toBeUndefined(); // a Logitech mouse receiver
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc650 })).toBeUndefined(); // CadMouse
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc664 })).toBeUndefined(); // Keyboard Pro
  });

  it('takes only the 3D mouse collection of the Universal Receiver', () => {
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc652, collections: [{ usagePage: 0x01, usage: 0x02 }] })).toBeUndefined();
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc652 })).toBeUndefined();
    expect(spaceMouseOf({ vendorId: 0x256f, productId: 0xc652, collections: [{ usagePage: 0x01, usage: 0x08 }] })?.pro).toBe(true);
  });
});
