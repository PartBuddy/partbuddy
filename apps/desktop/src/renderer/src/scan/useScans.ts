import type { ScanPart } from '@partbuddy/geometry';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { UNIT_MM, type ScanEntry } from '../../../shared/scan';
import { platform } from '../platform';
import { GUIDE_START, useStudio, type ScanModel } from '../state/store';
import { failureNotice, noticeOfSeveral } from '../ui/failure';
import { checkScan, endWork, setGuide } from './actions';
import { answerScan } from './answers';
import { keepFollowing } from './follow';
import { scanGeometry } from './prepare';
import { askScanWorker, ScanFailure } from './worker';

const setScan = (id: string, change: Partial<ScanModel>) => {
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, ...change } : scan)) }));
};

/** Asks which part of a 3MF is the template (ScanPartDialog.tsx); not answered when the scan goes meanwhile. */
const choosePart = (scan: string, name: string, parts: ScanPart[]) =>
  new Promise<number | 'all'>((done) => {
    useStudio.setState((state) => ({ scanChoices: [...state.scanChoices, { scan, name, parts, done }] }));
  });

function drop(scan: ScanModel): void {
  scan.geometry?.dispose();
  void askScanWorker({ call: 'drop', scan: scan.id }).catch(() => undefined);
}

/** Keeps the open project's scans in the store: reads each once, in the worker, and drops the ones that are gone. */
export function useScans(): void {
  const { t, i18n } = useTranslation();
  const documentId = useStudio((s) => (s.model.status === 'ready' ? s.model.documentId : null));
  useEffect(() => {
    if (documentId === null) return;
    const api = platform().scans;
    let live = true;
    const number = (value: number, digits = 0) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: digits }).format(value);

    // One file after the other: three of 80 MB at once would all lie in memory while the first is read.
    let reading: Promise<unknown> = Promise.resolve();

    const load = async (entry: ScanEntry) => {
      // Whether the scan is still wanted: another project or a removal may come while it is read.
      const wanted = () => live && useStudio.getState().scans.some((scan) => scan.id === entry.id);
      try {
        const readNow = async (part: ScanEntry['part']) => {
          if (!wanted()) return null;
          const bytes = await api.read(entry.id);
          return wanted() ? askScanWorker({ call: 'read', scan: entry.id, bytes, format: entry.edited ? 'ply' : entry.format, ...(part === undefined ? {} : { part }) }, [bytes.buffer as ArrayBuffer]) : null;
        };
        const read = (part: ScanEntry['part']) => {
          const next = reading.then(() => readNow(part));
          reading = next.catch(() => undefined);
          return next;
        };
        let { part } = entry;
        let found = await read(part);
        if (!found || !wanted()) return;
        const [largest, second] = found.parts;
        if (entry.unit === null && largest && second) {
          part = await choosePart(entry.id, entry.name, found.parts);
          if (!wanted()) return;
          if (part !== largest.part) found = await read(part);
          if (!found || !wanted()) return;
        }
        const { size, triangles, designed } = found;
        const unit = entry.unit ?? (await api.settleUnit(entry.id, size, part)).unit ?? 'mm';
        // An edited scan was written in millimetres.
        const prepared = await askScanWorker({ call: 'prepare', scan: entry.id, scale: entry.edited ? 1 : UNIT_MM[unit] });
        if (!wanted()) return;
        setScan(entry.id, { status: 'ready', geometry: scanGeometry(prepared), triangles, download: designed || entry.format === '3mf', putBack: prepared.putBack });
        // The panel says what to do next, from the start again with every scan that comes.
        if (entry.unit === null) setGuide({ open: true, at: null, done: [], skipped: [] });
        await checkScan(entry.id);
        if (entry.unit === null && wanted()) {
          const text = t('scan.loaded', { name: entry.name, size: size.map((value) => number(value * UNIT_MM[unit], 1)).join(' × '), triangles: number(triangles) });
          noticeOfSeveral({ tone: 'success', text });
        }
      } catch (error) {
        if (!wanted()) return;
        setScan(entry.id, { status: 'error' });
        const reason = error instanceof ScanFailure ? error.reason : null;
        noticeOfSeveral(reason ? { tone: 'danger', text: t(`scan.${reason}`, { name: entry.name }) } : failureNotice(error, t, { title: t('scan.failed', { name: entry.name }) }));
      }
    };

    const show = (entries: ScanEntry[]) => {
      if (!live) return;
      const { scans: before, scanHidden, scanGuide } = useStudio.getState();
      const ids = new Set(entries.map((entry) => entry.id));
      // One that is back as it was scanned is read anew.
      const stays = (scan: ScanModel) => entries.some((entry) => entry.id === scan.id && (entry.edited ?? false) >= scan.edited);
      for (const scan of before) if (!stays(scan)) drop(scan);
      const scans = before.filter(stays);
      const added = entries.filter((entry) => !scans.some((scan) => scan.id === entry.id));
      useStudio.setState({
        scans: entries.map((entry) => {
          const known = scans.find((scan) => scan.id === entry.id);
          const edited = entry.edited ?? false;
          return known ? { ...known, name: entry.name, edited, control: entry.control, was: entry.was, follows: entry.follows } : { id: entry.id, name: entry.name, status: 'loading', geometry: null, triangles: 0, download: false, edited, undo: false, putBack: [], control: entry.control, was: entry.was, follows: entry.follows };
        }),
        scanHidden: [...new Set([...scanHidden.filter((id) => ids.has(id)), ...added.flatMap(({ id, hidden }) => (hidden ? [id] : []))])],
        // What was done to a scan that is gone cannot be taken back.
        ...(scanGuide.did && !scanGuide.did.ids.every((id) => ids.has(id)) ? { scanGuide: { ...scanGuide, did: null } } : {}),
        scanChoices: useStudio.getState().scanChoices.filter((choice) => ids.has(choice.scan)),
      });
      for (const entry of added) void load(entry);
    };

    const off = api.onChange(show);
    // Joined into another or put out of sight: so it stays when the project is opened again.
    const offShown = useStudio.subscribe((now, before) => {
      if (now.scanHidden === before.scanHidden) return;
      for (const { id } of before.scans) {
        const hidden = now.scanHidden.includes(id);
        if (hidden === before.scanHidden.includes(id) || !now.scans.some((scan) => scan.id === id)) continue;
        void api.show(id, !hidden).catch((error: unknown) => {
          console.warn('PartBuddy: whether a scan is shown was not kept', error);
        });
      }
    });
    const offAsk = api.onAsk(({ id, ask }) => {
      void answerScan(ask)
        .then((result) => ({ ok: true as const, result }), (error: unknown) => ({ ok: false as const, message: (error instanceof Error ? error.message : String(error)).slice(0, 1000) }))
        .then((answer) => api.answer(id, answer));
    });
    const offFollow = keepFollowing();
    void api.list().then(show, (error: unknown) => {
      console.warn('PartBuddy: the scans of the project were not read', error);
    });
    return () => {
      live = false;
      off();
      offShown();
      offAsk();
      offFollow();
      for (const { geometry } of useStudio.getState().scans) geometry?.dispose();
      endWork();
      useStudio.setState({ scans: [], scanHidden: [], scanHover: null, scanChoices: [], scanGuide: GUIDE_START, scanForChat: null });
    };
  }, [documentId, t, i18n.language]);
}
