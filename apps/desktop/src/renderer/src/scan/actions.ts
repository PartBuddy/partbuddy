import { betweenFaces, DEVIATION_FAR, faceMarks, insertPlan, type FaceMark, type Oversize, type SizeCheck } from '@partbuddy/geometry';
import { Box3, BufferAttribute, BufferGeometry, Sphere } from 'three';
import type { TFunction } from 'i18next';

import type { FormAsk, ScanControl } from '../../../shared/scan';
import { platform } from '../platform';
import { SCAN_STEPS, useStudio, type BodyModel, type Notice, type ScanCut, type ScanDoing, type ScanGuideState, type ScanInsert, type ScanMark, type ScanRestore, type ScanStep, type StudioState } from '../state/store';
import { failureNotice } from '../ui/failure';
import { waiting } from '../ui/waiting';
import type { ScanAnswers, ScanCall, ScanEdited, ScanSmaller } from '../workers/scan.worker';
import { stopMerging } from './mergeWorker';
import { scanGeometry } from './prepare';
import { askScanWorker, endScanWorker, ScanGone } from './worker';

/** Takes the fit hull and the measured room off the view. */
export function dropHull(): void {
  const { scanHull, scanRoom } = useStudio.getState();
  scanHull?.near.dispose();
  scanHull?.filled?.dispose();
  scanRoom?.tight?.dispose();
  useStudio.setState({ scanHull: null, scanRoom: null });
}

function dropProposals(): void {
  for (const { geometry } of useStudio.getState().scanRestore?.proposals ?? []) geometry.dispose();
  useStudio.setState({ scanRestore: null });
}

function dropForm(): void {
  useStudio.getState().scanForm?.geometry.dispose();
  useStudio.setState({ scanForm: null });
}

/** Puts the other scan back to its own place; what is still worked out for it ends. */
function dropMerge(): void {
  if (useStudio.getState().scanMerge === null) return;
  stopMerging();
  useStudio.setState((state) => ({ scanMerge: null, scans: state.scans.map((scan) => (scan.placed ? { ...scan, placed: undefined } : scan)) }));
}

/** Lets everything be that was marked to go; the lasso stays. */
export function dropMark(): void {
  for (const { geometry } of useStudio.getState().scanMark?.parts ?? []) geometry.dispose();
  useStudio.setState({ scanMark: null });
}

/** Takes the marks and measured faces off a scan and puts its tool away. */
export function leaveScanTools(): void {
  const { scanFaces } = useStudio.getState();
  dropHull();
  dropProposals();
  dropForm();
  dropMerge();
  dropMark();
  for (const { geometry } of scanFaces) geometry.dispose();
  useStudio.setState({ scanTool: null, scanFaces: [], scanCut: null, scanCompared: null, scanInsert: null, scanWall: null });
}

export function setGuide(change: Partial<ScanGuideState>): void {
  useStudio.setState(({ scanGuide }) => ({ scanGuide: { ...scanGuide, ...change } }));
}

/** Tells the guided panel what was just done to a scan, by whichever tool, so it can offer to take it back. */
function noteDone(step: ScanStep, scan: string): void {
  const { did, done } = useStudio.getState().scanGuide;
  setGuide({ did: { step, ids: did?.step === step ? [...did.ids, scan] : [scan] }, done: [...new Set([...done, step])] });
}

/** With its box and sphere: three works the sphere out while it draws, which held the window up for half a second over a marked table. */
function lit(corners: Float32Array): BufferGeometry {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(corners, 3));
  geometry.boundingBox = new Box3().setFromArray(corners);
  geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new Sphere());
  return geometry;
}

const openProject = () => {
  const { model } = useStudio.getState();
  return model.status === 'ready' ? model.documentId : null;
};

const revisionNow = () => {
  const { model } = useStudio.getState();
  return model.status === 'ready' ? model.revision : null;
};

type Say = (notice: Notice) => void;
/** The last notice of a piece of work; it goes with its project: SolidCraft may refuse something just before another one shows. */
let said: { notice: Notice; project: string | null } | null = null;

/**
 * Runs one piece of work on a scan at a time, `doing` says what (ScanReading.tsx); a failure shows as a notice. `say` shows
 * one too, both only while the project the work belongs to is open: for what comes after SolidCraft worked on something.
 */
export async function work(t: TFunction, doing: ScanDoing, run: (say: Say) => Promise<void>): Promise<void> {
  if (useStudio.getState().scanBusy) return;
  const project = openProject();
  const say: Say = (notice) => {
    if (openProject() !== project) return;
    said = { notice, project };
    useStudio.getState().setNotice(notice);
  };
  const { scanGuide: before } = useStudio.getState();
  try {
    await busy(doing, () => run(say));
    if (openProject() !== project) return;
    // The panel, or the tool in it, was put away meanwhile: what was worked out for it would stay in the view with nothing to take it off.
    const { open: shown, tool } = useStudio.getState().scanGuide;
    if ((before.open && !shown) || (before.tool !== null && tool === null)) leaveScanTools();
  } catch (error) {
    if (!(error instanceof ScanGone)) say(failureNotice(error, t));
  }
}

