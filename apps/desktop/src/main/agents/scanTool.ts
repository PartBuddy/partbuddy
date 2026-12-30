import { z } from 'zod';

import { OPENINGS, POCKET_FITS, pocketClearance, type Opening, type PocketFit } from '../../shared/pocketFit';
import { CONTROL_LIMIT, scanAnswers, type ScanAnswer, type ScanAsk, type ScanEntry } from '../../shared/scan';
import type { ToolPrinter } from '../../shared/toolFit';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';

/**
 * `partbuddy_scan`: the assistant reads the project's 3D scans as measured faces, sections and sizes, never as a mesh, and
 * cuts a pocket for the scanned thing. The triangles live in the view's worker (scan.worker.ts), so the view is asked
 * (`ScanDesk`); the numbers come from its measuring, not from the model.
 */

export const SCAN_TOOL = 'partbuddy_scan';

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('faces'), scan: z.string().max(200).optional(), point: z.tuple([z.number(), z.number(), z.number()]).optional() }).strict(),
  z.object({ action: z.literal('section'), scan: z.string().max(200).optional(), axis: z.enum(['x', 'y', 'z']), at: z.number() }).strict(),
  z
    .object({
      action: z.literal('pocket'),
      scan: z.string().max(200).optional(),
      body: z.string().min(1).max(200),
      opening: z.enum(Object.keys(OPENINGS) as [Opening, ...Opening[]]),
      fit: z.enum(Object.keys(POCKET_FITS) as [PocketFit, ...PocketFit[]]).optional(),
      clearance: z.number().min(0.1).max(3).optional(),
    })
    .strict(),
]);

const scanTool: UpstreamTool = {
  name: SCAN_TOOL,
  description:
    'Read the 3D scans the user loaded into the project, and cut a pocket the scanned thing fits into. A scan is a template beside the design, not a body, and lies in the same coordinates (mm, Z up). ' +
    'action "list": every scan with its box, and whether its scale was checked. ' +
    '"faces": its largest planes, cylinders, balls and cones with sizes and how far the scan strays from them; with point only the face there. ' +
    '"section": the outlines where a plane across axis at `at` mm meets it, in the other two coordinates; open where the scan has a hole. ' +
    '"pocket": cuts the scanned thing plus clearance out of `body`, a solid you built round it, with undercuts filled so it goes in from `opening`, then measures the room it really has. ' +
    'Build the body so it encloses the scan where it should hold it and stays open towards `opening`; make it before the pocket, as the pocket makes many small faces.',
  inputSchema: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['list', 'faces', 'section', 'pocket'] },
      scan: { type: 'string', maxLength: 200, description: 'The scan by name or id; not needed when there is one.' },
      point: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'faces: a place on the scan.' },
      axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'section: the axis the plane stands across.' },
      at: { type: 'number', description: 'section: the place on that axis in mm.' },
      body: { type: 'string', maxLength: 200, description: 'pocket: the body to cut.' },
      opening: { type: 'string', enum: Object.keys(OPENINGS), description: 'pocket: the side the thing goes in from.' },
      fit: { type: 'string', enum: Object.keys(POCKET_FITS), description: "pocket: tight, fitting (default) or loose: the material's clamp, push or slide fit plus an extra for the scan." },
      clearance: { type: 'number', minimum: 0.1, maximum: 3, description: 'pocket: room per side in mm instead of a fit, when the user names one.' },
    },
    required: ['action'],
    additionalProperties: false,
  },
};

/** Whether a call of the tool changes the design. */
export const scanChanges = (args: Record<string, unknown>): boolean => args.action === 'pocket';

const WAIT_MS = 3 * 60 * 1000;

/** The questions to the view, which holds the scans' triangles, and its answers. */
export class ScanDesk {
  private readonly open = new Map<number, { ask: ScanAsk; done: (result: unknown) => void; fail: (error: Error) => void; timer: NodeJS.Timeout }>();
  private last = 0;

  constructor(private readonly send: (id: number, ask: ScanAsk) => void) {}

  ask<A extends ScanAsk>(ask: A): Promise<ScanAnswer<A['ask']>> {
    this.last += 1;
    const id = this.last;
    return new Promise((done, fail) => {
      const timer = setTimeout(() => {
        this.open.delete(id);
        fail(new Error('the view did not answer in time'));
      }, WAIT_MS);
      this.open.set(id, { ask, done: done as (result: unknown) => void, fail, timer });
      this.send(id, ask);
    });
  }

