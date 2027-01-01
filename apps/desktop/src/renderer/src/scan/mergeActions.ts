import type { TFunction } from 'i18next';
import { Matrix4, Vector3 } from 'three';

import { platform } from '../platform';
import { useStudio, type ScanLaid, type ScanMerge } from '../state/store';
import { buffersOf } from './buffers';
import { leaveScanTools, show, work } from './actions';
import { askMergeWorker, MergeStopped } from './mergeWorker';
import { askScanWorker, ScanGone } from './worker';

/** Joining the selected scan with others of the same part: laid on each other first, joined only when the user says so. */

type Vec3 = [number, number, number];

const setMerge = (change: Partial<ScanMerge>) => {
  useStudio.setState(({ scanMerge }) => (scanMerge ? { scanMerge: { ...scanMerge, ...change } } : {}));
};
const place = (id: string, placed: Matrix4 | undefined) => {
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, placed } : scan)) }));
};

/** As `work`; ended by the user it says nothing, failed it puts the merge away. */
const merging = (t: TFunction, run: () => Promise<void>) =>
  work(t, 'merge', async () => {
    try {
      await run();
    } catch (error) {
      if (error instanceof MergeStopped || error instanceof ScanGone) return;
      leaveScanTools();
      throw error;
    }
  });

/** Shows how the scans lie on each other. In several ways: the user has to say which, by three places. */
function lay(other: string, laid: ScanLaid[]): void {
  const [only, ...more] = laid;
  setMerge({ laid, clicks: null });
  useStudio.setState({ scanTool: null });
  if (only && more.length === 0) place(other, new Matrix4().fromArray(only.motion));
  else askPairs();
}

export function layScan(id: string, other: string, t: TFunction): Promise<void> {
  return merging(t, async () => {
    leaveScanTools();
    useStudio.setState({ scanMerge: { other, laid: null, clicks: null, joining: false }, measuring: false });
    useStudio.getState().setScanShown(other, true);
    const first = await askScanWorker({ call: 'mesh', scan: id });
    const second = await askScanWorker({ call: 'mesh', scan: other });
    // Put away before there was a worker to end.
    if (useStudio.getState().scanMerge === null) return;
    lay(other, await askMergeWorker({ call: 'align', first, second }, [...buffersOf(first), ...buffersOf(second)]));
  });
}

/** Lays all the others on the selected one, each on what lies already. */
export function layAll(id: string, others: string[], t: TFunction): Promise<void> {
  return merging(t, async () => {
    const [other] = others;
    if (other === undefined) return;
    leaveScanTools();
    useStudio.setState({ scanMerge: { other, laid: null, clicks: null, joining: false, all: [] }, measuring: false });
    const scans = [];
    for (const scan of [id, ...others]) scans.push(await askScanWorker({ call: 'mesh', scan }));
    // Put away before there was a worker to end.
    if (useStudio.getState().scanMerge === null) return;
    const found = await askMergeWorker({ call: 'alignAll', scans }, scans.flatMap(buffersOf));
    const all = others.map((one, i) => ({ id: one, laid: found[i] ?? null }));
    for (const one of all) if (one.laid) place(one.id, new Matrix4().fromArray(one.laid.motion));
    setMerge({ all });
  });
}

/** Puts the other scan beside the selected one, to click the same three places on both. */
export function askPairs(): void {
  const { scanMerge, scans, treeSelection, requestView } = useStudio.getState();
  const boxOf = (id: string | undefined) => scans.find((scan) => scan.id === id)?.geometry?.boundingBox;
  const [here, there] = [boxOf(treeSelection?.kind === 'scan' ? treeSelection.id : undefined), boxOf(scanMerge?.other)];
  if (!scanMerge || !here || !there) return;
  const gap = here.getSize(new Vector3()).length() * 0.15;
  const [to, from] = [here.getCenter(new Vector3()), there.getCenter(new Vector3())];
  place(scanMerge.other, new Matrix4().makeTranslation(here.max.x + gap - there.min.x, to.y - from.y, to.z - from.z));
  setMerge({ clicks: [] });
  useStudio.setState({ scanTool: 'pairs' });
  requestView('fit');
}

