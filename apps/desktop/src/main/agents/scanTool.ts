import { z } from 'zod';

import { OPENINGS, POCKET_FITS, pocketClearance, type Opening, type PocketFit } from '../../shared/pocketFit';
import { CONTROL_LIMIT, SCAN_SIDES, scanAnswers, type ScanAnswer, type ScanAsk, type ScanEntry, type ScanFreeformRequest, type ScanSketchRequest } from '../../shared/scan';
import { arcCircle, DEVIATION_FAR } from '@partbuddy/geometry';
import type { ToolPrinter } from '../../shared/toolFit';
import type { Standing } from './standing';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';

/**
 * `partbuddy_scan`: the assistant reads the project's 3D scans as measured faces, sections and sizes, never as a mesh, and
 * cuts a pocket for the scanned thing. The triangles live in the view's worker (scan.worker.ts), so the view is asked
 * (`ScanDesk`); the numbers come from its measuring, not from the model.
 */

export const SCAN_TOOL = 'partbuddy_scan';

const way = z.tuple([z.number(), z.number(), z.number()]).refine((v) => Math.hypot(...v) > 0.01, 'no direction');

/** How a body that holds the thing is in use; a pocket names the way down too, since its body lies as the scan does. */
const stands = { stands: z.enum(['table', 'elsewhere']).optional(), with: z.array(z.string().min(1).max(200)).max(50).optional() };

const input = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('faces'), scan: z.string().max(200).optional(), point: z.tuple([z.number(), z.number(), z.number()]).optional() }).strict(),
  z.object({ action: z.literal('section'), scan: z.string().max(200).optional(), axis: z.enum(['x', 'y', 'z']), at: z.number() }).strict(),
  z.object({ action: z.literal('sketch'), scan: z.string().max(200).optional(), axis: z.enum(['x', 'y', 'z']), at: z.number(), outlines: z.array(z.number().int().positive()).min(1).max(50).optional() }).strict(),
  z.object({ action: z.literal('picture'), scan: z.string().max(200).optional(), side: z.enum(SCAN_SIDES).optional() }).strict(),
  z.object({ action: z.literal('restore'), scan: z.string().max(200).optional(), point: z.tuple([z.number(), z.number(), z.number()]) }).strict(),
  z.object({ action: z.literal('deviation'), scan: z.string().max(200).optional(), body: z.string().min(1).max(200) }).strict(),
  z.object({ action: z.literal('freeform'), scan: z.string().max(200).optional(), point: z.tuple([z.number(), z.number(), z.number()]), axis: z.enum(['x', 'y', 'z']).optional(), from: z.number().optional(), to: z.number().optional(), body: z.string().min(1).max(100).optional() }).strict(),
  z.object({ action: z.literal('seat'), scan: z.string().max(200).optional(), body: z.string().min(1).max(200).optional(), up: way.optional(), front: way.optional(), point: z.tuple([z.number(), z.number(), z.number()]).optional(), ...stands }).strict(),
  z
    .object({
      action: z.literal('pocket'),
      scan: z.string().max(200).optional(),
      body: z.string().min(1).max(200),
      opening: z.enum(Object.keys(OPENINGS) as [Opening, ...Opening[]]),
      fit: z.enum(Object.keys(POCKET_FITS) as [PocketFit, ...PocketFit[]]).optional(),
      clearance: z.number().min(0.1).max(3).optional(),
      down: way.optional(),
      ...stands,
    })
    .strict(),
]);

