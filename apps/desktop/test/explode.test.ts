import { describe, expect, it } from 'vitest';

import type { PlayStep } from '../src/shared/assembly';
import { activeStep, explodeAlong, fitsUndrawn, playbackPoses, playedBoxes, playSection, playShot, travel, type Box } from '../src/renderer/src/viewer/explode';

const boxes = new Map<string, Box>([
  ['Housing', { min: [0, 0, 0], max: [80, 50, 30] }],
  ['Board', { min: [10, 10, 2], max: [60, 40, 4] }],
  ['Lid', { min: [0, 0, 30], max: [80, 50, 33] }],
  ['Pin', { min: [100, 0, 0], max: [110, 2, 2] }],
]);
const step = (name: string, bodies: string[], target: string | null, direction: [number, number, number], group: string | null = null): PlayStep => ({ name, bodies, target, direction, group });
const steps = [step('Housing', ['Housing'], null, [0, 0, -1]), step('Board', ['Board'], 'Housing', [0, 0, -1]), step('Lid', ['Lid'], 'Housing', [0, 0, -1]), step('Pin', ['Pin'], 'Housing', [-1, 0, 0])];

describe('exploded view along the joining directions', () => {
  it('leaves everything in place when assembled, and the base always', () => {
    const offsets = explodeAlong(steps, boxes, 0);
    for (const offset of offsets.values()) expect(offset.map(Math.abs)).toEqual([0, 0, 0]);
    expect(explodeAlong(steps, boxes, 1).get('Housing')?.map(Math.abs)).toEqual([0, 0, 0]);
  });

  it('backs each part out against its direction, a later part on the same way further', () => {
    const offsets = explodeAlong(steps, boxes, 1);
    const board = offsets.get('Board') ?? [0, 0, 0];
    const lid = offsets.get('Lid') ?? [0, 0, 0];
    expect(board[2]).toBeGreaterThan(0);
    // Clear of the board that is out already: the lid's underside over the board's top.
    expect(30 + lid[2]).toBeGreaterThan(4 + board[2]);
    expect(board.slice(0, 2).map(Math.abs)).toEqual([0, 0]);
    // The pin came in from +X, so it backs out to +X.
    expect(offsets.get('Pin')?.[0]).toBeGreaterThan(0);
  });

  it('moves in proportion to the slider', () => {
    const half = explodeAlong(steps, boxes, 0.5).get('Lid')?.[2] ?? 0;
    const full = explodeAlong(steps, boxes, 1).get('Lid')?.[2] ?? 0;
    expect(full).toBeCloseTo(half * 2);
  });

  it('moves a sub-assembly with its parts and each part within it', () => {
    const sub = [step('Pin into leaf', ['Pin'], 'Lid', [1, 0, 0], 'Hinge'), step('Leaf', ['Lid'], null, [0, 0, -1], 'Hinge'), step('Base', ['Housing'], null, [0, 0, -1]), step('Hinge on', ['Pin', 'Lid'], 'Housing', [0, 0, -1])];
    const offsets = explodeAlong(sub, boxes, 1);
    expect(offsets.get('Lid')?.[2]).toBeGreaterThan(0);
    expect(offsets.get('Pin')?.[2]).toBeCloseTo(offsets.get('Lid')?.[2] ?? 0);
    expect(offsets.get('Pin')?.[0]).toBeLessThan(0);
  });

  it('stacks only parts that stand in each other’s way, side by side parts go out equally far', () => {
    const towers = new Map<string, Box>([
      ['Base', { min: [0, 0, 0], max: [100, 100, 10] }],
      ['Left', { min: [0, 0, 10], max: [10, 10, 200] }],
      ['Right', { min: [90, 0, 10], max: [100, 10, 200] }],
    ]);
    const set = [step('Base', ['Base'], null, [0, 0, -1]), step('Left', ['Left'], 'Base', [0, 0, -1]), step('Right', ['Right'], 'Base', [0, 0, -1])];
    const [, left, right] = travel(set, towers);
    expect(right).toBeCloseTo(left ?? 0);
    // They stand on the base: a gap up is enough, not their own 190 mm.
    expect(left).toBeLessThan(30);
  });

  it('carries a part along with what it is joined to, a member of a sub-assembly too', () => {
    const parts = new Map<string, Box>([
      ['Front board', { min: [0, 0, 0], max: [100, 50, 10] }],
      ['Back board', { min: [0, 50, 0], max: [100, 100, 10] }],
      ['Back foot', { min: [100, 50, 0], max: [120, 100, 10] }],
      ['Tower', { min: [100, 60, 10], max: [120, 90, 200] }],
    ]);
    const plan = [
      step('Front', ['Front board'], null, [0, 0, -1], 'Base'),
      step('Back', ['Back board'], 'Front board', [0, -1, 0], 'Base'),
      step('Foot', ['Back foot'], 'Back board', [-1, 0, 0], 'Base'),
      step('Tower', ['Tower'], 'Base', [0, 0, -1]),
    ];
    const offsets = explodeAlong(plan, parts, 1);
    const back = offsets.get('Back board') ?? [0, 0, 0];
    const foot = offsets.get('Back foot') ?? [0, 0, 0];
    const tower = offsets.get('Tower') ?? [0, 0, 0];
    // The foot keeps beside its board (same Y) and only backs out along X.
    expect(back[1]).toBeGreaterThan(0);
    expect(foot[1]).toBeCloseTo(back[1]);
    expect(foot[0]).toBeGreaterThan(0);
    // The tower stands on the foot, the base's body nearest it, and goes up from where the foot went.
    expect(tower[0]).toBeCloseTo(foot[0]);
    expect(tower[1]).toBeCloseTo(foot[1]);
    expect(tower[2]).toBeGreaterThan(0);
  });
});