/** Takes a clicked place, by turns on the selected and the other scan; after three on each the scans are laid by them. */
export function clickPair(scan: string, point: Vec3, t: TFunction): Promise<void> {
  const { scanMerge, scans, scanBusy } = useStudio.getState();
  if (!scanMerge?.clicks || scanBusy) return Promise.resolve();
  const onOther = scanMerge.clicks.length % 2 === 1;
  if ((scan === scanMerge.other) !== onOther) return Promise.resolve();
  const placed = scans.find((entry) => entry.id === scan)?.placed;
  const clicks: Vec3[] = [...scanMerge.clicks, placed ? new Vector3(...point).applyMatrix4(placed.clone().invert()).toArray() : point];
  setMerge({ clicks });
  if (clicks.length < 6) return Promise.resolve();
  return merging(t, async () => {
    const pairs = [0, 2, 4].map((i): [Vec3, Vec3] => [clicks[i] ?? point, clicks[i + 1] ?? point]);
    const found = await askMergeWorker({ call: 'points', pairs });
    if (found) lay(scanMerge.other, [found]);
    else {
      setMerge({ clicks: [] });
      useStudio.getState().setNotice({ tone: 'info', text: t('scan.merge.line') });
    }
  });
}

/** A file that holds two scans which do not quite lie on each other: takes them apart, lays them right and joins them. */
export function joinHalves(id: string, t: TFunction): Promise<void> {
  return merging(t, async () => {
    leaveScanTools();
    useStudio.setState({ scanMerge: { other: id, laid: null, clicks: null, joining: true }, measuring: false });
    const halves = await askScanWorker({ call: 'halves', scan: id });
    // Put away before there was a worker to end.
    if (useStudio.getState().scanMerge === null) return;
    if (!halves) throw new Error('the scan does not come apart into two');
    const [first, second] = halves;
    const { mesh, fit } = await askMergeWorker({ call: 'halves', first, second }, [...buffersOf(first), ...buffersOf(second)]);
    await show(id, await askScanWorker({ call: 'merged', scan: id, mesh }, buffersOf(mesh)), 'clean');
    // Two scans of the same side are as good here as front and back.
    const sure = fit.problem === null || fit.problem === 'same-side';
    useStudio.getState().setNotice({ tone: sure ? 'success' : 'warning', text: t(sure ? 'scan.check.joined' : 'scan.check.unsure') });
  });
}

/** Joins the scans as they are shown; the selected one becomes both, the other is hidden and stays as it is. */
export function joinScans(id: string, t: TFunction): Promise<void> {
  return merging(t, async () => {
    const { scanMerge, scans } = useStudio.getState();
    const [laid] = scanMerge?.laid ?? [];
    if (!scanMerge || (!laid && !scanMerge.all)) return;
    const { other, all } = scanMerge;
    const others = all ? all.filter((one) => one.laid).map((one) => one.id) : [other];
    setMerge({ joining: true });
    const { mesh, splinters } = laid ? await askMergeWorker({ call: 'join', motion: laid.motion }) : await askMergeWorker({ call: 'joinAll', motions: (all ?? []).map((one) => one.laid && one.laid.motion) });
    // One that is the whole already keeps its name, whoever gave it.
    const first = scans.find((scan) => scan.id === id)?.was === undefined;
    // Past this point it cannot be ended: the scan takes the new surface.
    const merged = await askScanWorker({ call: 'merged', scan: id, others, whole: first, mesh }, buffersOf(mesh));
    await show(id, merged, 'merge', others);
    for (const one of others) useStudio.getState().setScanShown(one, false);
    // By the name of one side nobody would look for the whole.
    const whole = t('scan.merge.whole');
    const taken = scans.filter((scan) => scan.id !== id).map(({ name }) => name);
    let name = whole;
    for (let n = 2; taken.includes(name); n += 1) name = `${whole} ${String(n)}`;
    if (first) await platform().scans.rename(id, name, 'whole');
    useStudio.getState().setNotice({ tone: 'success', text: all ? t('scan.merge.doneAll', { count: others.length + 1 }) : t('scan.merge.done', { name: scans.find((scan) => scan.id === other)?.name ?? '', count: splinters }) });
  });
}
