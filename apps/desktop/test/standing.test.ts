import { describe, expect, it } from 'vitest';

import { Standing } from '../src/main/agents/standing';

type Vec3 = [number, number, number];
type Face = { name: string; area: number; centroid: Vec3; planeNormal?: Vec3 };
const rad = Math.PI / 180;
/** About X through the origin. */
const tilt = ([x, y, z]: Vec3, deg: number): Vec3 => [x, y * Math.cos(deg * rad) - z * Math.sin(deg * rad), y * Math.sin(deg * rad) + z * Math.cos(deg * rad)];
/** A block of 40 × 30 × 20 with a pocket's small faces, its foot at -Z, tilted and moved. */
const block = (deg: number, up = 0): Face[] =>
  (
    [
      ['F1:-z', 1200, [0, 0, -10], [0, 0, -1]],
      ['F1:+z', 900, [0, 0, 10], [0, 0, 1]],
      ['F1:+x', 600, [20, 0, 0], [1, 0, 0]],
      ['F1:-y', 800, [0, -15, 0], [0, -1, 0]],
      ['F5:1', 3, [2, 2, 5], undefined],
    ] as [string, number, Vec3, Vec3 | undefined][]
  ).map(([name, area, centroid, normal]) => {
    const [x, y, z] = tilt(centroid, deg);
    return { name, area, centroid: [x, y, z + up], ...(normal ? { planeNormal: tilt(normal, deg) } : {}) };
  });

function setup(bodies: Record<string, Face[]>) {
  const state = { documentId: 'd1', bodies, waiting: false };
  const moves: Record<string, unknown>[] = [];
  const told: string[] = [];
  const standing = new Standing({
    design: () => Promise.resolve({ documentId: state.documentId, bodies: Object.entries(state.bodies).map(([name, faces]) => ({ name, faces: { faces } })) }),
    move: (params) => {
      moves.push(params);
      return Promise.resolve({ content: [] });
    },
    waiting: () => state.waiting,
    tell: (text) => told.push(text),
    log: () => undefined,
  });
  return { state, moves, told, standing };
}

describe('a finished holder stands on the table', () => {
  it('is turned onto its foot and down to zero in one step at the end, from a rough direction', async () => {
    const { moves, told, standing } = setup({ Holder: block(65, 40) });
    const plan = await standing.plan('Holder', tilt([0, 0.1, -1], 65), undefined);
    expect(plan.said).toContain('turned by 65°');
    plan.keep();
    expect(moves).toEqual([]);
    await standing.finish();
    expect(moves).toHaveLength(1);
    const [move] = moves as [{ bodies: string[]; axis: Vec3; angle: string; origin: Vec3; translate: Vec3 }];
    expect(move.bodies).toEqual(['Holder']);
    expect(parseFloat(move.angle)).toBeCloseTo(65, 6);
    expect(move.axis.map((value) => Math.round(value * 1e6) / 1e6 + 0)).toEqual([-1, 0, 0]);
    expect(move.translate[2]).toBeCloseTo(-move.origin[2], 9);
    expect(told[0]).toContain('no longer hold');
    // Once: what the user does to it afterwards, undo too, stays.
    await standing.finish();
    expect(moves).toHaveLength(1);
  });

  it('only lifts one that is upright, and leaves one that stands', async () => {
    const low = setup({ Holder: block(0) });
    (await low.standing.plan('Holder', [0, 0, -1], undefined)).keep();
    await low.standing.finish();
    expect(low.moves).toEqual([{ bodies: ['Holder'], translate: [0, 0, 10] }]);
    const stands = setup({ Holder: block(0, 10) });
    (await stands.standing.plan('Holder', [0, 0, -1], undefined)).keep();
    await stands.standing.finish();
    expect(stands.moves).toEqual([]);
  });

  it('finds the foot again after the model turned the body, and its split face', async () => {
    const { state, moves, standing } = setup({ Holder: block(65) });
    (await standing.plan('Holder', tilt([0, 0, -1], 65), undefined)).keep();
    state.bodies = { Holder: block(30, 3).map((face) => (face.name === 'F1:-z' ? { ...face, name: 'F1:-z#[F1:-x,F7:-x]' } : face)) };
    await standing.finish();
    expect(parseFloat(String(moves[0]?.angle))).toBeCloseTo(30, 6);
  });

  it('asks about other bodies, takes those named and those built since along, and leaves the rest', async () => {
    const other = block(65).map((face) => ({ ...face, name: face.name.replace('F', 'G') }));
    const { state, moves, standing } = setup({ Holder: block(65), Lip: other, Plate: block(0) });
    const way = tilt([0, 0, -1], 65);
    await expect(standing.plan('Holder', way, undefined)).rejects.toThrow('"Lip", "Plate"');
    await expect(standing.plan('Holder', way, ['Foot'])).rejects.toThrow('No such body: Foot');
    (await standing.plan('Holder', way, ['Lip'])).keep();
    state.bodies = { ...state.bodies, Cap: other };
    await standing.finish();
    expect(moves[0]?.bodies).toEqual(['Holder', 'Lip', 'Cap']);
  });

  it('does not guess: no flat face that way, a face that is not the outermost, or the foot gone', async () => {
    const { state, moves, standing } = setup({ Holder: block(0) });
    await expect(standing.plan('Holder', [0, 1, -1], undefined)).rejects.toThrow('no flat face');
    (await standing.plan('Holder', [0, 0, -1], undefined)).keep();
    state.bodies = { Holder: [...block(0), { name: 'F9:tip', area: 2, centroid: [0, 0, -14] }] };
    await expect(standing.plan('Holder', [0, 0, -1], undefined)).rejects.toThrow('no flat face');
    await standing.finish();
    expect(moves).toEqual([]);
  });

  it('leaves what the user placed, another design and a body used elsewhere alone, and waits while a question is open', async () => {
    const { state, moves, standing } = setup({ Holder: block(65) });
    const keep = async () => (await standing.plan('Holder', tilt([0, 0, -1], 65), undefined)).keep();
    await keep();
    standing.forget('Holder');
    await standing.finish();
    await keep();
    state.documentId = 'd2';
    await standing.finish();
    expect(moves).toEqual([]);
    await keep();
    state.waiting = true;
    await standing.finish();
    expect(moves).toEqual([]);
    state.waiting = false;
    await standing.finish();
    expect(moves).toHaveLength(1);
    await keep();
    standing.placedByUser('d2', 'Holder');
    await standing.finish();
    expect(moves).toHaveLength(1);
    expect((await standing.plan('Holder', tilt([0, 0, -1], 65), undefined)).said).toContain('placed "Holder" by hand');
  });
});
