import { faceMotion } from '@partbuddy/geometry';
import { Matrix4 } from 'three';

import type { ScanAsk } from '../../../shared/scan';
import { platform } from '../platform';
import { useStudio, type ScanModel } from '../state/store';
import type { ScanAnswers } from '../workers/scan.worker';
import { attach, busy, leaveScanTools, mirrored, shownWhen } from './actions';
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

/** Where the scan belongs in the design as it is; null while the view cannot tell. */
function placeOf({ follows }: ScanModel): Matrix4 | null {
  const { model } = useStudio.getState();
  if (model.status !== 'ready') return null;
  if (!follows) return HOME;
  let best: ReturnType<typeof faceMotion> = null;
  for (const { model: body } of model.bodies) {
    const found = faceMotion(follows.faces, body.table.faces);
    if (found && found.agree > (best?.agree ?? 0)) best = found;
  }
  // Built anew with other sizes, hardly a face tells where the body lies; as it is still there, the thing stays in it.
  if (follows.seated !== undefined && (best?.agree ?? 0) < TELLING && model.structure.bodies.some(({ name }) => name === follows.seated)) return follows.at ? new Matrix4().fromArray(follows.at) : HOME;
  // A hidden body has no faces here: the scan stays until it is seen again.
  if (!best) return model.structure.bodies.some(({ visible }) => !visible) ? null : HOME;
  return follows.at ? best.motion.multiply(new Matrix4().fromArray(follows.at)) : best.motion;
}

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
/** Lays the scan where it sits in a body, and shows it there; null, and as it lay, where it comes to rest nowhere near. */
export async function seatInto(id: string, { body: name, revision, up, front, point }: Into): Promise<Omit<NonNullable<ScanAnswers['seat']>, 'pose'> | null> {
  const body = await mirrored(name, revision);
  const index = body?.model.geometry.index;
  if (!body || !index) throw new Error('The view did not show the body in time; call again.');
  const seat = await busy('seat', () => askScanWorker({ call: 'seat', scan: id, positions: Float32Array.from(body.model.geometry.getAttribute('position').array), index: Uint32Array.from(index.array), up, front, point }));
  if (!seat) return null;
  const { pose, ...rest } = seat;
  await attach(id, body, pose);
  await laidAs(id, (follows) => follows?.seated === name && follows.at?.every((value, i) => value === pose[i]) === true);
  useStudio.getState().setScanShown(id, true);
  return rest;
}

/** Takes the scan out of the body it was put into: it lies again where it was scanned. */
export async function unseat(id: string): Promise<void> {
  await platform().scans.follow(id, null);
  await laidAs(id, (follows) => follows === undefined);
}

async function laidAs(id: string, noted: (follows: ScanModel['follows']) => boolean): Promise<void> {
  await shownWhen(({ scans }) => (scans.some((scan) => scan.id === id && !noted(scan.follows)) ? undefined : true));
  await settled(0);
}
