import { IconArrowBackUp, IconBoxAlignBottom, IconCircleDashedCheck, IconLasso, IconLayersSubtract, IconRotate, IconRulerMeasure, IconScanCube, IconSquareArrowDown, IconSquareArrowLeft, IconTableMinus, IconVectorSpline, type Icon } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio, type ScanModel, type ScanTool } from '../state/store';
import { Button } from '../ui/Button';
import { cutScan, cutThrough, fillScan, leaveScanTools, markScan, resetScan, smoothScan, standScan, undoScan } from './actions';
import { ScanCheck } from './ScanCheck';
import { ScanDeviation } from './ScanDeviation';
import { ScanExport } from './ScanExport';
import { ScanFaces } from './ScanFaces';
import { ScanInsert } from './ScanInsert';
import { ScanFreeform } from './ScanFreeform';
import { ScanMerge } from './ScanMerge';
import { ScanPocket } from './ScanPocket';
import { ScanRestore } from './ScanRestore';
import { ScanSection } from './ScanSection';
import { ScanShell } from './ScanShell';
import { ScanSmooth } from './ScanSmooth';
import { viewLink } from './ScanMeshes';

/** The scan picked in the view or the tree, once it is read. */
export function useSelectedScan(): ScanModel | null {
  return useStudio((s) => {
    const picked = s.treeSelection?.kind === 'scan' ? s.treeSelection.id : null;
    return s.scans.find((scan) => scan.id === picked && scan.status === 'ready' && !s.scanHidden.includes(scan.id)) ?? null;
  });
}