/** The last piece of work begun; one of a project closed since no longer says when the scans are free. */
let turn = 0;

export async function busy<T>(scanDoing: ScanDoing, run: () => Promise<T>): Promise<T> {
  turn += 1;
  const mine = turn;
  useStudio.setState({ scanBusy: true, scanDoing });
  try {
    return await run();
  } finally {
    if (turn === mine) useStudio.setState({ scanBusy: false });
  }
}

/** Ends what is worked out for the scans of a project that is closed: the next one's need not wait for it. */
export function endWork(): void {
  turn += 1;
  endScanWorker();
  leaveScanTools();
  if (said && said.project !== openProject() && useStudio.getState().notice === said.notice) useStudio.getState().setNotice(null);
  useStudio.setState({ scanBusy: false, scanCutting: null });
}

/** Holds the window open for the moment an edit on screen takes to be written; closed meanwhile, it says so and goes right after. */
async function beforeClosing(write: () => Promise<void>): Promise<void> {
  const asked = { closing: false };
  const writing = write();
  const hold = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    // Long where the assistant has the worker busy. A failure is told by whoever began the edit.
    if (!asked.closing) waiting(writing, 'scanWrite').catch(() => undefined);
    asked.closing = true;
  };
  window.addEventListener('beforeunload', hold);
  try {
    await writing;
  } finally {
    window.removeEventListener('beforeunload', hold);
    if (asked.closing) window.close();
  }
}

/** Shows an edited scan and keeps it with the project; `step`: the one of the guided panel it did, `joined`: the scans it holds now. */
export async function show(id: string, edited: ScanEdited, step: ScanStep | null = null, joined: string[] = []): Promise<void> {
  const before = useStudio.getState().scans.find((scan) => scan.id === id);
  if (!before) throw new ScanGone();
  const { undo, triangles, putBack } = edited;
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, geometry: scanGeometry(edited), undo, triangles, putBack, edited: true, check: undefined } : scan)) }));
  before.geometry?.dispose();
  leaveScanTools();
  await beforeClosing(async () => platform().scans.keep(id, await askScanWorker({ call: 'write', scan: id })));
  // Even where another project was opened meanwhile: with the joined scan kept and these shown, joining would be offered again.
  for (const one of joined) await platform().scans.show(one, false);
  if (!useStudio.getState().scans.some((scan) => scan.id === id)) throw new ScanGone();
  void checkScan(id);
  // After an edit of another kind, taking back would take that one back and not what the panel names.
  if (step) noteDone(step, id);
  else setGuide({ did: null });
}

/** Looks what the scan as it is now lacks, for the guided panel. */
export async function checkScan(id: string): Promise<void> {
  const geometry = useStudio.getState().scans.find((scan) => scan.id === id)?.geometry;
  const check = await askScanWorker({ call: 'check', scan: id }).catch((error: unknown) => {
    console.warn('PartBuddy: the scan was not checked', error);
    return null;
  });
  // One edited meanwhile is checked again.
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id && scan.geometry === geometry ? { ...scan, check } : scan)) }));
}

/**
 * Marks what `table`, `loose` or a lasso would take away, beside what is marked already, or with `off` less of that; `others`,
 * all but the part clicked, instead of it, or without a marked piece clicked. Nothing is changed until `cutMarked`. After `loose` a click can name the part.
 */
export function markScan(id: string, call: { call: 'table' | 'loose' } | { call: 'others'; point: [number, number, number] } | { call: 'lasso'; view: number[]; loop: [number, number][]; onto: 'add' | 'off' }, t: TFunction): Promise<void> {
  return work(t, 'mark', async () => {
    const { scanMark: before, scanTool } = useStudio.getState();
    if (!before && scanTool !== 'lasso' && scanTool !== 'loose') leaveScanTools();
    const { onto, ...rest } = { onto: 'add' as const, ...call };
    const marked = await askScanWorker({ ...rest, scan: id, ...(before?.parts.some(({ scan }) => scan === id) ? { onto } : {}) } as Extract<ScanCall, { call: 'table' | 'loose' | 'lasso' | 'others' }>);
    // Taken out, or discarded, while the worker was at it.
    if (useStudio.getState().scanMark !== before || !useStudio.getState().scans.some((scan) => scan.id === id)) return;
    if (!marked) {
      useStudio.getState().setNotice({ tone: 'info', text: t(`scan.nothing.${call.call}`) });
      return;
    }
    if (call.call === 'loose') useStudio.setState({ scanTool: 'loose', measuring: false });
    for (const part of before?.parts ?? []) if (part.scan === id) part.geometry.dispose();
    const parts = [...(before?.parts ?? []).filter(({ scan }) => scan !== id), ...(marked.corners.length > 0 ? [{ scan: id, geometry: lit(marked.corners) }] : [])];
    if (parts.length === 0) {
      useStudio.setState({ scanMark: null });
      return;
    }
    // Marked in several ways: only how much it is can be said.
    const what = marked.kept || (before && before.what !== call.call && call.call !== 'others') ? 'lasso' : call.call;
    useStudio.setState({ scanMark: { parts, what, pieces: marked.pieces ?? null, ...(before?.guided ? { guided: true } : {}) } });
  });
}