/** `pictures`: whether the route shows the model a picture from a tool's answer (loop.ts `PICTURE_TOOLS`). */
const scanTool = (pictures: boolean): UpstreamTool => ({
  name: SCAN_TOOL,
  description:
    'Read the 3D scans and downloaded models (STL, 3MF) the user loaded into the project as templates, and cut a pocket the scanned thing fits into. A scan is a template beside the design, not a body, and lies in the same coordinates (mm, Z up). ' +
    'action "list": every scan with its box, and whether its scale was checked. ' +
    (pictures ? '"picture": what it looks like: all six sides and two corners in one sheet, or one `side` large, with a grid in mm to read places from. Look at it once before you cut sections. ' : '') +
    '"faces": its largest planes, cylinders, balls and cones with sizes and how far the scan strays from them; with point only the face there. ' +
    '"section": where a plane across axis at `at` mm meets it, as closed outlines of lines, arcs and circles in the other two coordinates, with the gaps that were not scanned; GUESSED curves follow no scan. ' +
    '"sketch": keeps that section as a sketch of the design to extrude, for an outline too free to draw with nominal sizes; outlines picks some by number. ' +
    '"freeform": follows a grip, a knob or another curved form both ways from a point on its side, square to its own course or across `axis`, and says where and why it ends and how far the scan would lie off; `from` and `to` (mm along it) take a stretch. With `body` it lofts that as a new solid of this name, one step to undo. ' +
    '"deviation": how far the scan lies from the rebuilt `body`: what 95 % lie within, and the places that are off the most. ' +
    '"restore": ONLY when the user asked to have a missing or broken-off part put back: looks from a point on the break for its form in the rest of the part and shows the user up to three proposals; the user picks, you cannot. ' +
    '"pocket": cuts the scanned thing plus clearance out of `body`, a solid you built round it, with undercuts filled so it goes in from `opening`, then measures the room it really has. Say with `stands` and `down` how the holder is in use: PartBuddy stands it on the table itself when your turn ends. ' +
    '"seat": shows the scanned thing sitting in `body`, a stand or holder with or without a pocket: name roughly how it sits with up, front and point, and with `stands` how the body is in use, and it sinks to rest there by its own weight. It changes no body; without `body` the thing is taken out again and lies as before. ' +
    'Build the body so it encloses the scan where it should hold it and stays open towards `opening`; make it before the pocket, as the pocket makes many small faces.',
  inputSchema: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['list', ...(pictures ? ['picture'] : []), 'faces', 'section', 'sketch', 'freeform', 'deviation', 'restore', 'seat', 'pocket'] },
      scan: { type: 'string', maxLength: 200, description: 'The scan by name or id; not needed when there is one.' },
      point: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'faces: a place on the scan. freeform: a place on the side of the form, within 5 mm. restore: a place on the broken surface, within 2 mm. seat: about where the middle of the box of the thing is once it sits, within 1 cm.' },
      up: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'seat: the direction of the scan AS IT LIES NOW that points up once it sits, its lean included: [0, 1, 0.2] for what lies on its back with its top at +Y and leans back by 11°.' },
      front: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'seat: the direction of the scan as it lies now that looks to -Y, the front view, once it sits.' },
      ...(pictures ? { side: { type: 'string', enum: [...SCAN_SIDES], description: 'picture: only this side, larger.' } } : {}),
      axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'section, sketch: the axis the plane stands across. freeform: only where its own course does not work.' },
      from: { type: 'number', description: 'freeform: where the stretch begins, in mm along the form.' },
      to: { type: 'number', description: 'freeform: where it ends.' },
      at: { type: 'number', description: 'section, sketch: the place on that axis in mm.' },
      outlines: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 1, maxItems: 50, description: 'sketch: the outlines to take, by their number in the section; all without it.' },
      body: { type: 'string', maxLength: 200, description: 'pocket: the body to cut. deviation: the body rebuilt from the scan. freeform: the name of the new body; without it nothing is built. seat: the body it sits in.' },
      opening: { type: 'string', enum: Object.keys(OPENINGS), description: 'pocket: the side the thing goes in from.' },
      fit: { type: 'string', enum: Object.keys(POCKET_FITS), description: "pocket: tight, fitting (default) or loose: the material's clamp, push or slide fit plus an extra for the scan." },
      stands: { type: 'string', enum: ['table', 'elsewhere'], description: 'pocket and seat with a body, always needed: "table" when the finished holder stands on a table or floor in use, "elsewhere" when it hangs on a wall, is held in the hand, or you do not know.' },
      down: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'pocket with stands "table": the direction that points down in use, as the body lies NOW, square to the face it stands on: [0, -1, 0] when it stands on its side at -Y. In use, not in print: for printing set a print face.' },
      with: { type: 'array', maxItems: 50, items: { type: 'string', maxLength: 200 }, description: 'pocket and seat with stands "table": the other bodies that are part of the holder and stand up with it.' },
      clearance: { type: 'number', minimum: 0.1, maximum: 3, description: 'pocket: room per side in mm instead of a fit, when the user names one.' },
    },
    required: ['action'],
    additionalProperties: false,
  },
});

/** Whether a call of the tool changes the design. */
export const scanChanges = (args: Record<string, unknown>): boolean => args.action === 'pocket' || args.action === 'sketch' || (args.action === 'freeform' && args.body !== undefined);

const WAIT_MS = 3 * 60 * 1000;
const VIEW_GONE = "PartBuddy's view stopped unexpectedly and is loading again, so this was not worked out. The design is safe. Wait some seconds, then call again; if it stops once more at the same call, leave that call out and tell the user.";

/** The questions to the view, which holds the scans' triangles, and its answers. */
export class ScanDesk {
  private readonly open = new Map<number, { ask: ScanAsk; done: (result: unknown) => void; fail: (error: Error) => void; timer: NodeJS.Timeout }>();
  private last = 0;
  /** The view's process ended, and the new one does not listen yet. */
  private gone = false;

  constructor(private readonly send: (id: number, ask: ScanAsk) => void) {}