describe('exploded view of a cabinet slid together (Rollwagen, 12.12.2026)', () => {
  const cabinet = new Map<string, Box>([
    ['Floor', { min: [0, 0, 0], max: [300, 500, 14] }],
    ['Left', { min: [0, 0, 14], max: [20, 500, 300] }],
    ['Right', { min: [280, 0, 14], max: [300, 500, 300] }],
    ['Front', { min: [10, -2, 10], max: [290, 10, 300] }],
    ['Drawer', { min: [30, 10, 14], max: [270, 490, 200] }],
  ]);
  const down: [number, number, number] = [0, 0, -1];
  const plan = [
    step('Floor', ['Floor'], null, down),
    step('Left', ['Left'], 'Floor', down),
    step('Right', ['Right'], 'Floor', down),
    step('Front slid in from above', ['Front'], 'Right', down),
    step('Drawer', ['Drawer'], 'Front', [0, 1, 0]),
  ];
  const out = explodeAlong(plan, cabinet, 1);

  it('takes a panel out by the open side it lies on, not up along its whole length', () => {
    const [x, y, z] = out.get('Front') ?? [0, 0, 0];
    expect(y).toBeLessThan(-12);
    // Up only as far as the walls it sits in went, and off the floor both stood on.
    expect(x).toBeCloseTo(0);
    expect(z).toBeCloseTo(out.get('Right')?.[2] ?? 0);
    expect(z).toBeGreaterThan(40);
  });

  it('leaves no two parts in each other', () => {
    const at = [...cabinet].map(([name, box]) => ({ name, min: box.min.map((v, i) => v + (out.get(name)?.[i] ?? 0)), max: box.max.map((v, i) => v + (out.get(name)?.[i] ?? 0)) }));
    for (const a of at) for (const b of at) if (a.name < b.name) expect([0, 1, 2].some((i) => (a.min[i] ?? 0) >= (b.max[i] ?? 0) || (b.min[i] ?? 0) >= (a.max[i] ?? 0)), `${a.name} and ${b.name}`).toBe(true);
  });

  it('lifts the tall walls high enough to see the floor behind them, and leaves the drawer down on it', () => {
    expect(out.get('Left')?.[2]).toBeGreaterThanOrEqual(2 * 286);
    expect(out.get('Drawer')?.[2]).toBeCloseTo(0);
  });

  it('takes a drawer apart by itself: the cabinet it goes into later is not in its halves\' way', () => {
    const halves = new Map(cabinet);
    halves.delete('Drawer');
    halves.set('Drawer front', { min: [30, 10, 14], max: [270, 250, 200] });
    halves.set('Drawer back', { min: [30, 250, 14], max: [270, 490, 200] });
    const steps = [...plan.slice(0, 4), step('Front half', ['Drawer front'], null, down, 'Drawer'), step('Back half', ['Drawer back'], 'Drawer front', [0, -1, 0], 'Drawer'), step('Drawer in', ['Drawer front', 'Drawer back'], 'Front', [0, 1, 0])];
    const apart = explodeAlong(steps, halves, 1);
    // One gap between them, not the depth of the cabinet.
    expect((apart.get('Drawer back')?.[1] ?? 0) - (apart.get('Drawer front')?.[1] ?? 0)).toBeLessThan(80);
  });

  it('keeps a part over the one it stands on, not over one it only just reaches', () => {
    const feet = new Map<string, Box>([
      ['Board', { min: [0, 0, 0], max: [300, 600, 14] }],
      ['Front foot', { min: [300, 0, 0], max: [400, 300, 14] }],
      ['Back foot', { min: [300, 300, 0], max: [400, 600, 14] }],
      ['Front tower', { min: [300, 0, 14], max: [400, 308, 300] }],
    ]);
    const steps = [step('Board', ['Board'], null, down), step('Front', ['Front foot'], 'Board', [-1, 0, 0]), step('Back', ['Back foot'], 'Front foot', [0, -1, 0]), step('Tower', ['Front tower'], 'Front foot', down)];
    const stood = explodeAlong(steps, feet, 1);
    expect(stood.get('Back foot')?.[1]).toBeGreaterThan(0);
    expect(stood.get('Front tower')?.slice(0, 2)).toEqual(stood.get('Front foot')?.slice(0, 2));
  });

  it('keeps the way a part goes in for the playback: the panel comes from above, clear of everything', () => {
    expect(travel(plan, cabinet)[3]).toBeGreaterThan(290);
    expect(playbackPoses(plan, cabinet, 3).get('Front')?.offset[1]).toBeCloseTo(0);
  });
});