/** The same for the guided panel, in several scans at once. */
export function markScans(ids: string[], call: 'table' | 'loose', t: TFunction): Promise<void> {
  return work(t, 'mark', async () => {
    leaveScanTools();
    const parts: ScanMark['parts'] = [];
    let pieces = 0;
    for (const scan of ids) {
      const marked = await askScanWorker({ call, scan });
      if (!marked || marked.corners.length === 0) continue;
      parts.push({ scan, geometry: lit(marked.corners) });
      pieces += marked.pieces ?? 0;
    }
    if (parts.length > 0) useStudio.setState({ scanMark: { parts, what: call, pieces, guided: true } });
    else useStudio.getState().setNotice({ tone: 'info', text: t(`scan.nothing.${call}`) });
  });
}

/** Takes away what is marked, in one scan after the other. */
export function cutMarked(t: TFunction): Promise<void> {
  return work(t, 'cut', async () => {
    const { scanTool, scanMark, treeSelection: before } = useStudio.getState();
    const parts = scanMark?.parts ?? [];
    try {
      for (const [i, { scan }] of parts.entries()) {
        // Taken out while the one before was at it.
        if (!useStudio.getState().scans.some(({ id }) => id === scan)) continue;
        useStudio.setState({ scanCutting: { n: i + 1, count: parts.length } });
        await show(scan, await askScanWorker({ call: 'cut', scan }), 'clean');
      }
    } finally {
      useStudio.setState({ scanCutting: null });
    }
    // The lasso stays for what is to go next.
    if (scanTool === 'lasso' && useStudio.getState().treeSelection === before) useStudio.setState({ scanTool });
  });
}

/** What the scan comes to with about `within` mm to spare; null when it failed. */
export async function shrinkScan(id: string, within: number, t: TFunction): Promise<ScanSmaller | null> {
  let made: ScanSmaller | null = null;
  await work(t, 'shrink', async () => {
    made = await askScanWorker({ call: 'smaller', scan: id, within });
  });
  return made;
}

/** Saves the scan where the user says, thinned out to `within` mm unless that is 0. */
export function saveScan(id: string, within: number, format: 'stl' | '3mf', t: TFunction): Promise<void> {
  return work(t, 'save', async () => {
    const saved = await platform().scans.save(id, format, await askScanWorker({ call: 'export', scan: id, within, format }));
    if (saved) useStudio.getState().setNotice({ tone: 'success', text: t('actions.exported', { file: saved.file }) });
  });
}

/** Closes the holes of the scan as the surface round them bends; what is filled is green and counts as not scanned. */
export function fillScan(id: string, t: TFunction, number: (value: number) => string): Promise<void> {
  return work(t, 'fill', async () => {
    leaveScanTools();
    const { edited, holes, widest, open } = await askScanWorker({ call: 'fill', scan: id });
    if (edited) await show(id, edited, 'fill');
    const rest = open ? ` ${t('scan.fill.open')}` : '';
    useStudio.getState().setNotice({ tone: edited ? 'success' : 'info', text: `${edited ? t('scan.fill.done', { count: holes, widest: number(widest) }) : t('scan.nothing.holes')}${rest}` });
  });
}

export function undoScan(id: string, t: TFunction): Promise<void> {
  return work(t, 'undo', async () => {
    const { scanGuide: { did, done }, scans } = useStudio.getState();
    const undone = await askScanWorker({ call: 'undo', scan: id });
    await show(id, undone);
    // The panel stands again where that was still to do.
    const { step } = undone;
    if (step) setGuide({ at: SCAN_STEPS.indexOf(step), done: done.filter((entry) => entry !== step), did: did?.step === step && did.ids.length > 1 ? { step, ids: did.ids.slice(0, -1) } : null });
    for (const other of undone.unmerged ?? []) useStudio.getState().setScanShown(other, true);
    const scan = scans.find((entry) => entry.id === id);
    if (undone.parted && scan) await platform().scans.rename(id, scan.was || scan.name, 'part');
    if (undone.unscaled) await platform().scans.control(id, null);
  });
}