  ask<A extends ScanAsk>(ask: A): Promise<ScanAnswer<A['ask']>> {
    if (this.gone) return Promise.reject(new Error(VIEW_GONE));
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

  /** Nothing asked so far will be answered, and the next question would get lost. */
  viewGone(): void {
    this.gone = true;
    for (const { fail, timer } of this.open.values()) {
      clearTimeout(timer);
      fail(new Error(VIEW_GONE));
    }
    this.open.clear();
  }

  viewReady(): void {
    this.gone = false;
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
  sketch: (request: ScanSketchRequest) => Promise<{ sketch: string; profiles: number }>;
  /** Null when SolidCraft did not finish in time. */
  freeform: (request: ScanFreeformRequest, name: string) => Promise<{ body: string; revision: number } | null>;
  revision: () => Promise<number>;
  pictures: () => boolean;
  /** Stands the finished holder on the table once the turn is over (standing.ts). */
  standing: Pick<Standing, 'plan' | 'forget'>;
}

const mm = (value: number) => String(Math.round(value * 100) / 100);
const at = (point: readonly number[]) => `[${point.map(mm).join(', ')}]`;

function scaleOf({ control }: ScanEntry, designed = false): string {
  if (control === undefined && designed) return 'read in the unit its size makes likely, as the file names none';
  if (control === undefined) return 'scale NOT checked against the real part: say that fits may be off';
  if (control === 'skipped') return 'scale not checked, the user went on without: say that fits may be off';
  if (control === 'stated') return 'scale stated by the file (a 3MF names its unit)';
  const layer = control.layer === undefined ? '' : `surface moved by ${mm(-control.layer)} mm a side`;
  if (control.told) return `size put right by two sizes the user measured: ${layer || 'surface not moved'}, scale divided by ${String(Math.round((control.scale ?? 1) * 10_000) / 10_000)}`;
  if (layer) return `${layer} to meet the ${mm(control.real)} mm the user measured; that it is an even layer and not the scale is ASSUMED from this one size`;
  if (control.scaled) return `scale brought to the ${mm(control.real)} mm the user measured`;
  return Math.abs(control.scan / control.real - 1) > CONTROL_LIMIT ? `scale off: ${mm(control.scan)} mm in the scan for ${mm(control.real)} mm on the part, left so by the user` : 'scale checked with a caliper';
}

type Face = ScanAnswer<'faces'>['faces'][number];
const putBackShare = (share: number) => (share > 0.95 ? ', PUT BACK, not scanned' : share > 0.05 ? `, ${String(Math.round(share * 100))} % of it PUT BACK, not scanned` : '');
function faceLine({ surface, point, spread, round, hollow, area, putBack }: Face, designed: boolean): string {
  const what =
    surface.kind === 'plane'
      ? `plane, normal ${at(surface.normal)}`
      : surface.kind === 'cylinder'
        ? `${hollow ? 'hole' : 'cylinder'} Ø ${mm(surface.radius * 2)} mm, axis ${at(surface.axis)} through ${at(surface.origin)}`
        : surface.kind === 'sphere'
          ? `${hollow ? 'hollow ball' : 'ball'} Ø ${mm(surface.radius * 2)} mm round ${at(surface.origin)}`
          : `${hollow ? 'inner cone' : 'cone'} of ${mm((surface.half * 360) / Math.PI)}°, tip ${at(surface.origin)}, axis ${at(surface.axis)}`;
  // A little of a wide curve fits any radius: a number would be taken for a size.
  if ((surface.kind === 'cylinder' || surface.kind === 'cone') && round < 30) return `- slightly curved face at ${at(point)}, ${area === undefined ? '' : `${String(Math.round(area))} mm², `}radius unsure: only ${String(Math.round(round))}° of it; take a section there${putBackShare(putBack)}`;
  // The corners of a circle's flats lie on it and the fit runs between them: low by two thirds of a flat's height, of which the spread is 0.298.
  const flats = designed && surface.kind === 'cylinder' && round >= 150 && spread >= 0.001 && spread < surface.radius * 0.02 ? `, made of flats whose corners lie on about Ø ${mm(surface.radius * 2 + spread * 4.47)} mm` : '';
  const part = surface.kind !== 'plane' && round < 120 ? `, only ${String(Math.round(round))}° of the way round scanned: size unsure` : '';
  return `- ${what}; at ${at(point)}, ${area === undefined ? '' : `${String(Math.round(area))} mm², `}spread ${mm(spread)} mm${flats}${part}${putBackShare(putBack)}`;
}

/**
 * From so many degrees on the scan stands askew. A part built straight into such a scan is off by a millimetre at its ends,
 * which looks like many wrong sizes.
 */
const ASKEW = 1;

type Section = ScanAnswer<'section'>;
function curveText(curve: Section['loops'][number]['curves'][number]): string {
  if (curve.guess) return `GUESSED ${curveText({ ...curve, guess: undefined })}`;
  if (curve.kind === 'circle') return `circle Ø ${mm(curve.radius * 2)} round ${at(curve.centre)}`;
  if (curve.kind === 'line') return `line ${at(curve.from)} to ${at(curve.to)}`;
  const radius = arcCircle(curve)?.radius;
  return `arc ${at(curve.from)} over ${at(curve.through)} to ${at(curve.to)}${radius === undefined ? '' : `, R ${mm(radius)}`}`;
}
/** More curves than this are a free form: the answer would be long and no size in it a wanted one. */
const CURVES = 60;
function outlineLine({ curves, gaps }: Section['loops'][number], i: number): string {
  const guessed = gaps.length > 0 ? `, ${String(gaps.length)} gap(s) closed by guess: ${gaps.slice(0, 12).map((gap) => `${mm(gap.length)} mm from ${at(gap.from)} to ${at(gap.to)}`).join(', ')}` : '';
  const shown = curves.slice(0, CURVES).map(curveText).join('; ');
  return `- outline ${String(i + 1)}, ${String(curves.length)} curve(s)${guessed}: ${shown}${curves.length > CURVES ? `; and ${String(curves.length - CURVES)} more: a free form, which "freeform" builds` : ''}`;
}

const NOTE = 'Sizes are measured on the scan. Holes, press fits and threads need the caliper or the standard size: ask the user.';
const NOTE_DESIGNED = 'This is a designed model, not a scan: its flat faces are exact, and round ones are made of flats, so a circle reads a little small.';

const FREE_FORM =
  'A free form (a grip, a knob, a limb: few faces fit, or a section of very many curves) is built with "freeform": first without `body`, from a point on its side taken from a section or the picture, then with `body` for the stretch that fits. ' +
  'Build the straight core of a mixed part from sizes and each free form with "freeform" and join them with solid.combine before bores and fillets; a form stops short of what it meets, so first extrude its flat end some millimetres into the core. ' +
  'Where a form splits, build each branch as one of its own. Only where that gives nothing, say so and offer to print the mesh as it is (inserted as a part) or to use it with "pocket".';

/**
 * With the first sizes read, not in the role prompt: only a rebuild needs them. The question tool is named here (questions.ts
 * `ASK_TOOL`), since importing it would close a circle over workLog.ts.
 */
const REBUILD =
  'To rebuild the scanned part: take sizes only from these faces and from a "section" through each feature, never from a guess or a picture. ' +
  'Before you build, ask with partbuddy_ask only for the sizes a fit depends on: the caliper or standard size of threads, holes under 5 mm and press fits, as no scan is good enough for them, ' +
  'and the nominal size where the part meets another one (measured 7.94, so 8 mm?), one size to a question; ask what it meets if you cannot tell. Without such a size ask for none. ' +
  'Settle every other size yourself, the nominal one next to the scan, and never list them in a question: the plan names the main ones as assumptions the user can correct. ' +
  'Build where the scan lies, from sketches, extrusions and holes with the main sizes as parameters; say what was not scanned (gaps) instead of inventing it. ' +
  'After building, call "deviation", correct what is off by more than 0.25 mm unless a confirmed size explains it, measure again, and report the last numbers. ' +
  FREE_FORM;

/** The same for the mesh of a CAD program, mostly a download: nothing strays, so the sizes its designer typed can be read back. */
const REBUILD_DESIGNED =
  'To rebuild this model as a part that can be edited: it was designed, not scanned, and there may be no real part, so ask for no caliper size and no scale check. ' +
  'Take sizes only from these faces and from a "section" through each feature, never from a guess or a picture. ' +
  'Build with the number the designer most likely typed, not with the one read: 12 for 11.97, so a whole or half millimetre or a usual clearance hole, nut or bearing size within 0.05 mm of what was read, else a tenth within 0.02 mm (for a circle go by the size at the corners of its flats). Keep any other size as read; one like 3.18, 6.35 or 12.7 was typed in inches and stays. ' +
  'If the rounded sizes of a chain do not add up to its whole, keep the outer size and the places of holes. ' +
  'Ask with partbuddy_ask only when the user wants something changed and its size is not clear; the plan names the main sizes as assumptions the user can correct. ' +
  'Build where the model lies, from sketches, extrusions and holes with the main sizes as parameters, fillets and chamfers last. ' +
  'After building, call "deviation" and correct every place that is off by more than 0.1 mm, unless you rounded that size or the user changed it; measure again, and tell the user the last numbers and which sizes you rounded, and once that a rebuild of someone else\'s model stays under the licence of the original. ' +
  FREE_FORM;

type Box = { min: readonly number[]; max: readonly number[] };
/** More boxes than breaks anyone mends: the rest are the largest one's splinters. */
const boxes = (list: Box[]) => list.slice(0, 6).map(({ min, max }) => `${at(min)} to ${at(max)}`).join('; ') + (list.length > 6 ? `; and ${String(list.length - 6)} smaller places` : '');
const inBox = (point: readonly number[], { min, max }: Box) => point.every((value, axis) => value >= (min[axis] ?? 0) - 0.3 && value <= (max[axis] ?? 0) + 0.3);

type Form = NonNullable<ScanAnswer<'freeform'>>;
const FORM_ENDS: Record<Form['ends'][number], string> = {
  ends: 'the form ends there',
  parts: 'it splits there or runs into something wider',
  step: 'its section jumps there: what follows is a body of its own',
  hole: 'the scan is open there: the user can close it with "Fill holes"',
  ring: 'it runs in a circle and is cut open there',
  cut: 'cut there as asked',
};
/** One end of the form: its place, size and way, for what is joined to it. */
function formEnd(form: Form, last: boolean): string {
  const ring = form.rings.at(last ? -1 : 0);
  if (!ring) return '';
  const { origin, x, y, points } = ring;
  const wide = (k: 0 | 1) => mm(Math.max(...points.map((point) => point[k])) - Math.min(...points.map((point) => point[k])));
  const out = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]].map((value) => (last ? value : -value));
  return `- at ${mm(last ? form.to : form.from)} mm: round ${at(origin)}, facing ${at(out)}, ${wide(0)} by ${wide(1)} mm; ${FORM_ENDS[form.ends[last ? 1 : 0]]}`;
}

