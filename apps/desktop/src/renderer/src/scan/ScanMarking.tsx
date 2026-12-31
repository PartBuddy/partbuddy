import { IconLasso, IconLassoOff, IconTrash } from '@tabler/icons-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Matrix4 } from 'three';

import { useStudio, type ScanModel } from '../state/store';
import { Button } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { dragAction } from '../viewer/navigation';
import { cutMarked, dropMark, markScan, smoothScan } from './actions';
import { viewLink } from './ScanMeshes';

/** Marking what should go, in the 3D view itself: the loop drawn there, and the bar that answers what is marked. */
export function ScanMarking({ scan }: { scan: ScanModel }) {
  const tool = useStudio((s) => s.scanTool);
  const mark = useStudio((s) => s.scanMark);
  const [onto, setOnto] = useState<'add' | 'off'>('add');
  const lasso = tool === 'lasso' || tool === 'smoothLasso';
  return (
    <>
      {lasso ? <Loop scan={scan} onto={mark ? onto : 'add'} /> : null}
      {(mark && !mark.guided) || tool === 'lasso' || tool === 'loose' ? <MarkBar onto={onto} setOnto={setOnto} /> : null}
    </>
  );
}

const NO_KEYS = { shiftKey: false, ctrlKey: false, metaKey: false };

/** A left drag over the view draws a loop, letting go marks what it encloses, or smooths it. Every other button and the wheel move the view as ever. */
function Loop({ scan, onto }: { scan: ScanModel; onto: 'add' | 'off' }) {
  const { t } = useTranslation();
  const [points, setPoints] = useState<[number, number][]>([]);
  const area = useRef<HTMLDivElement>(null);
  const turns = useStudio((s) => dragAction(s.navigation, 'left', NO_KEYS) !== null);
  useEffect(() => {
    const view = area.current?.parentElement;
    if (!view) return;
    let loop: [number, number][] = [];
    /** The space bar is held: the left button belongs to the view. */
    let turning = false;
    const draw = (next: typeof loop) => {
      loop = next;
      setPoints(next);
    };
    const turn = (on: boolean) => {
      turning = on;
      view.style.cursor = on ? 'grab' : 'crosshair';
    };
    const place = (event: PointerEvent): [number, number] => {
      const rect = view.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    };
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || turning || !(event.target instanceof HTMLCanvasElement)) return;
      event.stopPropagation();
      view.setPointerCapture(event.pointerId);
      draw([place(event)]);
    };
    const onMove = (event: PointerEvent) => {
      if (loop.length > 0) draw([...loop, place(event)]);
    };
    const onCancel = () => draw([]);
    const onUp = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const drawn = loop;
      const { aside } = useStudio.getState().scans.find(({ id }) => id === scan.id) ?? {};
      const world = viewLink.matrix?.().multiply(aside ?? new Matrix4()).toArray();
      draw([]);
      // A click or a tiny scribble encloses nothing.
      if (!world || drawn.length < 3) return;
      const { width, height } = view.getBoundingClientRect();
      const round = drawn.map(([x, y]): [number, number] => [(x / width) * 2 - 1, 1 - (y / height) * 2]);
      if (useStudio.getState().scanTool === 'smoothLasso') void smoothScan(scan.id, { view: world, loop: round }, t);
      else void markScan(scan.id, { call: 'lasso', view: world, loop: round, onto }, t);
    };
    // Before a button in focus hears it, the lasso's own above all; one the pointer is not over the view for keeps its key.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== ' ') return;
      if (event.type === 'keyup') {
        if (turning) turn(false);
        return;
      }
      if (!turns || !view.querySelector('canvas:hover') || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]'))) return;
      event.preventDefault();
      event.stopPropagation();
      turn(true);
    };
    const onBlur = () => turn(false);
    turn(false);
    view.addEventListener('pointerdown', onDown, true);
    view.addEventListener('pointermove', onMove);
    view.addEventListener('pointerup', onUp);
    view.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('keyup', onKey, true);
    window.addEventListener('blur', onBlur);
    return () => {
      view.style.cursor = '';
      view.removeEventListener('pointerdown', onDown, true);
      view.removeEventListener('pointermove', onMove);
      view.removeEventListener('pointerup', onUp);
      view.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
      window.removeEventListener('blur', onBlur);
    };
  }, [scan.id, onto, turns, t]);
  return (
    <div ref={area} className="pointer-events-none absolute inset-0" data-testid="scan-lasso-area">
      <svg className="size-full" aria-hidden>
        <polygon points={points.map((point) => point.join(',')).join(' ')} style={{ fill: 'color-mix(in srgb, var(--cs-viewer-removed) 20%, transparent)', stroke: 'var(--cs-viewer-removed)', strokeWidth: 1.5 }} />
      </svg>
    </div>
  );
}

