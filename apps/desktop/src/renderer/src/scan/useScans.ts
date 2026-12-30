import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { UNIT_MM, type ScanEntry } from '../../../shared/scan';
import { platform } from '../platform';
import { useStudio, type ScanModel } from '../state/store';
import { failureNotice } from '../ui/failure';
import { scanGeometry } from './prepare';
import { askScanWorker, ScanFailure } from './worker';

const setScan = (id: string, change: Partial<ScanModel>) => {
  useStudio.setState((state) => ({ scans: state.scans.map((scan) => (scan.id === id ? { ...scan, ...change } : scan)) }));
};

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

    const load = async (entry: ScanEntry) => {
      // Whether the scan is still wanted: another project or a removal may come while it is read.
      const wanted = () => live && useStudio.getState().scans.some((scan) => scan.id === entry.id);
      try {
        const bytes = await api.read(entry.id);
        if (!wanted()) return;
        const { size, triangles } = await askScanWorker({ call: 'read', scan: entry.id, bytes, format: entry.format }, [bytes.buffer as ArrayBuffer]);
        if (!wanted()) return;
        const unit = entry.unit ?? (await api.settleUnit(entry.id, size)).unit ?? 'mm';
        const prepared = await askScanWorker({ call: 'prepare', scan: entry.id, scale: UNIT_MM[unit] });
        if (!wanted()) return;
        setScan(entry.id, { status: 'ready', geometry: scanGeometry(prepared), triangles });
        if (entry.unit === null)
          useStudio.getState().setNotice({ tone: 'success', text: t('scan.loaded', { name: entry.name, size: size.map((value) => number(value * UNIT_MM[unit], 1)).join(' × '), triangles: number(triangles) }) });
      } catch (error) {
        if (!wanted()) return;
        setScan(entry.id, { status: 'error' });
        const reason = error instanceof ScanFailure ? error.reason : null;
        useStudio.getState().setNotice(reason ? { tone: 'danger', text: t(`scan.${reason}`, { name: entry.name }) } : failureNotice(error, t, { title: t('scan.failed', { name: entry.name }) }));
      }
    };

    const show = (entries: ScanEntry[]) => {
      if (!live) return;
      const { scans, scanHidden } = useStudio.getState();
      const ids = new Set(entries.map((entry) => entry.id));
      for (const scan of scans) if (!ids.has(scan.id)) drop(scan);
      const added = entries.filter((entry) => !scans.some((scan) => scan.id === entry.id));
      useStudio.setState({
        scans: entries.map((entry) => {
          const known = scans.find((scan) => scan.id === entry.id);
          return known ? { ...known, name: entry.name } : { id: entry.id, name: entry.name, status: 'loading', geometry: null, triangles: 0 };
        }),
        scanHidden: scanHidden.filter((id) => ids.has(id)),
      });
      for (const entry of added) void load(entry);
    };

    const off = api.onChange(show);
    void api.list().then(show, (error: unknown) => {
      console.warn('PartBuddy: the scans of the project were not read', error);
    });
    return () => {
      live = false;
      off();
      for (const scan of useStudio.getState().scans) drop(scan);
      useStudio.setState({ scans: [], scanHidden: [], scanHover: null });
    };
  }, [documentId, t, i18n.language]);
}
