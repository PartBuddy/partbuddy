import type { ScanFreeformRequest } from '../../shared/scan';

type Step = { command: string; params: Record<string, unknown> };

/** The commands that loft a body through the rings of a free form, kept together in a folder of the history. */
export function scanFreeformSteps({ rings }: ScanFreeformRequest, sketches: string[], body: string): Step[] {
  return [
    ...rings.flatMap(({ origin, x, y, points }, i) => [
      { command: 'sketch.create', params: { plane: { origin, x_dir: x, y_dir: y }, project_edges: false, name: sketches[i] } },
      { command: 'sketch.spline.fit_point', params: { points, periodic: true } },
      { command: 'sketch.finish', params: {} },
    ]),
    { command: 'solid.loft', params: { sections: sketches.map((sketch) => ({ sketch })), operation: 'new', name: body, body_name: body } },
    { command: 'browser.visibility', params: { visible: false, items: sketches } },
    { command: 'timeline.group', params: { name: body, features: [...sketches, body] } },
  ];
}