  answer(id: number, answer: { ok: true; result?: unknown } | { ok: false; message: string }): void {
    const waiting = this.open.get(id);
    if (!waiting) return;
    this.open.delete(id);
    clearTimeout(waiting.timer);
    if (!answer.ok) {
      waiting.fail(new Error(answer.message));
      return;
    }
    const parsed = scanAnswers[waiting.ask.ask].safeParse(answer.result);
    if (parsed.success) waiting.done(parsed.data);
    else waiting.fail(new Error('the view gave an answer PartBuddy cannot read'));
  }
}

export interface ScanToolOptions {
  scans: () => ScanEntry[];
  desk: Pick<ScanDesk, 'ask'>;
  printer: () => ToolPrinter;
  bodies: () => string[];
  cut: (body: string, stl: Uint8Array) => Promise<number | null>;
}

const mm = (value: number) => String(Math.round(value * 100) / 100);
const at = (point: readonly number[]) => `[${point.map(mm).join(', ')}]`;

function scaleOf({ control }: ScanEntry): string {
  if (control === undefined) return 'scale NOT checked against the real part';
  if (control === 'skipped') return 'scale not checked, the user went on without: say that fits may be off';
  if (control.scaled) return `scale brought to the ${mm(control.real)} mm the user measured`;
  return Math.abs(control.scan / control.real - 1) > CONTROL_LIMIT ? `scale off: ${mm(control.scan)} mm in the scan for ${mm(control.real)} mm on the part, left so by the user` : 'scale checked with a caliper';
}

type Face = ScanAnswer<'faces'>[number];
function faceLine({ surface, point, spread, round, hollow, area }: Face): string {
  const what =
    surface.kind === 'plane'
      ? `plane, normal ${at(surface.normal)}`
      : surface.kind === 'cylinder'
        ? `${hollow ? 'hole' : 'cylinder'} Ø ${mm(surface.radius * 2)} mm, axis ${at(surface.axis)} through ${at(surface.origin)}`
        : surface.kind === 'sphere'
          ? `${hollow ? 'hollow ball' : 'ball'} Ø ${mm(surface.radius * 2)} mm round ${at(surface.origin)}`
          : `${hollow ? 'inner cone' : 'cone'} of ${mm((surface.half * 360) / Math.PI)}°, tip ${at(surface.origin)}, axis ${at(surface.axis)}`;
  const part = surface.kind !== 'plane' && round < 120 ? `, only ${String(Math.round(round))}° of the way round scanned: size unsure` : '';
  return `- ${what}; at ${at(point)}, ${area === undefined ? '' : `${String(Math.round(area))} mm², `}spread ${mm(spread)} mm${part}`;
}

const NOTE = 'Sizes are measured on the scan. Holes, press fits and threads need the caliper or the standard size: ask the user.';