/** Turns the scan so the face at `point` lies on the bed or looks to the front; without a point, straight by its own main faces. */
export function standScan(id: string, by: { point: [number, number, number]; way: 'down' | 'front' } | null, t: TFunction): Promise<void> {
  let turned = false;
  return work(t, 'stand', async () => {
    const stood = await askScanWorker(by ? { call: 'stand', scan: id, ...by } : { call: 'straight', scan: id });
    if (!stood) {
      useStudio.getState().setNotice({ tone: 'info', text: t(by ? 'scan.nothing.front' : 'scan.nothing.straight') });
      return;
    }
    await show(id, stood, 'stand');
    turned = true;
  }).then(() => {
    // Once the panel is as tall again as it stays: the part goes beside it.
    if (turned) useStudio.getState().requestView('fit');
  });
}

type Face = ReturnType<typeof useStudio.getState>['scanFaces'][number]['face'];
const radiusOf = ({ surface }: Face) => ('radius' in surface ? surface.radius : 0);
function sameFace(a: Face, b: Face): boolean {
  const { distance = 1, angle } = betweenFaces(a, b);
  return a.surface.kind === b.surface.kind && angle === undefined && distance < 0.1 && Math.abs(radiusOf(a) - radiusOf(b)) < 0.1;
}

/** Takes the measured faces off, so the next one is measured on its own; the tool stays. */
export function dropFaces(): void {
  for (const { geometry } of useStudio.getState().scanFaces) geometry.dispose();
  useStudio.setState({ scanFaces: [] });
}

/** Measures the face at `point`, beside the one measured before; a third starts anew. */
export function measureFace(id: string, point: [number, number, number], t: TFunction): Promise<void> {
  return work(t, 'face', async () => {
    const found = await askScanWorker({ call: 'face', scan: id, point });
    // Put away while the worker was at it.
    if (useStudio.getState().scanTool !== 'face') return;
    if (!found) {
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.nothing.face') });
      return;
    }
    const { corners, ...face } = found;
    const { scanFaces } = useStudio.getState();
    // The same face once more measures nothing between: it takes the place of the first.
    const kept = scanFaces.length < 2 && !scanFaces.some((entry) => sameFace(entry.face, face)) ? scanFaces : [];
    if (kept.length === 0) for (const { geometry } of scanFaces) geometry.dispose();
    useStudio.setState({ scanFaces: [...kept, { face, geometry: lit(corners) }] });
  });
}

/** Brings the scan to a size measured on the real part, by what is taken to make it too large. */
export function rightSizeScan(id: string, { scan, real }: SizeCheck, { layer, scale, told }: Oversize, t: TFunction): Promise<void> {
  return work(t, 'size', async () => {
    await show(id, await askScanWorker({ call: 'scale', scan: id, layer, scale }));
    await platform().scans.control(id, { scan, real, scaled: true, ...(layer === 0 ? {} : { layer }), ...(told ? { told, scale } : {}) });
  });
}

export function noteControl(id: string, control: ScanControl, t: TFunction): Promise<void> {
  return work(t, 'size', () => platform().scans.control(id, control));
}

/** Back to the scanner's file. */
export function resetScan(id: string, t: TFunction): Promise<void> {
  return work(t, 'undo', async () => {
    leaveScanTools();
    await platform().scans.keep(id, null);
    // As it came: what it needs is looked for anew.
    setGuide({ at: null, did: null, done: [], skipped: [] });
  });
}

/** Works out the fit hull of a scan and shows it; nothing is cut yet. */
export function hullScan(id: string, clearance: number, opening: [number, number, number], t: TFunction): Promise<void> {
  return work(t, 'hull', async () => {
    leaveScanTools();
    const { near, filled, stl, step } = await askScanWorker({ call: 'hull', scan: id, clearance, opening });
    // Another scan picked, or none, while the worker was at it.
    const { treeSelection } = useStudio.getState();
    if (treeSelection?.kind !== 'scan' || treeSelection.id !== id) return;
    useStudio.setState({ scanHull: { clearance, step, triangles: (near.length + filled.length) / 9, stl, near: lit(near), filled: filled.length > 0 ? lit(filled) : null } });
  });
}

/** Shows the cut through the scan at `at` mm on an axis (0 x, 1 y, 2 z). */
export function cutThrough(id: string, axis: 0 | 1 | 2, at: number, t: TFunction): Promise<void> {
  return work(t, 'section', async () => {
    const sketch = await askScanWorker({ call: 'sketch', scan: id, axis, at });
    if (useStudio.getState().scanTool !== 'cut') return;
    if (sketch.loops.length === 0) useStudio.getState().setNotice({ tone: 'info', text: t('scan.nothing.cut') });
    useStudio.setState({ scanCut: { axis, at, sketch, used: sketch.loops.map(() => true) } });
  });
}

