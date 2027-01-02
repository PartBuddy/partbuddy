import { faceMotion } from '@partbuddy/geometry';
import i18n from 'i18next';
import { Matrix4 } from 'three';

import type { BodyMove, ScanAsk, ScanFollows } from '../../../shared/scan';
import { selectedStatus, useAssistant } from '../assistant/store';
import { platform } from '../platform';
import { useStudio, type BodyModel, type Notice, type ScanModel, type StudioState } from '../state/store';
import type { ScanAnswers } from '../workers/scan.worker';
import { busy, leaveScanTools, marksOf, mirrored, shownWhen } from './actions';
import { scanGeometry } from './prepare';
import { askScanWorker, ScanGone } from './worker';

/**
 * A scan goes along when the body fitted to it is turned or moved. Where it lies is read anew from that body's faces in each
 * state of the design, so undo, a deleted step and an earlier version put it back too; its file stays as it is.
 */

const HOME = new Matrix4();
/** Fewer faces than this may agree by chance. */
const TELLING = 3;
const same = (a: Matrix4, b: Matrix4) => a.elements.every((value, i) => Math.abs(value - (b.elements[i] ?? 0)) < 1e-5);

type Mirrored = Extract<StudioState['model'], { status: 'ready' }>;
/** How the body with these faces lies now, and how many of them say so. */
function motionOf({ faces }: Pick<ScanFollows, 'faces'>, { bodies }: Mirrored): ReturnType<typeof faceMotion> {
  let best: ReturnType<typeof faceMotion> = null;
  for (const { model: body } of bodies) {
    const found = faceMotion(faces, body.table.faces);
    if (found && found.agree > (best?.agree ?? 0)) best = found;
  }
  return best;
}
const moved = (motion: Matrix4, at: number[] | undefined) => (at ? motion.multiply(new Matrix4().fromArray(at)) : motion);

/** The body with these faces, whatever became of them; without its name all that share one. */
function ownersOf({ faces, body, seated }: Pick<ScanFollows, 'faces' | 'body' | 'seated'>, { bodies }: Mirrored): BodyModel[] {
  const named = bodies.find(({ name }) => name === (body ?? seated));
  if (named) return [named];
  const names = new Set(faces.map(({ name }) => name));
  return bodies.filter(({ model: { table } }) => table.faces.some(({ name }) => names.has(name)));
}

/** The body the scan was fitted to or put into is there, but changed so much that its faces do not tell where the scan belongs. */
function untold({ follows }: Pick<ScanModel, 'follows'>): boolean {
  const { model } = useStudio.getState();
  if (!follows || model.status !== 'ready' || model.structure.bodies.some(({ visible }) => !visible) || ownersOf(follows, model).length === 0) return false;
  const entries = follows.seated === undefined ? [follows] : [follows, ...(follows.earlier ?? []).filter(({ seated }) => seated !== undefined)];
  return entries.every((entry) => (motionOf(entry, model)?.agree ?? 0) < Math.min(TELLING, entry.faces.length));
}

/** Where the scan belongs is not known. One put into a stand stays in it: the assistant puts it in anew after a change. */
export const isLost = (scan: Pick<ScanModel, 'follows'>): boolean => scan.follows?.seated === undefined && untold(scan);

/** Where the scan belongs in the design as it is; null while the view cannot tell, and it stays. */
function placeOf({ follows, pose }: ScanModel): Matrix4 | null {
  const { model } = useStudio.getState();
  if (model.status !== 'ready') return null;
  if (!follows) return HOME;
  if (follows.seated === undefined) {
    const best = motionOf(follows, model);
    if (best && best.agree >= Math.min(TELLING, follows.faces.length)) return moved(best.motion, follows.at);
    // A hidden body has no faces here, and one changed too much no longer tells: the scan stays as it is shown.
    return model.structure.bodies.some(({ visible }) => !visible) || ownersOf(follows, model).length > 0 ? null : HOME;
  }
  // Put in again after a change of the body: undone, the body is the one of an earlier place.
  let best: { place: Matrix4; agree: number; share: number } | null = null;
  for (const entry of [follows, ...(follows.earlier ?? [])]) {
    if (entry.seated === undefined) continue;
    const found = motionOf(entry, model);
    const share = (found?.agree ?? 0) / entry.faces.length;
    if (found && share > (best?.share ?? 0)) best = { place: moved(found.motion, entry.at), agree: found.agree, share };
  }
  if (best && best.agree >= TELLING) return best.place;
  const body = model.structure.bodies.find(({ name }) => name === follows.seated);
  if (!body) return HOME;
  // Built anew with other sizes, hardly a face tells where the body lies: the thing stays in it.
  return !body.visible || pose ? null : moved(new Matrix4(), follows.at);
}

/** The body the scan is shown sitting in now; its place there is kept while the body is undone. */
export const seatedIn = ({ follows, pose }: ScanModel): string | undefined => (pose ? follows?.seated : undefined);

/** Scans as they were when the worker failed to lay them: not tried again. */
const refused = new WeakSet<object>();

