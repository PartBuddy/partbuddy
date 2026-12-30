import { describe, expect, it } from 'vitest';

import type { MirroredSketch } from '../../../shared/contract';
import type { BodyModel } from '../state/store';
import { sameParts } from './useMirror';

const face = (index: number, name: string, area = 100) => ({ index, name, area, centroid: [0, 0, index] });
const body = (name: string, faces: ReturnType<typeof face>[]) => ({ name, model: { table: { faces } } }) as unknown as BodyModel;
const sketch = (x: number) => ({ id: 1, curves: [{ id: 1, first: 0, count: 1 }], positions: new Float32Array([0, 0, 0, x, 0, 0]) }) as unknown as MirroredSketch;

describe('what is picked while a revision comes in', () => {
  const box = () => body('Body1', [face(0, 'top'), face(1, 'side')]);
  const shown = { bodies: [box()], sketches: [sketch(5)] };

  it('stays when the revision shows the same parts, as after the save that names a new design', () => {
    expect(sameParts(shown, { bodies: [box()], sketches: [sketch(5)] })).toBe(true);
  });

  it('goes when a face, a body or a sketch changed, went or stands at another index', () => {
    const next = (bodies: BodyModel[], sketches = [sketch(5)]) => sameParts(shown, { bodies, sketches });
    expect(next([body('Body1', [face(0, 'top', 120), face(1, 'side')])])).toBe(false);
    expect(next([body('Body1', [face(0, 'top')])])).toBe(false);
    expect(next([body('Body1', [face(0, 'side'), face(1, 'top')])])).toBe(false);
    expect(next([])).toBe(false);
    expect(next([box(), body('Body2', [])])).toBe(false);
    expect(next([box()], [sketch(6)])).toBe(false);
    expect(next([box()], [])).toBe(false);
  });
});
