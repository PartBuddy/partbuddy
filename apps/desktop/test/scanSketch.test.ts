import { expect, it } from 'vitest';

import { scanSketchSteps } from '../src/main/solidcraft/scanSketch';
import { scanSketchSchema, type ScanSketchRequest } from '../src/shared/scan';

const loops: ScanSketchRequest['loops'] = [
  [{ kind: 'line', from: [0, 0], to: [10, 0] }, { kind: 'arc', from: [10, 0], through: [5, 5], to: [0, 0] }],
  [{ kind: 'circle', centre: [5, 2], radius: 1 }],
];

it('draws a cut on its plane and closes the sketch', () => {
  const steps = scanSketchSteps({ axis: 'z', at: 4, loops, extrude: null }, 'Section Z 4', null);
  expect(steps.map((step) => step.command)).toEqual(['sketch.create', 'sketch.line', 'sketch.arc.three_point', 'sketch.circle.center', 'sketch.finish']);
  expect(steps[0]?.params).toMatchObject({ plane: { origin: [0, 0, 4], x_dir: [1, 0, 0], y_dir: [0, 1, 0] }, name: 'Section Z 4' });
});

it('extrudes from place to place on the axis, also where the plane faces against it', () => {
  const extrusion = (axis: 'x' | 'y' | 'z') => scanSketchSteps({ axis, at: 5, loops, extrude: { from: 0, to: 20 } }, 'S', 'Part').at(-1)?.params;
  expect(extrusion('x')).toMatchObject({ distance: 20, start_offset: -5, body_name: 'Part' });
  // The y plane looks to -y: from y 20 on, 20 mm towards y 0.
  expect(extrusion('y')).toMatchObject({ distance: 20, start_offset: -15 });
});

it('takes no body without a height', () => {
  expect(scanSketchSchema.safeParse({ axis: 'z', at: 5, loops, extrude: { from: 3, to: 3 } }).success).toBe(false);
});