/** The first scan that does not lie where it belongs. */
function astray(): { scan: ScanModel; place: Matrix4 } | null {
  for (const scan of useStudio.getState().scans) {
    if (scan.status !== 'ready' || !scan.geometry || refused.has(scan.geometry) || (!scan.follows && !scan.pose)) continue;
    const place = placeOf(scan);
    if (place && !same(place, scan.pose ?? HOME)) return { scan, place: same(place, HOME) ? HOME : place };
  }
  return null;
}

async function lay({ id, geometry }: ScanModel, place: Matrix4): Promise<void> {
  await busy('stand', async () => {
    // What is shown of the scan lies where it was.
    leaveScanTools();
    const laid = await askScanWorker({ call: 'lay', scan: id, pose: place.toArray() });
    if (!useStudio.getState().scans.some((scan) => scan.id === id)) return;
    const { undo, triangles, putBack } = laid;
    useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, geometry: scanGeometry(laid), undo, triangles, putBack, pose: place === HOME ? undefined : place } : scan)) }));
    geometry?.dispose();
  }).catch((error: unknown) => {
    if (error instanceof ScanGone) return;
    if (geometry) refused.add(geometry);
    console.warn('PartBuddy: a scan did not go along with its body', error);
  });
}

/** The design a scan's place was last looked for in, and the scans the user was told of with what was shown. */
const looked = new WeakMap<object, number>();
const told = new Map<string, Notice>();

/** The first scan no body tells the place of although bodies were turned: its pocket was cut before scans went along, or changed too much. */
function adrift(): ScanModel | undefined {
  const { model, scans } = useStudio.getState();
  if (model.status !== 'ready') return undefined;
  const turned = model.structure.features.some(({ type, suppressed, rolledBack }) => type === 'MoveFeature' && !suppressed && !rolledBack);
  return scans.find((scan) => scan.status === 'ready' && scan.geometry && looked.get(scan.geometry) !== model.revision && (scan.follows ? untold(scan) : turned));
}

/** The places the last steps of the timeline may have taken a scan to that lay at `from`, the nearest first. */
function placesOf(moves: readonly (BodyMove | null)[], body: string, from: Matrix4[]): Matrix4[] {
  const places = [...from];
  const since = new Matrix4();
  for (const move of moves.toReversed()) {
    // By how much is not known: nothing before it tells anything.
    if (!move) break;
    if (!move.bodies.includes(body)) continue;
    since.multiply(new Matrix4().fromArray(move.motion));
    places.push(...from.map((at) => since.clone().multiply(at)));
  }
  return places.slice(0, 48);
}

/** What held before the scan is put into `name` once more: its places there for undo, and what it goes along with once taken out. */
function earlierOf(follows: ScanFollows | undefined, name: string): Pick<ScanFollows, 'earlier'> {
  if (!follows) return {};
  const { earlier = [], ...before } = follows;
  const held = [before, ...earlier].filter((entry) => entry.seated === undefined || entry.seated === name);
  // What it goes along with once taken out stays, however often it was put in.
  const own = held.find((entry) => entry.seated === undefined);
  const places = held.filter((entry) => entry.seated !== undefined).slice(0, own ? 4 : 5);
  return held.length > 0 ? { earlier: [...places, ...(own ? [own] : [])] } : {};
}

/** Looks for the place of such a scan by the steps that turned the bodies, and takes one only where it fits into the body there. */
async function find(scan: ScanModel): Promise<void> {
  const { id, geometry, follows } = scan;
  const { model } = useStudio.getState();
  if (!geometry || model.status !== 'ready') return;
  looked.set(geometry, model.revision);
  try {
    const moves = await platform().scans.moves();
    const from = [...(scan.pose ? [scan.pose] : []), ...(follows?.at ? [new Matrix4().fromArray(follows.at)] : []), HOME];
    let best: { body: BodyModel; place: Matrix4; held: number } | null = null;
    for (const body of follows ? ownersOf(follows, model) : model.bodies) {
      const places = placesOf(moves, body.name, from);
      const index = body.model.geometry.index;
      // Never turned, it says nothing new of a scan that belongs to none.
      if (!index || (!follows && places.length === from.length)) continue;
      const fit = await askScanWorker({ call: 'fits', scan: id, positions: Float32Array.from(body.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), poses: places.map((place) => place.toArray()) });
      const place = fit && places[fit.motion];
      if (place && fit.held > (best?.held ?? 0)) best = { body, place, held: fit.held };
    }
    const now = useStudio.getState();
    const entry = now.scans.find((one) => one.id === id);
    // Changed or worked on meanwhile: looked for again with what is there then.
    if (now.model !== model || entry?.geometry !== geometry || JSON.stringify(entry.follows) !== JSON.stringify(follows)) {
      looked.delete(geometry);
      return;
    }
    const faces = best && marksOf(id, best.body);
    if (!best || !faces) return;
    const at = best.place.toArray();
    // Put in by hand it stays so, and its places before hold for undo.
    await platform().scans.follow(id, { faces, at, ...(follows?.seated === undefined ? { body: best.body.name } : { seated: follows.seated, ...earlierOf(follows, follows.seated) }) });
    await shownWhen(({ scans }) => (scans.some((one) => one.id === id && !one.follows?.at?.every((value, i) => value === at[i])) ? undefined : true));
  } catch (error) {
    if (!(error instanceof ScanGone)) console.warn('PartBuddy: where a scan belongs was not found', error);
  }
}