type Proposal = ScanAnswer<'restore'>[number];
function sourceText({ source }: Proposal): string {
  if (source.kind === 'mirror') return 'mirrored from the other side of the part';
  return source.count === null ? 'taken from all round the part' : source.count === 1 ? 'turned from another place of the part' : `taken from the ${String(source.count)} repeats round the part`;
}
const NO_EVIDENCE =
  'Nothing in the rest of the part shows what was here (or the point is not on the break), so its form is not known. Do not make one up: ask the user with partbuddy_ask for the sizes of the missing part, ' +
  'then run the section close to the break on to them. Only if the user cannot give sizes and wants your proposal, draw one from its purpose, a photo or the part it fits, and call it a guess in its name and in your answer.';

export function withScanTool(upstream: UpstreamTools, options: ScanToolOptions): UpstreamTools {
  const { scans, desk, printer, bodies, cut, sketch, freeform, revision: revisionNow, pictures, standing } = options;
  const find = (wanted: string | undefined): ScanEntry => {
    const all = scans();
    if (all.length === 0) throw new Error('The project has no 3D scan. The user loads a scan or a downloaded model (PLY, STL, OBJ, 3MF) with "Load scan or model as template" in the project menu.');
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

  /** Asked before anything is built: how the body stands at the end is known or the call is refused, never forgotten. */
  const standOf = async (body: string, { stands: use, with: others }: { stands?: 'table' | 'elsewhere' | undefined; with?: string[] | undefined }, down: [number, number, number] | undefined) => {
    if (!use) throw new Error('Say with `stands` whether the finished holder stands on a "table" in use or is used "elsewhere" (on a wall, in the hand, or you do not know).');
    if (use === 'elsewhere') return null;
    if (!down) throw new Error('Say with `down` which direction points down in use, as the body lies now, square to the face it stands on.');
    return standing.plan(body, down, others);
  };
  const kept = (body: string, stand: Awaited<ReturnType<typeof standOf>>): string[] => {
    if (stand) stand.keep();
    else standing.forget(body);
    return stand ? [stand.said] : [];
  };

  /** Said with every reading, so nothing put back passes for scanned. */
  const putBackOf = async (scan: ScanEntry) => (await desk.ask({ ask: 'sizes' })).find((entry) => entry.id === scan.id)?.putBack ?? [];
  const putBackLine = (list: Box[]) => (list.length > 0 ? [`PUT BACK, not scanned: the scan within ${boxes(list)} was completed from the rest of the part, or filled over a hole. Never call a size from there scanned or measured.`] : []);

  const picture = async ({ scan: wanted, side }: Extract<z.infer<typeof input>, { action: 'picture' }>): Promise<ToolResult['content']> => {
    if (!pictures()) throw new Error('This route shows no pictures; read the scan with "faces" and "section".');
    const scan = find(wanted);
    const image = await desk.ask({ ask: 'picture', scan: scan.id, ...(side ? { side } : {}) });
    const text = [
      `"${scan.name}" ${side ? `from the ${side}` : 'from all sides and two corners'}; the grid is in mm, X, Y and Z as in the design. Dark orange: the inside of the scan, seen through a hole or a side that was not scanned.`,
      'It shows where features are; take sizes from "faces" and "section", not from the picture.',
      ...putBackLine(await putBackOf(scan)),
    ].join('\n');
    return [{ type: 'text', text }, { type: 'image', data: Buffer.from(image).toString('base64'), mimeType: 'image/jpeg' }];
  };

  const run = async (args: Exclude<z.infer<typeof input>, { action: 'picture' }>): Promise<string> => {
    if (args.action === 'list') {
      const all = scans();
      if (all.length === 0) return 'The project has no 3D scan.';
      const known = await desk.ask({ ask: 'sizes' });
      return all
        .map((scan) => {
          const size = known.find((entry) => entry.id === scan.id);
          return `- "${scan.name}" (${scan.id}): ${size ? `from ${at(size.min)} to ${at(size.max)} mm, ${String(size.triangles)} triangles` : 'still read, or not readable'}; ${scaleOf(scan)}${size?.seated === undefined ? '' : `; shown sitting in "${size.seated}", not as it was scanned`}${size?.lost ? '; LOST: the body fitted to it changed so much that it no longer tells where the scan belongs, so it may lie across it in the view. If it belongs in a body, call "seat" with it, and tell the user' : ''}${size && size.putBack.length > 0 ? `; PUT BACK, not scanned: within ${boxes(size.putBack)}` : ''}`;
        })
        .join('\n');
    }
    const scan = find(args.scan);
    if (args.action === 'restore') {
      const found = await desk.ask({ ask: 'restore', scan: scan.id, at: args.point });
      if (found.length === 0) return NO_EVIDENCE;
      return [
        `The view shows the user ${String(found.length)} proposal(s) for the missing part at ${at(args.point)} of "${scan.name}"; nothing is put back yet:`,
        ...found.map((proposal, i) => `- ${String(i + 1)}: ${sourceText(proposal)}, ${boxes([proposal])}, ${String(Math.round(proposal.share * 100))} % of the scan round the break fits it`),
        'Tell the user what each rests on and that it was not scanned, and have them pick one there: "Piece to glue on" makes it a body, "Rebuild the whole part" completes the scan. End your turn; go on when they have.',
      ].join('\n');
    }
    if (args.action === 'faces') {
      const { faces, open, designed, lean = 0 } = await desk.ask({ ask: 'faces', scan: scan.id, ...(args.point ? { point: args.point } : {}) });
      if (faces.length === 0) return args.point ? 'No plane, cylinder, ball or cone fits there.' : 'No plane, cylinder, ball or cone fits the scan. ' + FREE_FORM;
      return [`Faces of "${scan.name}", largest first; ${scaleOf(scan, designed)}.`, ...faces.map((face) => faceLine(face, designed)), ...putBackLine(await putBackOf(scan)), ...(open ? [`NOT SCANNED: about ${String(Math.round(open.area))} mm² of the part facing ${at(open.facing)}. How far it reaches there is not known from this scan, whatever a section closes with: ask the user for that size.`] : []), ...(lean < ASKEW ? [] : [`The scan stands askew by about ${String(Math.round(lean * 10) / 10)}° as a whole, which is not one part of it leaning against another: ask the user to press "Straight, on its own" on the selected scan (German: "Von selbst gerade") and read the faces again, or, when it is to stay as it lies, build the part upright and lean the finished body by that much.`]), designed ? NOTE_DESIGNED : NOTE, ...(args.point ? [] : [designed ? REBUILD_DESIGNED : REBUILD])].join('\n');
    }
    if (args.action === 'freeform') {
      const { point, axis, from, to, body } = args;
      const form = { point, ...(axis ? { axis } : {}), ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) };
      const found = await desk.ask({ ask: 'freeform', scan: scan.id, form });
      if (!found) return 'No closed outline runs round the form there, or the stretch is too short: take a point on its side nearer the middle, name an `axis` across which it is closed, or a longer stretch. A hole in the scan has to be filled first ("Fill holes" in the scan\'s panel).';
      const lines = [
        `Free form of "${scan.name}", ${mm(found.length)} mm long; the stretch from ${mm(found.from)} to ${mm(found.to)} mm:`,
        formEnd(found, false),
        formEnd(found, true),
        ...(found.bridged.length > 0 ? [`A bore or slot runs through it at ${found.bridged.map((gap) => `${mm(gap.from)} to ${mm(gap.to)} mm`).join(', ')}: the body is closed there, cut it afterwards.`] : []),
      ];
      if (body === undefined) return [...lines, `Nothing is built yet. Expected: 95 % of the scan within ${mm(found.usual)} mm of the body${found.worst ? `, the worst place ${mm(found.worst.off)} mm at ${at(found.worst.at)}` : ''}; ${scaleOf(scan, found.designed)}. Where it is much off near an end, shorten the stretch there; then call again with \`body\`.`, ...putBackLine(await putBackOf(scan))].join('\n');
      let measured: typeof form & { calm?: true } = form;
      const loft = async () => {
        try {
          return await freeform({ rings: found.rings }, body);
        } catch (error) {
          const calm = await desk.ask({ ask: 'freeform', scan: scan.id, form: { ...form, calm: true } });
          if (!calm) throw error;
          measured = { ...form, calm: true };
          return freeform({ rings: calm.rings }, body);
        }
      };
      const built = await loft().catch((error: unknown) => {
        throw new Error(`SolidCraft refused the loft and the design is as before; shorten the stretch where the form changes most, or take another point or axis: ${(error as Error).message}`);
      });
      if (!built) throw new Error('SolidCraft did not finish the loft in time and was started again; the design is as before. Take a shorter stretch.');
      const off = await desk.ask({ ask: 'deviation', scan: scan.id, body: built.body, revision: built.revision, form: measured }).catch((error: unknown) => {
        throw new Error(`"${built.body}" is built, do not build it again; only its distance from the scan is not measured: ${(error as Error).message}`);
      });
      return [
        `Lofted "${built.body}"; one undo takes it back. Its ends are flat and square to its course: where the part ends slanted or rounded, extrude that end a little and cut or fillet it.`,
        ...lines,
        off ? `Measured: 95 % of this part of the scan within ${mm(off.usual)} mm of the body${off.worst[0] ? `, the worst place ${mm(off.worst[0].off)} mm at ${at(off.worst[0].at)}` : ''}; ${scaleOf(scan, found.designed)}.` : 'The body lies nowhere near the scan: take it back.',
        ...putBackLine(await putBackOf(scan)),
      ].join('\n');
    }
    if (args.action === 'section' || args.action === 'sketch') {
      const { loops, stray, usual, putBack, designed } = await desk.ask({ ask: 'section', scan: scan.id, axis: args.axis, at: args.at });
      if (loops.length === 0) return `No closed outline of "${scan.name}" lies at ${args.axis} ${mm(args.at)}.`;
      if (args.action === 'sketch') {
        const wrong = args.outlines?.find((n) => n > loops.length);
        if (wrong !== undefined) throw new Error(`No outline ${String(wrong)} there: the section has ${String(loops.length)}.`);
        const taken = loops.filter((_, i) => args.outlines?.includes(i + 1) ?? true);
        const kept = await sketch({ axis: args.axis, at: args.at, loops: taken.map((loop) => loop.curves), extrude: null });
        return `Kept as the sketch "${kept.sketch}", ${String(kept.profiles)} closed profile(s) to extrude${kept.profiles === 0 ? ': the outlines do not close; take another place or fewer outlines' : ''}. Its sizes are as ${designed ? 'read from the mesh' : 'scanned'}, not nominal; ${scaleOf(scan, designed)}.${putBack.length > 0 ? ' Part of it was put back, not scanned.' : ''}`;
      }
      const plane = ['x', 'y', 'z'].filter((axis) => axis !== args.axis).join(', ');
      return [
        `"${scan.name}" at ${args.axis} ${mm(args.at)}, places as [${plane}] in mm, largest outline first; 95 % of the scan within ${mm(usual)} mm of it, at most ${mm(stray)} mm off; ${scaleOf(scan, designed)}.`,
        ...(usual > 0.25 ? ['Too little was scanned here for a sure outline, or it is a free form: take no sizes from it, cut elsewhere or use "freeform".'] : []),
        ...(putBack.length > 0 ? [`PUT BACK, not scanned: the curves within ${boxes(putBack)}. Never call a size from there scanned or measured.`] : []),
        ...loops.map(outlineLine),
        designed ? NOTE_DESIGNED : NOTE,
      ].join('\n');
    }
    if (args.action === 'seat' && args.body === undefined) {
      const back = await desk.ask({ ask: 'seat', scan: scan.id, into: null });
      return `"${scan.name}" is not shown sitting in a body any more and lies as before${back ? `, from ${at(back.min)} to ${at(back.max)} mm` : ''}.`;
    }
    if (args.body === undefined || !bodies().includes(args.body)) throw new Error(`No such body: "${args.body ?? ''}". Bodies of the design: ${bodies().join(', ') || 'none'}.`);
    if (args.action === 'seat') {
      const { body, up, front, point } = args;
      if (!up || !front || !point) throw new Error('Say with `up`, `front` and `point` roughly how it sits.');
      // The thing sinks along -Z, so the body lies as in use already; it may still float or stand under the table.
      const stand = await standOf(body, args, [0, 0, -1]);
      const seat = await desk.ask({ ask: 'seat', scan: scan.id, into: { body, revision: await revisionNow(), up, front, point } });
      if (!seat) return `"${scan.name}" does not come to rest in "${body}" within about 1 to 2 cm and 20° of that, and lies as before. Check \`up\` and \`front\` (directions of the scan as it lies now), its lean and \`point\`. If they are right, the body does not hold it: tell the user, or change the body.`;
      return [
        `"${scan.name}" now sits in "${body}" in the view: from ${at(seat.min)} to ${at(seat.max)} mm, ${mm(seat.moved)} mm and ${String(Math.round(seat.turned))}° from what you named. It rests there by its weight alone, without friction; it is not fixed.`,
        ...kept(body, stand),
        ...(seat.turned > 10 ? ['That is well off: look at the view, and if it sits the wrong way, call again with a better `up`, `front` and `point`.'] : []),
        `When "${body}" is turned or moved it goes along; after a change of its shape call "seat" again, with directions of the scan as it then lies. Places and directions of the scan you read before no longer hold.`,
      ].join('\n');
    }
    if (args.action === 'deviation') {
      const found = await desk.ask({ ask: 'deviation', scan: scan.id, body: args.body, revision: await revisionNow() });
      if (!found) return `"${args.body}" lies nowhere near "${scan.name}": build it where the scan lies.`;
      const { usual, middle, within, apart, worst } = found;
      const putBack = await putBackOf(scan);
      const percent = (share: number) => `${String(Math.round(share * 100))} %`;
      return [
        `"${scan.name}" against "${args.body}": 95 % within ${mm(usual)} mm, ${percent(within.tenth)} within 0.1 mm, ${percent(within.quarter)} within 0.25 mm, middle ${mm(middle)} mm; ${scaleOf(scan)}.`,
        ...(apart > 0.005 ? [`${percent(apart)} of the scan lies more than ${String(DEVIATION_FAR)} mm away and is not counted: something not rebuilt, or not of the part.`] : []),
        ...(worst.length > 0 ? ['Off the most (+ the scan stands out: material is missing there; - the body is too large there):', ...worst.map((place) => `- ${place.off > 0 ? '+' : ''}${mm(place.off)} mm at ${at(place.at)}, ${place.area < 1 ? 'a spot' : `over ${String(Math.round(place.area))} mm²`} facing ${at(place.facing)}${putBack.some((box) => inBox(place.at, box)) ? ', PUT BACK' : ''}`)] : ['No place is off by 0.1 mm or more.']),
        ...putBackLine(putBack),
      ].join('\n');
    }
    const stand = await standOf(args.body, args, args.down);
    const clearance = args.clearance ?? pocketClearance(args.fit ?? 'fitting', printer());
    const hull = await desk.ask({ ask: 'hull', scan: scan.id, clearance, opening: [...OPENINGS[args.opening]] });
    const revision = await cut(args.body, hull.stl);
    if (revision === null)
      throw new Error('SolidCraft did not cut the pocket in time and was started again; the design is as before. Cut it out of a simpler body, or tell the user to trim the scan to what the holder touches.');
    const room = await desk.ask({ ask: 'room', scan: scan.id, body: args.body, clearance, revision }).catch((error: unknown) => {
      throw new Error(`The pocket is cut, do not cut it again; only its room is not measured: ${(error as Error).message}`);
    });
    const lines = [`Cut a pocket for "${scan.name}" out of "${args.body}", open to the ${args.opening}, ${mm(clearance)} mm of room per side wanted.`];
    if (!room) lines.push('The body lies nowhere near the scan, so nothing holds it: take the pocket back and build the body round the scan (action "list" gives its box).');
    else if (room.least < 0) lines.push(`Measured: the scan runs up to ${mm(-room.least)} mm into the body, ${String(room.tight)} triangles of it have too little room. Take the pocket back and give more clearance or another opening.`);
    else lines.push(`Measured: at least ${mm(room.least)} mm of room, ${mm(room.low)} mm or more at 99 % of the places${room.tight > 0 ? `; ${String(room.tight)} triangles have less than half of what was wanted and may jam` : ''}.`);
    if (hull.step > clearance) lines.push(`The scan is large: the pocket is only good to ${mm(hull.step)} mm, coarser than its clearance.`);
    if (hull.filled > 0) lines.push(`${String(Math.round(hull.filled * 100))} % of the hull's surface follows no scan (holes closed, undercuts filled): tell the user that the fit there is a guess.`);
    lines.push(...kept(args.body, stand));
    lines.push(...putBackLine(await putBackOf(scan)));
    lines.push(`${scaleOf(scan)}. To take the pocket back, call undo three times (insert, convert, cut). When "${args.body}" is turned or moved from now on, the scan goes along, and undoing that step takes both back.`);
    return lines.join('\n');
  };

  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), scanTool(pictures())],
    callTool: async (name, args, callId): Promise<ToolResult> => {
      if (name !== SCAN_TOOL) return upstream.callTool(name, args, callId);
      const parsed = input.safeParse(args);
      if (!parsed.success) return { content: [{ type: 'text', text: `Invalid ${SCAN_TOOL} input: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ').slice(0, 500)}` }], isError: true };
      try {
        // Moved a moment ago, a body takes its scan along once the view shows it.
        if (scans().some(({ follows }) => follows)) await desk.ask({ ask: 'settled', revision: await revisionNow() });
        return { content: parsed.data.action === 'picture' ? await picture(parsed.data) : [{ type: 'text', text: await run(parsed.data) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: (error as Error).message.slice(0, 1000) }], isError: true };
      }
    },
  };
}