/** Cleaning the selected scan and standing it up: each step shows what it takes away before it does. */
export function ScanPanel({ scan }: { scan: ScanModel }) {
  const { t, i18n } = useTranslation();
  const tool = useStudio((s) => s.scanTool);
  const mark = useStudio((s) => s.scanMark);
  const busy = useStudio((s) => s.scanBusy);
  const restoring = useStudio((s) => s.scanTool === 'break' || s.scanRestore !== null);
  const inserting = useStudio((s) => s.scanInsert !== null);
  const merging = useStudio((s) => s.scanMerge !== null);
  // The tools end with the selection.
  useEffect(() => leaveScanTools, [scan.id]);
  const take = (next: ScanTool) => {
    leaveScanTools();
    if (tool !== next) useStudio.setState({ scanTool: next, measuring: false });
  };
  const button = (id: string, Glyph: Icon, onPress: () => void, active = false) => (
    <Button size="sm" variant={active ? 'primary' : 'secondary'} isDisabled={busy} aria-pressed={active} onPress={onPress} className="justify-start" data-testid={`scan-${id}`}>
      <Glyph className="size-icon-sm" aria-hidden />
      {t(`scan.do.${id}`)}
    </Button>
  );
  return (
    <div
      role="group"
      aria-label={t('scan.panel', { name: scan.name })}
      aria-busy={busy}
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="scan-panel"
    >
      <span className="flex min-w-0 items-center gap-1 px-1 text-sm font-menu-heading text-text">
        <IconScanCube className="size-icon-sm shrink-0" aria-hidden />
        <span className="truncate">{scan.name}</span>
      </span>
      {/* Alone while two scans are laid on each other: the panel must not lie over what is clicked there. */}
      {merging ? <ScanMerge scan={scan} /> : (
        <>
          {/* Above all: what is marked waits for an answer, and the panel is taller than most windows. */}
          {mark ? (
            <div className="flex flex-col gap-2 rounded-md bg-surface-sunken p-2" data-testid="scan-mark">
              <p className="text-xs text-text" role="status">
                {t(`scan.marked.${mark.what}`, { triangles: new Intl.NumberFormat(i18n.language).format(mark.geometry.getAttribute('position').count / 3), count: mark.pieces ?? 0 })}
              </p>
              <div className="flex justify-end gap-2">
                <Button size="sm" onPress={leaveScanTools} data-testid="scan-mark-cancel">
                  {t('scan.do.keep')}
                </Button>
                <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void cutScan(scan.id, t)} data-testid="scan-mark-cut">
                  {t('scan.do.cut')}
                </Button>
              </div>
            </div>
          ) : null}
          {mark ? null : <ScanCheck scan={scan} />}
          {scan.download ? (
            <p className="px-1 text-xs text-text-muted" data-testid="scan-licence">
              {t('scan.licence')}
            </p>
          ) : null}
          <section aria-label={t('scan.clean')} className="flex flex-col gap-1">
            <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.clean')}</h4>
            {button('table', IconTableMinus, () => void markScan(scan.id, { call: 'table' }, t))}
            {button('loose', IconLayersSubtract, () => void markScan(scan.id, { call: 'loose' }, t))}
            {button('lasso', IconLasso, () => take('lasso'), tool === 'lasso')}
            {button('fill', IconCircleDashedCheck, () => void fillScan(scan.id, t, (value) => new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(value)))}
          </section>
          <ScanMerge scan={scan} />
          <ScanShell scan={scan} />
          <ScanSmooth scan={scan} take={take} />
          <section aria-label={t('scan.stand')} className="flex flex-col gap-1">
            <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.stand')}</h4>
            {button('straight', IconBoxAlignBottom, () => void standScan(scan.id, null, t))}
            {button('down', IconSquareArrowDown, () => take('down'), tool === 'down')}
            {button('front', IconSquareArrowLeft, () => take('front'), tool === 'front')}
          </section>
          <section aria-label={t('scan.measure')} className="flex flex-col gap-1">
            <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.measure')}</h4>
            {button('face', IconRulerMeasure, () => take('face'), tool === 'face')}
          </section>
          {tool && tool !== 'cut' && tool !== 'pairs' && tool !== 'smooth' && tool !== 'smoothLasso' && tool !== 'form' ? (
            <p className="px-1 text-xs text-text-muted" role="status" data-testid="scan-hint">
              {t(`scan.hint.${tool}`)}
            </p>
          ) : null}
          <ScanFaces key={`faces-${scan.geometry?.uuid ?? ''}`} scan={scan} />
          <section aria-label={t('scan.cut.title')} className="flex flex-col gap-2">
            <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.cut.title')}</h4>
            {button('section', IconVectorSpline, () => {
              take('cut');
              // The first cut goes through the middle, to have something to look at.
              const box = scan.geometry?.boundingBox;
              if (tool !== 'cut' && box) void cutThrough(scan.id, 2, Math.round((box.min.z + box.max.z) * 50) / 100, t);
            }, tool === 'cut')}
            {tool === 'cut' ? <ScanSection scan={scan} /> : null}
          </section>
          <ScanFreeform scan={scan} />
          <ScanRestore scan={scan} />
          <ScanDeviation scan={scan} />
          {/* One at a time: the panel is as tall as the view already. */}
          {tool === 'cut' || restoring ? null : <ScanInsert scan={scan} />}
          {tool === 'cut' || restoring || inserting ? null : (
            <section aria-label={t('scan.pocket.title')} className="flex flex-col gap-2">
              <h4 className="px-1 text-xs font-medium text-text-subtle">{t('scan.pocket.title')}</h4>
              <ScanPocket scan={scan} />
            </section>
          )}
          {/* A changed scan starts over. */}
          {tool === 'cut' || restoring ? null : <ScanExport key={scan.geometry?.uuid} scan={scan} />}
          {scan.undo || scan.edited ? (
            <div className="flex flex-wrap gap-1 border-t border-border pt-2">
              {scan.undo ? (
                <Button size="sm" variant="quiet" isDisabled={busy} onPress={() => void undoScan(scan.id, t)} data-testid="scan-undo">
                  <IconArrowBackUp className="size-icon-sm" aria-hidden />
                  {t('scan.do.undo')}
                </Button>
              ) : null}
              {scan.edited ? (
                <Button size="sm" variant="quiet" isDisabled={busy} tooltip={t('scan.resetHint')} onPress={() => void resetScan(scan.id, t)} data-testid="scan-reset">
                  <IconRotate className="size-icon-sm" aria-hidden />
                  {t('scan.do.reset')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Lies over the 3D view while the lasso is on: a drag draws the loop, letting go marks what it encloses, or smooths it. */
export function ScanLasso({ scan }: { scan: ScanModel }) {
  const { t } = useTranslation();
  const [points, setPoints] = useState<[number, number][]>([]);
  const area = useRef<HTMLDivElement>(null);
  const place = (event: React.PointerEvent): [number, number] => {
    const rect = event.currentTarget.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  };
  return (
    <div
      ref={area}
      className="absolute inset-0 cursor-crosshair touch-none"
      data-testid="scan-lasso-area"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setPoints([place(event)]);
      }}
      onPointerMove={(event) => {
        if (points.length > 0) setPoints([...points, place(event)]);
      }}
      onPointerCancel={() => setPoints([])}
      onPointerUp={() => {
        const rect = area.current?.getBoundingClientRect();
        const view = viewLink.matrix?.();
        setPoints([]);
        // A click or a tiny scribble encloses nothing.
        if (!rect || !view || points.length < 3) return;
        const loop = points.map(([x, y]): [number, number] => [(x / rect.width) * 2 - 1, 1 - (y / rect.height) * 2]);
        if (useStudio.getState().scanTool === 'smoothLasso') void smoothScan(scan.id, { view: view.toArray(), loop }, t);
        else void markScan(scan.id, { call: 'lasso', view: view.toArray(), loop }, t);
      }}
    >
      <svg className="size-full" aria-hidden>
        <polygon points={points.map((point) => point.join(',')).join(' ')} style={{ fill: 'color-mix(in srgb, var(--cs-viewer-removed) 20%, transparent)', stroke: 'var(--cs-viewer-removed)', strokeWidth: 1.5 }} />
      </svg>
    </div>
  );
}
