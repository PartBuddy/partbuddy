import type { PrintCheck } from '@partbuddy/geometry';
import { describe, expect, it } from 'vitest';

import { boxesBody } from '../../../packages/geometry/src/testShapes';
import { ActionService } from '../src/main/solidcraft/actions';
import { asPrinted, asShown, builtAsPrinted, printPoses } from '../src/renderer/src/print/printPose';
import { playRange } from '../src/renderer/src/viewer/jointPose';
import type { Joint } from '../src/shared/contract';
import { printValue, restMoves } from '../src/shared/printPose';

const value = (at: number, limits: [number | null, number | null] | null = null, unit: 'deg' | 'mm' = 'deg') => ({ unit, value: at, limits });
/** A lid turning about the line x 40, z 10 along y; folded over at 180°. */
const hinge = (at: number, more: Partial<Joint> = {}): Joint => ({ id: 9, name: 'Hinge', type: 'revolute', origin: [40, 0, 10], axis: [0, 1, 0], bodies: ['Lid'], values: [value(at, [0, 180])], ...more });

describe('the print pose: every joint as designed', () => {
  it('drives what stands elsewhere to 0, held in its limits, and leaves a follower to its driver', () => {
    expect(restMoves([hinge(180)])).toEqual([{ joint: 9, index: 0, value: 0 }]);
    expect(restMoves([hinge(0), hinge(0.0005)])).toEqual([]);
    // Limits that leave out 0: the nearest one is rest, as joint.drive holds it.
    expect(restMoves([hinge(90, { values: [value(90, [30, 120])] })])).toEqual([{ joint: 9, index: 0, value: 30 }]);
    expect(restMoves([hinge(30, { values: [value(30, [30, null])] })])).toEqual([]);
    expect(restMoves([hinge(180), hinge(-90, { id: 10, values: [{ ...value(-90), follows: { joint: 9, index: 0, ratio: -0.5, offset: 0 } }] })])).toHaveLength(1);
  });

  it('leaves a joint the view cannot take back where it stands', () => {
    const ball = hinge(20, { type: 'ball', values: [value(20), value(5), value(0)] });
    expect(restMoves([ball])).toEqual([]);
    expect(printValue(ball, value(20))).toBe(20);
  });

  // The lid as built lies at x 42 … 82, z 6 … 10; folded over it lies on the box, turned over.
  const lid = boxesBody('Lid', [[[-2, 0, 10], [38, 30, 14]]]);
  const box = boxesBody('Box', [[[0, 0, 0], [38, 30, 9]]]);
  const poses = printPoses([hinge(180)]);

  it('moves the body of the joint back as built and no other', () => {
    const [open, still] = asPrinted([lid, box], poses);
    const { min, max } = open?.model.geometry.boundingBox ?? { min: null, max: null };
    [min?.x, min?.y, min?.z, max?.x, max?.y, max?.z].forEach((got, i) => expect(got).toBeCloseTo([42, 0, 6, 82, 30, 10][i] ?? NaN, 3));
    expect(still).toBe(box);
    // Asked again (plate, printability colours) it is the same model.
    expect(asPrinted([lid], poses)[0]?.model).toBe(open?.model);
  });

  it('carries the loads and pockets written down along with their body', () => {
    const moved = builtAsPrinted({ loads: [{ kind: 'boss', body: 'Lid', load: 'tension', at: [38, 5, 14], axis: [0, 0, 1], faces: ['F2:x'] }], inserts: [{ kind: 'boss', body: 'Box', sizes: {}, top: [1, 2, 3], axis: [0, 0, 1], faces: ['F3:x'] }] }, poses);
    moved.loads?.[0]?.at.forEach((got, i) => expect(got).toBeCloseTo([42, 5, 6][i] ?? NaN));
    expect(moved.loads?.[0]?.axis[2]).toBeCloseTo(-1);
    expect(moved.inserts?.[0]).toMatchObject({ top: [1, 2, 3], axis: [0, 0, 1] });
  });

  it('puts the places of the findings where the view shows the bodies', () => {
    const spot = { min: [42, 0, 6] as [number, number, number], max: [82, 30, 10] as [number, number, number] };
    const check: PrintCheck = {
      status: 'warn',
      findings: [
        { kind: 'overhang', severity: 'warn', area: 5, limit: 45, places: [{ body: 'Lid', faces: ['F1:-z'] }], box: spot },
        { kind: 'overlap', severity: 'warn', bodies: ['Lid', 'Box'], volume: 3, places: [], box: spot },
        { kind: 'separate', severity: 'warn', bodies: ['Lid', 'Box'] },
      ],
    };
    const [overhang, overlap, separate] = asShown(check, poses).findings;
    if (overhang?.kind !== 'overhang' || !overhang.box) throw new Error('no box');
    [...overhang.box.min, ...overhang.box.max].forEach((got, i) => expect(got).toBeCloseTo([-2, 0, 10, 38, 30, 14][i] ?? NaN));
    // Between two bodies the spot stays on the one that stands still.
    expect(overlap).toEqual(check.findings[1]);
    expect(separate).toEqual(check.findings[2]);
    expect(asShown(check, printPoses([hinge(0)]))).toBe(check);
  });

  it('ends a joint\'s way at a stop met from the pose as designed, unless it already stands beyond', () => {
    const stop = { at: 120, limit: 180 };
    expect(playRange([0, 180], 60, [stop], 0)).toEqual({ range: [0, 120], high: stop });
    expect(playRange([0, 180], 180, [stop], 0)).toEqual({ range: [0, 180] });
    expect(playRange([0, 180], 120, [stop], 0)).toEqual({ range: [0, 120], high: stop });
  });
});

