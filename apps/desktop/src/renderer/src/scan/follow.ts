import { faceMotion } from '@partbuddy/geometry';
import { Matrix4 } from 'three';

import type { ScanAsk, ScanFollows } from '../../../shared/scan';
import { platform } from '../platform';
import { useStudio, type ScanModel, type StudioState } from '../state/store';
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

/** Where the scan belongs in the design as it is; null while the view cannot tell, and it stays. */
function placeOf({ follows, pose }: ScanModel): Matrix4 | null {
  const { model } = useStudio.getState();
  if (model.status !== 'ready') return null;
  if (!follows) return HOME;
  if (follows.seated === undefined) {
    const best = motionOf(follows, model);
    // A hidden body has no faces here: the scan stays until it is seen again.
    return best ? moved(best.motion, follows.at) : model.structure.bodies.some(({ visible }) => !visible) ? null : HOME;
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

let running: Promise<void> | null = null;
/** Lays every scan where it belongs, unless one is being worked on; the end of that calls again. */
function follow(): Promise<void> {
  const layAll = async () => {
    for (let next = astray(); next && !useStudio.getState().scanBusy; next = astray()) await lay(next.scan, next.place);
  };
  running ??= layAll().finally(() => {
    running = null;
  });
  return running;
}

/** Keeps the scans with their bodies until the returned function is called. */
export function keepFollowing(): () => void {
  return useStudio.subscribe((now, before) => {
    if (now.model !== before.model || now.scans !== before.scans || now.scanBusy !== before.scanBusy) void follow();
  });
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
  const { earlier = [], ...before } = scanOf(id)?.follows ?? {};
  const held = ('faces' in before ? [before, ...earlier] : []).filter((entry) => entry.seated === undefined || entry.seated === name);
  // What it goes along with once taken out stays, however often it was put in.
  const own = held.find((entry) => entry.seated === undefined);
  const places = held.filter((entry) => entry.seated !== undefined).slice(0, own ? 4 : 5);
  const faces = marksOf(id, body);
  if (!faces) throw new Error(`"${name}" has no faces to hold the scan by.`);
  await platform().scans.follow(id, { faces, at: pose, seated: name, ...(held.length > 0 ? { earlier: [...places, ...(own ? [own] : [])] } : {}) });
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
}

async function laidAs(id: string, noted: (follows: ScanModel['follows']) => boolean): Promise<void> {
  if (!(await shownWhen(({ scans }) => (scans.some((scan) => scan.id === id && !noted(scan.follows)) ? undefined : true)))) throw new Error('The view did not show the scan there in time; call again.');
  await settled(0);
}