/** The room for glue a piece first gets, in mm; not tried in print. */
export const GLUE_GAP = 0.2;
/** Works out what broke off at the clicked place, and shows the likeliest piece. */
export function restoreScan(id: string, at: [number, number, number], gap: number, t: TFunction): Promise<void> {
  return work(t, 'restore', async () => {
    if (!(await propose(id, at, gap))) useStudio.getState().setNotice({ tone: 'info', text: t('scan.restore.nothing') });
  });
}

/** The same for the assistant: opens the proposals beside the scan, where the user picks one. */
export async function offerRestore(id: string, at: [number, number, number]): Promise<ScanRestore['proposals']> {
  if (useStudio.getState().scanBusy) throw new Error('The user is just working on the scan; try again in a moment.');
  leaveScanTools();
  useStudio.setState({ treeSelection: { kind: 'scan', id }, scanTool: 'break', measuring: false });
  setGuide({ open: true, tools: true, tool: 'restore' });
  useStudio.getState().setScanShown(id, true);
  const shown = await busy('restore', () => propose(id, at, GLUE_GAP)).catch((error: unknown) => {
    leaveScanTools();
    throw error;
  });
  if (!shown) {
    leaveScanTools();
    return [];
  }
  const { scanRestore } = useStudio.getState();
  if (!scanRestore) throw new Error('The user put the search for the missing part away.');
  return scanRestore.proposals;
}

/** False when nothing fits there; true too when the user put the tool away meanwhile. */
async function propose(id: string, at: [number, number, number], gap: number): Promise<boolean> {
  const before = useStudio.getState().scanRestore;
  const found = await askScanWorker({ call: 'restore', scan: id, at, gap });
  // Put away, or another scan picked, while the worker was at it.
  const { treeSelection, scanTool, scanRestore } = useStudio.getState();
  if (treeSelection?.kind !== 'scan' || treeSelection.id !== id || (scanTool !== 'break' && scanRestore === null)) return true;
  dropProposals();
  if (found.length === 0) return false;
  // With another gap the proposals are the same ones.
  const chosen = before && before.at === at && before.chosen < found.length ? before.chosen : 0;
  useStudio.setState({ scanTool: null, scanRestore: { at, gap, chosen, proposals: found.map(({ corners, ...rest }) => ({ ...rest, geometry: lit(corners) })) } });
  return true;
}

/** Puts the chosen piece back into the scan, as the template for a whole spare part. */
export function completeScan(id: string, proposal: number, t: TFunction): Promise<void> {
  return work(t, 'complete', async () => {
    await show(id, await askScanWorker({ call: 'complete', scan: id, proposal }));
    useStudio.getState().setNotice({ tone: 'success', text: t('scan.restore.completed') });
  });
}

/** Takes the chosen piece into the design as a body to print and glue on. */
export function insertPiece(t: TFunction): Promise<void> {
  return work(t, 'piece', async (say) => {
    const project = openProject();
    const { scanRestore } = useStudio.getState();
    const chosen = scanRestore?.proposals[scanRestore.chosen];
    if (!chosen) return;
    const inserted = await platform().scans.piece(chosen.stl);
    if (!inserted.ok) {
      say({ tone: 'danger', text: t('scan.restore.refused'), detail: inserted.detail });
      return;
    }
    if (openProject() !== project) return;
    leaveScanTools();
    say({ tone: 'success', text: t('scan.restore.inserted', { name: inserted.body }) });
  });
}

const AXIS_NAMES = ['x', 'y', 'z'] as const;
/** Keeps the loops chosen as a sketch of the design; `extrude`: as a body between two places on the axis too. */
export function keepCut(cut: ScanCut, extrude: { from: number; to: number } | null, t: TFunction): Promise<void> {
  return work(t, 'sketch', async (say) => {
    const project = openProject();
    const loops = cut.sketch.loops.filter((_, i) => cut.used[i]).map((loop) => loop.curves);
    const kept = await platform().scans.sketch({ axis: AXIS_NAMES[cut.axis], at: cut.at, loops, extrude });
    if (!kept.ok) {
      say({ tone: 'danger', text: t('scan.cut.refused'), detail: kept.detail });
      return;
    }
    if (openProject() !== project) return;
    leaveScanTools();
    if (kept.profiles === 0) say({ tone: 'warning', text: t('scan.cut.open', { name: kept.sketch }) });
    else say({ tone: 'success', text: t(kept.body === null ? 'scan.cut.kept' : 'scan.cut.built', { name: kept.body ?? kept.sketch }) });
  });
}

/** Follows the free form at a clicked place and shows the surface it would become; nothing is built yet. */
export function followForm(id: string, ask: FormAsk, t: TFunction): Promise<void> {
  return work(t, 'form', async () => {
    const found = await askScanWorker({ call: 'freeform', scan: id, ...ask });
    // Put away while the worker was at it.
    if (useStudio.getState().scanTool !== 'form') return;
    if (!found) {
      useStudio.getState().setNotice({ tone: 'info', text: t(ask.from === undefined ? 'scan.form.nothing' : 'scan.form.short') });
      return;
    }
    const { corners, ...form } = found;
    dropForm();
    useStudio.setState({ scanForm: { scan: id, ask, form, geometry: lit(corners) } });
  });
}

