import { describe, expect, it } from 'vitest';

import { pointFromLParam } from '../src/main/titleBarHover';

describe('pointFromLParam', () => {
  it('reads x from the low word and y from the high word, signed', () => {
    const lParam = Buffer.alloc(8);
    lParam.writeInt16LE(1234, 0);
    lParam.writeInt16LE(56, 2);
    expect(pointFromLParam(lParam)).toEqual({ x: 1234, y: 56 });
    // A display left of the main one has negative screen coordinates.
    lParam.writeInt16LE(-1700, 0);
    lParam.writeInt16LE(-20, 2);
    expect(pointFromLParam(lParam)).toEqual({ x: -1700, y: -20 });
  });
});
