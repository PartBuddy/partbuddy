import { IconAdjustments, IconArrowBackUp, IconArrowForwardUp, IconChevronDown, IconFlipHorizontal, IconFlipVertical, IconHistory, IconPalette, IconRotateClockwise, IconSquareFilled, IconTrash, IconWand } from '@tabler/icons-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, DialogTrigger, Popover, Dialog as AriaDialog } from 'react-aria-components';

import { drawingDetail, type DetailBuild, type DrawingDetail } from '../../../shared/drawingDetail';
import { backing, boxOf, fillHoles, inPieces, makePrintable, mirror, moveShapes, recolour, removeShapes, scaleShapes, simplify, thicken, turn, welded, type Box, type Printable } from '../../../shared/drawingEdit';
import { drawingColours, drawingSize, drawingSvg, loopsPathData, mergedColours, parseDrawing, type Drawing, type Pt, type Shape } from '../../../shared/svgDrawing';
import { useStudio } from '../state/store';
import { Button, buttonClass, IconButton } from '../ui/Button';
import { Select, Slider } from '../ui/Choice';
import { AlertDialog, Dialog } from '../ui/Dialog';
import { NumberField } from '../ui/Field';
import { popoverClass, POPOVER_OFFSET } from '../ui/Overlay';
import { fineOverlay } from './drawing';

/* eslint-disable no-restricted-syntax -- a drawing's colours are its own data, and its ground is the same in light and dark */
/** A middle grey: black and white parts both show on it. */
const GROUND = '#a9abb0';
const PALETTE = [
  { id: 'black', fill: '#000000' },
  { id: 'white', fill: '#ffffff' },
  { id: 'grey', fill: '#808080' },
  { id: 'red', fill: '#e02424' },
  { id: 'orange', fill: '#f58220' },
  { id: 'yellow', fill: '#ffd500' },
  { id: 'green', fill: '#1a9e4b' },
  { id: 'blue', fill: '#1d71b8' },
  { id: 'purple', fill: '#7b3fb5' },
] as const;
/* eslint-enable no-restricted-syntax */

/** A slider or picker that works from the drawing as it was before it, so moving it back and forth never adds up. */
type LiveKind = 'simplify' | 'thicken' | 'backing' | 'colours' | 'colour';
interface Entry {
  drawing: Drawing;
  /** mm per unit of the drawing. */
  scale: number;
  live?: { kind: LiveKind; value: number; from: Drawing; fill?: string; parts?: string };
}

type Drag =
  | { kind: 'move'; start: Pt; ids: Set<number> }
  | { kind: 'resize'; start: Pt; ids: Set<number>; anchor: Pt }
  | { kind: 'frame'; start: Pt; add: boolean };

/** Room around the drawing on the stage, for the handles and the actions by the selection. */
const MARGIN = 56;
/** A press moves a part only from this many pixels on, so a click stays a click. */
const SLOP = 4;
const CHECK_DELAY_MS = 300;
const ARROWS: Partial<Record<string, Pt>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Path data in the drawing's own units; kept per shape, most shapes stay the same over many edits. */
const pathCache = new WeakMap<Shape, string>();
const ORIGIN = { shapes: [], bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 } } as unknown as Drawing;
function pathOf(shape: Shape): string {
  let d = pathCache.get(shape);
  if (d === undefined) {
    d = loopsPathData(ORIGIN, shape.loops, 1);
    pathCache.set(shape, d);
  }
  return d;
}

