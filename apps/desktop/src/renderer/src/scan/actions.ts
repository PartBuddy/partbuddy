import { betweenFaces } from '@partbuddy/geometry';
import { BufferAttribute, BufferGeometry } from 'three';
import type { TFunction } from 'i18next';

import type { ScanControl } from '../../../shared/scan';
import { platform } from '../platform';
import { useStudio, type ScanMark } from '../state/store';
import { failureNotice } from '../ui/failure';
import type { ScanEdited } from '../workers/scan.worker';
import { scanGeometry } from './prepare';
import { askScanWorker } from './worker';

/** Takes the marks and measured faces off a scan and puts its tool away. */
export function leaveScanTools(): void {
  const { scanMark, scanFaces } = useStudio.getState();
  scanMark?.geometry.dispose();
  for (const { geometry } of scanFaces) geometry.dispose();
  useStudio.setState({ scanTool: null, scanMark: null, scanFaces: [] });
}

const lit = (corners: Float32Array) => new BufferGeometry().setAttribute('position', new BufferAttribute(corners, 3));

/** Runs one piece of work on a scan at a time; a failure shows as a notice. */
async function work(t: TFunction, run: () => Promise<void>): Promise<void> {
  if (useStudio.getState().scanBusy) return;
  useStudio.setState({ scanBusy: true });
  try {
    await run();
  } catch (error) {
    useStudio.getState().setNotice(failureNotice(error, t));
  } finally {
    useStudio.setState({ scanBusy: false });
  }
}

/** Shows an edited scan and keeps it with the project. */
async function show(id: string, edited: ScanEdited): Promise<void> {
  const before = useStudio.getState().scans.find((scan) => scan.id === id);
  // Taken out, or another project opened, while the worker was at it.
  if (!before) return;
  const { undo, triangles } = edited;
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, geometry: scanGeometry(edited), undo, triangles, edited: true } : scan)) }));
  before.geometry?.dispose();
  leaveScanTools();
  await platform().scans.keep(id, await askScanWorker({ call: 'write', scan: id }));
}

/** Marks what `table`, `loose` or a lasso would take away; nothing is changed until `cutScan`. */
export function markScan(id: string, call: { call: 'table' | 'loose' } | { call: 'lasso'; view: number[]; loop: [number, number][] }, t: TFunction): Promise<void> {
  return work(t, async () => {
    leaveScanTools();
    const marked = await askScanWorker({ ...call, scan: id });
    if (!useStudio.getState().scans.some((scan) => scan.id === id)) return;
    if (!marked) {
      useStudio.getState().setNotice({ tone: 'info', text: t(`scan.nothing.${call.call}`) });
      return;
    }
    const geometry = lit(marked.corners);
    const scanMark: ScanMark = { scan: id, what: call.call, geometry, pieces: marked.pieces ?? null };
    useStudio.setState({ scanMark });
  });
}

export function cutScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => show(id, await askScanWorker({ call: 'cut', scan: id })));
}

export function undoScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => {
    const undone = await askScanWorker({ call: 'undo', scan: id });
    await show(id, undone);
    if (undone.unscaled) await platform().scans.control(id, null);
  });
}

/** Turns the scan so the face at `point` lies on the bed or looks to the front. */
export function standScan(id: string, point: [number, number, number], way: 'down' | 'front', t: TFunction): Promise<void> {
  return work(t, async () => {
    const stood = await askScanWorker({ call: 'stand', scan: id, point, way });
    if (!stood) {
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.nothing.front') });
      return;
    }
    await show(id, stood);
    useStudio.getState().requestView('fit');
  });
}

type Face = ReturnType<typeof useStudio.getState>['scanFaces'][number]['face'];
const radiusOf = ({ surface }: Face) => ('radius' in surface ? surface.radius : 0);
function sameFace(a: Face, b: Face): boolean {
  const { distance = 1, angle } = betweenFaces(a, b);
  return a.surface.kind === b.surface.kind && angle === undefined && distance < 0.1 && Math.abs(radiusOf(a) - radiusOf(b)) < 0.1;
}

/** Measures the face at `point`, beside the one measured before; a third starts anew. */
export function measureFace(id: string, point: [number, number, number], t: TFunction): Promise<void> {
  return work(t, async () => {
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

/** Brings the scan to the size measured on the real part. */
export function scaleScan(id: string, scan: number, real: number, t: TFunction): Promise<void> {
  return work(t, async () => {
    await show(id, await askScanWorker({ call: 'scale', scan: id, by: real / scan }));
    await platform().scans.control(id, { scan, real, scaled: true });
  });
}

export function noteControl(id: string, control: ScanControl, t: TFunction): Promise<void> {
  return work(t, () => platform().scans.control(id, control));
}

/** Back to the scanner's file. */
export function resetScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => {
    leaveScanTools();
    await platform().scans.keep(id, null);
  });
}
