import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { worldPlaneOf } from '@partbuddy/geometry';

import { rootOutcome, rootSteps, cutsThrough, roundLogo, roundText, splitPieceSteps, stepsOf, throughReach, throughTrial, throughWall, type FeatureBlock } from '../../shared/blocks';
import { NO_EVEN_RIM, type ClearanceResult, type DesignAction, type JointSweep, type JointSweepResult, type MeasureItem, type MeasureResult, type VideoSave, type WallResult } from '../../shared/contract';

/** A motion study for a GIF, as the joint panel builds it (jointPose.ts gifStudy). */
export type GifStudy = NonNullable<VideoSave['gif']>;
import { inPlane, type SketchPlane } from '../../shared/drawingPlacement';
import { EXPORT_QUALITY } from '../../shared/exportQuality';
import type { restMoves } from '../../shared/printPose';
import type { ToolPrinter } from '../../shared/toolFit';
import { LIP, snapHold } from '../../shared/mechanisms';
import { fieldPoints } from './evenRim';
import type { ControlRequester } from './mirror';

/**
 * Actions at the selection (M1b-2, decided 2026-11-04): one click and a number instead of a
 * sentence to the assistant. Each maps to one SolidCraft command that takes points on the picked
 * edges or faces, so no index has to match between PartBuddy's mesh and SolidCraft's B-rep.
 * Previews run like the dimension field's tries (ADR 0017): the command, an export, and a failing
 * read that makes SolidCraft undo the batch.
 */

type Step = { command: string; params: Record<string, unknown> };

/** How far the opposite-hand copy stands beside its body, in mm: apart on the bed, so the print check sees two parts. */
export const MIRROR_GAP = 5;
const UNDO_ALL: Step = { command: 'sketch.inspect', params: { sketch: 2147483647 } };
const mm = (value: number) => `${Number(value.toFixed(6))} mm`;

/**
 * The SolidCraft command of an action (checked with SolidCraft 0.30.1 on 2026-11-04), on the picked body alone (audit G6).
 * Measured with SolidCraft 0.40.1 on 2026-11-13, two boxes of 20 mm side by side: on the edge they share, `solid.fillet`
 * and `solid.chamfer` are refused without `body` and round the named one with it; `solid.shell` hollows the first body
 * at a shared face unless `body` names one; `solid.hole` drills the one `targets` names; `solid.press_pull` takes no
 * body and cut 25 mm deep through the first box into the second, so an extrusion is `solid.extrude` from the face of the
 * body (`face_body`) into it alone (`targets`), which on a free face takes and adds what press-pull did (7200 / 8800 mm³).
 */
const COMBINE = { combineJoin: 'join', combineCut: 'cut', combineIntersect: 'intersect' } as const;
export function commandOf(action: DesignAction): Step {
  const body = action.body;
  switch (action.action) {
    case 'fillet':
      return { command: 'solid.fillet', params: { edges: action.points, radius: mm(action.size), body } };
    case 'chamfer':
      return { command: 'solid.chamfer', params: { edges: action.points, distance: mm(action.size), body } };
    case 'extrude':
      // Positive adds material, negative cuts.
      return {
        command: 'solid.extrude',
        params: { face: action.points[0], face_body: body, distance: mm(action.size), operation: action.size > 0 ? 'join' : 'cut', targets: [body] },
      };
    case 'hole':
      return {
        command: 'solid.hole',
        params: { position: action.points[0], diameter: mm(action.size), ...(action.depth ? { depth: mm(action.depth) } : {}), targets: [body] },
      };
    case 'shell':
      return { command: 'solid.shell', params: { faces: action.points, thickness: mm(action.size), body } };
    case 'mirror':
      // The plane by the face's point alone: with `body` SolidCraft 0.54.1 also wants the face's index, and the plane is the same.
      return { command: 'solid.mirror', params: { bodies: [body], plane: { face: action.points[0] }, combine: true } };
    case 'mirrorCopy': {
      // The plane half the gap out of the face, so the copy stands MIRROR_GAP beside it as a body of its own (0.62.0: "<body> (2)").
      const length = Math.hypot(...action.direction) || 1;
      const normal = action.direction.map((value) => value / length) as [number, number, number];
      const [x, y, z] = action.points[0] ?? [0, 0, 0];
      return { command: 'solid.mirror', params: { bodies: [body], plane: { origin: [x + (normal[0] * MIRROR_GAP) / 2, y + (normal[1] * MIRROR_GAP) / 2, z + (normal[2] * MIRROR_GAP) / 2], normal } } };
    }
    // Copies that touch or overlap the body are joined to it; the others stay bodies of their own (SolidCraft's `join`).
    case 'patternLinear':
      return { command: 'solid.pattern.rectangular', params: { bodies: [body], dir1: action.direction, count1: action.count, spacing1: mm(action.size), join: true } };
    case 'repeat': {
      // One face is enough: SolidCraft 0.70 and newer adds the others that close the pocket, hole or boss (0.77.0, 2026-12-30).
      const { place, direction, count, points } = action;
      return 'spacing' in place
        ? { command: 'solid.pattern.rectangular', params: { faces: points, body, dir1: direction, count1: count, spacing1: mm(place.spacing) } }
        : { command: 'solid.pattern.circular', params: { faces: points, body, axis: { origin: place.origin, dir: direction }, count } };
    }
    case 'move':
      // SolidCraft turns first, then moves (0.54.1: a 20 mm bar turned 90° about its middle, then moved 5 mm).
      return {
        command: 'solid.move',
        params: { bodies: [body], translate: action.translate, ...(action.axis && action.angle ? { axis: action.axis, angle: `${String(action.angle)} deg`, origin: action.points[0] } : {}) },
      };
    case 'alignFace':
      // The target as a frame at the picked spot: given as `to_face`, SolidCraft 0.77.0 moves the body only along the face's
      // normal and leaves it beside the spot (up to 0.54.1 it came spot on spot; with a frame 0.40 and 0.77.0 both do).
      return { command: 'solid.align', params: { bodies: [action.tool], from_face: action.points[1], to_frame: { point: action.points[0], z: action.direction } } };
    case 'layFlat':
      // Measured on 0.54.1: a bar tilted 30° lay with that face on the bed, z 0 to 5.
      return { command: 'solid.align', params: { bodies: [body], from_face: action.points[0], to_plane: 'XY' } };
    case 'combineJoin':
    case 'combineCut':
    case 'combineIntersect':
      return { command: 'solid.combine', params: { target: body, tools: [action.tool], operation: COMBINE[action.action], keep_tools: action.keep } };
    case 'combineSplit':
      // The whole solid as the tool (SolidCraft 0.73 and newer): the part inside it and each piece left outside (0.77.0, 2026-12-30).
      return { command: 'solid.split_body', params: { body, tool: { body: action.tool, point: action.points[1] }, tool_sheet: 'body' } };
    case 'patternCircular':
      return { command: 'solid.pattern.circular', params: { bodies: [body], axis: { face: action.points[0] }, count: action.count, join: true } };
    case 'openings':
      // Whole cells (run headless with SolidCraft 0.58.0 on 2026-12-12: a shelled box's 2 mm wall stayed closed).
      // On the sketch alternativesOf makes on the face first: the last one, which cell_grid takes without `sketch`.
      return {
        command: 'solid.cell_grid',
        params: {
          shape: action.shape,
          size: mm(action.size),
          web: mm(action.web),
          depth: mm(action.depth),
          direction: 'negative',
          // Cut cells end at the field's edge, which evenRimSteps drew the rim's width inside the outline.
          ...(action.whole ? { clip: 'whole', margin: mm(action.rim) } : { clip: 'free' }),
          anchor: action.anchor,
          ...(action.shape === 'voronoi' ? { seed: action.seed } : {}),
          targets: [body],
        },
      };
  }
}

/** The component that lists a body under its own name in `component.list`; 0 (the design itself) while none does. */
function listedIn(listing: unknown, body: string): number {
  const components = (listing as { components?: unknown } | undefined)?.components;
  if (!Array.isArray(components)) return 0;
  const found = (components as { id?: unknown; parent?: unknown; bodies?: unknown }[]).find((entry) => entry.parent !== null && Array.isArray(entry.bodies) && entry.bodies.includes(body));
  return Number.isInteger(found?.id) ? (found?.id as number) : 0;
}

/** The component that holds a body, also a further copy of a part placed more than once; 0 while it is in the design itself. */
export const componentOf = (listing: unknown, body: string): number => activationOf(listing, body)?.component ?? 0;

type Listed = { id?: unknown; parent?: unknown; bodies?: unknown; children?: unknown };

/**
 * What `component.activate` takes to build on a body, from `component.list`; null while the body is in the design itself.
 * A part placed more than once (four feet of a loaded assembly) is listed under its first body only; SolidCraft names the
 * others "<body> (<occurrence>/<occurrence>)", and building on one of them needs that very placement: from the design level
 * a cut removed nothing and a raised logo became a loose body (0.62.0 and 0.77.0, 2026-12-30). Every copy gets the feature.
 */
export function activationOf(listing: unknown, body: string): { component: number; occurrence?: number; path?: number[] } | null {
  const found = placementOf(listing, body);
  return found && 'path' in found ? { component: found.component, occurrence: found.occurrence, path: found.path } : found;
}

type Copy = { component: number; occurrence: number; path: number[]; place: string; listed: string };