/** Added to the role prompt of every route. */
export const SCAN_GUIDANCE =
  `For a holder, a case or anything else that must fit a thing the user scanned, read the scan with ${SCAN_TOOL} instead of asking for its sizes, build the holder round it where it lies, ` +
  'and cut the place for it with action "pocket" at the end, before details that touch it; say the room it measured. ' +
  'A stand, hook or tray that only bears the thing gets no pocket: once it is built, call action "seat", so the user sees the thing sitting in it; again after you changed the shape of the body. ' +
  'You can move the scan: when it lies beside or askew in a finished holder, one with a pocket too, or the user asks to see the thing in it, call "seat" with that body. Never build a body that stands in for the scanned thing to show it. ' +
  'Never turn the body before the pocket. Say in the call how the holder is in use (`stands`, `down`): PartBuddy stands it on the table itself at the end of your turn, with the thing in it. ' +
  `To rebuild a scanned part or a downloaded model loaded as a template, begin with "faces": its answer holds the rules for it. ` +
  'Three things are buttons in the panel of the selected scan, which you cannot press: name them to the user instead of rebuilding them. ' +
  '"Drawer insert" (German: "Schubladeneinlage") makes a drawer or toolbox insert from the outline from above, with room per side, a finger trough and several scans in one. ' +
  'The body it builds ("Insert", "Einlage") stands on three sketches, block, outline and finger trough, which you may change like any other. ' +
  '"Wall thickness" ("Wandstärke") makes a thin part scanned from one side only a closed mesh to save and print, not a body of the design; the side it adds is PUT BACK, not scanned. ' +
  '"Smooth" ("Glätten") takes off burrs and the bumps of markers. Smoothed places are NOT marked in your answers, so read the sizes of small edges and holes before the user smooths there, and say so when you suggest it.';
