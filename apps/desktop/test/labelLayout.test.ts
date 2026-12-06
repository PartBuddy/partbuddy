import { describe, expect, it } from 'vitest';

import { layoutLabels, stackLabels } from '../src/renderer/src/viewer/labelLayout';

const view = { width: 800, height: 600 };
const label = (id: string, x: number, y: number, width = 30, height = 16) => ({ id, x, y, width, height });

describe('dimension label layout (UI upgrade step 10)', () => {
  it('leaves labels that do not touch where they are', () => {
    const placed = layoutLabels([label('a', 100, 100), label('b', 300, 100)], view);
    expect(placed.get('a')).toEqual({ dx: 0, dy: 0 });
    expect(placed.get('b')).toEqual({ dx: 0, dy: 0 });
  });

  it('moves a label off the one before it, by its own height first', () => {
    // "Ø9" and "4.5" of a countersunk hole meet at the same point.
    const placed = layoutLabels([label('sink', 200, 200), label('hole', 200, 200)], view);
    expect(placed.get('sink')).toEqual({ dx: 0, dy: 0 });
    expect(placed.get('hole')).toEqual({ dx: 0, dy: -19 });
  });

  it('hides a label rather than stack it when no place nearby is free', () => {
    const crowd = Array.from({ length: 14 }, (_, i) => label(String(i), 400, 300));
    const placed = layoutLabels(crowd, view);
    const shown = [...placed.values()].filter((p) => p !== null);
    expect(shown).toHaveLength(11);
    expect(placed.get('13')).toBeNull();
  });

  it('hides labels whose anchor is off the view and keeps the rest inside it', () => {
    const placed = layoutLabels([label('out', -20, 100), label('edge', 5, 100)], view);
    expect(placed.get('out')).toBeNull();
    // Centred at x 5 the label would stick out on the left; it moves right by its width.
    expect(placed.get('edge')).toEqual({ dx: 33, dy: 0 });
  });
});

describe('dimension labels and the bars on the view (UI upgrade step 11)', () => {
  it('moves a label off the selection dock and the view tools', () => {
    const dock = { left: 300, top: 520, right: 500, bottom: 590 };
    const placed = layoutLabels([label('under-dock', 400, 530)], view, [dock]);
    // Not on the dock and not touching it: two label heights up is the first free place.
    expect(placed.get('under-dock')).toEqual({ dx: 0, dy: -38 });
  });
});

describe('measure label stack (UI 2027 W5)', () => {
  const box = (one: { x: number; y: number; width: number; height: number }, shift = { dx: 0, dy: 0 }) => ({
    left: one.x + shift.dx - one.width / 2,
    right: one.x + shift.dx + one.width / 2,
    top: one.y + shift.dy - one.height / 2,
    bottom: one.y + shift.dy + one.height / 2,
  });
  const apart = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.right + 6 <= b.left || b.right + 6 <= a.left || a.bottom + 6 <= b.top || b.bottom + 6 <= a.top;

  it('leaves apart labels where they are', () => {
    const placed = stackLabels([label('a', 100, 100), label('b', 300, 100)]);
    expect(placed.get('a')).toEqual({ dx: 0, dy: 0 });
    expect(placed.get('b')).toEqual({ dx: 0, dy: 0 });
  });

  it('moves a covering label the shortest way: above a wide one, beside a narrow one', () => {
    // 30 × 16 over a 30 × 16 at almost the same place: up by 16 + 6 beats aside by 30 + 6.
    const up = stackLabels([label('a', 200, 200), label('b', 202, 200)]);
    expect(up.get('b')).toEqual({ dx: 0, dy: -22 });
    // 30 × 16 over a 10 × 40 standing up: aside is shorter.
    const aside = stackLabels([label('tall', 200, 200, 10, 40), label('b', 200, 200)]);
    expect(aside.get('b')?.dy).toBe(0);
    expect(Math.abs(aside.get('b')?.dx ?? 0)).toBe(26);
  });

  it('shows every label of a crowd, none covering another', () => {
    const crowd = [label('a', 200, 200), label('b', 210, 205), label('c', 190, 198, 60), label('d', 200, 201, 80)];
    const placed = stackLabels(crowd);
    expect(placed.get('a')).toEqual({ dx: 0, dy: 0 });
    const boxes = crowd.map((one) => box(one, placed.get(one.id)));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBe(true);
  });
});