/** Has the free form shown lofted as a body, then shows how far the scan lies from it. */
export function buildForm(t: TFunction): Promise<void> {
  return work(t, 'build', async (say) => {
    const project = openProject();
    const { scanForm } = useStudio.getState();
    if (!scanForm) return;
    const { scan, form } = scanForm;
    let { ask } = scanForm;
    let built = await platform().scans.freeform({ rings: form.rings });
    if (!built.ok && built.reason === 'refused') {
      const calm = await askScanWorker({ call: 'freeform', scan, ...ask, calm: true });
      if (calm) {
        ask = { ...ask, calm: true };
        built = await platform().scans.freeform({ rings: calm.rings });
      }
    }
    if (!built.ok) {
      say(built.reason === 'timeout' ? { tone: 'warning', text: t('scan.form.timeout') } : { tone: 'danger', text: t('scan.form.refused'), detail: built.detail });
      return;
    }
    if (openProject() !== project) return;
    leaveScanTools();
    setGuide({ tool: 'compare' });
    say({ tone: 'success', text: t('scan.form.built', { name: built.body }) });
    const body = await mirrored(built.body, built.revision);
    if (body) await compare(scan, body, t, ask);
  });
}

const SCALES = [0.1, 0.25, 0.5, 1, 2] as const;
/** Colours the scan by how far it lies from `body`. */
export function compareScan(id: string, body: string, t: TFunction): Promise<void> {
  return work(t, 'compare', async () => {
    leaveScanTools();
    const { model } = useStudio.getState();
    const found = model.status === 'ready' ? model.bodies.find((entry) => entry.name === body) : undefined;
    if (found) await compare(id, found, t);
  });
}

/** `form`: measures only what that free form stands for. */
async function compare(id: string, found: BodyModel, t: TFunction, form?: FormAsk): Promise<void> {
  const { name: body, model: { geometry } } = found;
  const { model } = useStudio.getState();
  if (model.status !== 'ready' || !geometry.index) return;
  const deviation = await askScanWorker({ call: 'deviation', scan: id, positions: Float32Array.from(geometry.getAttribute('position').array), index: Uint32Array.from(geometry.index.array), ...(form ? { form } : {}) });
  const { treeSelection } = useStudio.getState();
  if (treeSelection?.kind !== 'scan' || treeSelection.id !== id) return;
  if (deviation && deviation.usual < BUILT) attach(id, found);
  if (!deviation) {
    useStudio.getState().setNotice({ tone: 'info', text: t('scan.deviation.apart', { body }) });
    return;
  }
  // Most of the scan inside the scale, so the colours tell its places apart.
  const scale = SCALES.find((entry) => entry >= deviation.usual) ?? DEVIATION_FAR;
  useStudio.setState({ scanCompared: { scan: id, body, revision: model.revision, scale, deviation } });
}

/** How long the view may take to show a cut body. */
const MIRROR_WAIT_MS = 60_000;
/** What `find` finds, as soon as it does; undefined when it does not come. */
export function shownWhen<T>(find: (state: StudioState) => T | undefined): Promise<T | undefined> {
  return new Promise((done) => {
    const finish = (found: T | undefined) => {
      clearTimeout(timer);
      off();
      done(found);
    };
    const timer = setTimeout(() => finish(undefined), MIRROR_WAIT_MS);
    const look = () => {
      const found = find(useStudio.getState());
      if (found !== undefined) finish(found);
    };
    const off = useStudio.subscribe(look);
    look();
  });
}
/** The body once the view shows `revision` or a newer one; undefined when it does not come. */
export const mirrored = (name: string, revision: number): Promise<BodyModel | undefined> =>
  shownWhen(({ model }) => (model.status === 'ready' && model.revision >= revision ? model.bodies.find((body) => body.name === name) : undefined));

/** A body whose surface lies within this (mm) for 95 % of the scan was built from it. */
export const BUILT = 1;
/** What tells later where `body` lies, those of its faces round the scan first. */
export function marksOf(id: string, { model }: BodyModel): FaceMark[] | null {
  const box = useStudio.getState().scans.find((entry) => entry.id === id)?.geometry?.boundingBox;
  const faces = box ? faceMarks(model.table.faces, { min: box.min.toArray(), max: box.max.toArray() }) : [];
  return faces.length > 0 ? faces : null;
}
/** Notes that `body` is fitted to the scan as both lie now, so the scan goes along when it is turned or moved (follow.ts). */
export function attach(id: string, body: BodyModel): void {
  const scan = useStudio.getState().scans.find((entry) => entry.id === id);
  const faces = marksOf(id, body);
  if (!scan || !faces) return;
  void platform().scans.follow(id, { faces, body: body.name, ...(scan.pose ? { at: scan.pose.toArray() } : {}) }).catch((error: unknown) => {
    console.warn('PartBuddy: the body a scan belongs to was not kept', error);
  });
}