/** What is marked, however it was, and the answer to it: nothing goes before "Remove". */
function MarkBar({ onto, setOnto }: { onto: 'add' | 'off'; setOnto: (onto: 'add' | 'off') => void }) {
  const { t, i18n } = useTranslation();
  const tool = useStudio((s) => s.scanTool);
  const lasso = tool === 'lasso';
  const mark = useStudio((s) => s.scanMark);
  const busy = useStudio((s) => s.scanBusy);
  const turns = useStudio((s) => dragAction(s.navigation, 'left', NO_KEYS) !== null);
  // A notice stands over the bar, not on it: its buttons were hidden for as long as "Loaded" was shown.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { style } = document.documentElement;
    const observer = new ResizeObserver(() => style.setProperty('--view-bar-room', `${String((bar.current?.offsetHeight ?? 0) + 12)}px`));
    if (bar.current) observer.observe(bar.current);
    return () => {
      observer.disconnect();
      style.removeProperty('--view-bar-room');
    };
  }, []);
  return (
    // Beside the scan panel, which reaches down here in a low window.
    <div className="pointer-events-none absolute right-3 bottom-3 left-[calc(var(--spacing-menu-wide)+1.5rem)] z-40 flex justify-center">
      <div ref={bar} role="group" aria-label={t('scan.marking')} className="pointer-events-auto flex animate-fade-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2" data-view-overlay data-testid="scan-mark-bar">
        {mark ? (
          <p className="px-1 text-sm text-text" role="status" data-testid="scan-mark">
            {t(`scan.marked.${mark.what}`, { triangles: new Intl.NumberFormat(i18n.language).format(mark.parts.reduce((sum, { geometry }) => sum + geometry.getAttribute('position').count, 0) / 3), count: mark.pieces ?? 0 })}
          </p>
        ) : null}
        {lasso || tool === 'loose' ? (
          <p className="px-1 text-xs text-text-muted" role="status" data-testid="scan-hint">
            {t(!lasso ? 'scan.hint.loose' : mark && onto === 'off' ? 'scan.hint.lassoOff' : 'scan.hint.lasso')}
            {lasso && turns ? ` ${t('scan.hint.turn')}` : ''}
          </p>
        ) : null}
        {mark ? (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {lasso ? (
              <SegmentedControl
                aria-label={t('scan.lasso.label')}
                value={onto}
                options={[
                  { id: 'add', label: t('scan.lasso.add'), icon: IconLasso },
                  { id: 'off', label: t('scan.lasso.off'), icon: IconLassoOff },
                ]}
                onChange={setOnto}
                className="mr-auto"
                testId="scan-lasso-onto"
              />
            ) : null}
            <Button size="sm" onPress={dropMark} data-testid="scan-mark-cancel">
              {t('scan.do.unmark')}
            </Button>
            <Button size="sm" variant="primary" isDisabled={busy} onPress={() => void cutMarked(t)} data-testid="scan-mark-cut">
              <IconTrash className="size-icon-sm" aria-hidden />
              {t('scan.do.cut')}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
