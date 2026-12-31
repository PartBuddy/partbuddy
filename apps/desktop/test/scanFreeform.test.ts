import { expect, it } from 'vitest';

import { scanFreeformSteps } from '../src/main/solidcraft/scanFreeform';
import { scanFreeformSchema, type ScanFreeformRequest } from '../src/shared/scan';

const ring = (z: number): ScanFreeformRequest['rings'][number] => ({ origin: [0, 0, z], x: [1, 0, 0], y: [0, 1, 0], points: Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]) });

it('draws each ring on its own plane, lofts them in order and keeps them in one folder', () => {
  const steps = scanFreeformSteps({ rings: [ring(0), ring(5), ring(9)] }, ['Form 1', 'Form 2', 'Form 3'], 'Form');
  expect(steps.map(({ command }) => command)).toEqual([...Array.from({ length: 3 }, () => ['sketch.create', 'sketch.spline.fit_point', 'sketch.finish']).flat(), 'solid.loft', 'browser.visibility', 'timeline.group']);
  expect(steps[3]?.params).toMatchObject({ plane: { origin: [0, 0, 5] }, name: 'Form 2' });
  expect(steps.at(-3)?.params).toMatchObject({ sections: [{ sketch: 'Form 1' }, { sketch: 'Form 2' }, { sketch: 'Form 3' }], body_name: 'Form' });
  expect(steps.at(-2)?.params).toEqual({ visible: false, items: ['Form 1', 'Form 2', 'Form 3'] });
  expect(steps.at(-1)?.params).toEqual({ name: 'Form', features: ['Form 1', 'Form 2', 'Form 3', 'Form'] });
});

it('takes no two rings for a form', () => {
  expect(scanFreeformSchema.safeParse({ rings: [ring(0), ring(5)] }).success).toBe(false);
});