/** As {@link activationOf}, for a further copy with its place, "<occurrence>/<occurrence>", and the name its component lists the body under. */
export function placementOf(listing: unknown, body: string): { component: number; place?: undefined } | Copy | null {
  const first = listedIn(listing, body);
  if (first !== 0) return { component: first };
  const components = (listing as { components?: unknown } | undefined)?.components;
  if (!Array.isArray(components) || !body.endsWith(')')) return null;
  const byId = new Map((components as Listed[]).map((entry) => [entry.id, entry]));
  const find = (at: Listed | undefined, names: string[], path: number[]): Copy | null => {
    for (const child of Array.isArray(at?.children) ? (at.children as { component?: unknown; id?: unknown; name?: unknown }[]) : []) {
      if (typeof child.name !== 'string' || typeof child.id !== 'number' || typeof child.component !== 'number') continue;
      const to = [...names, child.name];
      const place = to.join('/');
      // Only along the way the body's name gives: an assembly can hold thousands of placements.
      if (!body.includes(`(${place}`)) continue;
      const part = byId.get(child.component);
      const listed = Array.isArray(part?.bodies) ? (part.bodies as unknown[]).find((name) => `${String(name)} (${place})` === body) : undefined;
      if (typeof listed === 'string') return { component: child.component, occurrence: child.id, path: [...path, child.id], place, listed };
      const deeper = find(part, to, [...path, child.id]);
      if (deeper) return deeper;
    }
    return null;
  };
  return find((components as Listed[]).find((entry) => entry.parent === null), [], []);
}

/**
 * The other copies of a body whose part the design places more than once, among `names`: they share its geometry, so what
 * is built on one changes them all.
 */
export function copiesOf(listing: unknown, body: string, names: Iterable<string>): string[] {
  const component = componentOf(listing, body);
  const listed = ((listing as { components?: Listed[] } | undefined)?.components ?? []).find((entry) => entry.id === component)?.bodies;
  if (component === 0 || !Array.isArray(listed)) return [];
  // The longest that fits: a part can hold "Foot" and "Foot (1)".
  const baseOf = (name: string) => (listed as string[]).filter((entry) => name === entry || name.startsWith(`${entry} (`)).sort((a, b) => b.length - a.length)[0];
  const base = baseOf(body);
  return [...names].filter((name) => name !== body && baseOf(name) === base && componentOf(listing, name) === component);
}

/**
 * A step on a further copy of a part, with its target named as its component lists it: with that copy active
 * `solid.cylinder` refuses the copy's own name ("targets must list existing bodies", 0.77.0). A plastic feature's `body`
 * keeps the copy's name, or its point is taken to lie on the first one.
 */
export function onListed(listing: unknown, body: string, step: Step): Step {
  const copy = placementOf(listing, body);
  const { targets } = step.params;
  if (!copy?.place || !Array.isArray(targets)) return step;
  return { ...step, params: { ...step.params, targets: (targets as unknown[]).map((name) => (name === body ? copy.listed : name)) } };
}

/** Whether steps on `body` need its component active: those with a sketch, and any on a further copy of a part, whose name ends in its place. */
export const needsActive = (body: string, steps: readonly Step[]): boolean => body !== '' && (body.endsWith(')') || steps.some((step) => step.command === 'sketch.create'));

/** Whether a body is in a sub-assembly's second or later copy, rather than itself the second copy of a part. */
export function inFurtherCopy(listing: unknown, body: string): boolean {
  const firsts = ((listing as { components?: { occurrences?: { id?: unknown }[] }[] } | undefined)?.components ?? []).map((entry) => entry.occurrences?.[0]?.id);
  const copy = placementOf(listing, body);
  return copy?.place !== undefined && copy.path.slice(0, -1).some((id) => !firsts.includes(id));
}

/** Steps with the component of `body` active around them; as they are while the body is in the design itself. */
export function activated(listing: unknown, body: string, steps: Step[]): Step[] {
  const params = activationOf(listing, body);
  return params ? [{ command: 'component.activate', params }, ...steps.map((step) => onListed(listing, body, step)), { command: 'component.activate', params: { component: 0 } }] : steps;
}

/** The occurrence that places a body, from `component.list`; null while the body is still in the design itself. */
export function occurrenceOf(listing: unknown, body: string): string | null {
  return placed(listing, body)?.name ?? null;
}

/** That occurrence with its id, which is what `joint.list` names a joint's two sides by. */
export function placed(listing: unknown, body: string): { id?: unknown; name: string } | null {
  const components = (listing as { components?: unknown } | undefined)?.components;
  if (!Array.isArray(components)) return null;
  // A further copy by its whole place, "Shelf:1/Foot:2": SolidCraft takes that for the occurrence (0.77.0).
  const copy = placementOf(listing, body);
  if (copy?.place) return { id: copy.occurrence, name: copy.place };
  for (const entry of components as { parent?: unknown; bodies?: unknown; occurrences?: unknown }[]) {
    if (entry.parent === null || !Array.isArray(entry.bodies) || !entry.bodies.includes(body)) continue;
    const occurrence = Array.isArray(entry.occurrences) ? (entry.occurrences[0] as { id?: unknown; name?: unknown } | undefined) : undefined;
    if (typeof occurrence?.name === 'string') return { id: occurrence.id, name: occurrence.name };
  }
  return null;
}

type Openings = Extract<DesignAction, { action: 'openings' }>;
const sketchOn = (action: Openings): Step => ({ command: 'sketch.create', params: { plane: { face: action.points[0] } } });
const SKETCH_DONE: Step = { command: 'sketch.finish', params: {} };

/**
 * A pattern of openings cut to an even rim: the face's outline drawn again the rim's width inside it, holes that much wider,
 * and the first outline left as construction, so the cells fill what lies between. `sketch` is the sketch.inspect answer of
 * the face's own sketch, `field` a point in each part of it (fieldPoints). The picked point lies on the face, so it is on the rim's side of every loop.
 */
export function evenRimSteps(action: Openings, sketch: unknown, field: readonly [number, number][]): Step[] {
  const curves = ((sketch as { curves?: { id?: unknown }[] } | undefined)?.curves ?? []).map((curve) => curve.id);
  const plane = worldPlaneOf(sketch) as SketchPlane | null;
  const [picked] = action.points;
  if (curves.length === 0 || !plane || !picked) throw new Error(`${NO_EVEN_RIM}: SolidCraft gave no outline of the face`);
  if (field.length === 0) throw new Error(`${NO_EVEN_RIM}: nowhere ${mm(action.rim)} from the edge`);
  const grid = commandOf(action);
  return [
    sketchOn(action),
    { command: 'sketch.offset', params: { curves, distance: mm(action.rim), side: inPlane(plane, picked) } },
    { command: 'sketch.construction', params: { curves, value: true } },
    SKETCH_DONE,
    { ...grid, params: { ...grid.params, profiles: field.map((point) => ({ point })) } },
  ];
}

interface BatchReply {
  results?: unknown[];
  failed?: { index: number; command: string; error: string };
}

/**
 * What an action may be built as, tried in order. A face pulled is first moved itself (`solid.offset_face`), so the rounds
 * along it move with it and no step is left; SolidCraft 0.54.1 refuses that next to most rounds (probe 2026-12-04 on a real
 * housing and lid: 4 of 12 flat faces out, 2 in; none on a box rounded all round), so then it is extruded from the face,
 * which was built on all 12 either way.
 */
export function alternativesOf(action: DesignAction): Step[][] {
  // The sketch on the face takes its outline, holes as keep-outs; a second sketch.project of it is refused.
  if (action.action === 'openings') {
    return [[sketchOn(action), SKETCH_DONE, commandOf(action)]];
  }
  if (action.action === 'combineSplit' && !action.keep) return [[commandOf(action), { command: 'solid.remove', params: { bodies: [action.tool] } }]];
  if (action.action !== 'extrude') return [[commandOf(action)]];
  return [[{ command: 'solid.offset_face', params: { faces: action.points, distance: mm(action.size), body: action.body } }], [commandOf(action)]];
}

/** `unmeasured`: a function block's cut goes through all of its body, as its reach could not be measured (audit W2). */
export type ActionPreview = { ok: true; preview: Uint8Array<ArrayBuffer> | null; unmeasured?: true; root?: { applied: number | null; wanted: number } } | { ok: false; error: string };

/**
 * A paper template (2026-12-12): the body alone, seen onto the flat face from outside, at 1:1 on a sheet without a title
 * block, printed as a PDF that asks the viewer for actual size. A4 landscape first, A3 when the view leaves it.
 * Checked headless with SolidCraft 0.62.0: a 100 × 60 mm plate measured 100 × 60 mm on the sheet.
 * A note in the corner gives the frame's size to measure, so a print dialog set to "fit to page" shows: the frame lies
 * 10 mm inside the sheet (measured in the PDF, 0.62.0: 277 × 190 mm on A4, 400 × 277 mm on A3).
 */
