/// <reference lib="webworker" />
import { allBut, beforeEdit, checkScan, faceAt, facetsOf, filledHoles, finer, freeformAt, halvesOf, holesOf, insertRoom, insideLoop, isDesigned, isPutBack, keptPiece, leanOf, likelyTable, loosePieces, mainFaces, markedWith, movedScan, openSide, parseScan, parseScan3mf, planeAt, fittingPlace, pocketRoom, putBackBoxes, putBackOf, restorations, rightSized, scanDeviation, ScanError, scanHull, scanShell, ScanSurfaceTree, seatScan, sectionOf, seenInside, smallerScan, smoothAll, smoothPlace, sketchOf, standing, straight, tableAndRests, takenBack, toolOutline, trianglesRound, withoutTriangles, write3mf, writePly, writeStl, type Facets, type Freeform, type PutBackBox, type Restoration, type ScanBefore, type ScanCheck, type ScanDeviation, type ScanFace, type ScanFormat, type ScanMesh, type ScanPart, type ScanShell, type ScanSketch, type Seat, type SeatWish, type ShellOptions, type SmallerScan, type ToolOutline } from '@partbuddy/geometry';
import { Matrix4 } from 'three';

import type { FormAsk, ScanEntry } from '../../../shared/scan';
import { buffersOf } from '../scan/buffers';
import { prepareScan, scanSize, type PreparedScan } from '../scan/prepare';
import type { ScanStep } from '../state/store';

/**
 * Scans off the UI thread: millions of triangles take seconds to read and to build a search tree for. `read` keeps the
 * mesh here until it is dropped; `prepare` gives the view what it draws, once the unit is known. `table`, `loose`,
 * `lasso` and `others` mark triangles to take away, `cut` takes the marked ones, `stand` turns the scan to a clicked face, `straight`
 * without one, `undo` takes the last `cut`, `stand`, `straight` or `scale` back. `face` measures the face around a clicked place.
 * `hull` builds the fit hull to cut a pocket with, `room` measures the scan against the body it was cut out of.
 * `seat` finds where it sits in a holder that only bears it.
 * `deviation` measures how far it lies from the part rebuilt from it.
 * `smaller` thins the scan out for `export`, which writes it for other programs; the scan here stays as it is.
 * `freeform` follows a grip or another free form from a clicked place, as the rings to loft it through.
 * `sketch` turns a cut through the scan into lines and arcs. `faces` tells the assistant about the scan.
 */
