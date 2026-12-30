import type { FindingBox, PrintFinding } from '@partbuddy/geometry';
import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { bodiesOf, markNumbers } from '../src/renderer/src/print/findingPlaces';
import type { BodyModel } from '../src/renderer/src/state/store';
import { clearShift, markPoint } from '../src/renderer/src/viewer/markPoint';

/** A body with two faces: F1 three corners on z = 0 facing down, F2 one corner high up. */
function body(): Pick<BodyModel, 'name' | 'model'> {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 10, 0, 0, 4, 2, 0, 0, 0, 50]), 3));
  geometry.setAttribute('normal', new BufferAttribute(new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 1]), 3));
  const model = { geometry, vertexFaces: new Uint32Array([0, 0, 0, 1]), table: { faces: [{ name: 'F1', index: 0 }, { name: 'F2', index: 1 }] } };
  return { name: 'Hook', model: model as unknown as BodyModel['model'] };
}

const overhang = (faces: string[], box: FindingBox | null = null): PrintFinding => ({ kind: 'overhang', severity: 'warn', area: 4, limit: 45, places: faces.length > 0 ? [{ body: 'Hook', faces }] : [], box });

describe('finding marks on the model (W6)', () => {
  it('hangs the mark on the corner of the faces nearest their middle, in front of the face', () => {
    expect(markPoint(overhang(['F1']), [body()])).toEqual([4, 2, -0.4]);
  });

  it('takes the middle of the box without faces, and nothing for bodies not on screen', () => {
    expect(markPoint(overhang([], { min: [0, 0, 0], max: [2, 4, 6] }), [body()])).toEqual([1, 2, 3]);
    expect(markPoint(overhang(['F1']), [])).toBeNull();
  });

  it('numbers only the findings with a place', () => {
    const size: PrintFinding = { kind: 'size', severity: 'block', body: 'Hook', size: [1, 1, 1], bed: [1, 1, 1], lying: false };
    expect(markNumbers([overhang(['F1']), size, overhang([]), overhang(['F2'])])).toEqual([1, null, null, 2]);
  });
});

describe('"Show on the part" for findings without a place (Manuel 2026-12-07)', () => {
  it('names the bodies a finding is about, none where it names no body or one without faces', () => {
    expect(bodiesOf({ kind: 'size', severity: 'block', body: 'Housing', size: [1, 1, 1], bed: [1, 1, 1], lying: false })).toEqual(['Housing']);
    expect(bodiesOf({ kind: 'separate', severity: 'warn', bodies: ['Box', 'Lid'] })).toEqual(['Box', 'Lid']);
    expect(bodiesOf({ kind: 'fused', severity: 'warn', bodies: ['Leg', 'Top'] })).toEqual(['Leg', 'Top']);
    expect(bodiesOf({ kind: 'overlap', severity: 'warn', bodies: ['Housing', 'Lid'], volume: 1, places: [], box: null })).toEqual(['Housing', 'Lid']);
    expect(bodiesOf({ kind: 'overhang', severity: 'warn', area: 4, limit: 45, places: [{ body: 'Hook', faces: ['F1'] }, { body: 'Hook', faces: ['F2'] }], box: null })).toEqual(['Hook']);
    expect(bodiesOf({ kind: 'noFaces', severity: 'warn', bodies: ['Ghost'] })).toEqual([]);
    expect(bodiesOf({ kind: 'feature', severity: 'block', feature: 'Fillet1', message: 'failed' })).toEqual([]);
    expect(bodiesOf({ kind: 'posed', severity: 'warn', joint: 'Hinge', value: 10, unit: 'deg' })).toEqual([]);
  });
});

describe('marks clear of the print check popover (W6b)', () => {
  const view = { left: 0, top: 0, right: 900, bottom: 900 };
  const cover = { left: 100, top: 0, right: 500, bottom: 440 };

  it('leaves marks beside the popover alone', () => {
    expect(clearShift([{ x: 700, y: 200 }], view, cover)).toBeNull();
  });

  it('slides a covered mark the shortest way into the free part', () => {
    // Below needs 40 + 20 px, to the right 100 + 20 px.
    expect(clearShift([{ x: 400, y: 400 }], view, cover)).toEqual({ x: 0, y: 60 });
  });

  it('reads the rectangles of the page (DOMRect keeps its sides as getters)', () => {
    const rect = (r: { left: number; top: number; right: number; bottom: number }) => Object.create({ get left() { return r.left; }, get top() { return r.top; }, get right() { return r.right; }, get bottom() { return r.bottom; } }) as typeof r;
    expect(clearShift([{ x: 400, y: 400 }], rect(view), rect(cover))).toEqual({ x: 0, y: 60 });
  });

  it('keeps several marks together in the strip that holds them all', () => {
    // 600 px wide: only the strip below holds them, and only so far it can.
    expect(clearShift([{ x: 120, y: 300 }, { x: 720, y: 300 }], view, cover)).toEqual({ x: 0, y: 160 });
  });
});