export function paperTemplateSteps(body: string, others: readonly string[], normal: readonly number[], paper: 'a4' | 'a3', german: boolean, file: string): Step[] {
  const [width, height] = paper === 'a4' ? [277, 190] : [400, 277];
  const check = german
    ? `In Originalgröße (100 %) drucken. Prüfen: Der Rahmen misst ${String(width)} × ${String(height)} mm.`
    : `Print at actual size (100 %). Check: the frame measures ${String(width)} × ${String(height)} mm.`;
  const length = Math.hypot(normal[0] ?? 0, normal[1] ?? 0, normal[2] ?? 0) || 1;
  const look = normal.map((value) => -value / length) as [number, number, number];
  // Up on the paper: the world's Z, or Y when looking along Z.
  const up: [number, number, number] = Math.abs(look[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return [
    { command: 'drawing.create', params: { name: 'PartBuddy paper template', template: 'iso-a4-part', omit_first_sheet_title_block: true, first_sheet_paper: { size: { standard: paper }, orientation: 'landscape' } } },
    {
      command: 'drawing.view.base',
      params: { sheet: 'Sheet 1', view: { direction: look, up }, scale: '1:1', ...(others.length > 0 ? { hide_bodies: others.map((name) => ({ path: [], body: name })) } : {}) },
    },
    // Top left inside the frame: the bottom edge carries SolidCraft's own document line.
    { command: 'drawing.note.add', params: { anchor: { sheet: 'Sheet 1' }, at: [15, height + 3], content: check, cap_mm: 3.5 } },
    { command: 'drawing.print', params: { path: file } },
  ];
}

/** A body of a fit test and the box cut out of it, in the design's frame. */
export interface FitPiece {
  body: string;
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

/**
 * The cuts of a fit test (2026-12-30): each body becomes what lies in its own box. Run headless with SolidCraft 0.77.0:
 * only the body in `targets` is cut, in the design's frame also when a joint turned its component; a body that falls
 * apart keeps its name on one piece, the others are in the box's `created_bodies`.
 */
export function fitTestSteps(pieces: readonly FitPiece[]): Step[] {
  return pieces.map(({ body, min, max }) => ({
    command: 'solid.box',
    params: { length: max[0] - min[0], width: max[1] - min[1], height: max[2] - min[2], corner: min, operation: 'intersect', targets: [body] },
  }));
}

/** The normal of the flat face called `name` in an answer of `model.faces`; null where there is none. */
export function flatNormal(listing: unknown, name: string): [number, number, number] | null {
  const faces = (listing as { faces?: { name?: unknown; plane_normal?: unknown }[] } | undefined)?.faces ?? [];
  const normal = faces.find((face) => face.name === name)?.plane_normal;
  return Array.isArray(normal) && normal.length === 3 && normal.every((value) => typeof value === 'number' && Number.isFinite(value)) ? (normal as [number, number, number]) : null;
}

/** Where each body stands in the exploded view (its move from where it was built), as the view's slider shows it fully apart. */
export type ExplodedBody = { body: string; offset: [number, number, number] };

/**
 * An assembly sheet (2026-12-12): the parts pulled apart as the exploded view shows them, an isometric view of that on A4
 * landscape and a parts list beside it, printed as a PDF. Explosion and parts list need components: a body still in the
 * design itself becomes one first (`<body>:1`); a component's bodies move with its first body. Checked headless with
 * SolidCraft 0.62.0. No item balloons: they need the view's id from the same batch (auto-balloon is SolidCraft #13067).
 */
export function assemblySheetSteps(listing: unknown, moves: readonly ExplodedBody[], german: boolean, file: string, notes: readonly string[] = []): Step[] {
  const loose = moves.map((move) => move.body).filter((body) => occurrenceOf(listing, body) === null);
  const seen = new Map<string, [number, number, number]>();
  for (const move of moves) {
    const occurrence = occurrenceOf(listing, move.body) ?? `${move.body}:1`;
    if (!seen.has(occurrence)) seen.set(occurrence, move.offset);
  }
  const column = (key: string, heading: string, align: string) => ({ name: key, heading, align, content: [{ field: { key, source: 'row', format: { decimals: null, unit: null } } }], width_mm: null });
  return [
    ...(loose.length > 0 ? [{ command: 'component.from_bodies', params: { bodies: loose } }] : []),
    { command: 'explode.create', params: { name: 'PartBuddy assembly', moves: [...seen].map(([occurrence, translate]) => ({ occurrence, translate })) } },
    { command: 'drawing.create', params: { name: 'PartBuddy assembly', template: 'iso-a4-part', omit_first_sheet_title_block: true, first_sheet_paper: { size: { standard: 'a4' }, orientation: 'landscape' }, language: german ? 'de' : 'en' } },
    { command: 'drawing.view.base', params: { sheet: 'Sheet 1', view: 'iso', exploded: 'PartBuddy assembly' } },
    {
      command: 'drawing.table.add',
      params: {
        sheet: 'Sheet 1',
        kind: 'parts_list',
        // Item, quantity and name only: material and mass would be SolidCraft's defaults, not the print's.
        set: { columns: [column('item', german ? 'Pos.' : 'Item', 'centre'), column('quantity', german ? 'Anzahl' : 'Qty', 'centre'), column('name', german ? 'Teil' : 'Part', 'left')] },
      },
    },
    // What goes into pockets and when (insertList.ts): top left inside the frame, a line each, as many as fit over the view.
    ...sheetNotes(notes, german).map((content, i) => ({ command: 'drawing.note.add', params: { anchor: { sheet: 'Sheet 1' }, at: [15, 193 - i * NOTE_STEP], content, cap_mm: 3 } })),
    { command: 'drawing.print', params: { path: file } },
  ];
}

/** The height (mm) from one note line to the next, and how many lines an assembly sheet takes before it says how many more there are. */
const NOTE_STEP = 5;
const NOTE_LINES = 9;
/**
 * How many characters a note line takes: at 3 mm caps a line of 95 ends 190 mm from the left edge (measured in the PDF,
 * 0.62.0), and the parts list stands in the last 40 mm of the 277 mm frame. Longer lines go on in the next, indented.
 * shortcut: a view that reaches higher than usual, or a parts list of long names, still meets the notes; ask SolidCraft
 * for the view's and the table's boxes if a sheet shows it.
 */
const NOTE_WIDTH = 100;
export function sheetNotes(lines: readonly string[], german: boolean): string[] {
  const notes = lines.flatMap((line) => {
    const rows: string[] = [];
    let row = '';
    for (const word of line.split(' ')) {
      if (row !== '' && `${row} ${word}`.length > NOTE_WIDTH) {
        rows.push(row);
        row = `   ${word}`;
      } else row = row === '' ? word : `${row} ${word}`;
    }
    return [...rows, row];
  });
  if (notes.length <= NOTE_LINES) return notes;
  const rest = notes.length - (NOTE_LINES - 1);
  return [...notes.slice(0, NOTE_LINES - 1), german ? `… und ${String(rest)} weitere Zeilen (siehe Beschreibung im Teilen-Paket)` : `… and ${String(rest)} more lines (see the description in the sharing package)`];
}

/**
 * SolidCraft's warning that something went beside the part, or null: it builds such a logo, but the engraving cuts nothing
 * or a raised piece hangs loose in the air (0.77.0, 2026-12-30). So do copies of a pocket, hole or boss that fall outside
 * their body, and a pattern of openings beside it. Of a drawing only its own extrusion counts: a logo in colours
 * cuts its pocket a fill at a time, and a fill lying on another one finds its place cut already.
 * shortcut: a logo in colours beside the part is not noticed (its bodies are new ones); compare their boxes with the face if that turns up.
 */
export function missedPart(steps: readonly Step[], results: readonly unknown[] | undefined): string | null {
  const drawing = steps.some((step) => step.command === 'sketch.insert_svg');
  const warnings = (results ?? []).filter((_, i) => (drawing && steps[i]?.command === 'solid.extrude') || steps[i]?.command.startsWith('solid.pattern.') || steps[i]?.command === 'solid.cell_grid').map((result) => (result as { warning?: unknown } | null | undefined)?.warning);
  return warnings.find((warning): warning is string => typeof warning === 'string' && /removes no material|piece doesn't touch|cop(y|ies) falls? outside/.test(warning))?.slice(0, 300) ?? null;
}

/** The name SolidCraft gives a body's copy (0.62.0, as body.rename names): the first of "<name> (2)", "<name> (3)"… no body has. */
export function copyName(body: string, names: readonly unknown[]): string {
  for (let n = 2; ; n += 1) if (!names.includes(`${body} (${String(n)})`)) return `${body} (${String(n)})`;
}

/** A joint value to drive before a read (`restMoves` of shared/printPose.ts). */
export type JointDrive = ReturnType<typeof restMoves>[number];
const drivesOf = (rest: readonly JointDrive[]): Step[] => rest.map((move) => ({ command: 'joint.drive', params: { ...move, quiet: true } }));

export class ActionService {
  constructor(
    private readonly engine: () => ControlRequester,
    private readonly cacheDir: string,
  ) {}

  private batch(commands: Step[], rollback: boolean): Promise<BatchReply> {
    return this.engine().request<BatchReply>('engine.batch', { commands, rollback, allow_paths: [this.cacheDir] }, 10 * 60 * 1000);
  }

  /**
   * The commands with the joints driven to `rest` first (the print pose, shared/printPose.ts), all taken back in the same
   * batch: the joints stand where they stood, without an undo step. A file written on the way stays. `failed` counts
   * from the first of `commands`; without joints to drive it is a plain batch.
   */
  async atRest(commands: Step[], rest: readonly JointDrive[]): Promise<BatchReply> {
    if (rest.length === 0) return this.batch(commands, false);
    const reply = await this.batch([...drivesOf(rest), ...commands, UNDO_ALL], true);
    const at = (reply.failed?.index ?? Infinity) - rest.length;
    if (at < 0) throw new Error(`the joints could not be put as designed: ${reply.failed?.error ?? ''}`);
    if (!reply.failed || at > commands.length) throw new Error('the joints put as designed were not taken back');
    const results = (reply.results ?? []).slice(rest.length, rest.length + commands.length);
    return at === commands.length ? { results } : { results, failed: { ...reply.failed, index: at } };
  }

  /** What an action may be built as (alternativesOf); cells cut to an even rim need the face's outline read first. */
  private async waysOf(action: DesignAction): Promise<Step[][]> {
    if (action.action !== 'openings') return alternativesOf(action);
    // A pattern sketches, so the body's component is active around it (inComponentOf); listed once for all the trials.
    const [listing] = await this.run([{ command: 'component.list', params: {} }]);
    const placed = (steps: Step[]) => activated(listing, action.body, steps);
    if (action.whole) return alternativesOf(action).map(placed);
    const look = placed([sketchOn(action), { command: 'sketch.inspect', params: {} }]);
    const read = await this.batch([...look, UNDO_ALL], true);
    if (read.failed?.index !== look.length) throw new Error(`SolidCraft refused it: ${read.failed?.error ?? 'the outline of the face was not taken back'}`);
    const sketch = read.results?.[look.findIndex((step) => step.command === 'sketch.inspect')];
    const field = fieldPoints(sketch, action.rim);
    const steps = (points: [number, number][]) => placed(evenRimSteps(action, sketch, points));
    // Two parts of the look-over can hang together by a neck finer than it: SolidCraft then refuses the second point.
    const twice = async (points: [number, number][]) => /pick the same profile/.test((await this.batch([...steps(points), UNDO_ALL], true)).failed?.error ?? '');
    if (field.length < 2 || !(await twice(field))) return [steps(field)];
    const apart: [number, number][] = [];
    for (const point of field) if (!(await twice([...apart, point]))) apart.push(point);
    return [steps(apart)];
  }

  /** Builds the action on trial and exports the body for the ghost; SolidCraft's refusal comes back as text. */
  async preview(action: DesignAction): Promise<ActionPreview> {
    if (action.action === 'combineSplit') {
      // The pieces are bodies of their own: the ghost shows them by the names a trial gives them.
      const tried = await this.trial([commandOf(action)]);
      const made = (tried?.[0] as { created_bodies?: unknown } | undefined)?.created_bodies;
      return this.previewFirst(alternativesOf(action), [action.body, ...(Array.isArray(made) ? made.filter((piece): piece is string => typeof piece === 'string') : [])]);
    }
    // Aligned, the second body moves, not the one it goes to.
    if (action.action !== 'mirrorCopy') return this.previewFirst(await this.waysOf(action), action.action === 'alignFace' ? action.tool : action.body);
    // The copy is a body of its own: the ghost shows it by the name SolidCraft will give it.
    const [inspect] = await this.run([{ command: 'document.inspect', params: {} }]);
    const names = ((inspect as { bodies?: { name?: unknown }[] } | undefined)?.bodies ?? []).map((body) => body.name);
    return this.previewFirst(alternativesOf(action), [action.body, copyName(action.body, names)]);
  }

  /** The first of the alternatives SolidCraft builds, on trial; the last one's refusal when none is. */
  private async previewFirst(alternatives: Step[][], body: string | string[]): Promise<ActionPreview> {
    let result: ActionPreview = { ok: false, error: 'SolidCraft did not build it' };
    for (const steps of alternatives) {
      result = await this.previewSteps(steps, body);
      if (result.ok) return result;
    }
    return result;
  }

  /** Builds commands on trial and exports the body for the ghost (actions, function blocks F1). */
  async previewSteps(steps: Step[], body: string | string[], again = false): Promise<ActionPreview> {
    const file = join(this.cacheDir, `action-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.3mf`);
    try {
      const reply = await this.batch(
        [...steps, { command: 'file.export', params: { path: file, format: '3mf-tagged', bodies: typeof body === 'string' ? [body] : body, quality: 'standard' } }, UNDO_ALL],
        true,
      );
      if (reply.failed?.index !== steps.length + 1) {
        // Only a pattern's rim is an offset sketch: a face too narrow for it, or a hole too near the edge.
        const rim = reply.failed?.command === 'sketch.offset' ? `${NO_EVEN_RIM}: ` : '';
        return { ok: false, error: `${rim}${reply.failed?.error ?? 'SolidCraft did not build it'}`.slice(0, 300) };
      }
      const missed = missedPart(steps, reply.results);
      if (missed) return { ok: false, error: missed };
      const preview = new Uint8Array(await readFile(file));
      // A cut can take the part into pieces, each a body of its own that only its answer names: shown too, or a piece would be
      // missing. A body a later step used up refuses the second export; the first one stands then.
      const made = (reply.results ?? []).slice(0, steps.length).flatMap((result) => (result as { created_bodies?: unknown } | null | undefined)?.created_bodies ?? []);
      const bodies = [body].flat();
      const more = [...new Set(made)].filter((name): name is string => typeof name === 'string' && !bodies.includes(name));
      const whole = more.length > 0 && !again ? await this.previewSteps(steps, [...bodies, ...more], true) : null;
      return whole?.ok ? whole : { ok: true, preview };
    } finally {
      await rm(file, { force: true });
    }
  }

  /**
   * Writes the paper template to `file` (in the cache, the folder SolidCraft may write to); the drawing goes again, the
   * design stays as it was. Throws with SolidCraft's reason, or when the body does not fit on A3 at 1:1.
   */
  async paperTemplate(body: string, others: readonly string[], normal: readonly number[], german: boolean, file: string): Promise<void> {
    for (const paper of ['a4', 'a3'] as const) {
      const steps = paperTemplateSteps(body, others, normal, paper, german, file);
      const reply = await this.batch([...steps, UNDO_ALL], true);
      if (reply.failed?.index !== steps.length) throw new Error((reply.failed?.error ?? 'SolidCraft did not draw it').slice(0, 300));
      // The view says when it leaves the sheet: then the next paper, and past A3 a reason instead of a cut template.
      if (!(reply.results?.[1] as { outside?: unknown } | undefined)?.outside) return;
    }
    throw new Error('the part is larger than an A3 sheet at 1:1');
  }

  /**
   * Writes the fit test to `file` (a 3MF in the cache); the cuts go again, the design stays as it was. `faces`: by body, the
   * print face it lies on in the real print, which may be another body's (parts printed as one piece). `parts`: what each
   * body became, more than one name where it fell apart; `downs`: which way each part goes down on the bed, read before
   * the cut, as the cut may take the print face away. `slanted`: a body whose print face does not lie along the design's
   * axes, so its box would stand on an edge; nothing was written.
   */
  async fitTest(pieces: readonly FitPiece[], faces: Readonly<Record<string, { body: string; face: string }>>, file: string): Promise<{ slanted: string } | { parts: Record<string, string[]>; downs: Record<string, [number, number, number]> }> {
    const cuts = fitTestSteps(pieces);
    const reads = pieces.map(({ body }) => ({ command: 'model.faces', params: { body: faces[body]?.body ?? body } }));
    const run = async (steps: Step[]) => {
      const reply = await this.batch([...steps, UNDO_ALL], true);
      if (reply.failed?.index !== steps.length) throw new Error((reply.failed?.error ?? 'SolidCraft did not cut it').slice(0, 300));
      return reply.results ?? [];
    };
    const tried = await run([...reads, ...cuts]);
    const parts: Record<string, string[]> = {};
    const downs: Record<string, [number, number, number]> = {};
    for (const [i, { body }] of pieces.entries()) {
      const face = faces[body]?.face;
      // Without a print face it lies as designed, as the export lays it.
      const down = (face ? flatNormal(tried[i], face) : null) ?? [0, 0, -1];
      if (Math.max(...down.map(Math.abs)) < 0.9999 * Math.hypot(...down)) return { slanted: body };
      const created = (tried[pieces.length + i] as { created_bodies?: unknown } | undefined)?.created_bodies;
      const names = [body, ...(Array.isArray(created) ? created.filter((name): name is string => typeof name === 'string' && name !== body) : [])];
      parts[body] = names;
      for (const name of names) downs[name] = down;
    }
    await run([...cuts, { command: 'file.export', params: { path: file, format: '3mf', bodies: Object.values(parts).flat(), quality: EXPORT_QUALITY } }]);
    return { parts, downs };
  }

  /** Writes the assembly sheet to `file` (in the cache); the components, explosion and drawing go again, the design stays as it was. */
  async assemblySheet(moves: readonly ExplodedBody[], german: boolean, file: string, notes: readonly string[] = []): Promise<void> {
    const [listing] = await this.run([{ command: 'component.list', params: {} }]);
    const steps = assemblySheetSteps(listing, moves, german, file, notes);
    const reply = await this.batch([...steps, UNDO_ALL], true);
    if (reply.failed?.index !== steps.length) throw new Error((reply.failed?.error ?? 'SolidCraft did not draw it').slice(0, 300));
  }

  /**
   * Writes a GIF of the joints playing to `file` (in the cache): the study is made, rendered headless and goes again, the
   * design stays as it was. Checked with SolidCraft 0.62.0: a hinge's 61 frames in under 2 s.
   */
  async motionGif(study: GifStudy, file: string): Promise<void> {
    const steps: Step[] = [
      { command: 'motion.study', params: { name: 'PartBuddy GIF', steps: study.steps, keys: study.keys } },
      { command: 'motion.export_animation', params: { study: 'PartBuddy GIF', path: file, samples: study.steps + 1, axes: false } },
    ];
    const reply = await this.batch([...steps, UNDO_ALL], true);
    if (reply.failed?.index !== steps.length) throw new Error((reply.failed?.error ?? 'SolidCraft did not render it').slice(0, 300));
  }

  /** Steps on trial: SolidCraft takes them back and gives what they answered; null when one of them failed. */
  async trial(steps: Step[]): Promise<unknown[] | null> {
    const reply = await this.batch([...steps, UNDO_ALL], true);
    return reply.failed?.index === steps.length ? (reply.results ?? []).slice(0, steps.length) : null;
  }

  /**
   * A block's steps in its body's component; a cut "through" with its reach found on trial, through the wall at its point
   * alone (audit W2). `unmeasured` when the reach could not be found: then it goes through all of the body on its line,
   * far walls too, and the form must say so. `wall` is the thinnest wall at its points, null unmeasured. SolidCraft's refusal and an engine error are told apart in the log.
   */
  async blockSteps(given: FeatureBlock, sketch: string | undefined, log: (line: string) => void, printer?: ToolPrinter): Promise<{ steps: Step[]; unmeasured: boolean; wall: number | null }> {
    // A logo on a round wall is embossed onto it with the profiles that are material (blocks.ts roundLogo).
    const block = given.block === 'logo' ? await roundLogo(given, (steps) => this.run(steps), (steps) => this.trial(steps)) : given.block === 'text' ? await roundText(given, (steps) => this.run(steps)) : given;
    let reach: (number | null)[] | undefined;
    let walls: number[] = [];
    if (cutsThrough(block)) {
      try {
        const tried = await this.trial(await this.inComponentOf(block.body, throughTrial(block)));
        const measured = tried?.findLast((result) => Array.isArray((result as { bodies?: unknown } | undefined)?.bodies));
        reach = measured ? throughReach(block, measured) : undefined;
        walls = measured ? throughWall(block, measured).filter((wall) => wall !== null) : [];
        if (!tried) log(`Warning: ${block.block} on ${block.body}: SolidCraft refused the trial of its reach; it goes through all of the body`);
        else if (!reach?.every((value) => value !== null)) log(`Warning: ${block.block} on ${block.body}: no wall of the body at a point (within 0.05 mm); it goes through all of the body there`);
      } catch (cause) {
        log(`Warning: ${block.block} on ${block.body}: the trial of its reach failed (${(cause as Error).message.slice(0, 200)}); it goes through all of the body`);
      }
    }
    const steps = await this.inComponentOf(block.body, stepsOf(block, sketch, reach, printer));
    return { steps, unmeasured: cutsThrough(block) && !reach?.every((value) => value !== null), wall: walls.length > 0 ? Math.min(...walls) : null };
  }

  async apply(action: DesignAction): Promise<void> {
    // The first alternative SolidCraft builds; a refused one is rolled back (applySteps), the last refusal is thrown.
    const [last, ...earlier] = (await this.waysOf(action)).reverse();
    for (const steps of earlier.reverse()) {
      try {
        await this.applySteps(steps);
        return;
      } catch {
        // Refused: the next alternative.
      }
    }
    await this.applySteps(last ?? []);
  }

  /** Builds the steps for real; SolidCraft's warnings come back, for the caller to log (review of BC-17 S4: they were dropped). */
  async applySteps(steps: Step[]): Promise<string[]> {
    const reply = await this.batch(steps, true);
    if (reply.failed) throw new Error(`SolidCraft refused it: ${reply.failed.error}`);
    return (reply.results ?? []).flatMap((result) => {
      const warning = (result as { warning?: unknown } | undefined)?.warning;
      return typeof warning === 'string' ? [warning.slice(0, 300)] : [];
    });
  }

  /**
   * The radius a snap fit's root gets after its steps, tried and taken back (audit MV-10): the radius asked, a smaller one where
   * the face ends closer, or null where SolidCraft refuses the fillet or one of the steps, or rounds other edges (rootOutcome;
   * one not measured counts as rounded, as the assistant's block takes it).
   */
  async rootOf(block: Extract<FeatureBlock, { block: 'snapFit' }>, steps: Step[]): Promise<number | null> {
    const results = await this.trial([...steps, ...rootSteps(block)]);
    return results ? (rootOutcome(block, results.slice(-rootSteps(block).length))?.radius ?? null) : null;
  }

  /**
   * Steps for a body, with the body's component active around them when they sketch. A sketch made
   * at the design level and extruded into a body that is a component stays in the world: once a
   * joint moves the body, a slot or an engraving is gone from it and comes back at 0 (SolidCraft
   * 0.40.0-rc.3, checked 2026-11-10). With the component active it moves along, built at any pose;
   * the plane stays in world coordinates. Commands that pick by a point (fillet, hole, press-pull)
   * find the component themselves, so they cost no extra request.
   */
  async inComponentOf(body: string, steps: Step[]): Promise<Step[]> {
    if (!needsActive(body, steps)) return steps;
    const reply = await this.batch([{ command: 'component.list', params: {} }], false);
    return activated(reply.results?.[0], body, steps);
  }

  /** Engine commands in one batch without rolling back; SolidCraft's refusal throws (reading, moving a logo). */
  async run(commands: Step[]): Promise<unknown[]> {
    const reply = await this.batch(commands, false);
    if (reply.failed) throw new Error(`SolidCraft refused it: ${reply.failed.error}`);
    return reply.results ?? [];
  }

  /** The names of the design's sketches (`document.inspect`). */
  async sketchNames(): Promise<string[]> {
    const reply = await this.batch([{ command: 'document.inspect', params: {} }], false);
    const sketches = ((reply.results?.[0] ?? {}) as { sketches?: { name?: unknown }[] }).sketches ?? [];
    return sketches.flatMap((sketch) => (typeof sketch.name === 'string' ? [sketch.name] : []));
  }

  /**
   * Gives the pieces a cut split off their colour: SolidCraft names them "<body> (2)" and so on,
   * without the colour the body had (a logo in colours). Returns how many it coloured.
   */
  async colourSplitPieces(layers: { body: string; fill: string }[]): Promise<number> {
    const reply = await this.batch([{ command: 'document.inspect', params: {} }], false);
    const steps = splitPieceSteps(layers, reply.results?.[0]);
    if (steps.length > 0) await this.applySteps(steps);
    return steps.length;
  }

  /** Distance and angle between two selections, or the size of one (`inspect.measure`). */
  async measure(items: MeasureItem[]): Promise<MeasureResult> {
    const reply = await this.batch([{ command: 'inspect.measure', params: { items } }], false);
    if (reply.failed) throw new Error(reply.failed.error);
    const result = (reply.results?.[0] ?? {}) as { distance_mm?: unknown; angle_deg?: unknown };
    return {
      distance: typeof result.distance_mm === 'number' ? result.distance_mm : null,
      angle: typeof result.angle_deg === 'number' ? result.angle_deg : null,
    };
  }

  /** The wall under a point, straight through the material (`inspect.value_at`, 0.79); null where it is refused (a mesh body, an older SolidCraft). */
  async wallAt(body: string, point: [number, number, number]): Promise<WallResult> {
    const reply = await this.batch([{ command: 'inspect.value_at', params: { body, at: point, values: ['thickness'], method: 'ray', edge_margin: 0 } }], false);
    const { at, normal, thickness_mm: thickness } = (reply.failed ? {} : (reply.results?.[0] ?? {})) as { at?: [number, number, number]; normal?: [number, number, number] | null; thickness_mm?: number | null };
    if (!at || !normal || !thickness) return null;
    return { thickness, to: [at[0] - normal[0] * thickness, at[1] - normal[1] * thickness, at[2] - normal[2] * thickness] };
  }

  /**
   * Runs each joint value to a limit on a copy of the design (`joint.sweep`, ADR 0027); a sweep SolidCraft refuses counts as run through.
   * So does a snap fit: parts that meet a short way before the limit, press past one another no deeper than a snap's catch
   * and are free of each other at the limit, as a lid's bead does over the rim of its box. Anything deeper in the way is a
   * stop, however close to the limit (audit D11). The poses are tried in one batch that ends in the failing read, so
   * SolidCraft takes every drive back with its undo step and the joint stands where it stood (0.40.1); a failure on the
   * way takes them back the same way, and the stop is kept and logged (audit G4). `rollback` alone took back nothing: in
   * the window each check left undo steps and a new revision, which was mirrored and checked again without end (audit
   * X-1, contract test "stays quiet").
   */
  async sweepJoints(sweeps: JointSweep[], log: (line: string) => void = () => undefined, rest: readonly JointDrive[] = []): Promise<JointSweepResult> {
    if (sweeps.length === 0) return [];
    const budget = sweepBudget(sweeps.length);
    const reply = await this.atRest(sweeps.map((sweep) => ({ command: 'joint.sweep', params: { ...sweep, budget_s: budget } })), rest);
    if (reply.failed) throw new Error(reply.failed.error);
    const stops = sweeps.map((_, i) => sweepStopOf(reply.results?.[i]));
    let tried = 0;
    const left: string[] = [];
    for (const [i, sweep] of sweeps.entries()) {
      const stop = stops[i];
      const unit = (reply.results?.[i] as { unit?: unknown } | undefined)?.unit;
      if (!stop || stop === 'unmeasured' || !snapSpan(stop.stoppedAt, sweep.to, unit)) continue;
      // Each try costs five interference reads (about 0.1 s each on the hinged box): past the cap the stop is reported.
      if (tried++ >= SNAP_TRIES) {
        left.push(`${String(sweep.joint)}/${String(sweep.index)}`);
        continue;
      }
      const poses = snapPoses(stop.stoppedAt, sweep.to, unit);
      const drive = (value: number) => ({ command: 'joint.drive', params: { joint: sweep.joint, index: sweep.index, value, quiet: true } });
      const steps = [...drivesOf(rest), ...poses.flatMap((value) => [drive(value), { command: 'inspect.interference', params: {} }]), UNDO_ALL];
      const what = `joint ${String(sweep.joint)} value ${String(sweep.index)}: ${stop.a} meets ${stop.b} at ${String(stop.stoppedAt)} on the way to ${String(sweep.to)}`;
      const posed = await this.batch(steps, true);
      if (posed.failed?.index !== steps.length - 1) {
        const why = posed.failed ? `${posed.failed.command}: ${posed.failed.error.slice(0, 200)}` : 'the batch did not end in its failing read';
        log(`Warning: ${what}: the snap fit could not be tried (${why}); the stop is reported`);
        continue;
      }
      const depths = poses.map((_, k) => overlapDepth(posed.results?.[rest.length + k * 2 + 1]));
      const passing = depths.slice(0, -1);
      // Not free at the limit: the stop stands, as before.
      if (depths.at(-1) !== 0) continue;
      if (passing.some((depth) => depth === null)) {
        log(`Warning: ${what}: SolidCraft's interference on the way could not be read; the stop is reported`);
        continue;
      }
      // Through no deeper than a snap's catch on the way, and free at the limit: what stopped the sweep is a snap fit.
      const deepest = Math.max(...passing.map((depth) => depth ?? Infinity));
      if (deepest > 0 && deepest <= SNAP_CATCH + 1e-9) stops[i] = null;
    }
    const unmeasured = sweeps.filter((_, i) => stops[i] === 'unmeasured').map((sweep) => `${String(sweep.joint)}/${String(sweep.index)}`);
    if (unmeasured.length > 0) log(`Warning: ${String(unmeasured.length)} joint runs were not measured within ${String(budget)} s each: joint/value ${unmeasured.slice(0, 20).join(', ')}`);
    if (left.length > 0) log(`Warning: ${String(left.length)} more stops near a limit were not tried as snap fits (at most ${String(SNAP_TRIES)} per call of joint runs) and are reported: joint/value ${left.slice(0, 20).join(', ')}`);
    return stops;
  }

  /**
   * Overlaps and gaps narrower than `gap` between bodies (`inspect.clearance`, plan step F2). Mesh
   * bodies are not measured; SolidCraft lists them as unchecked, and the check says so. Measured with the joints at `rest`.
   */
  async clearance(bodies: string[], gap: number, rest: readonly JointDrive[] = []): Promise<ClearanceResult> {
    // One part has no pair to measure; its screw holes are still checked below.
    const reply = bodies.length >= 2 ? await this.atRest([{ command: 'inspect.clearance', params: { bodies, clearance: gap } }], rest) : { results: [{}] };
    if (reply.failed) throw new Error(reply.failed.error);
    const measuredPairs = await this.withIntended(clearanceOf(reply.results?.[0]), reply.results?.[0], rest);
    const found = bodies.length >= 2 && (await this.sweepsSkipPairs()) ? { ...measuredPairs, incomplete: true as const } : measuredPairs;
    const screwBlocked = await this.screwReach(bodies, rest).catch((error: unknown) => {
      console.warn('PartBuddy: checking that a driver reaches the screws failed', error);
      return [];
    });
    const measured = screwBlocked.length > 0 ? { ...found, screwBlocked } : found;
    // Screw holes only (up to an M12's clearance); a SolidCraft before 0.49 has no hole_stacks, and the clearance stands without it.
    const stacks = await this.atRest([{ command: 'inspect.hole_stacks', params: { bodies, diameters: [[1, SCREW_HOLE_MAX]] } }], rest).catch((error: unknown) => {
      console.warn('PartBuddy: finding holes that line up failed', error);
      return null;
    });
    if (stacks?.failed) console.warn('PartBuddy: finding holes that line up failed', stacks.failed.error);
    const offsetHoles = stacks && !stacks.failed ? offsetHolesOf(stacks.results?.[0]) : [];
    return offsetHoles.length > 0 ? { ...measured, offsetHoles } : measured;
  }

  /**
   * The overlaps of pairs declared intended (SolidCraft 0.77), which `inspect.clearance` lists apart and without a box.
   * Printed parts must not overlap, whoever meant it, so each is read again with `inspect.interference`.
   */
  private async withIntended(found: ClearanceResult, result: unknown, rest: readonly JointDrive[]): Promise<ClearanceResult> {
    const { intended } = (result ?? {}) as { intended?: unknown };
    const steps = (Array.isArray(intended) ? (intended as Record<string, unknown>[]).slice(0, 100) : []).flatMap((item) => {
      const a = name(item.a);
      const b = name(item.b);
      return a && b && typeof item.volume_mm3 === 'number' ? [{ command: 'inspect.interference', params: { bodies: [a, b] } }] : [];
    });
    if (steps.length === 0) return found;
    const reply = await this.atRest(steps, rest);
    if (reply.failed) throw new Error(reply.failed.error);
    const read = steps.map((_, i) => clearanceOf({ overlaps: (reply.results?.[i] as { interferences?: unknown } | undefined)?.interferences }).overlaps);
    return { ...found, overlaps: [...found.overlaps, ...read.flat()], ...(read.some((pair) => pair.length === 0) ? { incomplete: true as const } : {}) };
  }

  /**
   * Whether `joint.sweep` leaves pairs out: SolidCraft 0.77 skips those a file declares intended and does not say so, so
   * parts that only meet as a joint moves would pass unseen. A SolidCraft before 0.77 has no such list and skips none.
   */
  private async sweepsSkipPairs(): Promise<boolean> {
    const reply = await this.batch([{ command: 'joint.list', params: {} }, { command: 'assembly.intended_contact.list', params: {} }], false).catch(() => null);
    const [listed, declared] = (reply?.results ?? []) as ({ joints?: unknown; contacts?: unknown } | undefined)[];
    const some = (value: unknown) => Array.isArray(value) && value.length > 0;
    return some(listed?.joints) && some(declared?.contacts);
  }

  /** The screw holes of the bodies a driver cannot reach for the body itself (screwReachSteps); a failed check names none. */
  private async screwReach(bodies: string[], rest: readonly JointDrive[]): Promise<NonNullable<ClearanceResult['screwBlocked']>> {
    const listed = await this.atRest([{ command: 'inspect.holes', params: {} }, { command: 'joint.list', params: {} }], rest);
    if (listed.failed) throw new Error(listed.failed.error);
    const holes = screwReachSteps(listed.results?.[0], bodies, listed.results?.[1]);
    const blocked = screwBlockedOf(holes, await this.reach(holes.map((hole) => ({ step: hole.step, against: hole.axis })), rest));
    // Right at the rim of a through hole it is mostly a nut's pocket: the screw comes from the other end, if that is free.
    const pockets = blocked.flatMap((found) => {
      const far = found.from < 0.01 ? holes.find((hole) => hole.body === found.body && hole.at === found.at)?.far : undefined;
      return far ? [{ found, far }] : [];
    });
    const ends = await this.reach(pockets.map(({ far }) => far), rest);
    const free = pockets.filter(({ found }, i) => ends[i] !== undefined && screwBlockedOf([found], [ends[i]]).length === 0).map(({ found }) => found);
    const left = blocked.filter((found) => !free.includes(found));
    // A bore open along its side (a cable clip's channel) takes no screw: its rim is no full circle at either end.
    const names = [...new Set(left.map((found) => found.body))];
    const read = names.length > 0 ? await this.atRest(names.map((body) => ({ command: 'model.edges', params: { body } })), rest) : undefined;
    return left.filter((found) => {
      const edges = read?.results?.[names.indexOf(found.body)];
      const hole = holes.find((item) => item.body === found.body && item.at === found.at);
      return !hole?.rims.every((rim) => openRim(edges, rim, hole.axis));
    });
  }

  /**
   * The answers of socket checks, each measured away from the material (`against`: the hole's direction into it). Where
   * another body lies flush on the hole, SolidCraft may take the way into the hole for the free one (0.77.0, measured on a
   * trolley with peg holes): such a check runs again with `flip`. A hole it cannot measure is undefined and stops no other.
   */
  private async reach(checks: readonly { step: Step; against: Vec3 }[], rest: readonly JointDrive[]): Promise<unknown[]> {
    const run = async (steps: readonly Step[]): Promise<unknown[]> => {
      const out: unknown[] = [];
      while (out.length < steps.length) {
        const reply = await this.atRest(steps.slice(out.length), rest);
        if (!reply.failed) return [...out, ...(reply.results ?? [])];
        console.warn('PartBuddy: a screw hole could not be checked', reply.failed.error);
        out.push(...(reply.results ?? []).slice(0, reply.failed.index), undefined);
      }
      return out;
    };
    const answers = await run(checks.map(({ step }) => step));
    const inward = checks.flatMap(({ against }, i) => {
      const direction = (answers[i] as { direction?: unknown } | undefined)?.direction;
      return isVec(direction) && direction[0] * against[0] + direction[1] * against[1] + direction[2] * against[2] > 0 ? [i] : [];
    });
    const turned = await run(inward.flatMap((i) => (checks[i] ? [{ ...checks[i].step, params: { ...checks[i].step.params, flip: true } }] : [])));
    inward.forEach((at, i) => (answers[at] = turned[i]));
    return answers;
  }
}

/**
 * Screw holes a driver cannot reach (2026-12-12): from the side each hole was drilled from, a cylinder 1.7 times the hole
 * across (an M3's 3.4 mm hole, a 5.8 mm head and driver) and `SCREW_REACH` long must stay clear of the hole's own body.
 * Other bodies do not count: a lid over an insert seat is where the screw comes through. Checked headless with
 * SolidCraft 0.62.0: a hole 3.5 mm from a wall clear, one under an overhang blocked 9 mm above its rim.
 * shortcut: a through hole a wall touches right at its rim passes as a nut's pocket when its other end is free.
 * shortcut: a screw's slot open to the part's edge passes as a channel; tell them apart by the bore's depth if one turns up.
 */
const SCREW_REACH = 30;
const SCREW_TOOL = 1.7;
/** At most this many holes a check, the first ones SolidCraft lists (each a measure of about half a second). */
const SCREW_HOLES = 30;

/** A hole of an `inspect.holes` answer: `axis` runs into the material, `depth` counts from the entry, `stages` is a profile of more than a recess. */
interface ListedHole {
  body?: unknown;
  center?: unknown;
  axis?: unknown;
  diameter?: unknown;
  depth?: unknown;
  through?: unknown;
  counterbore?: { diameter?: unknown };
  countersink?: { diameter?: unknown };
  stages?: unknown;
}

/** A screw hole with its socket check from the side it was drilled from, and from the other end of a through hole (`far`); `rims` are its circles there. */
interface ScrewHole {
  body: string;
  diameter: number;
  at: Vec3;
  axis: Vec3;
  step: Step;
  far?: { step: Step; against: Vec3 };
  rims: Rim[];
}

interface Rim {
  center: Vec3;
  diameter: number;
}

/**
 * The socket checks of the screw holes in an `inspect.holes` answer, with each hole's body and size. A bore on the line a
 * hinge turns about (`joint.list`) holds its pin, not a screw: the knuckles of a print-in-place hinge read as blocked
 * holes otherwise (website hinged box, 0.3.18: "A screw in the 3.8 mm hole of Lid cannot be reached", three times).
 */
export function screwReachSteps(result: unknown, bodies: readonly string[], joints?: unknown): ScrewHole[] {
  const holes = (result as { holes?: unknown } | null | undefined)?.holes;
  const axes = hingeAxes(joints);
  const out: ScrewHole[] = [];
  for (const hole of Array.isArray(holes) ? (holes as ListedHole[]) : []) {
    const body = name(hole.body);
    const { center, axis, diameter } = hole;
    if (!body || !bodies.includes(body) || !isVec(center) || !isVec(axis) || typeof diameter !== 'number' || !(diameter > 0) || diameter > SCREW_HOLE_MAX) continue;
    if (axes.some((line) => onLine(center, axis, line))) continue;
    // A point on the rim: the centre moved half the rim across, square to the axis. A recess or a chamfer makes the rim
    // wider than the hole, and SolidCraft refuses a point on no edge (0.77.0).
    const side = Math.abs(axis[2]) < 0.9 ? [-axis[1], axis[0], 0] : [1, 0, 0];
    const length = Math.hypot(side[0] ?? 0, side[1] ?? 0, side[2] ?? 0);
    const check = (depth: number, rim: number): Step => {
      const edge = center.map((value, i) => Number((value + (axis[i] ?? 0) * depth + ((side[i] ?? 0) / length) * (rim / 2)).toFixed(6)));
      return { command: 'inspect.socket_reach', params: { edge, diameter: Number((diameter * SCREW_TOOL).toFixed(3)), length: SCREW_REACH } };
    };
    const stages = Array.isArray(hole.stages) ? (hole.stages as { diameter?: unknown; end_diameter?: unknown }[]) : [];
    const size = (...values: unknown[]) => values.find((value): value is number => typeof value === 'number' && value > 0) ?? diameter;
    const rim = size(stages[0]?.diameter, hole.countersink?.diameter, hole.counterbore?.diameter);
    const end = size(stages.at(-1)?.end_diameter, stages.at(-1)?.diameter);
    const far = hole.through === true && typeof hole.depth === 'number' ? { step: check(hole.depth, end), against: [-axis[0], -axis[1], -axis[2]] as Vec3 } : undefined;
    const exit = far ? [{ center: center.map((value, i) => value + (axis[i] ?? 0) * (hole.depth as number)) as Vec3, diameter: end }] : [];
    out.push({ body, diameter, at: center, axis, step: check(0, rim), ...(far ? { far } : {}), rims: [{ center, diameter: rim }, ...exit] });
    if (out.length >= SCREW_HOLES) break;
  }
  return out;
}

/**
 * Whether a hole's rim is an arc with a gap, from a `model.edges` answer: the edges whose start, middle and end lie on the
 * circle add up to less than it. No edge found there says nothing, so the hole stays a screw's.
 */
function openRim(result: unknown, { center, diameter }: Rim, axis: Vec3): boolean {
  const edges = (result as { edges?: unknown } | null | undefined)?.edges;
  const onRim = (point: unknown) => {
    if (!isVec(point)) return false;
    const off = point.map((value, i) => value - (center[i] ?? 0)) as Vec3;
    return Math.abs(off[0] * axis[0] + off[1] * axis[1] + off[2] * axis[2]) < 0.01 && Math.abs(Math.hypot(...off) - diameter / 2) < 0.01;
  };
  const around = (Array.isArray(edges) ? (edges as { start?: unknown; mid?: unknown; end?: unknown; length?: unknown }[]) : [])
    .reduce((sum, edge) => sum + (typeof edge.length === 'number' && [edge.start, edge.mid, edge.end].every(onRim) ? edge.length : 0), 0);
  return around > 0 && around < 0.98 * Math.PI * diameter;
}

/** The lines the revolute joints of a `joint.list` answer turn about, at rest (frame_a: origin and z). */
function hingeAxes(result: unknown): { origin: Vec3; z: Vec3 }[] {
  const joints = (result as { joints?: unknown } | null | undefined)?.joints;
  return (Array.isArray(joints) ? (joints as { type?: unknown; frame_a?: { origin?: unknown; z?: unknown } }[]) : []).flatMap((joint) => {
    const { origin, z } = joint.frame_a ?? {};
    return joint.type === 'revolute' && isVec(origin) && isVec(z) ? [{ origin, z }] : [];
  });
}

/** Whether a hole's axis runs along a joint's line: parallel, and its centre within 0.1 mm of the line. */
function onLine(center: Vec3, axis: Vec3, line: { origin: Vec3; z: Vec3 }): boolean {
  const cross = (a: Vec3, b: Vec3) => Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  const length = Math.hypot(...line.z);
  if (!(length > 0) || cross(axis, line.z) > 1e-3 * Math.hypot(...axis) * length) return false;
  const off: Vec3 = [center[0] - line.origin[0], center[1] - line.origin[1], center[2] - line.origin[2]];
  return cross(off, line.z) / length < 0.1;
}

/** The holes whose own body blocks the driver, from the socket checks' answers in the same order. */
export function screwBlockedOf(holes: readonly { body: string; diameter: number; at: [number, number, number] }[], results: readonly unknown[]): NonNullable<ClearanceResult['screwBlocked']> {
  return holes.flatMap((hole, i) => {
    const blocked = (results[i] as { blocked?: unknown } | undefined)?.blocked;
    const own = Array.isArray(blocked) ? (blocked as { body?: unknown; from_mm?: unknown }[]).filter((item) => item.body === hole.body && typeof item.from_mm === 'number') : [];
    if (own.length === 0) return [];
    return [{ body: hole.body, diameter: hole.diameter, at: hole.at, from: Math.max(0, Math.min(...own.map((item) => item.from_mm as number))) }];
  });
}

/**
 * How close to its limit a contact must lie to be tried as a snap fit: a bead's way over a rim. Nearer than `REACHED` it
 * reached the limit anyway (the light's own rule), and nothing needs trying. Within the span it is a snap fit only when
 * what passes is no deeper than `SNAP_CATCH` (sweepJoints): the span says where to look, the overlap decides (audit D11).
 */
const SNAP_SPAN = { deg: 6, mm: 4 };
const REACHED = { deg: 0.5, mm: 0.1 };
/**
 * The deepest overlap a snap fit presses past (mm): the deeper catch of PartBuddy's own snaps, the bead of the closure
 * (`LIP.bead`, 0.5 mm proud) or the snap hook's catch less the room its arm stands off the wall (`SNAP.catch` − `SNAP.gap`,
 * 0.6 mm; mechanisms.ts). Measured with SolidCraft 0.40.1 on 2026-11-13: the template's hinged box 0.29 to 0.33 mm, a lid
 * pushed onto its base over a hook of snapSteps 0.600 mm from 10 to 1 mm before closed.
 * shortcut: a snap-fit block the user gave a deeper catch (`catchDepth` over 0.6 mm) reads as a stop near a limit; take
 * the catches of the design's own blocks into the rule if that turns up.
 */
export const SNAP_CATCH = Math.max(LIP.bead, snapHold());
/** How many stops near a limit one call of joint runs (up to 40, report.ts) tries as snap fits; the rest are reported and logged. */
export const SNAP_TRIES = 8;

/**
 * Where a snap fit is tried: just past the contact, at a quarter, half and three quarters of the way, and at the limit.
 * shortcut: a part in the way that is passed between two of these poses is not seen; the stop is then reported, as no
 * pose found the snap. Sample finer if a snap fit with a short way reads as a stop.
 */
export function snapPoses(stoppedAt: number, to: number, unit: unknown): number[] {
  const near = Math.sign(to - stoppedAt) * (unit === 'mm' ? REACHED.mm : REACHED.deg);
  const at = (value: number) => Math.round(value * 1e6) / 1e6;
  return [at(stoppedAt + near), ...[0.25, 0.5, 0.75].map((share) => at(stoppedAt + (to - stoppedAt) * share)), to];
}

/**
 * How deep two parts overlap in an `inspect.interference` answer (0.40.1: `{count, interferences: [{a, b, bbox, volume_mm3}]}`):
 * the thinnest side of the deepest overlap's box, 0 when they are free, null when the answer cannot be read.
 * shortcut: the box lies along the world axes, so an overlap that runs at a slant reads thicker than it is and is kept as
 * a stop; and its thinnest side is what is read, so a part thinner than a catch (a web of 0.5 mm, a pin of 0.4 mm) that
 * goes deep into another reads as a snap fit. Measure the overlap along the motion if either turns up.
 */
export function overlapDepth(result: unknown): number | null {
  const { count, interferences } = (result ?? {}) as { count?: unknown; interferences?: unknown };
  if (count === 0) return 0;
  if (!Array.isArray(interferences) || interferences.length === 0) return null;
  let deepest = 0;
  for (const item of interferences as { bbox?: { min?: unknown; max?: unknown } }[]) {
    const { min, max } = item.bbox ?? {};
    if (!isVec(min) || !isVec(max)) return null;
    deepest = Math.max(deepest, Math.min(max[0] - min[0], max[1] - min[1], max[2] - min[2]));
  }
  return deepest;
}

/** Whether a sweep that stopped at `stoppedAt` on its way to `to` stopped close enough to be a snap fit, if the limit's pose is free. */
export function snapSpan(stoppedAt: number, to: number, unit: unknown): boolean {
  const short = Math.abs(to - stoppedAt);
  return unit === 'mm' ? short > REACHED.mm && short <= SNAP_SPAN.mm : short > REACHED.deg && short <= SNAP_SPAN.deg;
}

/**
 * The seconds each `joint.sweep` of one call may take: about 20 s for the whole call, but 1 to 5 s for each run. A run that
 * starts where the parts already overlap takes over 1 s per pose (0.77.0, SolidCraft #36789: 160 s for a lid drawn into its
 * box), and every other command waits behind it. From a clear pose the same run takes 0.2 s.
 */
export const sweepBudget = (runs: number): number => Math.min(5, Math.max(1, 20 / runs));

/**
 * SolidCraft's answer of one `joint.sweep`: the stop when two parts made it, 'unmeasured' when the time ran out before any
 * did, null when it ran through or a limit or loop ended it.
 */
export function sweepStopOf(result: unknown): JointSweepResult[number] {
  const { stopped_at: stoppedAt, stopped_by: by, budget_exceeded: budget } = (result ?? {}) as { stopped_at?: unknown; stopped_by?: unknown; budget_exceeded?: unknown };
  const none = budget === true || by === 'budget' ? 'unmeasured' : null;
  if (typeof stoppedAt !== 'number' || !Number.isFinite(stoppedAt) || typeof by !== 'object' || by === null) return none;
  const { a, b, at } = by as { a?: unknown; b?: unknown; at?: unknown };
  const first = name(a);
  const second = name(b);
  return first && second && isVec(at) ? { stoppedAt, a: first, b: second, at } : none;
}

type Vec3 = [number, number, number];
const isVec = (value: unknown): value is Vec3 => Array.isArray(value) && value.length === 3 && value.every((item) => typeof item === 'number' && Number.isFinite(item));
const name = (value: unknown): string | null => (typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : null);

/** The widest hole taken for a screw's: an M12's coarse clearance, 13.5 mm (ISO 273). */
const SCREW_HOLE_MAX = 14;
/** Axes this close count as one line: SolidCraft's own default for a stack (`axis_tolerance`, mm). */
const SAME_LINE = 0.1;
/** Two holes meet along their axis when their ends lie this close: the layers of one stack touch (mm). */
const MEET = 0.5;

/**
 * Holes of two bodies that nearly line up, from `inspect.hole_stacks` (SolidCraft 0.49): two holes it found in no stack
 * (`lone`) whose axes run side by side, closer than the wider hole is across but not on one line, and whose ends meet
 * where the bodies touch. A screw through both does not pass. Anything odd in the answer is left out.
 */
export function offsetHolesOf(result: unknown): NonNullable<ClearanceResult['offsetHoles']> {
  const lone = (result as { lone?: unknown } | null | undefined)?.lone;
  const holes = (Array.isArray(lone) ? (lone as Record<string, unknown>[]) : []).flatMap((item) => {
    const body = name(item.body);
    const { at, axis, d_mm: diameter, depth_mm: depth } = item;
    if (!body || !isVec(at) || !isVec(axis) || typeof diameter !== 'number' || !(diameter > 0) || typeof depth !== 'number' || !(depth > 0)) return [];
    const length = Math.hypot(...axis);
    return length > 0 ? [{ body, at, axis: axis.map((value) => value / length) as Vec3, diameter, depth }] : [];
  });
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const pairs: NonNullable<ClearanceResult['offsetHoles']> = [];
  holes.forEach((one, i) => {
    for (const other of holes.slice(i + 1)) {
      if (other.body === one.body || Math.abs(dot(one.axis, other.axis)) < Math.cos(Math.PI / 180)) continue;
      const between = other.at.map((value, k) => value - (one.at[k] ?? 0)) as Vec3;
      const along = dot(between, one.axis);
      const offset = Math.hypot(...between.map((value, k) => value - along * (one.axis[k] ?? 0)));
      if (offset <= SAME_LINE || offset >= Math.max(one.diameter, other.diameter)) continue;
      // Each hole's span along the first one's axis: from its mouth to its bottom.
      const span = (hole: typeof one) => [dot(hole.at, one.axis), dot(hole.at, one.axis) + dot(hole.axis, one.axis) * hole.depth].sort((a, b) => a - b) as [number, number];
      const [a, b] = [span(one), span(other)];
      if (Math.max(a[0], b[0]) - Math.min(a[1], b[1]) > MEET) continue;
      const at = one.at.map((value, k) => Math.round(((value + (other.at[k] ?? 0)) / 2) * 1000) / 1000) as Vec3;
      pairs.push({ a: one.body, b: other.body, offset, diameter: Math.min(one.diameter, other.diameter), at });
    }
  });
  return pairs.slice(0, 100);
}

/** SolidCraft's answer of `inspect.clearance`, checked field by field; anything odd is left out. */
export function clearanceOf(result: unknown): ClearanceResult {
  const { overlaps, near, unchecked, intended } = (result ?? {}) as { overlaps?: unknown; near?: unknown; unchecked?: unknown; intended?: unknown };
  const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]).slice(0, 100) : []);
  // SolidCraft lists a mesh body as {a: name, b: null, reason: "mesh body: not checked"}; any other entry is a pair it
  // did not finish (its time budget ran out), so the measure is not whole (inspect.interference/clearance, 0.40.1).
  const entries = Array.isArray(unchecked) ? (unchecked as Record<string, unknown>[]) : [];
  const mesh = (item: Record<string, unknown>) => item.b === null && typeof item.reason === 'string' && item.reason.startsWith('mesh body');
  const left = [...new Set(entries.filter(mesh).flatMap((item) => name(item.a) ?? []))].slice(0, 200);
  // A pair declared intended without a shared volume (a gap, from a file of outside) is not measured as one of `near`.
  const declared = Array.isArray(intended) ? (intended as Record<string, unknown>[]) : [];
  const unread = declared.length > 100 || declared.some((item) => !name(item.a) || !name(item.b) || typeof item.volume_mm3 !== 'number');
  return {
    ...(left.length > 0 ? { unchecked: left } : {}),
    ...(unread || entries.some((item) => !mesh(item)) ? { incomplete: true as const } : {}),
    overlaps: list(overlaps).flatMap((item) => {
      const a = name(item.a);
      const b = name(item.b);
      const box = item.bbox as { min?: unknown; max?: unknown } | undefined;
      const volume = item.volume_mm3;
      if (!a || !b || typeof volume !== 'number' || !(volume >= 0) || !isVec(box?.min) || !isVec(box.max)) return [];
      return [{ a, b, volume, box: { min: box.min, max: box.max } }];
    }),
    near: list(near).flatMap((item) => {
      const a = name(item.a);
      const b = name(item.b);
      const distance = item.distance_mm;
      if (!a || !b || typeof distance !== 'number' || !(distance >= 0) || !isVec(item.from) || !isVec(item.to)) return [];
      return [{ a, b, distance, from: item.from, to: item.to }];
    }),
  };
}
