import { describe, expect, it } from 'vitest';

import { placeBar } from '../src/renderer/src/viewer/selectionBar';

const view = { width: 800, height: 600 };
const bar = { width: 200, height: 36 };

describe('the bar at the selection (UI 2027, B6)', () => {
  it('sits centred above what is picked, clear of it', () => {
    expect(placeBar({ minX: 300, maxX: 500, minY: 300, maxY: 400 }, bar, view)).toEqual({ left: 300, top: 252 });
  });

  it('goes below when the tools leave no room above, and stays inside the view at the sides', () => {
    const tools = { left: 200, top: 12, width: 400, height: 36 };
    expect(placeBar({ minX: 700, maxX: 790, minY: 60, maxY: 200 }, bar, view)).toEqual({ left: 592, top: 12 });
    expect(placeBar({ minX: 400, maxX: 500, minY: 60, maxY: 200 }, bar, view, [tools])).toEqual({ left: 350, top: 212 });
    expect(placeBar({ minX: 0, maxX: 10, minY: 300, maxY: 310 }, bar, view).left).toBe(8);
  });

  it('steps below the view cube and its buttons instead of covering them', () => {
    const cube = { left: 656, top: 12, width: 132, height: 156 };
    expect(placeBar({ minX: 600, maxX: 800, minY: 150, maxY: 300 }, bar, view, [cube]).top).toBe(312);
  });

  it('keeps inside the view when the pick fills it', () => {
    const { top } = placeBar({ minX: 0, maxX: 800, minY: 20, maxY: 590 }, bar, view);
    expect(top).toBeGreaterThanOrEqual(56);
    expect(top + bar.height).toBeLessThanOrEqual(view.height - 8);
  });

  it('goes to the bottom of the view, clear of tools and cube, when a picked face fills it (W5)', () => {
    const tools = { left: 100, top: 12, width: 600, height: 60 };
    const cube = { left: 656, top: 12, width: 132, height: 156 };
    expect(placeBar({ minX: -50, maxX: 850, minY: -40, maxY: 640 }, bar, view, [tools, cube])).toEqual({ left: 300, top: 556 });
  });
});