describe('a step that fits what the model does not hold', () => {
  const base = [step('Floor', ['Housing'], null, [0, 0, -1], 'Base'), step('Foot', ['Pin'], 'Housing', [-1, 0, 0], 'Base'), step('Lid', ['Lid'], 'Base', [0, 0, -1])];
  it('is one that adds parts its assembly already has', () => {
    const castors = [...base, step('Castors from below', ['Housing', 'Pin'], null, [0, 0, 1])];
    expect(castors.map((_, k) => fitsUndrawn(castors, k))).toEqual([false, false, false, true]);
  });
  it('is not the sub-assembly the main assembly starts with', () => {
    const plan = [...base.slice(0, 2), step('Base', ['Housing', 'Pin'], null, [0, 0, -1])];
    expect(plan.some((_, k) => fitsUndrawn(plan, k))).toBe(false);
  });
  it('is a section of its own for the camera, as each sub-assembly and the main assembly are', () => {
    const castors = [...base, step('Castors from below', ['Housing', 'Pin'], null, [0, 0, 1])];
    expect(castors.map((_, k) => playSection(castors, k))).toEqual([0, 0, 2, 3]);
    // What is built after it is looked at from above again.
    expect(playSection([...castors, step('Cap', ['Board'], 'Lid', [0, 0, -1])], 4)).toBe(4);
    // The base's section does not hold the lid that comes later.
    const top = (first: number) => Math.max(...playedBoxes(castors, boxes, { first, built: false }).map((box) => box.max[2]));
    expect(top(0)).toBeCloseTo(30);
    expect(top(2)).toBeGreaterThan(33);
    expect(top(3)).toBeCloseTo(33);
    // At rest on a section's end the camera comes closer to what is built.
    expect([1, 2, 2.5, 3, 4].map((p) => playShot(castors, p))).toEqual([
      { first: 0, built: false },
      { first: 0, built: true },
      { first: 2, built: false },
      { first: 2, built: true },
      { first: 3, built: true },
    ]);
  });
});

describe('assembly playback', () => {
  it('shows nothing before the start and everything in place at the end', () => {
    const start = playbackPoses(steps, boxes, -0.01);
    expect([...start.values()].every((pose) => !pose.visible)).toBe(true);
    const end = playbackPoses(steps, boxes, steps.length);
    for (const pose of end.values()) {
      expect(pose.visible).toBe(true);
      expect(pose.offset.map(Math.abs)).toEqual([0, 0, 0]);
    }
  });

  it('brings a part in during its own step, from a little out along its way', () => {
    const before = playbackPoses(steps, boxes, 2).get('Lid');
    const halfway = playbackPoses(steps, boxes, 2.5).get('Lid');
    // At rest on the step before it is not there yet; it shows as soon as its own step runs.
    expect(before?.visible).toBe(false);
    expect(playbackPoses(steps, boxes, 2.01).get('Lid')?.visible).toBe(true);
    expect(before?.offset[2]).toBeCloseTo(travel(steps, boxes)[2] ?? 0);
    expect(halfway?.offset[2]).toBeCloseTo((before?.offset[2] ?? 0) / 2);
    expect(playbackPoses(steps, boxes, 1.99).get('Lid')?.visible).toBe(false);
  });

  it('names the step playing', () => {
    expect(activeStep(-1, 4)).toBe(-1);
    expect(activeStep(0, 4)).toBe(0);
    expect(activeStep(2.4, 4)).toBe(2);
    // On the end of a step: the step just done.
    expect(activeStep(1, 4)).toBe(0);
    expect(activeStep(4, 4)).toBe(3);
    expect(activeStep(1, 0)).toBe(-1);
  });
});
