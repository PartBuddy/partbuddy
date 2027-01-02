import { readFileSync } from 'node:fs';

import { buildRenderMesh, buildViewerModel, faceTableFromModelFaces, parseTagged3mf, parseTagged3mfBodies, type FaceTable } from '@partbuddy/geometry';
import { describe, expect, it } from 'vitest';

import { facesBefore, previewBodies } from '../src/renderer/src/viewer/previewBody';

// SolidCraft 0.79.0: a 20 × 20 × 3 plate "A & B" with a 3 mm hole; then with a 4 mm hole more and a colour body of a logo on top.
const fixture = (name: string) => readFileSync(new URL(`fixtures/preview-${name}`, import.meta.url));
const after = new Uint8Array(fixture('after.3mf'));
const mesh = parseTagged3mf(new Uint8Array(fixture('before.3mf')));
const table = faceTableFromModelFaces(JSON.parse(fixture('before.faces.json').toString()), 'A & B', 'test');
const before = { name: 'A & B', model: buildViewerModel(buildRenderMesh(mesh, table), table) };
const top = table.faces.findIndex((face) => face.planeNormal?.[2] === 1);

describe('a preview in the place of the part', () => {
  it('reads every body of the file with its own vertices', () => {
    const bodies = parseTagged3mfBodies(after);
    expect(bodies.map((body) => body.name)).toEqual(['A & B', 'Badge 1d71b8 1']);
    const heights = [...(bodies[1]?.positions ?? [])].filter((_, i) => i % 3 === 2);
    expect([Math.min(...heights), Math.max(...heights)]).toEqual([3, 4]);
    for (const body of bodies) expect(Math.max(...body.indices)).toBe(body.positions.length / 3 - 1);
  });

  it('knows the picked face, marks only the new hole and draws no seam down its wall', () => {
    const [plate, badge] = previewBodies(after, [before], [{ kind: 'face', body: 0, face: top, point: [10, 10, 3], normal: [0, 0, 1] }]);
    if (!plate || !badge) throw new Error('two bodies expected');
    const on = (faces: readonly number[], axis: number) => {
      const position = plate.model.geometry.getAttribute('position');
      const values = [...plate.model.vertexFaces].flatMap((face, v) => (faces.includes(face) ? [position.getComponent(v, axis)] : []));
      return [Math.min(...values), Math.max(...values)];
    };
    expect(on(plate.picked, 2)).toEqual([3, 3]);
    const fresh = [...plate.fresh].flatMap((value, face) => (value ? [face] : []));
    // Only the wall of the hole at x = 14, r = 2; the one that was there is not new.
    expect(on(fresh, 0).map((value) => Math.round(value * 10) / 10)).toEqual([12, 16]);
    // Twelve edges of the plate and the two rims of each hole.
    expect(plate.model.edgeLengths.length).toBe(16);
    expect([plate.fill, badge.fill]).toEqual([undefined, '1d71b8']);
  });

  it('knows a curved face again in a mesh of another fineness, and a narrower one as new', () => {
    // A cone 50 high without its ends, cut into `n` sides: the view follows it at 0.01 mm, the preview at 0.02 mm.
    const cone = (n: number, r: number) => {
      const positions = new Float64Array(Array.from({ length: n }, (_, i) => (2 * Math.PI * i) / n).flatMap((a) => [r * Math.cos(a), r * Math.sin(a), 0, (r - 10) * Math.cos(a), (r - 10) * Math.sin(a), 50]));
      const indices = new Uint32Array(Array.from({ length: n }, (_, i) => [2 * i, (2 * i + 2) % (2 * n), 2 * i + 1, (2 * i + 2) % (2 * n), (2 * i + 3) % (2 * n), 2 * i + 1]).flat());
      const point: [number, number, number] = [0, 0, 0];
      const faces: FaceTable = { model: '', body: 'Cone', units: 'mm', faces: [{ index: 0, name: '', exact: false, area: 0, centroid: point, point }] };
      return buildViewerModel(buildRenderMesh({ name: 'Cone', positions, indices, triangleFaces: new Uint32Array(2 * n), faceCount: 1 }, faces), faces);
    };
    expect([...facesBefore(cone(122, 30), cone(86, 30), [])]).toEqual([0]);
    expect([...facesBefore(cone(122, 30), cone(86, 29.8), [])]).toEqual([-1]);
  });

  it('leaves the part as it is when the preview cannot be read', () => {
    expect(previewBodies(new Uint8Array([1, 2, 3]), [before], [])).toEqual([]);
  });
});