export function withScanTool(upstream: UpstreamTools, options: ScanToolOptions): UpstreamTools {
  const { scans, desk, printer, bodies, cut } = options;
  const find = (wanted: string | undefined): ScanEntry => {
    const all = scans();
    if (all.length === 0) throw new Error('The project has no 3D scan. The user loads one with "Load 3D scan" in the project menu.');
    const names = all.map((scan) => `"${scan.name}" (${scan.id})`).join(', ');
    if (wanted === undefined) {
      const [only, second] = all;
      if (only && !second) return only;
      throw new Error(`Say which scan: ${names}.`);
    }
    const found = all.filter((scan) => scan.id === wanted || scan.name === wanted);
    if (found.length !== 1 || !found[0]) throw new Error(`${found.length === 0 ? 'No such scan' : 'Several scans have that name; use the id'}: ${names}.`);
    return found[0];
  };

  const run = async (args: z.infer<typeof input>): Promise<string> => {
    if (args.action === 'list') {
      const all = scans();
      if (all.length === 0) return 'The project has no 3D scan.';
      const known = await desk.ask({ ask: 'sizes' });
      return all
        .map((scan) => {
          const size = known.find((entry) => entry.id === scan.id);
          return `- "${scan.name}" (${scan.id}): ${size ? `from ${at(size.min)} to ${at(size.max)} mm, ${String(size.triangles)} triangles` : 'still read, or not readable'}; ${scaleOf(scan)}`;
        })
        .join('\n');
    }
    const scan = find(args.scan);
    if (args.action === 'faces') {
      const faces = await desk.ask({ ask: 'faces', scan: scan.id, ...(args.point ? { point: args.point } : {}) });
      if (faces.length === 0) return args.point ? 'No plane, cylinder, ball or cone fits there.' : 'No plane, cylinder, ball or cone fits the scan: it is a free form.';
      return [`Faces of "${scan.name}", largest first; ${scaleOf(scan)}.`, ...faces.map(faceLine), NOTE].join('\n');
    }
    if (args.action === 'section') {
      const outlines = await desk.ask({ ask: 'section', scan: scan.id, axis: args.axis, at: args.at });
      if (outlines.length === 0) return `Nothing of "${scan.name}" lies at ${args.axis} ${mm(args.at)}.`;
      const plane = ['x', 'y', 'z'].filter((axis) => axis !== args.axis).join(', ');
      return [
        `"${scan.name}" at ${args.axis} ${mm(args.at)}, points as [${plane}] in mm, longest outline first; ${scaleOf(scan)}.`,
        ...outlines.map((outline) => `- ${outline.closed ? 'closed' : 'open'}, ${mm(outline.length)} mm long, points within ${mm(outline.stray)} mm: ${outline.points.map(at).join(' ')}`),
        NOTE,
      ].join('\n');
    }
    if (!bodies().includes(args.body)) throw new Error(`No such body: "${args.body}". Bodies of the design: ${bodies().join(', ') || 'none'}.`);
    if (scan.control === undefined)
      throw new Error(
        `The scale of "${scan.name}" was not checked, and no scan is sure of it. Ask the user to select the scan and compare one caliper size with "Measure a face", or to press "Go on without" there; then call again.`,
      );
    const clearance = args.clearance ?? pocketClearance(args.fit ?? 'fitting', printer());
    const hull = await desk.ask({ ask: 'hull', scan: scan.id, clearance, opening: [...OPENINGS[args.opening]] });
    const revision = await cut(args.body, hull.stl);
    if (revision === null)
      throw new Error('SolidCraft did not cut the pocket in time and was started again; the design is as before. Cut it out of a simpler body, or tell the user to trim the scan to what the holder touches.');
    const room = await desk.ask({ ask: 'room', scan: scan.id, body: args.body, clearance, revision });
    const lines = [`Cut a pocket for "${scan.name}" out of "${args.body}", open to the ${args.opening}, ${mm(clearance)} mm of room per side wanted.`];
    if (!room) lines.push('The body lies nowhere near the scan, so nothing holds it: take the pocket back and build the body round the scan (action "list" gives its box).');
    else if (room.least < 0) lines.push(`Measured: the scan runs up to ${mm(-room.least)} mm into the body, ${String(room.tight)} triangles of it have too little room. Take the pocket back and give more clearance or another opening.`);
    else lines.push(`Measured: at least ${mm(room.least)} mm of room, ${mm(room.low)} mm or more at 99 % of the places${room.tight > 0 ? `; ${String(room.tight)} triangles have less than half of what was wanted and may jam` : ''}.`);
    if (hull.step > clearance) lines.push(`The scan is large: the pocket is only good to ${mm(hull.step)} mm, coarser than its clearance.`);
    if (hull.filled > 0) lines.push(`${String(Math.round(hull.filled * 100))} % of the hull's surface follows no scan (holes closed, undercuts filled): tell the user that the fit there is a guess.`);
    lines.push(`${scaleOf(scan)}. To take the pocket back, call undo three times (insert, convert, cut).`);
    return lines.join('\n');
  };

  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), scanTool],
    callTool: async (name, args, callId): Promise<ToolResult> => {
      if (name !== SCAN_TOOL) return upstream.callTool(name, args, callId);
      const parsed = input.safeParse(args);
      if (!parsed.success) return { content: [{ type: 'text', text: `Invalid ${SCAN_TOOL} input: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ').slice(0, 500)}` }], isError: true };
      try {
        return { content: [{ type: 'text', text: await run(parsed.data) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: (error as Error).message.slice(0, 1000) }], isError: true };
      }
    },
  };
}

/** Added to the role prompt of every route. */
export const SCAN_GUIDANCE =
  `For a holder, a case or anything else that must fit a thing the user scanned, read the scan with ${SCAN_TOOL} instead of asking for its sizes, build the holder round it where it lies, ` +
  'and cut the place for it with action "pocket" at the end, before details that touch it; say the room it measured.';