export type ScanCall =
  | { call: 'read'; scan: string; bytes: Uint8Array; format: ScanFormat; part?: ScanEntry['part'] }
  | { call: 'prepare'; scan: string; scale: number }
  /** `onto`: what is found joins the triangles marked already, or is taken off them; without it the marking starts anew. */
  | { call: 'table' | 'loose'; scan: string; onto?: 'add' }
  | { call: 'lasso'; scan: string; view: number[]; loop: [number, number][]; onto?: 'add' | 'off' }
  /** Everything but the part at `point`, in place of what is marked already; with `onto` a piece marked so far is let be instead. */
  | { call: 'others'; scan: string; point: [number, number, number]; onto?: 'add' }
  | { call: 'cut' | 'undo' | 'write'; scan: string }
  | { call: 'stand'; scan: string; point: [number, number, number]; way: 'down' | 'front' }
  | { call: 'straight'; scan: string }
  /** Lays the scan where `pose` (column by column, from where its file puts it) says; no edit, and `write` leaves it out. */
  | { call: 'lay'; scan: string; pose: number[] }
  | { call: 'face'; scan: string; point: [number, number, number] }
  | { call: 'smaller'; scan: string; within: number }
  | { call: 'export'; scan: string; within: number; format: 'stl' | '3mf' }
  /** Takes an even layer off the surface, and brings it to scale. */
  | { call: 'scale'; scan: string; layer: number; scale: number }
  | { call: 'hull'; scan: string; clearance: number; opening: [number, number, number] | null }
  | { call: 'room'; scan: string; positions: Float32Array; index: Uint32Array; clearance: number }
  /** Which of these places lays the scan into a pocket of the body. */
  | { call: 'fits'; scan: string; positions: Float32Array; index: Uint32Array; poses: number[][] }
  /** Where the scan sits in a body; `lay` puts it there. */
  | ({ call: 'seat'; scan: string; positions: Float32Array; index: Uint32Array } & SeatWish)
  | { call: 'faces'; scan: string; most: number }
  | { call: 'restore'; scan: string; at: [number, number, number]; gap: number }
  /** Puts the proposal back that `restore` made last. */
  | { call: 'complete'; scan: string; proposal: number }
  | { call: 'sketch'; scan: string; axis: 0 | 1 | 2; at: number }
  | ({ call: 'freeform'; scan: string } & FormAsk)
  /** `form`: only of what that free form stands for. */
  | { call: 'deviation'; scan: string; positions: Float32Array; index: Uint32Array; most?: number; form?: FormAsk }
  /** A copy of the scan, for the worker that joins two. */
  | { call: 'fill'; scan: string }
  | { call: 'mesh'; scan: string }
  /** The two scans a file holds side by side. */
  | { call: 'halves'; scan: string }
  | { call: 'check'; scan: string }
  /** Takes what the scan and `others`, or its own halves, were joined to. */
  | { call: 'merged'; scan: string; others?: string[]; /** It becomes the whole with this, and was one side before. */ whole?: boolean; mesh: ScanMesh }
  /** The scan from above, `room` mm wider, for a drawer insert; `insertRoom` measures the room it got there, cut at `at`. */
  | { call: 'outline'; scan: string; room: number }
  | { call: 'insertRoom'; scan: string; positions: Float32Array; index: Uint32Array; at: number; offset: [number, number]; room: number }
  /** Makes an open scan a closed wall. */
  | ({ call: 'shell'; scan: string } & ShellOptions)
  /** Smooths what lies round a place or inside a loop drawn over the view, or all of it a little. */
  | { call: 'smooth'; scan: string; where: SmoothWhere }
  | { call: 'drop'; scan: string };