function Swatches({ label, fills, chosen, onPick }: { label: string; fills: readonly { fill: string; name: string }[]; chosen?: string | undefined; onPick: (fill: string) => void }) {
  return (
    <div className="flex flex-col gap-1" role="group" aria-label={label}>
      <span className="text-xs text-text-muted">{label}</span>
      <div className="flex flex-wrap gap-1">
        {fills.map(({ fill, name }) => (
          <AriaButton
            key={fill}
            aria-label={name}
            aria-pressed={chosen === fill}
            onPress={() => onPick(fill)}
            className={`size-control-sm rounded-md border outline-none focus-visible:focus-ring ${chosen === fill ? 'border-accent inset-ring-2 inset-ring-accent' : 'border-border-strong'}`}
            style={{ background: fill }}
            data-testid="editor-swatch"
            data-fill={fill}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * "Adjust": a drawing is tidied up before it is placed. Click a part to delete, recolour, move or resize it; the panel
 * works on the whole drawing. Every change can be undone, and nothing leaves before "Apply".
 */
export function DrawingEditor({ drawing, width, build, onClose, onApply }: { drawing: Drawing; width: number; build?: DetailBuild | undefined; onClose: () => void; onApply: (result: { svg: string; width: number }) => void }) {
  const { t } = useTranslation();
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? 0.4);
  const [initial] = useState<Entry>(() => ({ drawing: inPieces(drawing), scale: width / (drawingSize(drawing).width || 1) }));
  const [history, setHistory] = useState<{ past: Entry[]; present: Entry; future: Entry[] }>(() => ({ past: [], present: initial, future: [] }));
  // What a drag or a moving slider shows before it is let go.
  const [preview, setPreview] = useState<Entry | null>(null);
  const [selection, setSelection] = useState<ReadonlySet<number>>(new Set());
  const [frame, setFrame] = useState<[Pt, Pt] | null>(null);
  const [report, setReport] = useState<(Omit<Printable, 'drawing'> & { entry: Entry }) | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [failed, setFailed] = useState(false);

  const { present } = history;
  const shown = preview ?? present;
  const dirty = present !== initial;
  const size = drawingSize(shown.drawing);
  const widthMm = Math.round(size.width * shown.scale * 100) / 100;
  const heightMm = Math.round(size.height * shown.scale * 100) / 100;
  const colours = drawingColours(shown.drawing);
  const picked = [...selection].filter((i) => i < shown.drawing.shapes.length);

  const push = (entry: Entry, keepSelection = false) => {
    setPreview(null);
    setFailed(false);
    if (!keepSelection) setSelection(new Set());
    setHistory((h) => ({ past: [...h.past, h.present], present: entry, future: [] }));
  };
  const edit = (next: Drawing, keepSelection = false) => {
    if (next !== present.drawing) push({ drawing: next, scale: present.scale }, keepSelection);
  };
  const undo = () => {
    setPreview(null);
    setSelection(new Set());
    setHistory((h) => (h.past.length === 0 ? h : { past: h.past.slice(0, -1), present: h.past.at(-1) as Entry, future: [h.present, ...h.future] }));
  };
  const redo = () => {
    setPreview(null);
    setSelection(new Set());
    setHistory((h) => (h.future.length === 0 ? h : { past: [...h.past, h.present], present: h.future[0] as Entry, future: h.future.slice(1) }));
  };

  // ------------------------------------------------------------------ sliders

  // The free colour also belongs to its parts: picking for other parts must not start from before the last pick.
  const parts = picked.join();
  const sameLive = (kind: LiveKind) => present.live?.kind === kind && (kind !== 'colour' || present.live.parts === parts);
  const before = (kind: LiveKind) => (sameLive(kind) ? (present.live as NonNullable<Entry['live']>).from : present.drawing);
  const liveValue = (kind: LiveKind, otherwise: number) => (shown.live?.kind === kind ? shown.live.value : otherwise);
  const applied: Record<LiveKind, (from: Drawing, value: number, fill: string) => Drawing> = {
    // Up to 1.5 % of the width: beyond that a logo loses its shape.
    simplify: (from, value) => simplify(from, (value / 100) * 0.015 * drawingSize(from).width * present.scale, present.scale),
    thicken: (from, value) => thicken(from, value, present.scale),
    backing: (from, value, fill) => backing(from, value, fill, present.scale),
    colours: (from, value) => mergedColours(from, value),
    colour: (from, _, fill) => recolour(from, new Set(picked), fill),
  };
  const liveEntry = (kind: LiveKind, value: number, fill = ''): Entry => {
    const from = before(kind);
    return { drawing: applied[kind](from, value, fill), scale: present.scale, live: { kind, value, from, fill, parts } };
  };
  // A new drawing under the sliders: the backing's colour is one the drawing does not use yet.
  const [backingChoice, setBackingChoice] = useState<string | null>(null);
  const backingFill = backingChoice ?? (PALETTE.find((entry) => !drawingColours(before('backing')).includes(entry.fill) && entry.id !== 'grey')?.fill ?? PALETTE[0].fill);

  // ------------------------------------------------------------------ stage

  const stage = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 560, height: 420 });
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setRoom({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    element.focus();
    return () => observer.disconnect();
  }, []);
  // Fitted to the drawing as last applied, so the picture holds still under a drag.
  const view = present.drawing.bounds;
  const k = Math.max(1e-9, Math.min((room.width - 2 * MARGIN) / (view.maxX - view.minX || 1), (room.height - 2 * MARGIN) / (view.maxY - view.minY || 1)));
  const tx = room.width / 2 - (k * (view.minX + view.maxX)) / 2;
  const ty = room.height / 2 - (k * (view.minY + view.maxY)) / 2;
  const at = (event: { clientX: number; clientY: number }): Pt => {
    const box = (stage.current as HTMLDivElement).getBoundingClientRect();
    return [(event.clientX - box.left - tx) / k, (event.clientY - box.top - ty) / k];
  };
  const selectionBox: Box | null = picked.length > 0 ? boxOf(picked.map((i) => shown.drawing.shapes[i] as Shape)) : null;
  const screen = selectionBox && { left: selectionBox.minX * k + tx, top: selectionBox.minY * k + ty, right: selectionBox.maxX * k + tx, bottom: selectionBox.maxY * k + ty };

  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState(false);
  const onDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return;
    stage.current?.focus();
    const target = event.target as SVGElement;
    const start = at(event);
    const corner = target.dataset.corner;
    const hit = target.dataset.shape;
    const add = event.shiftKey || event.ctrlKey || event.metaKey;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (corner !== undefined && selectionBox) {
      const [cx, cy] = [Number(corner[0]), Number(corner[1])];
      // The opposite corner stays where it is.
      drag.current = { kind: 'resize', start, ids: new Set(picked), anchor: [cx ? selectionBox.minX : selectionBox.maxX, cy ? selectionBox.minY : selectionBox.maxY] };
    } else if (hit !== undefined) {
      const i = Number(hit);
      if (add) {
        const next = new Set(picked);
        if (!next.delete(i)) next.add(i);
        setSelection(next);
        return;
      }
      const ids = selection.has(i) ? new Set(picked) : new Set([i]);
      setSelection(ids);
      drag.current = { kind: 'move', start, ids };
    } else {
      if (!add) setSelection(new Set());
      drag.current = { kind: 'frame', start, add };
    }
  };
  const dragged = (event: React.PointerEvent): Entry | null => {
    const current = drag.current;
    if (!current || current.kind === 'frame') return null;
    const point = at(event);
    const [dx, dy] = [point[0] - current.start[0], point[1] - current.start[1]];
    if (!dragging && Math.hypot(dx, dy) * k < SLOP) return null;
    if (current.kind === 'move') return { drawing: moveShapes(present.drawing, current.ids, dx, dy), scale: present.scale };
    const far = (p: Pt) => Math.hypot(p[0] - current.anchor[0], p[1] - current.anchor[1]);
    return { drawing: scaleShapes(present.drawing, current.ids, Math.max(0.05, far(point) / (far(current.start) || 1)), current.anchor), scale: present.scale };
  };
  const onMove = (event: React.PointerEvent) => {
    const current = drag.current;
    if (!current) return;
    if (current.kind === 'frame') {
      setFrame([current.start, at(event)]);
      return;
    }
    const next = dragged(event);
    if (!next) return;
    setDragging(true);
    setPreview(next);
  };
  function cancelDrag() {
    drag.current = null;
    setDragging(false);
    setFrame(null);
    setPreview(null);
  }
  const onUp = (event: React.PointerEvent) => {
    const current = drag.current;
    const next = dragged(event);
    drag.current = null;
    setDragging(false);
    setFrame(null);
    if (current?.kind === 'frame') {
      const end = at(event);
      const [x0, x1] = [Math.min(current.start[0], end[0]), Math.max(current.start[0], end[0])];
      const [y0, y1] = [Math.min(current.start[1], end[1]), Math.max(current.start[1], end[1])];
      if ((x1 - x0) * k < SLOP && (y1 - y0) * k < SLOP) return;
      const inside = present.drawing.shapes.flatMap((shape, i) => {
        const box = boxOf([shape]);
        return box && box.minX >= x0 && box.maxX <= x1 && box.minY >= y0 && box.maxY <= y1 ? [i] : [];
      });
      setSelection(new Set([...(current.add ? picked : []), ...inside]));
    } else if (next) push(next, true);
    else setPreview(null);
  };

  // ------------------------------------------------------------------ keys

  const onKey = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    const typing = target.closest('input:not([type=range]), textarea') !== null;
    const onStage = target === stage.current;
    const ctrl = event.ctrlKey || event.metaKey;
    const key = event.key.toLowerCase();
    let done = true;
    // A drag under way hears only Esc, which takes it back: any other edit would move the parts under it.
    if (drag.current) {
      if (event.key === 'Escape') cancelDrag();
    } else if (ctrl && key === 'z' && !typing) (event.shiftKey ? redo : undo)();
    else if (ctrl && key === 'y' && !typing) redo();
    else if (ctrl && key === 'a' && !typing) setSelection(new Set(shown.drawing.shapes.map((_, i) => i)));
    else if (event.key === 'Escape' && onStage && picked.length > 0) setSelection(new Set());
    else if ((event.key === 'Delete' || event.key === 'Backspace') && !typing && picked.length > 0) edit(removeShapes(present.drawing, selection));
    else if (onStage && event.key === 'Tab') {
      // Part by part; past the last one the focus moves on, so the stage never traps it.
      const next = picked.length === 0 ? (event.shiftKey ? shown.drawing.shapes.length - 1 : 0) : (picked[0] as number) + (event.shiftKey ? -1 : 1);
      if (next >= 0 && next < shown.drawing.shapes.length) setSelection(new Set([next]));
      else {
        setSelection(new Set());
        done = false;
      }
    } else if (onStage && picked.length > 0 && ARROWS[event.key]) {
      const [x, y] = ARROWS[event.key] as Pt;
      const step = (event.shiftKey ? 5 : 0.5) / present.scale;
      edit(moveShapes(present.drawing, selection, x * step, y * step), true);
    } else if (onStage && selectionBox && (event.key === '+' || event.key === '-')) {
      edit(scaleShapes(present.drawing, selection, event.key === '+' ? 1.05 : 1 / 1.05, [(selectionBox.minX + selectionBox.maxX) / 2, (selectionBox.minY + selectionBox.maxY) / 2]), true);
    } else done = false;
    if (done) {
      // Capture phase: neither the app's own keys (undo the design) nor the dialog's Escape hear it.
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const keys = useRef(onKey);
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    if (confirmClose) return;
    const listen = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener('keydown', listen, true);
    return () => window.removeEventListener('keydown', listen, true);
  }, [confirmClose]);

  // ------------------------------------------------------------------ too fine

  const [checked, setChecked] = useState<{ entry: Entry; detail: DrawingDetail | null; url: string } | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => {
      const detail = drawingDetail(shown.drawing, drawingSize(shown.drawing).width * shown.scale, nozzle, build);
      setChecked({ entry: shown, detail, url: detail ? fineOverlay(detail.mask) : '' });
    }, CHECK_DELAY_MS);
    return () => clearTimeout(timer);
  }, [shown, nozzle, build]);
  const marks = checked && checked.entry === shown ? checked : null;

  const printable = () => {
    const { drawing: next, ...done } = makePrintable(present.drawing, present.scale, nozzle, build);
    const entry = next === present.drawing ? present : { drawing: next, scale: present.scale };
    if (entry !== present) push(entry);
    setReport({ ...done, entry });
  };

  // ------------------------------------------------------------------ leaving

  const close = () => {
    if (dirty) setConfirmClose(true);
    else onClose();
  };
  const apply = () => {
    // Untouched, the file stays as it was.
    if (!dirty) {
      onClose();
      return;
    }
    const out = welded(present.drawing, initial.drawing, present.scale);
    const mm = Math.round(drawingSize(out).width * present.scale * 100) / 100;
    const svg = drawingSvg({ ...out, keepFrame: true }, mm);
    // The same reading the file gets on its way to SolidCraft: too large or too complex is said here.
    if (parseDrawing(svg).ok) onApply({ svg, width: mm });
    else setFailed(true);
  };

  const own = colours.map((fill, n) => ({ fill, name: t('drawingEditor.ownColour', { n: n + 1 }) }));
  const palette = PALETTE.map((entry) => ({ fill: entry.fill, name: t(`drawingEditor.colour.${entry.id}`) }));
  const pickedFills = new Set(picked.map((i) => shown.drawing.shapes[i]?.fill as string));
  const oneFill = pickedFills.size === 1 ? [...pickedFills][0] : undefined;
  const holes = picked.some((i) => (shown.drawing.shapes[i]?.loops.length ?? 0) > 1);
  const moreOfIt = oneFill !== undefined && shown.drawing.shapes.filter((shape) => shape.fill === oneFill).length > picked.length;

  const section = (title: string, children: ReactNode) => (
    <section className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      {children}
    </section>
  );

  return (
    <>
      <Dialog
        onClose={close}
        size="settings"
        centered
        isDismissable={false}
        className="h-[calc(100dvh_-_2rem)] max-h-[760px]"
        bodyClassName="flex overflow-hidden"
        title={t('drawingEditor.title')}
        testId="drawing-editor"
        headExtra={
          <>
            <IconButton size="md" label={t('drawingEditor.undo')} onPress={undo} isDisabled={history.past.length === 0} disabledReason={t('reasons.nothingToUndo')} data-testid="editor-undo">
              <IconArrowBackUp className="size-icon" aria-hidden />
            </IconButton>
            <IconButton size="md" label={t('drawingEditor.redo')} onPress={redo} isDisabled={history.future.length === 0} disabledReason={t('reasons.nothingToRedo')} data-testid="editor-redo">
              <IconArrowForwardUp className="size-icon" aria-hidden />
            </IconButton>
            <Button variant="quiet" onPress={() => push(initial)} isDisabled={!dirty} data-testid="editor-reset">
              <IconHistory className="size-icon-sm" aria-hidden />
              {t('drawingEditor.reset')}
            </Button>
          </>
        }
        footer={
          <>
            {failed ? (
              <p role="alert" className="mr-auto text-sm text-danger">
                {t('drawingEditor.failed')}
              </p>
            ) : null}
            <Button onPress={close} data-testid="editor-cancel">
              {t('dialog.cancel')}
            </Button>
            <Button variant="primary" onPress={apply} isDisabled={shown.drawing.shapes.length === 0} disabledReason={t('drawingEditor.nothingLeft')} data-testid="editor-apply">
              {t('drawingEditor.apply')}
            </Button>
          </>
        }
      >
        <div className="flex min-w-0 flex-1 flex-col">
          <div
            ref={stage}
            tabIndex={0}
            role="application"
            aria-label={t('drawingEditor.stage', { parts: shown.drawing.shapes.length, selected: picked.length })}
            className="relative min-h-0 flex-1 touch-none overflow-hidden outline-none select-none focus-visible:inset-ring-2 focus-visible:inset-ring-focus"
            style={{ background: GROUND }}
            data-testid="editor-stage"
            data-parts={shown.drawing.shapes.length}
            data-selected={picked.length}
          >
            <svg width="100%" height="100%" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={cancelDrag} className="block">
              <g transform={`translate(${String(tx)} ${String(ty)}) scale(${String(k)})`}>
                {shown.drawing.shapes.map((shape, i) => (
                  <path key={i} d={pathOf(shape)} fill={shape.fill} fillRule="evenodd" data-shape={i} className="cursor-move" />
                ))}
                {marks?.detail ? (
                  <image
                    href={marks.url}
                    x={shown.drawing.bounds.minX - (marks.detail.mask.pad * marks.detail.mask.mmPerPx) / shown.scale}
                    y={shown.drawing.bounds.minY - (marks.detail.mask.pad * marks.detail.mask.mmPerPx) / shown.scale}
                    width={(marks.detail.mask.width * marks.detail.mask.mmPerPx) / shown.scale}
                    height={(marks.detail.mask.height * marks.detail.mask.mmPerPx) / shown.scale}
                    className="pointer-events-none"
                    // A white halo, so the red shows on red and dark parts too.
                    style={{ filter: 'drop-shadow(0 0 1px white) drop-shadow(0 0 2px white)' }}
                    data-testid="editor-marks"
                  />
                ) : null}
                {/* The outline as it was, while the slider moves. */}
                {preview?.live?.kind === 'simplify' ? <path d={preview.live.from.shapes.map(pathOf).join('')} fill="none" stroke="black" strokeOpacity={0.45} strokeWidth={1} vectorEffect="non-scaling-stroke" className="pointer-events-none" /> : null}
                {picked.map((i) => {
                  const shape = shown.drawing.shapes[i] as Shape;
                  return (
                    <g key={i} className="pointer-events-none">
                      <path d={pathOf(shape)} fill="none" stroke="white" strokeWidth={4} vectorEffect="non-scaling-stroke" />
                      <path d={pathOf(shape)} fill="none" className="stroke-accent" strokeWidth={2} vectorEffect="non-scaling-stroke" />
                    </g>
                  );
                })}
              </g>
              {screen ? (
                <g>
                  <rect x={screen.left} y={screen.top} width={screen.right - screen.left} height={screen.bottom - screen.top} fill="none" className="pointer-events-none stroke-accent" strokeDasharray="4 3" />
                  {[0, 1].flatMap((cx) =>
                    [0, 1].map((cy) => (
                      <rect key={`${String(cx)}${String(cy)}`} x={(cx ? screen.right : screen.left) - 6} y={(cy ? screen.bottom : screen.top) - 6} width={12} height={12} rx={2} className={`fill-surface stroke-accent ${cx === cy ? 'cursor-nwse-resize' : 'cursor-nesw-resize'}`} strokeWidth={2} data-corner={`${String(cx)}${String(cy)}`} />
                    )),
                  )}
                </g>
              ) : null}
              {frame ? <rect x={Math.min(frame[0][0], frame[1][0]) * k + tx} y={Math.min(frame[0][1], frame[1][1]) * k + ty} width={Math.abs(frame[1][0] - frame[0][0]) * k} height={Math.abs(frame[1][1] - frame[0][1]) * k} className="fill-accent/15 stroke-accent" /> : null}
            </svg>
            {screen && !dragging ? (
              <div
                role="toolbar"
                aria-label={t('drawingEditor.selection', { count: picked.length })}
                className="absolute flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-surface-raised p-1 whitespace-nowrap shadow-2"
                style={{
                  left: Math.min(Math.max((screen.left + screen.right) / 2, 200), room.width - 200),
                  // Above the selection, below it when there is no room above.
                  top: screen.top > 56 ? screen.top - 50 : Math.min(screen.bottom + 14, room.height - 46),
                }}
                data-testid="editor-actions"
              >
                <DialogTrigger>
                  <AriaButton className={buttonClass('quiet', 'md')} data-testid="editor-colour">
                    <IconPalette className="size-icon-sm" aria-hidden />
                    {t('drawingEditor.recolour')}
                    <IconChevronDown className="size-icon-sm" aria-hidden />
                  </AriaButton>
                  <Popover offset={POPOVER_OFFSET} className={popoverClass}>
                    <AriaDialog aria-label={t('drawingEditor.recolour')} className="flex w-menu flex-col gap-3 p-2 outline-none">
                      {({ close: shut }) => {
                        // Closed on a pick: the swatch may move to the drawing's own colours and take the focus with it.
                        const pick = (fill: string) => {
                          shut();
                          edit(recolour(present.drawing, selection, fill), true);
                        };
                        return (
                          <>
                      <Swatches label={t('drawingEditor.inDrawing')} fills={own} chosen={oneFill} onPick={pick} />
                      <Swatches label={t('drawingEditor.moreColours')} fills={palette.filter((entry) => !colours.includes(entry.fill))} chosen={oneFill} onPick={pick} />
                      <label className="flex items-center gap-2 text-sm text-text">
                        <input
                          type="color"
                          value={oneFill ?? PALETTE[0].fill}
                          onChange={(event) => {
                            const entry = liveEntry('colour', 0, event.target.value);
                            // The picker reports every move of its cursor: one undo step for all of them.
                            if (sameLive('colour')) setHistory((h) => ({ ...h, present: entry, future: [] }));
                            else push(entry, true);
                          }}
                          data-testid="editor-colour-free"
                        />
                        {t('drawingEditor.ownChoice')}
                      </label>
                          </>
                        );
                      }}
                    </AriaDialog>
                  </Popover>
                </DialogTrigger>
                {holes ? (
                  <Button variant="quiet" onPress={() => edit(fillHoles(present.drawing, selection), true)} data-testid="editor-fill-holes">
                    <IconSquareFilled className="size-icon-sm" aria-hidden />
                    {t('drawingEditor.fillHoles')}
                  </Button>
                ) : null}
                {moreOfIt ? (
                  <Button variant="quiet" onPress={() => setSelection(new Set(shown.drawing.shapes.flatMap((shape, i) => (shape.fill === oneFill ? [i] : []))))} data-testid="editor-same-colour">
                    <span className="size-3 rounded-sm border border-border-strong" style={{ background: oneFill }} aria-hidden />
                    {t('drawingEditor.sameColour')}
                  </Button>
                ) : null}
                <Button variant="quiet" onPress={() => edit(removeShapes(present.drawing, selection))} data-testid="editor-delete">
                  <IconTrash className="size-icon-sm" aria-hidden />
                  {t('drawingEditor.delete')}
                </Button>
              </div>
            ) : null}
          </div>
          <p className="min-h-[3rem] shrink-0 border-t border-border px-4 py-2 text-xs text-text-muted" data-testid="editor-hint">
            {t(picked.length > 0 ? 'drawingEditor.hintSelected' : 'drawingEditor.hint')}
          </p>
        </div>
        <aside className="flex w-menu-wide shrink-0 flex-col gap-3 overflow-y-auto border-l border-border p-4" aria-label={t('drawingEditor.whole')}>
          {section(
            t('drawingEditor.print'),
            <>
              <Button onPress={printable} data-testid="editor-printable">
                <IconWand className="size-icon-sm" aria-hidden />
                {t('drawingEditor.printable')}
              </Button>
              <div role="status" className="flex flex-col gap-1 text-sm tabular-nums">
                {report && report.entry === present ? (
                  <p className="text-text" data-testid="editor-report">
                    {report.specks + report.fixed === 0 ? t('drawingEditor.nothingDone') : [report.fixed > 0 ? t('drawingEditor.fixed', { count: report.fixed }) : '', report.specks > 0 ? t('drawingEditor.specks', { count: report.specks }) : ''].filter(Boolean).join(', ')}
                  </p>
                ) : null}
                {marks ? (
                  <p className={marks.detail ? 'text-warning' : 'text-text-muted'} data-testid="editor-fine">
                    {marks.detail ? t('drawingEditor.fine', { count: marks.detail.places }) : t('drawingEditor.allFine')}
                  </p>
                ) : null}
              </div>
            </>,
          )}
          {section(
            t('drawingEditor.whole'),
            <>
              <NumberField
                label={t('drawingEditor.width')}
                value={widthMm}
                minValue={1}
                maxValue={1000}
                formatOptions={{ maximumFractionDigits: 2 }}
                unit={t('units.mmShort')}
                stepper={false}
                size="sm"
                onChange={(mm) => {
                  if (Number.isFinite(mm) && mm > 0 && mm !== widthMm) push({ drawing: present.drawing, scale: mm / (drawingSize(present.drawing).width || 1) }, true);
                }}
                hint={t('drawingEditor.height', { height: heightMm })}
                inputTestId="editor-width"
              />
              {drawingColours(before('colours')).length > 1 ? (
                <Select
                  label={t('drawingEditor.colours')}
                  value={String(colours.length)}
                  items={Array.from({ length: drawingColours(before('colours')).length }, (_, n) => String(n + 1)).reverse().map((id) => ({ id, label: id }))}
                  onChange={(id) => push(liveEntry('colours', Number(id)))}
                  testId="editor-colours"
                />
              ) : null}
              <Slider
                label={t('drawingEditor.simplify')}
                value={liveValue('simplify', 0)}
                minValue={0}
                maxValue={100}
                onChange={(value) => setPreview(liveEntry('simplify', value))}
                onChangeEnd={(value) => push(liveEntry('simplify', value))}
                testId="editor-simplify"
              />
              <Slider
                label={t('drawingEditor.thicken')}
                output
                value={liveValue('thicken', 0)}
                minValue={0}
                maxValue={2}
                step={0.05}
                formatOptions={{ style: 'unit', unit: 'millimeter', maximumFractionDigits: 2 }}
                onChange={(value) => setPreview(liveEntry('thicken', value))}
                onChangeEnd={(value) => push(liveEntry('thicken', value))}
                testId="editor-thicken"
              />
              <Slider
                label={t('drawingEditor.backing')}
                output
                value={liveValue('backing', 0)}
                minValue={0}
                maxValue={5}
                step={0.1}
                formatOptions={{ style: 'unit', unit: 'millimeter', maximumFractionDigits: 1 }}
                onChange={(value) => setPreview(liveEntry('backing', value, backingFill))}
                onChangeEnd={(value) => push(liveEntry('backing', value, backingFill))}
                testId="editor-backing"
              />
              {liveValue('backing', 0) > 0 ? (
                <p className="text-xs text-text-muted" data-testid="editor-backing-note">
                  {t('drawingEditor.backingNote')}
                </p>
              ) : null}
              {present.live?.kind === 'backing' && present.live.value > 0 ? (
                <Swatches
                  label={t('drawingEditor.backingColour')}
                  fills={[...drawingColours(before('backing')).map((fill, n) => ({ fill, name: t('drawingEditor.ownColour', { n: n + 1 }) })), ...palette.filter((entry) => !drawingColours(before('backing')).includes(entry.fill))]}
                  chosen={present.live.fill}
                  onPick={(fill) => {
                    setBackingChoice(fill);
                    push(liveEntry('backing', liveValue('backing', 0), fill));
                  }}
                />
              ) : null}
              <div className="flex gap-1">
                <IconButton size="md" tone="secondary" label={t('drawingEditor.mirrorAcross')} onPress={() => edit(mirror(present.drawing, 'x'))} data-testid="editor-mirror-x">
                  <IconFlipVertical className="size-icon" aria-hidden />
                </IconButton>
                <IconButton size="md" tone="secondary" label={t('drawingEditor.mirrorDown')} onPress={() => edit(mirror(present.drawing, 'y'))} data-testid="editor-mirror-y">
                  <IconFlipHorizontal className="size-icon" aria-hidden />
                </IconButton>
                <IconButton size="md" tone="secondary" label={t('drawingEditor.turn')} onPress={() => edit(turn(present.drawing))} data-testid="editor-turn">
                  <IconRotateClockwise className="size-icon" aria-hidden />
                </IconButton>
              </div>
            </>,
          )}
        </aside>
      </Dialog>
      <AlertDialog
        isOpen={confirmClose}
        onClose={() => setConfirmClose(false)}
        title={t('drawingEditor.discardTitle')}
        body={<p>{t('drawingEditor.discardBody')}</p>}
        cancelLabel={t('drawingEditor.keep')}
        confirmLabel={t('drawingEditor.discard')}
        onConfirm={onClose}
        testId="editor-discard"
        confirmTestId="editor-discard-confirm"
      />
    </>
  );
}

/** The button that opens the editor, beside a chosen drawing. */
export function AdjustButton({ onPress, testId, iconOnly = false }: { onPress: () => void; testId: string; iconOnly?: boolean }) {
  const { t } = useTranslation();
  if (iconOnly)
    return (
      <IconButton label={t('drawingEditor.open')} onPress={onPress} data-testid={testId}>
        <IconAdjustments className="size-icon-sm" aria-hidden />
      </IconButton>
    );
  return (
    <Button onPress={onPress} data-testid={testId}>
      <IconAdjustments className="size-icon-sm" aria-hidden />
      {t('drawingEditor.open')}
    </Button>
  );
}
