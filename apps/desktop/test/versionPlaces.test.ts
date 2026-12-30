import { BufferAttribute, BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';

import type { VersionComparison } from '../src/shared/contract';
import { changedPlaces } from '../src/renderer/src/shell/versionPlaces';
import type { BodyModel } from '../src/renderer/src/state/store';

/** Faces F1 near the origin and F2 50 mm away along X, one corner each. */
function body(): Pick<BodyModel, 'model'> {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 50, 0, 0, 51, 1, 0]), 3));
  return { model: { geometry, vertexFaces: new Uint32Array([0, 0, 1, 1]), table: { faces: [{ name: 'F1', index: 0 }, { name: 'F2', index: 1 }] } } as unknown as BodyModel['model'] };
}

type Region = VersionComparison['bodies'][number]['regions'][number];

const change = (status: VersionComparison['bodies'][number]['status'], regions: Region[]): VersionComparison['bodies'][number] => ({
  body: 'Lid',
  status,
  volumeBefore: 10,
  volumeAfter: 12,
  addedMm3: 8,
  removedMm3: 0,
  movedMm: 0, grams: null,
  regions,
});

const added = (center: [number, number, number]): Region => ({ side: 'added', volume: 8, center });

describe('changed places since a version (W6, SH-143)', () => {
  it('lights the faces around a changed place and frames them', () => {
    expect(changedPlaces(change('changed', [added([50, 1, 0])]), body())).toEqual({ added: ['F2'], removed: [], box: { min: [50, 0, 0], max: [51, 1, 0] } });
  });

  it('shows a new body, or a place far from every face, whole', () => {
    expect(changedPlaces(change('added', []), body())?.added).toEqual(['F1', 'F2']);
    expect(changedPlaces(change('changed', [added([25, 30, 0])]), body())?.added).toEqual(['F1', 'F2']);
  });

  it('keeps the faces of material taken away apart (W6b)', () => {
    const place = changedPlaces(change('changed', [added([50, 1, 0]), { side: 'removed', volume: 8, center: [0, 0, 0] }]), body());
    expect(place).toMatchObject({ added: ['F2'], removed: ['F1'] });
  });
});
