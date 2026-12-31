import { expect, it } from 'vitest';

import { scanInsertSteps, scanSketchSteps } from '../src/main/solidcraft/scanSketch';
import { scanInsertSchema, scanSketchSchema, type ScanInsertRequest, type ScanSketchRequest } from '../src/shared/scan';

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

const insert: ScanInsertRequest = { corner: [-20, -10], size: [40, 20], bottom: 1, height: 12, depth: 9, pockets: loops, grips: [], gripDepth: 6 };
it('builds an insert whose pocket ends at the tool’s underside, from sketches of its own', () => {
  const names = { block: 'Block', pocket: 'Outline', grip: 'Trough' };
  const made = (request: ScanInsertRequest) => scanInsertSteps(request, 'Insert', names).filter(({ command }) => command === 'solid.extrude' || command === 'sketch.create').map(({ params }) => params);
  const [block, body, outline, pocket, ...none] = made(insert);
  expect(none).toEqual([]);
  // The top is at 1 + 9, the underside 12 lower.
  expect(block).toMatchObject({ name: 'Block', plane: { origin: [0, 0, -2] } });
  expect(body).toMatchObject({ distance: 12, start_offset: 0, operation: 'new', body_name: 'Insert' });
  expect(outline).toMatchObject({ name: 'Outline', plane: { origin: [0, 0, 1] } });
  expect(pocket).toMatchObject({ distance: 9, operation: 'cut', targets: ['Insert'] });
  expect(made({ ...insert, grips: loops })[4]).toMatchObject({ name: 'Trough', plane: { origin: [0, 0, 4] } });
});

it('takes no insert without a floor', () => {
  expect(scanInsertSchema.safeParse(insert).success).toBe(true);
  expect(scanInsertSchema.safeParse({ ...insert, height: 9 }).success).toBe(false);
  expect(scanInsertSchema.safeParse({ ...insert, grips: loops, gripDepth: 12 }).success).toBe(false);
});