/** Says once of each scan that its place is not known, until it is again; while the assistant works its next step may put that right. */
function tell(): void {
  const { scans, setNotice } = useStudio.getState();
  if (running) return;
  for (const [id, notice] of told) {
    if (scans.some((scan) => scan.id === id && isLost(scan))) continue;
    told.delete(id);
    if (useStudio.getState().notice === notice) setNotice(null);
  }
  if (selectedStatus(useAssistant.getState().state).state === 'busy') return;
  for (const scan of scans) {
    if (!isLost(scan) || told.has(scan.id) || !scan.geometry) continue;
    const notice: Notice = { tone: 'warning', text: i18n.t('scan.lost', { name: scan.name }) };
    told.set(scan.id, notice);
    setNotice(notice);
  }
}

let running: Promise<void> | null = null;
/** Lays every scan where it belongs, unless one is being worked on; the end of that calls again. */
function follow(): Promise<void> {
  const layAll = async () => {
    while (!useStudio.getState().scanBusy) {
      const next = astray();
      const lost = next ? undefined : adrift();
      if (next) await lay(next.scan, next.place);
      else if (lost) await find(lost);
      else return;
    }
  };
  running ??= layAll().finally(() => {
    running = null;
    tell();
  });
  return running;
}

/** Keeps the scans with their bodies until the returned function is called. */
export function keepFollowing(): () => void {
  const off = [
    useStudio.subscribe((now, before) => {
      if (now.model !== before.model || now.scans !== before.scans || now.scanBusy !== before.scanBusy) void follow();
    }),
    useAssistant.subscribe((now, before) => {
      if (now.state !== before.state) tell();
    }),
  ];
  return () => {
    for (const one of off) one();
  };
}

/** Waits until the view shows the design of `revision` and the scans lie where that puts them. */
export async function settled(revision: number): Promise<void> {
  await shownWhen(({ model }) => (model.status === 'ready' && model.revision >= revision ? true : undefined));
  for (;;) {
    await follow();
    if (!astray()) return;
    await shownWhen(({ scanBusy }) => (scanBusy ? undefined : true));
  }
}

type Into = NonNullable<Extract<ScanAsk, { ask: 'seat' }>['into']>;
const scanOf = (id: string) => useStudio.getState().scans.find((scan) => scan.id === id);
function free(): void {
  if (useStudio.getState().scanBusy) throw new Error('The user is just working on the scan; try again in a moment.');
}

/** Lays the scan where it sits in a body, and shows it there; null, and as it lay, where it comes to rest nowhere near. */
export async function seatInto(id: string, { body: name, revision, up, front, point }: Into): Promise<Omit<NonNullable<ScanAnswers['seat']>, 'pose'> | null> {
  const body = await mirrored(name, revision);
  const index = body?.model.geometry.index;
  if (!body || !index) throw new Error('The view did not show the body in time; call again.');
  free();
  const seat = await busy('seat', () => askScanWorker({ call: 'seat', scan: id, positions: Float32Array.from(body.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), up, front, point }));
  if (!seat) return null;
  const { pose, ...rest } = seat;
  const faces = marksOf(id, body);
  if (!faces) throw new Error(`"${name}" has no faces to hold the scan by.`);
  await platform().scans.follow(id, { faces, at: pose, seated: name, ...earlierOf(scanOf(id)?.follows, name) });
  await laidAs(id, (follows) => follows?.seated === name && follows.at?.every((value, i) => value === pose[i]) === true);
  if (!same(scanOf(id)?.pose ?? HOME, new Matrix4().fromArray(pose))) throw new Error('The view could not lay the scan there; call again.');
  useStudio.getState().setScanShown(id, true);
  return rest;
}

/** Takes the scan out of the body it was put into: it lies again where it was scanned, or in the pocket cut for it before. */
export async function unseat(id: string): Promise<void> {
  const follows = scanOf(id)?.follows;
  if (follows?.seated === undefined) return;
  free();
  await platform().scans.follow(id, follows.earlier?.find((entry) => entry.seated === undefined) ?? null);
  await laidAs(id, (now) => now?.seated === undefined);
  // Its own body does not tell where it belongs: it goes back to where it was known to lie.
  const out = scanOf(id);
  if (out && isLost(out)) await lay(out, out.follows?.at ? new Matrix4().fromArray(out.follows.at) : HOME);
}

async function laidAs(id: string, noted: (follows: ScanModel['follows']) => boolean): Promise<void> {
  if (!(await shownWhen(({ scans }) => (scans.some((scan) => scan.id === id && !noted(scan.follows)) ? undefined : true)))) throw new Error('The view did not show the scan there in time; call again.');
  await settled(0);
}