/**
 * Has `measure` measure the room in `body` once the view shows `revision`. A body not to be printed is not mirrored: put out
 * meanwhile, it is measured when it is there again, as long as the step that made the pocket is.
 */
async function measured(body: string, revision: number, doing: 'pocket' | 'insert', t: TFunction, say: Say, measure: (now: BodyModel, index: BufferAttribute, say: Say) => Promise<void>): Promise<void> {
  const project = openProject();
  const out = ({ model }: StudioState) => model.status === 'ready' && model.structure.bodies.some(({ name, visible }) => name === body && !visible);
  const now = await shownWhen((state) => {
    const { model } = state;
    if (model.status !== 'ready' || (model.revision < revision && model.documentId === project)) return undefined;
    return model.documentId !== project || out(state) ? null : model.bodies.find(({ name }) => name === body);
  });
  const { model: cut } = useStudio.getState();
  const step = cut.status === 'ready' ? cut.structure.features.findLast(({ rolledBack }) => !rolledBack)?.id : undefined;
  const index = now?.model.geometry.index;
  let wasOut = out(useStudio.getState());
  if (now && index) {
    const watch = useStudio.subscribe((state) => {
      wasOut ||= out(state);
    });
    try {
      await measure(now, index, say);
    } finally {
      watch();
    }
  }
  if (openProject() !== project || !wasOut) return;
  if (out(useStudio.getState())) say({ tone: 'info', text: t('scan.pocket.out', { body }) });
  // This piece of work is still at it, so the first look comes when it ends.
  const off = useStudio.subscribe(({ model, scanBusy }) => {
    if (model.status !== 'ready') return;
    const made = model.documentId === project ? model.structure.features.find(({ id }) => id === step) : undefined;
    // Put out of work, the step may come back, and the pocket with it.
    if (made && (scanBusy || made.suppressed || made.rolledBack || !model.bodies.some(({ name }) => name === body))) return;
    off();
    if (made) void work(t, doing, (sayNow) => measured(body, model.revision, doing, t, sayNow, measure));
  });
}

/** Says the room the scan `id` has in `body`: in its panel, or as a notice when that was left meanwhile, or nobody would hear that the thing jams. */
function sayRoom(id: string, body: string, { least, low, tight }: NonNullable<ScanAnswers['room']>, clearance: number, revision: number | null, view: 'pocket' | 'insert', t: TFunction, say: Say): void {
  const { treeSelection, scanGuide, model } = useStudio.getState();
  // Undone or changed meanwhile: what was measured is gone.
  if (model.status !== 'ready' || model.revision !== revision) return;
  const jams = tight.length > 0;
  if (treeSelection?.kind === 'scan' && treeSelection.id === id && scanGuide.open && scanGuide.tool === view)
    useStudio.setState({ scanRoom: { ...(view === 'insert' ? { insert: true } : {}), revision, least, low, clearance, tight: jams ? lit(tight) : null } });
  else say({ tone: jams ? 'warning' : 'info', text: t(`scan.pocket.meanwhile.${least < 0 ? 'collides' : jams ? 'tight' : 'free'}`, { body, least: Math.abs(least), low, wanted: clearance }) });
}

/** Cuts the hull shown out of a body, then measures the room the scan really has in it. */
export function cutPocket(id: string, body: string, t: TFunction): Promise<void> {
  return work(t, 'pocket', async (say) => {
    const { scanHull: hull } = useStudio.getState();
    if (!hull) return;
    const project = openProject();
    const { clearance } = hull;
    const cut = await platform().scans.pocket(body, hull.stl);
    if (!cut.ok) {
      say(cut.reason === 'timeout' ? { tone: 'warning', text: t('scan.pocket.timeout') } : { tone: 'danger', text: t('scan.pocket.refused', { body }), detail: cut.detail });
      return;
    }
    if (openProject() !== project) return;
    dropHull();
    await measured(body, cut.revision, 'pocket', t, say, async (now, index, sayNow) => {
      const revision = revisionNow();
      const room = await askScanWorker({ call: 'room', scan: id, positions: Float32Array.from(now.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), clearance });
      if (room) attach(id, now);
      if (openProject() !== project) return;
      if (room) sayRoom(id, body, room, clearance, revision, 'pocket', t, sayNow);
      else sayNow({ tone: 'info', text: t('scan.pocket.apart', { body }) });
    });
  });
}