export type SmoothWhere = { point: [number, number, number]; radius: number } | { view: number[]; loop: [number, number][] } | null;
/** All triangles marked to go: the places of their corners, to draw over the scan, and how many separate pieces were found where counted. */
export interface ScanMarked {
  corners: Float32Array;
  pieces?: number;
  /** The clicked piece was marked and is no longer. */
  kept?: true;
}
/** A changed scan; `undo`: whether an earlier state is left; `unscaled`: the edit taken back was a `scale`; `unmerged`: it was joined with those scans; `parted`: and is one side again; `step`: the one of the guided panel it did; `putBack`: where it was completed. */
export type ScanEdited = PreparedScan & { undo: boolean; triangles: number; unscaled?: true; unmerged?: string[]; parted?: boolean; step?: ScanStep; putBack: PutBackBox[] };
/** A face of the scan and the places of its triangles' corners, to light it up. */
export type MeasuredFace = Omit<ScanFace, 'triangles'> & { corners: Float32Array; /** The share of it that was put back, not scanned. */ putBack: number };
export interface ScanAnswers {
  /** `parts`: what a 3MF offers to choose from. */
  read: { size: [number, number, number]; triangles: number; designed: boolean; parts: ScanPart[] };
  prepare: ScanEdited;
  /** Null where nothing is found; what was marked before stays. */
  table: ScanMarked | null;
  /** Null where the scan is one piece; none marked where the others are all large. */
  loose: ScanMarked | null;
  lasso: ScanMarked | null;
  others: ScanMarked | null;
  cut: ScanEdited;
  undo: ScanEdited;
  /** The scan as a PLY, to keep with the project. */
  write: Uint8Array;
  /** Null where the clicked face cannot stand that way. */
  stand: ScanEdited | null;
  /** Null where it stands straight already. */
  straight: ScanEdited | null;
  lay: ScanEdited;
  smaller: ScanSmaller;
  export: Uint8Array;
  /** Null where no plane, cylinder, sphere or cone fits. */
  face: (MeasuredFace & { designed: boolean }) | null;
  scale: ScanEdited;
  /** The corners of the triangles that follow the scan and of those closed over or filled, and the whole as an STL. */
  hull: { near: Float32Array; filled: Float32Array; stl: Uint8Array; step: number };
  /** `tight`: the corners of the scan's triangles with too little room. Null where the body lies nowhere near the scan. */
  room: { least: number; low: number; tight: Float32Array } | null;
  /** The place by its number in `poses`, and the share of the scan the body holds there. Null where it fits in none. */
  fits: { motion: number; held: number } | null;
  /** `pose` as `lay` takes it. Null where it comes to rest nowhere near. */
  seat: (Omit<Seat, 'motion'> & { pose: number[] }) | null;
  /** What may have broken off at the clicked place: each piece's corners to show, and the piece as an STL. */
  restore: (Pick<Restoration, 'source' | 'join'> & { corners: Float32Array; stl: Uint8Array })[];
  complete: ScanEdited;
  /** The largest faces, without their triangles, and the side that was not scanned. */
  faces: { faces: ReturnType<typeof mainFaces>; open: ReturnType<typeof openSide>; designed: boolean; lean: number };
  /** The cut as closed loops of lines and arcs; `putBack`: the boxes of the outlines there that were not scanned. */
  sketch: ScanSketch & { designed: boolean; putBack: { min: [number, number]; max: [number, number] }[] };
  /** `corners`: the surface to expect. Null where no closed outline runs round the place, or too little is left of the stretch. */
  freeform: (Pick<Freeform, 'rings' | 'length' | 'from' | 'to' | 'ends' | 'bridged'> & { corners: Float32Array; usual: number; worst: ScanDeviation['worst']; designed: boolean }) | null;
  /** Null where the body lies nowhere near the scan. */
  deviation: ScanDeviation | null;
  /** How many holes were filled and how wide the widest was (mm); null where there is none. `open`: a side that was not scanned stays open. */
  fill: { edited: ScanEdited | null; holes: number; widest: number; open: boolean };
  mesh: ScanMesh;
  halves: [ScanMesh, ScanMesh] | null;
  /** Null for a model someone designed: nothing of it was scanned. */
  check: ScanCheck | null;
  merged: ScanEdited;
  outline: ToolOutline | null;
  insertRoom: ScanAnswers['room'];
  /** `most`: the furthest any place was moved, in mm. Null where there is nothing of the scan. */
  smooth: { edited: ScanEdited; most: number } | null;
  /** Null for a scan without a rim. */
  shell: { edited: ScanEdited; least: ScanShell['least'] } | null;
  drop: null;
}
export type ScanRequest = ScanCall & { id: number };
export type ScanResponse = { id: number; ok: true; result: ScanAnswers[ScanCall['call']] } | { id: number; ok: false; message: string; reason: ScanError['reason'] | null };

const scope = self as unknown as DedicatedWorkerGlobalScope;
/** How many edits that keep a copy of the triangles or corners can be taken back; one that moved few corners keeps only those and does not count. */
const UNDO = 5;
/** What taking an edit back has to tell besides the scan. */
type EditNote = Pick<ScanEdited, 'unscaled' | 'unmerged' | 'parted' | 'step'>;
/** The scan thinned out: how many triangles are left, and how far (mm) it then lies off, for 95 % of its corners and at the worst. */
export interface ScanSmaller {
  triangles: number;
  usual: number;
  most: number;
}

interface Loaded {
  mesh: ScanMesh;
  /** The mesh of a CAD program, not a scan. */
  designed: boolean;
  /** Worked out with the first call that needs them. */
  facets: Facets | null;
  marked: Uint32Array | null;
  /** The table it may stand on, once a click asked for it. */
  table?: Uint32Array | null | undefined;
  /** The last proposals for what broke off. */
  restored: Restoration[];
  /** The scan thinned out last. */
  smaller: (SmallerScan & { within: number }) | null;
  /** `pose`: where the scan lay then. */
  earlier: ({ before: ScanBefore; pose: Matrix4 } & EditNote)[];
  /** Where it lies now, from where its file puts it. */
  pose: Matrix4;
  /** For its free forms, and the last of them. */
  surface?: ScanSurfaceTree | undefined;
  form?: { key: string; form: Freeform | null } | undefined;
}
const scans = new Map<string, Loaded>();

function loadedOf(scan: string): Loaded {
  const loaded = scans.get(scan);
  if (!loaded) throw new Error('the scan is not loaded');
  return loaded;
}

/** `mesh`, which lies as `from` says, as it lies with `to`. */
const laid = (mesh: ScanMesh, from: Matrix4, to: Matrix4): ScanMesh => (from.equals(to) ? mesh : movedScan(mesh, to.clone().multiply(from.clone().invert())));

