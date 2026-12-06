import type { FindingBox, PrintFinding } from '@partbuddy/geometry';
import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import { markNumbers } from '../src/renderer/src/print/findingPlaces';
import type { BodyModel } from '../src/renderer/src/state/store';
import { markPoint } from '../src/renderer/src/viewer/markPoint';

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