/** The scan's outline and those of `others` from above, laid out as a drawer insert; what was set before is kept. */
export function outlineScans(id: string, others: string[], room: number, t: TFunction): Promise<void> {
  return work(t, 'outline', async () => {
    const before = useStudio.getState().scanInsert;
    if (!before) leaveScanTools();
    const tools: ScanInsert['tools'] = [];
    for (const scan of [id, ...others]) {
      const outline = await askScanWorker({ call: 'outline', scan, room });
      if (outline) tools.push({ ...outline, scan });
    }
    const { treeSelection, scans } = useStudio.getState();
    if (treeSelection?.kind !== 'scan' || treeSelection.id !== id) return;
    const box = scans.find((scan) => scan.id === id)?.geometry?.boundingBox;
    if (!box || tools[0]?.scan !== id) {
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.insert.none') });
      return;
    }
    // Two thirds of the tool in the pocket: it lies fast and can still be taken hold of.
    const rest = before ?? { size: null, grip: 0.5, height: null, gripDepth: null, depth: Math.max(3, Math.round(((box.max.z - box.min.z) * 2) / 3)) };
    useStudio.setState({ scanInsert: { ...rest, room, tools, bottom: box.min.z } });
  });
}

/** Left under the pocket and the troughs when no height is given (mm). */
const FLOOR = 2;
/** The insert as it would be built, with the sizes that were left open. */
export function laidOut(insert: ScanInsert) {
  const plan = insertPlan(insert.tools.map(({ curves }) => curves), insert);
  const gripDepth = insert.gripDepth ?? insert.depth;
  const deepest = Math.max(insert.depth, plan.grips.length > 0 ? gripDepth : 0);
  const height = insert.height ?? deepest + FLOOR;
  return { ...plan, gripDepth, height, floor: height - deepest };
}

/** Builds the insert, then measures the room every tool really has in it. */
export function buildInsert(id: string, t: TFunction): Promise<void> {
  return work(t, 'insert', async (say) => {
    const { scanInsert: insert } = useStudio.getState();
    if (!insert) return;
    const project = openProject();
    const { corner, size, pockets, grips, offsets, gripDepth, height } = laidOut(insert);
    const { bottom, depth, room: wanted, tools } = insert;
    const made = await platform().scans.insert({ corner, size, bottom, height, depth, pockets, grips, gripDepth });
    if (!made.ok) {
      say({ tone: 'danger', text: t('scan.insert.refused'), detail: made.detail });
      return;
    }
    if (openProject() !== project) return;
    leaveScanTools();
    say({ tone: 'success', text: t('scan.insert.built', { name: made.body }) });
    await measured(made.body, made.revision, 'insert', t, say, async (now, index, sayNow) => {
      const revision = revisionNow();
      const rooms: NonNullable<ScanAnswers['room']>[] = [];
      for (const [i, { scan }] of tools.entries()) {
        // Near the floor: the troughs are often less deep than the pocket, and only the outline is there.
        const found = await askScanWorker({ call: 'insertRoom', scan, positions: Float32Array.from(now.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), at: bottom + depth * 0.1, offset: offsets[i] ?? [0, 0], room: wanted });
        if (found) rooms.push(found);
      }
      if (openProject() !== project || rooms.length === 0) return;
      const tight = Float32Array.from(rooms.flatMap(({ tight: corners }) => [...corners]));
      sayRoom(id, made.body, { least: Math.min(...rooms.map(({ least }) => least)), low: Math.min(...rooms.map(({ low }) => low)), tight }, wanted, revision, 'insert', t, sayNow);
    });
  });
}

/** Gives a scan of one side a wall; the new surface is green and counts as not scanned. */
export function shellScan(id: string, thickness: number, side: 'in' | 'out', t: TFunction): Promise<void> {
  return work(t, 'shell', async () => {
    leaveScanTools();
    const made = await askScanWorker({ call: 'shell', scan: id, thickness, side });
    if (!made) {
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.shell.closed') });
      return;
    }
    await show(id, made.edited);
    const { treeSelection } = useStudio.getState();
    if (treeSelection?.kind === 'scan' && treeSelection.id === id) useStudio.setState({ scanWall: made.least });
  });
}

/** Smooths round a clicked place, inside a loop, or the whole scan a little (null), and says how far the surface moved. The tool stays for the next place. */
export function smoothScan(id: string, where: { point: [number, number, number] } | { view: number[]; loop: [number, number][] } | null, t: TFunction): Promise<void> {
  return work(t, 'smooth', async () => {
    const { scanTool, scanSmooth } = useStudio.getState();
    const made = await askScanWorker({ call: 'smooth', scan: id, where: where && 'point' in where ? { ...where, radius: scanSmooth } : where });
    if (!made) {
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.nothing.smooth') });
      return;
    }
    await show(id, made.edited);
    const { treeSelection, setNotice } = useStudio.getState();
    if (where && treeSelection?.kind === 'scan' && treeSelection.id === id) useStudio.setState({ scanTool });
    setNotice({ tone: 'success', text: t('scan.smooth.done', { most: made.most }) });
  });
}
