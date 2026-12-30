import { Box3, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import type { PlayStep } from '../src/shared/assembly';
import { activeStep, explodeAlong, fitDistance, PLAY_SPREAD, playbackPoses, SPREAD, travel, type Box } from '../src/renderer/src/viewer/explode';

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
    expect(lid[2]).toBeGreaterThan(board[2]);
    expect(board.slice(0, 2).map(Math.abs)).toEqual([0, 0]);
    // The pin came in from +X, so it backs out to +X.
    expect(offsets.get('Pin')?.[0]).toBeGreaterThan(0);
  });

  it('moves in proportion to the slider', () => {
    const half = explodeAlong(steps, boxes, 0.5).get('Lid')?.[2] ?? 0;
    const full = explodeAlong(steps, boxes, 1).get('Lid')?.[2] ?? 0;
    expect(full).toBeCloseTo(half * 2);
    expect(full).toBeCloseTo((travel(steps, boxes)[2] ?? 0) * SPREAD);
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
    expect(before?.visible).toBe(true);
    expect(before?.offset[2]).toBeCloseTo((travel(steps, boxes)[2] ?? 0) * PLAY_SPREAD);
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

describe('framing a box tightly', () => {
  it('stands back just far enough to see every corner', () => {
    const box = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    // Seen from +X at 90°: the near corners (x = 1) sit 1 off the axis, so 1 + 1 back from the centre.
    expect(fitDistance({ fov: 90, aspect: 1, up: new Vector3(0, 0, 1) }, box, new Vector3(), new Vector3(1, 0, 0))).toBeCloseTo(2);
    // A wide view needs no more room sideways; the height decides.
    expect(fitDistance({ fov: 90, aspect: 2, up: new Vector3(0, 0, 1) }, box, new Vector3(), new Vector3(1, 0, 0))).toBeCloseTo(2);
  });
});
