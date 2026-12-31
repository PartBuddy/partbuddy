import type { ScanInsertRequest, ScanSketchRequest } from '../../shared/scan';

type Step = { command: string; params: Record<string, unknown> };

/** The other two coordinates of each axis, and whether the sketch plane they span faces along the axis or against it. */
const PLANES = {
  x: { origin: (at: number) => [at, 0, 0], x_dir: [0, 1, 0], y_dir: [0, 0, 1], along: 1 },
  y: { origin: (at: number) => [0, at, 0], x_dir: [1, 0, 0], y_dir: [0, 0, 1], along: -1 },
  z: { origin: (at: number) => [0, 0, at], x_dir: [1, 0, 0], y_dir: [0, 1, 0], along: 1 },
} as const;

/** What a cut is called in the design. */
export const sectionName = ({ axis, at }: Pick<ScanSketchRequest, 'axis' | 'at'>, german: boolean) => `${german ? 'Schnitt' : 'Section'} ${axis.toUpperCase()} ${(Math.round(at * 100) / 100).toLocaleString(german ? 'de' : 'en', { useGrouping: false })}`;

/** The commands that draw a cut through a scan; SolidCraft joins curves that end where the last one did. */
export function scanSketchSteps({ axis, at, loops, extrude }: ScanSketchRequest, sketch: string, body: string | null): Step[] {
  const { origin, x_dir, y_dir, along } = PLANES[axis];
  const steps: Step[] = [{ command: 'sketch.create', params: { plane: { origin: origin(at), x_dir, y_dir }, project_edges: false, name: sketch } }];
  for (const curve of loops.flat())
    steps.push(
      curve.kind === 'line'
        ? { command: 'sketch.line', params: { points: [curve.from, curve.to] } }
        : curve.kind === 'arc'
          ? { command: 'sketch.arc.three_point', params: { start: curve.from, through: curve.through, end: curve.to } }
          : { command: 'sketch.circle.center', params: { center: curve.centre, radius: curve.radius } },
    );
  steps.push({ command: 'sketch.finish', params: {} });
  if (extrude && body !== null) steps.push({ command: 'solid.extrude', params: { sketch, distance: extrude.to - extrude.from, start_offset: along > 0 ? extrude.from - at : at - extrude.to, operation: 'new', body_name: body } });
  return steps;
}

/** The commands of a drawer insert: a block, the tools' outlines and the finger troughs cut into it from above, each from a sketch of its own. */
export function scanInsertSteps({ corner: [x, y], size: [w, l], bottom, height, depth, pockets, grips, gripDepth }: ScanInsertRequest, body: string, names: { block: string; pocket: string; grip: string }): Step[] {
  const top = bottom + depth;
  const rim = [[x, y], [x + w, y], [x + w, y + l], [x, y + l]] as [number, number][];
  const block = rim.map((from, i) => ({ kind: 'line' as const, from, to: rim[(i + 1) % 4] ?? from }));
  const cut = (loops: ScanInsertRequest['pockets'], deep: number, sketch: string): Step[] =>
    loops.length === 0 ? [] : [...scanSketchSteps({ axis: 'z', at: top - deep, loops, extrude: null }, sketch, null), { command: 'solid.extrude', params: { sketch, distance: deep, operation: 'cut', targets: [body] } }];
  return [...scanSketchSteps({ axis: 'z', at: top - height, loops: [block], extrude: { from: top - height, to: top } }, names.block, body), ...cut(pockets, depth, names.pocket), ...cut(grips, gripDepth, names.grip)];
}
