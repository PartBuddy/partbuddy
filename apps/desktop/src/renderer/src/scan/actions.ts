import { BufferAttribute, BufferGeometry } from 'three';
import type { TFunction } from 'i18next';

import { platform } from '../platform';
import { useStudio, type ScanMark } from '../state/store';
import { failureNotice } from '../ui/failure';
import type { ScanEdited } from '../workers/scan.worker';
import { scanGeometry } from './prepare';
import { askScanWorker } from './worker';

/** Takes the marks off a scan and puts its tool away. */
export function leaveScanTools(): void {
  useStudio.getState().scanMark?.geometry.dispose();
  useStudio.setState({ scanTool: null, scanMark: null });
}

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
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(marked.corners, 3));
    const scanMark: ScanMark = { scan: id, what: call.call, geometry, pieces: marked.pieces ?? null };
    useStudio.setState({ scanMark });
  });
}

export function cutScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => show(id, await askScanWorker({ call: 'cut', scan: id })));
}

export function undoScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => show(id, await askScanWorker({ call: 'undo', scan: id })));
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

/** Back to the scanner's file. */
export function resetScan(id: string, t: TFunction): Promise<void> {
  return work(t, async () => {
    leaveScanTools();
    await platform().scans.keep(id, null);
  });
}
