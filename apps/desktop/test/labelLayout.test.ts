import { describe, expect, it } from 'vitest';

import { crosses, layoutLabels, leaderStart, stackLabels } from '../src/renderer/src/viewer/labelLayout';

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
  it('passes over a place where its leader would run under another label (B11)', () => {
    // Both measures end at (200, 220); straight up, b's leader would cross a, straight down b would cover a's leader.
    // Down and beside that leader b reaches its anchor with 12 px of leader.
    const a = { ...label('a', 200, 200), anchor: { x: 200, y: 220 } };
    const b = { ...label('b', 200, 200), anchor: { x: 200, y: 220 } };
    const placed = stackLabels([a, b]);
    expect(placed.get('b')?.dy).toBe(22);
    expect(Math.abs(placed.get('b')?.dx ?? 0)).toBe(27);
  });

  it('passes over a place that would cover an earlier label\'s leader (B11)', () => {
    // a stands far above its anchor; b where it wants to be would sit on a's leader.
    const a = { ...label('a', 200, 150), anchor: { x: 200, y: 250 } };
    const b = { ...label('b', 200, 200), anchor: { x: 200, y: 215 } };
    const placed = stackLabels([a, b]);
    const rect = box(b, placed.get('b'));
    expect(crosses(a.anchor, { x: 200, y: 158 }, rect)).toBe(false);
    expect(placed.get('b')?.dy).toBe(0);
  });

  it('keeps the angle label at its arc rather than beyond a long distance label (B11)', () => {
    // The measure group of the e2e test (cable clip): the distance label with copy and × is wide, the angle's arc lies
    // under it, 9 px right of the distance's leader. Before, the angle label went beside the distance label on the right,
    // its leader running 144 px across the measure; now it stands under it on its own arc, 12 px right of that leader so it stays visible.
    const distance = { ...label('distance', 390, 458, 236, 20), anchor: { x: 364, y: 480 } };
    const angle = { ...label('angle', 412, 476, 114, 20), anchor: { x: 372, y: 488 } };
    const shift = stackLabels([distance, angle]).get('angle');
    expect(shift).toEqual({ dx: 21, dy: 8 });
    const rect = box(angle, shift);
    expect(rect.left).toBeGreaterThanOrEqual(364 + 12);
    expect(crosses(distance.anchor, { x: 364, y: 468 }, rect)).toBe(false);
  });

  it('of two places equally far, takes the one with the shorter leader (B11)', () => {
    // Up and down are both 26 px away; the anchor lies below and to the right, so down keeps the leader short.
    const placed = stackLabels([label('a', 300, 100, 200, 20), { ...label('b', 390, 100, 60, 20), anchor: { x: 450, y: 150 } }]);
    expect(placed.get('b')).toEqual({ dx: 0, dy: 26 });
  });

  it('moves a label off a measure line that would run through it, the shortest way (B11)', () => {
    // The angle label where it wants to be lies on the distance line, which climbs gently to the right.
    const line = [{ x: 100, y: 210 }, { x: 500, y: 190 }] as const;
    const angle = { ...label('angle', 300, 200, 60, 20), anchor: { x: 300, y: 230 } };
    const shift = stackLabels([angle], [line]).get('angle');
    const rect = box(angle, shift);
    expect(crosses(line[0], line[1], rect)).toBe(false);
    // Down, towards its anchor: 10 px half height + 1.5 px of the line's climb + 6 px gap.
    expect(shift).toEqual({ dx: 0, dy: 17.5 });
    // Without lines nothing moves.
    expect(stackLabels([angle]).get('angle')).toEqual({ dx: 0, dy: 0 });
  });

  it('keeps an angle label on its own side when the distance of a triangle takes its place (B11)', () => {
    // Distance a–c 17 px above the vertex at (400, 400), its label over the middle; the angle opens upwards, its small arc
    // under the distance, its label wanted right where the distance label stands. Below the vertex was nearest, but there
    // it reads as the outer angle's: now it stands beside the distance label, above its arc.
    const a = { x: 220, y: 383 };
    const c = { x: 580, y: 383 };
    const vertex = { x: 400, y: 400 };
    const lines = [[a, c], [vertex, a], [vertex, c]] as const;
    const distance = { ...label('distance', 400, 361, 200, 20), anchor: { x: 400, y: 383 } };
    const angle = { ...label('angle', 400, 365, 100, 20), anchor: { x: 400, y: 387 } };
    expect(stackLabels([distance, angle], lines).get('angle')?.dy).toBeGreaterThan(0);
    const shift = stackLabels([distance, { ...angle, toward: { x: 0, y: -1 } }], lines).get('angle');
    const rect = box(angle, shift);
    expect(rect.bottom).toBeLessThan(387);
    for (const [p, q] of lines) expect(crosses(p, q, rect)).toBe(false);
    expect(apart(rect, box(distance, { dx: 0, dy: 0 }))).toBe(true);
  });

  it('puts the angle first at its arc and hangs the distance label straight over its line beside it (B11)', () => {
    // The triangle as above, the angle placed first (MeasureTool orders them so): it keeps its place over the arc; the
    // distance label moves aside, not under the vertex, and its leader starts on the line right under it.
    const a = { x: 220, y: 383 };
    const c = { x: 580, y: 383 };
    const vertex = { x: 400, y: 400 };
    const lines = [[a, c], [vertex, a], [vertex, c]] as const;
    const angle = { ...label('angle', 400, 365, 60, 20), anchor: { x: 400, y: 387 }, toward: { x: 0, y: -1 } };
    const distance = { ...label('distance', 400, 361, 200, 20), anchor: { x: 400, y: 383 }, toward: { x: 0, y: -1 }, along: [[a, c]] as const };
    const placed = stackLabels([angle, distance], lines);
    expect(placed.get('angle')).toEqual({ dx: 0, dy: 0 });
    const rect = box(distance, placed.get('distance'));
    expect(rect.bottom).toBeLessThan(383);
    expect(apart(rect, box(angle))).toBe(true);
    const start = leaderStart(distance, rect);
    expect(start?.y).toBe(383);
    expect(start?.x).toBeCloseTo((rect.left + rect.right) / 2, 9);
    expect(383 - rect.bottom).toBeLessThan(30);
  });

  it('keeps a stack at the top of the view inside it, off the bars, growing where there is room (B11)', () => {
    // Six distances just under the top edge, a tool bar over the middle of it: aside and up the stack would leave the view.
    const crowd = Array.from({ length: 6 }, (_, i) => ({ ...label(String(i), 400 + i * 4, 30, 120, 20), anchor: { x: 400 + i * 4, y: 52 }, toward: { x: 0, y: -1 } }));
    const bar = { left: 250, top: 0, right: 550, bottom: 12 };
    const outside = (b: ReturnType<typeof box>) => b.top < 0 || b.left < 0 || b.right > view.width || b.bottom > view.height;
    const placed = stackLabels(crowd, [], view, [bar]);
    const boxes = crowd.map((one) => box(one, placed.get(one.id)));
    for (const b of boxes) {
      expect(outside(b)).toBe(false);
      expect(apart(b, bar)).toBe(true);
    }
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(apart(a, b)).toBe(true);
    // A measure off the view takes its label with it.
    expect(stackLabels([label('off', 400, -40)], [], view).get('off')).toEqual({ dx: 0, dy: 0 });
  });

  it('rather covers another label than leave the view when no place inside is free (B11)', () => {
    const small = { width: 100, height: 40 };
    const placed = stackLabels([label('a', 50, 20, 90, 30), label('b', 50, 20, 90, 30)], [], small);
    const b = box(label('b', 50, 20, 90, 30), placed.get('b'));
    expect(b.top).toBeGreaterThanOrEqual(0);
    expect(b.bottom).toBeLessThanOrEqual(40);
    expect(b.left).toBeGreaterThanOrEqual(0);
    expect(b.right).toBeLessThanOrEqual(100);
  });

  it('stays near on a line rather than jump far to a place without one (B11)', () => {
    // Lines every 15 px from y 50 to 350 leave no clear place nearby; below another label far down there is one, 274 px off.
    const lines = Array.from({ length: 21 }, (_, i) => [{ x: 0, y: 50 + i * 15 }, { x: 600, y: 50 + i * 15 }] as const);
    const placed = stackLabels([label('far', 300, 500, 60, 20), label('b', 300, 200, 60, 20)], lines);
    expect(Math.hypot(placed.get('b')?.dx ?? 0, placed.get('b')?.dy ?? 0)).toBeLessThan(2 * (60 + 20));
  });

  it('stacks the labels of six measures lying almost on one another as one callout with one leader (B11)', () => {
    // The e2e scene at the top edge (sizes from the app): six short distances 14 px apart under the tool bar, the camera
    // switch on the left, the view cube on the right. Before, each label took a leader of its own; two ran as a double
    // stroke under the labels stacked between them and their line.
    const wide = { width: 720, height: 836 };
    const bars = [
      { left: 538, top: 12, right: 708, bottom: 210 },
      { left: 144, top: 12, right: 530, bottom: 50 },
      { left: 12, top: 58, right: 230, bottom: 90 },
    ];
    const lines = Array.from({ length: 6 }, (_, i) => [{ x: 215.6 + 14.5 * i, y: 74.1 + 2.2 * i }, { x: 446.5 + 14.4 * i, y: 106.6 + 1.7 * i }] as const);
    const crowd = lines.map((line, i) => ({
      ...label(String(i), 364.8 + 14.4 * i, 69.2 + 1.9 * i, 261, 20),
      anchor: { x: 336.8 + 14.4 * i, y: 91.2 + 1.9 * i },
      toward: { x: 0, y: -1 },
      along: [line],
      buttons: 56,
    }));
    const placed = stackLabels(crowd, lines, wide, bars);
    const boxes = crowd.map((one) => box(one, placed.get(one.id)));
    const leaders = crowd.flatMap((one, i) => {
      const rect = boxes[i];
      const start = rect && !placed.get(one.id)?.bundled ? leaderStart(one, rect) : null;
      return rect && start ? [{ i, start, end: { x: Math.min(Math.max(start.x, rect.left), rect.right - 56), y: Math.min(Math.max(start.y, rect.top), rect.bottom) } }] : [];
    });
    expect(leaders).toHaveLength(1);
    for (const { i, start, end } of leaders) for (const [j, other] of boxes.entries()) if (j !== i) expect(crosses(start, end, other)).toBe(false);
    for (const [i, a] of boxes.entries()) {
      expect(a.left >= 0 && a.top >= 0 && a.right <= wide.width && a.bottom <= wide.height).toBe(true);
      for (const bar of bars) expect(apart(a, bar)).toBe(true);
      // The rows of a callout stack lie 2 px apart, as one card.
      for (const b of boxes.slice(i + 1)) expect(a.right <= b.left || b.right <= a.left || a.bottom + 2 <= b.top + 1e-6 || b.bottom + 2 <= a.top + 1e-6).toBe(true);
      // One column, left edges in line, off every line.
      expect(a.left).toBeCloseTo(boxes[0]?.left ?? 0, 6);
      for (const [p, q] of lines) expect(crosses(p, q, a)).toBe(false);
    }
    // The card stands whole on one side of the lines, its rows in their order on screen; the next row has the leader.
    for (const [i, a] of boxes.entries()) expect(a.top).toBeGreaterThan(boxes[i - 1]?.bottom ?? Math.max(...lines.map(([p]) => p.y)));
    expect(placed.get('0')?.bundled).toBeUndefined();
  });

  it('keeps the shortest free place when every place hides a leader', () => {
    // b's measure ends under a: no place has a clear line, so it stacks as without leaders, covering no label.
    const placed = stackLabels([label('a', 200, 200), { ...label('b', 202, 200), anchor: { x: 200, y: 200 } }]);
    expect(placed.get('b')).toEqual({ dx: 0, dy: -22 });
  });
});

describe('leader against a label', () => {
  const r = { left: 10, top: 10, right: 20, bottom: 20 };
  it('crosses through the inside, not along or up to an edge', () => {
    expect(crosses({ x: 0, y: 15 }, { x: 30, y: 15 }, r)).toBe(true);
    expect(crosses({ x: 15, y: 0 }, { x: 15, y: 12 }, r)).toBe(true);
    expect(crosses({ x: 0, y: 10 }, { x: 30, y: 10 }, r)).toBe(false);
    expect(crosses({ x: 15, y: 0 }, { x: 15, y: 10 }, r)).toBe(false);
    expect(crosses({ x: 0, y: 0 }, { x: 9, y: 30 }, r)).toBe(false);
  });
});

describe('a label on its own line (B11, an angle on its arc)', () => {
  it('stays on it, and moves off a line that is not its own', () => {
    const arc = [{ x: 80, y: 100 }, { x: 120, y: 100 }] as const;
    const box = label('angle', 100, 100);
    expect(stackLabels([{ ...box, own: [arc] }], [arc], view).get('angle')).toEqual({ dx: 0, dy: 0 });
    expect(stackLabels([box], [arc], view).get('angle')).not.toEqual({ dx: 0, dy: 0 });
  });
});