function show(loaded: Loaded, mesh: ScanMesh): Answer {
  loaded.mesh = mesh;
  loaded.facets = null;
  loaded.marked = null;
  loaded.table = undefined;
  loaded.restored = [];
  loaded.smaller = null;
  loaded.surface = undefined;
  loaded.form = undefined;
  const prepared = prepareScan(mesh);
  const { positions, normals, colors, tree } = prepared;
  return {
    result: { ...prepared, undo: loaded.earlier.length > 0, triangles: mesh.index.length / 3, putBack: putBackBoxes(mesh) },
    transfer: [positions.buffer, normals.buffer, ...(colors ? [colors.buffer] : []), ...tree.roots, ...(tree.index ? [tree.index.buffer] : [])],
  };
}

function edit(loaded: Loaded, mesh: ScanMesh, note: EditNote = {}): Answer {
  if (mesh.index.length === 0) throw new ScanError('empty');
  loaded.earlier.push({ before: beforeEdit(loaded.mesh, mesh), pose: loaded.pose, ...note });
  const copies = loaded.earlier.flatMap(({ before }, i) => ('mesh' in before ? [i] : []));
  loaded.earlier.splice(0, (copies.at(-UNDO - 1) ?? -1) + 1);
  return show(loaded, mesh);
}

/** The scan thinned out to `within` mm, made once and kept until it changes. */
async function smallerOf(loaded: Loaded, within: number): Promise<SmallerScan> {
  if (loaded.smaller?.within !== within) loaded.smaller = { within, ...(await smallerScan(loaded.mesh, within)) };
  return loaded.smaller;
}

function formOf(loaded: Loaded, { point, axis, from, to, calm }: FormAsk): Freeform | null {
  const key = JSON.stringify([point, axis, from, to, calm]);
  if (loaded.form?.key !== key) {
    const surface = (loaded.surface ??= new ScanSurfaceTree(loaded.mesh));
    const near = surface.near(point, OFF_SCAN);
    const options = { ...(axis === null ? {} : { axis }), ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }), ...(calm ? { calm } : {}) };
    loaded.form = { key, form: near && freeformAt(surface, near.at, surface.cornerNormal(surface.corner(near.triangle, 0)), options) };
  }
  return loaded.form.form;
}

function mark(loaded: Loaded, triangles: Uint32Array | undefined, onto: 'add' | 'off' | undefined, pieces?: number): Answer {
  if (!onto) loaded.marked = null;
  if (!triangles || (triangles.length === 0 && pieces === undefined)) return { result: null };
  loaded.marked = markedWith(loaded.mesh.index.length / 3, loaded.marked, triangles, onto ?? 'add');
  const corners = cornersOf(loaded.mesh, loaded.marked);
  return { result: { corners, ...(pieces === undefined ? {} : { pieces }) }, transfer: [corners.buffer] };
}

function cornersOf({ positions, index }: ScanMesh, triangles: Uint32Array): Float32Array {
  const corners = new Float32Array(triangles.length * 9);
  triangles.forEach((t, i) => {
    for (let k = 0; k < 3; k += 1) {
      const v = (index[t * 3 + k] ?? 0) * 3;
      const at = i * 9 + k * 3;
      corners[at] = positions[v] ?? 0;
      corners[at + 1] = positions[v + 1] ?? 0;
      corners[at + 2] = positions[v + 2] ?? 0;
    }
  });
  return corners;
}

const copyOf = ({ positions, index, colors }: ScanMesh): ScanMesh => ({ positions: positions.slice(), index: index.slice(), colors: colors?.slice() ?? null });

interface Answer {
  result: ScanAnswers[ScanCall['call']];
  transfer?: ArrayBufferLike[];
}

const edge = (points: [number, number][], most: typeof Math.min): [number, number] => [points.reduce((all, [u]) => most(all, u), points[0]?.[0] ?? 0), points.reduce((all, [, v]) => most(all, v), points[0]?.[1] ?? 0)];

/** Holes up to twice this wide (mm) are closed in a hull. */
const BRIDGE = 6;
/** A place named for a free form may lie this far (mm) off the scan. */
const OFF_SCAN = 5;