describe('reads with the joints as designed', () => {
  const rest = [{ joint: 9, index: 0, value: 0 }];
  const service = (answer: { results: unknown[]; failed?: { index: number; command: string; error: string } }) => {
    const sent: { commands: { command: string; params: Record<string, unknown> }[]; rollback: boolean }[] = [];
    const request = <T>(_method: string, params: Record<string, unknown> = {}) => {
      sent.push(params as (typeof sent)[number]);
      return Promise.resolve(answer as T);
    };
    return { actions: new ActionService(() => ({ request }), 'cache'), sent };
  };
  const step = { command: 'inspect.measure', params: {} };
  const fails = (index: number) => ({ index, command: 'x', error: 'no' });

  it('drives the joints first, takes all back and gives the answers of the reads alone', async () => {
    const { actions, sent } = service({ results: ['drive', 'a', 'b'], failed: fails(3) });
    expect(await actions.atRest([step, step], rest)).toEqual({ results: ['a', 'b'] });
    expect(sent[0]?.rollback).toBe(true);
    expect(sent[0]?.commands.map(({ command }) => command)).toEqual(['joint.drive', 'inspect.measure', 'inspect.measure', 'sketch.inspect']);
    expect(sent[0]?.commands[0]?.params).toEqual({ joint: 9, index: 0, value: 0, quiet: true });
  });

  it('counts a failed read from the first read, and is no answer when a joint does not move or nothing was taken back', async () => {
    expect(await service({ results: ['drive', 'a'], failed: fails(2) }).actions.atRest([step, step], rest)).toEqual({ results: ['a'], failed: fails(1) });
    await expect(service({ results: [], failed: fails(0) }).actions.atRest([step], rest)).rejects.toThrow('could not be put as designed');
    await expect(service({ results: ['drive', 'a', 'x'] }).actions.atRest([step], rest)).rejects.toThrow('not taken back');
  });

  it('is a plain batch when every joint stands as designed', async () => {
    const { actions, sent } = service({ results: ['a'] });
    expect(await actions.atRest([step], [])).toEqual({ results: ['a'] });
    expect(sent).toEqual([{ commands: [step], rollback: false, allow_paths: ['cache'] }]);
  });
});