async function answer(request: ScanCall): Promise<Answer> {
  switch (request.call) {
    case 'read': {
      const { mesh, parts } = request.format === '3mf' ? parseScan3mf(request.bytes, request.part) : { mesh: parseScan(request.bytes, request.format), parts: [] };
      const designed = mesh.colors === null && isDesigned(mesh);
      scans.set(request.scan, { mesh, designed, facets: null, marked: null, restored: [], smaller: null, earlier: [], pose: new Matrix4() });
      return { result: { size: scanSize(mesh), triangles: mesh.index.length / 3, designed, parts } };
    }
    case 'prepare': {
      const loaded = loadedOf(request.scan);
      const { mesh } = loaded;
      const scaled = request.scale === 1 ? mesh : { ...mesh, positions: mesh.positions.map((value) => value * request.scale) };
      return show(loaded, loaded.designed ? finer(scaled) : scaled);
    }
    case 'table': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      return mark(loaded, tableAndRests(loaded.mesh, loaded.facets, Math.hypot(...scanSize(loaded.mesh))) ?? undefined, request.onto);
    }
    case 'loose': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const { triangles, pieces, whole } = loosePieces(loaded.mesh, loaded.facets);
      return mark(loaded, whole ? undefined : triangles, request.onto, pieces);
    }
    case 'others': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      if (loaded.table === undefined) loaded.table = likelyTable(loaded.mesh, loaded.facets)?.triangles ?? null;
      const others = allBut(loaded.mesh, loaded.facets, request.point, loaded.table);
      const kept = request.onto && loaded.marked && keptPiece(loaded.mesh.index.length / 3, loaded.marked, others);
      if (!kept) return mark(loaded, others, others.length === 0 ? 'add' : undefined);
      loaded.marked = kept;
      const corners = cornersOf(loaded.mesh, kept);
      return { result: { corners, kept: true }, transfer: [corners.buffer] };
    }
    case 'lasso': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      return mark(loaded, insideLoop(loaded.facets, request.view, request.loop), request.onto);
    }
    case 'cut': {
      const loaded = loadedOf(request.scan);
      if (!loaded.marked?.length) throw new Error('nothing is marked to take away');
      return edit(loaded, withoutTriangles(loaded.mesh, loaded.marked), { step: 'clean' });
    }
    case 'stand': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const plane = planeAt(loaded.facets, request.point);
      const by: Matrix4 | null = plane && standing(loaded.mesh, plane, request.way);
      return by ? edit(loaded, movedScan(loaded.mesh, by), { step: 'stand' }) : { result: null };
    }
    case 'straight': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const by = await straight(loaded.mesh, loaded.facets);
      const still = new Matrix4().elements.every((value, i) => Math.abs((by.elements[i] ?? 0) - value) < 0.001);
      return still ? { result: null } : edit(loaded, movedScan(loaded.mesh, by), { step: 'stand' });
    }
    case 'lay': {
      const loaded = loadedOf(request.scan);
      const [from, to] = [loaded.pose, new Matrix4().fromArray(request.pose)];
      loaded.pose = to;
      return show(loaded, laid(loaded.mesh, from, to));
    }
    case 'undo': {
      const loaded = loadedOf(request.scan);
      const last = loaded.earlier.pop();
      if (!last) throw new Error('nothing to take back');
      const { before, pose, ...note } = last;
      const { result, transfer } = show(loaded, laid(takenBack(laid(loaded.mesh, loaded.pose, pose), before), pose, loaded.pose));
      return { result: { ...(result as ScanEdited), ...note }, ...(transfer ? { transfer } : {}) };
    }
    case 'face': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const face = faceAt(loaded.mesh, loaded.facets, request.point);
      if (!face) return { result: null };
      const { triangles, ...rest } = face;
      const corners = cornersOf(loaded.mesh, triangles);
      return { result: { ...rest, designed: loaded.designed, corners, putBack: triangles.reduce((sum, t) => sum + Number(isPutBack(loaded.mesh, t)), 0) / triangles.length }, transfer: [corners.buffer] };
    }
    case 'scale': {
      const loaded = loadedOf(request.scan);
      return edit(loaded, rightSized(loaded.mesh, request), { unscaled: true });
    }
    case 'hull': {
      const { mesh, step, filled: closed } = await scanHull(loadedOf(request.scan).mesh, { clearance: request.clearance, opening: request.opening, bridge: BRIDGE });
      const apart = new Set(closed);
      const near = cornersOf(mesh, Uint32Array.from({ length: mesh.index.length / 3 }, (_, i) => i).filter((i) => !apart.has(i)));
      const filled = cornersOf(mesh, closed);
      const stl = writeStl(mesh);
      return { result: { near, filled, stl, step }, transfer: [near.buffer, filled.buffer, stl.buffer] };
    }
    case 'room': {
      const { mesh } = loadedOf(request.scan);
      const room = pocketRoom(mesh, request, request.clearance);
      if (!room) return { result: null };
      const tight = cornersOf(mesh, room.tight);
      return { result: { ...room, tight }, transfer: [tight.buffer] };
    }
    case 'fits': {
      const { mesh, pose } = loadedOf(request.scan);
      const back = pose.clone().invert();
      return { result: fittingPlace(mesh, request, request.poses.map((to) => new Matrix4().fromArray(to).multiply(back))) };
    }
    case 'seat': {
      const { mesh, pose } = loadedOf(request.scan);
      const seat = seatScan(mesh, request, request);
      if (!seat) return { result: null };
      const { motion, ...rest } = seat;
      return { result: { ...rest, pose: motion.multiply(pose).toArray() } };
    }
    case 'outline':
      return { result: toolOutline(loadedOf(request.scan).mesh, request.room) };
    case 'insertRoom': {
      const { mesh } = loadedOf(request.scan);
      const room = insertRoom(mesh, request, request.at, request.offset, request.room);
      if (!room) return { result: null };
      const tight = cornersOf(mesh, room.tight);
      return { result: { ...room, tight }, transfer: [tight.buffer] };
    }
    case 'smooth': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      const { mesh, facets } = loaded;
      const { where } = request;
      const place = !where ? null : 'point' in where ? trianglesRound(mesh, facets, where.point, where.radius) : seenInside(mesh, facets, where.view, where.loop);
      // As wide as a circle of that area; over a large place, patches of 8 mm tell enough.
      const round = place ? Math.sqrt(place.reduce((sum, t) => sum + (facets.area[t] ?? 0), 0) / Math.PI) : 0;
      const made = place ? smoothPlace(mesh, facets, place, where && 'point' in where ? where.radius : Math.max(1, Math.min(8, round))) : smoothAll(mesh, facets);
      if (!made) return { result: null };
      const { result, transfer } = edit(loaded, made.mesh);
      return { result: { edited: result as ScanEdited, most: made.most }, ...(transfer ? { transfer } : {}) };
    }
    case 'shell': {
      const loaded = loadedOf(request.scan);
      const shell = scanShell(loaded.mesh, request);
      if (!shell) return { result: null };
      const { result, transfer } = edit(loaded, shell.mesh);
      return { result: { edited: result as ScanEdited, least: shell.least }, ...(transfer ? { transfer } : {}) };
    }
    case 'faces': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      return { result: { faces: mainFaces(loaded.mesh, loaded.facets, request.most), open: openSide(loaded.facets), designed: loaded.designed, lean: loaded.designed ? 0 : await leanOf(loaded.mesh, loaded.facets) } };
    }
    case 'restore': {
      const loaded = loadedOf(request.scan);
      loaded.restored = await restorations(loaded.mesh, request.at, request.gap);
      const result = loaded.restored.map(({ source, join, piece }) => ({ source, join, corners: cornersOf(piece, Uint32Array.from({ length: piece.index.length / 3 }, (_, i) => i)), stl: writeStl(piece) }));
      return { result, transfer: result.flatMap(({ corners, stl }) => [corners.buffer, stl.buffer]) };
    }
    case 'complete': {
      const loaded = loadedOf(request.scan);
      const chosen = loaded.restored[request.proposal];
      if (!chosen) throw new Error('nothing is proposed to put back');
      return edit(loaded, chosen.complete());
    }
    case 'sketch': {
      const { mesh, designed } = loadedOf(request.scan);
      const part = putBackOf(mesh);
      const putBack = part ? sectionOf(part, request.axis, request.at).filter(({ length }) => length > 1).map(({ points }) => ({ min: edge(points, Math.min), max: edge(points, Math.max) })) : [];
      return { result: { ...sketchOf(sectionOf(mesh, request.axis, request.at)), designed, putBack } };
    }
    case 'freeform': {
      const loaded = loadedOf(request.scan);
      const form = formOf(loaded, request);
      if (!form) return { result: null };
      const { rings, length, from, to, ends, bridged, mesh, off } = form;
      const corners = cornersOf({ ...mesh, colors: null }, Uint32Array.from({ length: mesh.index.length / 3 }, (_, i) => i));
      return { result: { rings, length, from, to, ends, bridged, corners, usual: off?.usual ?? 0, worst: off?.worst ?? [], designed: loaded.designed }, transfer: [corners.buffer] };
    }
    case 'deviation': {
      const loaded = loadedOf(request.scan);
      const part = request.form && formOf(loaded, request.form)?.part;
      const deviation = scanDeviation(part ? { positions: loaded.mesh.positions, index: part } : loaded.mesh, request, request.most);
      return { result: deviation, ...(deviation ? { transfer: [deviation.off.buffer] } : {}) };
    }
    case 'fill': {
      const loaded = loadedOf(request.scan);
      const { holes, open } = holesOf(loaded.mesh);
      const told = { holes: holes.length, widest: holes[0]?.width ?? 0, open: open > 0 };
      if (holes.length === 0) return { result: { edited: null, ...told } };
      const { result, transfer } = edit(loaded, filledHoles(loaded.mesh, holes), { step: 'fill' });
      return { result: { edited: result as ScanEdited, ...told }, ...(transfer ? { transfer } : {}) };
    }
    case 'mesh': {
      const mesh = copyOf(loadedOf(request.scan).mesh);
      return { result: mesh, transfer: buffersOf(mesh) };
    }
    case 'halves': {
      const loaded = loadedOf(request.scan);
      loaded.facets ??= facetsOf(loaded.mesh);
      // Both share the corners of the loaded scan, which stays here.
      const halves = halvesOf(loaded.mesh, loaded.facets)?.map(copyOf) as [ScanMesh, ScanMesh] | undefined;
      return { result: halves ?? null, ...(halves ? { transfer: halves.flatMap(buffersOf) } : {}) };
    }
    case 'check': {
      const loaded = loadedOf(request.scan);
      if (loaded.designed) return { result: null };
      loaded.facets ??= facetsOf(loaded.mesh);
      return { result: checkScan(loaded.mesh, loaded.facets) };
    }
    case 'merged':
      return edit(loadedOf(request.scan), request.mesh, request.others === undefined ? { step: 'clean' } : { unmerged: request.others, parted: request.whole ?? false, step: 'merge' });
    case 'smaller': {
      const { mesh, usual, most } = await smallerOf(loadedOf(request.scan), request.within);
      return { result: { triangles: mesh.index.length / 3, usual, most } };
    }
    case 'export': {
      const loaded = loadedOf(request.scan);
      const mesh = request.within > 0 ? (await smallerOf(loaded, request.within)).mesh : loaded.mesh;
      const bytes = request.format === 'stl' ? writeStl(mesh) : write3mf(mesh);
      return { result: bytes, transfer: [bytes.buffer] };
    }
    case 'write': {
      const { mesh, pose } = loadedOf(request.scan);
      const bytes = writePly(laid(mesh, pose, new Matrix4()));
      return { result: bytes, transfer: [bytes.buffer] };
    }
    case 'drop':
      scans.delete(request.scan);
      return { result: null };
  }
}

async function handle(event: MessageEvent<ScanRequest>): Promise<void> {
  const { id } = event.data;
  try {
    const { result, transfer = [] } = await answer(event.data);
    const response: ScanResponse = { id, ok: true, result };
    scope.postMessage(response, transfer as Transferable[]);
  } catch (error) {
    const response: ScanResponse = { id, ok: false, message: error instanceof Error ? error.message : String(error), reason: error instanceof ScanError ? error.reason : null };
    scope.postMessage(response);
  }
}

// One call after the other: a hull waits for its WebAssembly, and nothing may change the scan meanwhile.
let last = Promise.resolve();
scope.onmessage = (event: MessageEvent<ScanRequest>) => {
  last = last.then(() => handle(event));
};
