import { IconChevronRight, IconDots, IconNut, IconTriangleSquareCircle, IconTypography } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Disclosure, DisclosurePanel, FileTrigger, ToggleButton } from 'react-aria-components';

import { FIBRE_SHARE, ROOT_LEAST, snapLimit } from '../../../shared/mechanisms';
import { BLOCK_KINDS, DEFAULT_PRINTER, blockLimit, defaultBlock, hasSize, limitRefusal, raisedBlock, strokesKnown, HOOK_DIRECTIONS, hookVector, logoFrom, needsNormal, sizesOf, snapStrain, textDepth, textStroke, widthOnFace, type BlockKind, type BlockSize, type FeatureBlock } from '../../../shared/blocks';
import { HEAD_ALLOWANCE, NUT_DIN_FLATS, THREAD_ALLOWANCE } from '../../../shared/screwSizes';
import { fitClearance, holeRoom, type ToolPrinter } from '../../../shared/toolFit';
import { drawingColours, drawingSize, drawingSvg, mergedColours, naturalWidth, parseDrawing, type Drawing, type DrawingProblem } from '../../../shared/svgDrawing';
import { DrawingDetailNote } from '../assistant/DrawingDetailNote';
import { AdjustButton, DrawingEditor } from '../assistant/DrawingEditor';
import { platform } from '../platform';
import { CadIcon } from '../ui/CadIcon';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { Button, pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { parseAngle, parseLength } from './lengthInput';
import { LengthSlider } from './LengthSlider';
import { useLivePreview } from './livePreview';
import { useFacePosition } from './facePosition';
import { ProbeStatus } from './ProbeStatus';
import { useOneEditor } from './dockEditor';
import { boldable as canBold, FontChoice, setFont, useFontFaces } from './FontChoice';
import { fieldLabelClass, NumberField, TextField } from '../ui/Field';
import { Checkbox, chipToggleClass, SegmentedControl, Select as Choice } from '../ui/Choice';
import { failureNotice } from '../ui/failure';
import { columnFoot, columnForm } from './toolColumn';

function Length({ label, value, onChange, testId }: { label: string; value: number; onChange: (value: number) => void; testId: string }) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState(value.toLocaleString(i18n.language));
  const parsed = parseLength(text);
  // A length that is no number or not above zero is not taken; the field says so instead of ignoring it (audit VW-257).
  const wrong = !(Number.isFinite(parsed) && parsed > 0);
  return (
    <TextField
      label={label}
      value={text}
      onChange={(next) => {
        setText(next);
        const length = parseLength(next);
        if (Number.isFinite(length) && length > 0) onChange(length);
      }}
      inputMode="decimal"
      unit={t('units.mmShort')}
      size="sm"
      error={wrong ? t('field.length') : null}
      testId={testId}
    />
  );
}

/** A length, or an angle, on a slider with its field; a value set elsewhere (a grip, the file) shows in the field at once. */
function SlidValue({ label, value, onChange, track, angle = false, testId }: { label: string; value: number; onChange: (value: number) => void; track: readonly [number, number, number]; angle?: boolean; testId: string }) {
  const { t, i18n } = useTranslation();
  const typed = (length: number) => length.toLocaleString(i18n.language, { useGrouping: false, maximumFractionDigits: 2 });
  const read = angle ? parseAngle : parseLength;
  const taken = (value: number) => Number.isFinite(value) && (angle || value > 0);
  const [text, setText] = useState(typed(value));
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (read(text) !== value) setText(typed(value));
  }
  return (
    <LengthSlider
      label={label}
      text={text}
      onChange={(next) => {
        setText(next);
        if (taken(read(next))) onChange(read(next));
      }}
      angle={angle}
      typed={typed}
      track={track}
      word={taken(read(text)) ? {} : { error: t(angle ? 'field.angle' : 'field.length') }}
      testId={testId}
    />
  );
}

function Words({ label, value, onChange, testId }: { label: string; value: string; onChange: (value: string) => void; testId: string }) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  return (
    <TextField
      label={label}
      value={text}
      onChange={(next) => {
        setText(next);
        if (next.trim()) onChange(next.trim().slice(0, 80));
      }}
      maxLength={80}
      size="sm"
      // An empty text keeps the last one in the preview; the field says so (audit VW-275).
      error={text.trim() ? null : t('field.text')}
      className="col-span-2"
      testId={testId}
    />
  );
}

function Check({ label, hint, selected, onChange, testId, isDisabled, disabledReason }: { label: string; hint?: string; selected: boolean; onChange: (selected: boolean) => void; testId: string; isDisabled?: boolean; disabledReason?: string }) {
  return (
    <Checkbox isSelected={selected} onChange={onChange} isDisabled={isDisabled ?? false} disabledReason={disabledReason} hint={hint} testId={testId}>
      {label}
    </Checkbox>
  );
}

type Vec = [number, number, number];

/** The widest logo the contract takes, mm (`blockSchema`). */
const LOGO_WIDEST = 500;

/** The holes that can be laid out as a row. */
const ROW_KINDS = new Set<BlockKind>(['tappedHole', 'screwHole', 'insertSeat']);

/** One picked flat face of a body that is no standard part, or null. */
export function flatFace(bodies: BodyModel[], picks: Pick[]): { body: string; point: Vec; normal: Vec } | null {
  const [pick] = picks;
  if (picks.length !== 1 || pick?.kind !== 'face') return null;
  const body = bodies[pick.body];
  const normal = body?.model.table.faces[pick.face]?.planeNormal;
  if (!body || !normal) return null;
  const model = useStudio.getState().model;
  if (model.status === 'ready' && model.structure.standardParts?.includes(body.name)) return null;
  return { body: body.name, point: pick.point, normal };
}

/** The blocks that go on a round wall too: SolidCraft wraps text and a drawing onto a cylinder (solid.emboss, 0.47). */
const ROUND_KINDS = new Set<BlockKind>(['text', 'logo']);

/**
 * One picked face a block can go on: a flat face, or a round wall (a cylinder) for text and logos. On a round wall the
 * point is laid exactly onto the cylinder (the click hits its facets) and the normal points straight out of it, on the
 * side the click came from, as the block's plane wants it (planeAt).
 * shortcut: the cylinder is taken in the frame model.faces gives it, as the face's middle is (facePosition.tsx); a round wall
 * of a part in a moved component is then missed. Compare in the component's frame if that turns up.
 */
export function blockFace(bodies: BodyModel[], picks: Pick[]): { body: string; point: Vec; normal: Vec; round: boolean } | null {
  const flat = flatFace(bodies, picks);
  if (flat) return { ...flat, round: false };
  const [pick] = picks;
  if (picks.length !== 1 || pick?.kind !== 'face') return null;
  const body = bodies[pick.body];
  const cylinder = body?.model.table.faces[pick.face]?.cylinder;
  if (!body || !cylinder) return null;
  const model = useStudio.getState().model;
  if (model.status === 'ready' && model.structure.standardParts?.includes(body.name)) return null;
  const dot = (a: readonly number[], b: readonly number[]) => (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
  const length = Math.hypot(...cylinder.axis);
  if (length < 1e-9) return null;
  const axis = cylinder.axis.map((value) => value / length) as Vec;
  const away = pick.point.map((value, i) => value - (cylinder.origin[i] ?? 0)) as Vec;
  const along = dot(away, axis);
  const out = away.map((value, i) => value - along * (axis[i] ?? 0)) as Vec;
  const reach = Math.hypot(...out);
  if (reach < 1e-9) return null;
  // Out of the material: away from the axis on an outer wall, towards it in a bore, as the click's own normal says.
  const sign = dot(out, pick.normal) < 0 ? -1 : 1;
  const r6 = (value: number) => Math.round(value * 1e6) / 1e6 + 0;
  const normal = out.map((value) => r6((sign * value) / reach)) as Vec;
  const point = out.map((value, i) => r6((cylinder.origin[i] ?? 0) + along * (axis[i] ?? 0) + (value / reach) * cylinder.radius)) as Vec;
  return { body: body.name, point, normal, round: true };
}

/** The blocks with a tile of their own in the dock (decided 2026-11-09); the rest are under "More …". */
const TILES = [
  { kind: 'logo', icon: <IconTriangleSquareCircle className="size-icon-sm" aria-hidden /> },
  { kind: 'text', icon: <IconTypography className="size-icon-sm" aria-hidden /> },
  { kind: 'screwHole', icon: <CadIcon name="hole" className="size-icon-sm" /> },
  { kind: 'insertSeat', icon: <IconNut className="size-icon-sm" aria-hidden /> },
] as const satisfies readonly { kind: BlockKind; icon: React.ReactNode }[];
const tiled = (kind: BlockKind) => TILES.some((tile) => tile.kind === kind);

/** The catch's direction named by its world axis, so it matches the axes in the view. */
function hookLabel(vector: Vec, index: number, t: TFunction): string {
  const axis = vector.findIndex((value) => Math.abs(Math.abs(value) - 1) < 1e-6);
  if (axis < 0) return t('blocks.hooks.other', { n: index + 1 });
  const positive = (vector[axis] ?? 0) > 0;
  if (axis === 2) return t(positive ? 'blocks.hooks.up' : 'blocks.hooks.down');
  return t('blocks.hooks.axis', { axis: `${positive ? '+' : '−'}${'XY'[axis] ?? ''}` });
}

/** What the status adds of a snap fit's root radius on trial: nothing when it is as asked (audit MV-10, review of BC-17 S4). */
function rootNote(root: { applied: number | null; wanted: number } | undefined, t: (key: string, values: Record<string, number>) => string): string {
  if (!root || (root.applied !== null && root.applied >= root.wanted - 1e-6)) return '';
  if (root.applied === null) return ` ${t('blocks.rootSharp', {})}`;
  return ` ${t(root.applied < ROOT_LEAST - 1e-9 ? 'blocks.rootTooSmall' : 'blocks.rootSmall', { applied: root.applied, wanted: root.wanted, least: ROOT_LEAST })}`;
}

/** A block as its form starts: the size kept where the kind has it, raised to what the printer prints. */
function firstBlock(kind: BlockKind, face: { body: string; point: Vec; normal: Vec }, size: BlockSize, printer: ToolPrinter): FeatureBlock {
  const sizes = sizesOf(kind);
  return raisedBlock(defaultBlock(kind, face.body, face.point, sizes.includes(size) ? size : (sizes[2] ?? 'M3'), face.normal, printer), printer).block;
}

/**
 * Function blocks at a picked flat face (plan step F1): a tapped hole, a screw hole with room for
 * the head, a seat for a heat-set insert, a nut trap, a screw boss, a slot, text, a logo from an
 * SVG file, a lip or groove for a lid, and a snap fit. Sizes come from standard tables and stay editable; the ghost shows
 * the result before it is built.
 */
export function BlockPanel({ bodies, picks, busy, onGhost, start, onClose }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean; onGhost: (ghost: Uint8Array | null) => void; /** The one block whose form is all it shows, in the tools' column. */ start?: BlockKind; onClose?: () => void }) {
  const { t, i18n } = useTranslation();
  const face = blockFace(bodies, picks);
  // A round wall has no flat frame to move along: the block sits where it was clicked.
  const round = face?.round === true;
  const [open, setOpen] = useState(start !== undefined);
  // The printer in use with the part's material: the form starts from standard sizes raised to what it prints, with the
  // material's fits, and checks by the assistant's limits; main builds with the same (index.ts, toolPrinter).
  const print = useStudio((s) => s.print);
  const printer = useMemo<ToolPrinter>(() => (print ? { ...print.printer, material: print.material } : DEFAULT_PRINTER), [print]);
  // The block's values; body and point come from the picked face.
  const [spec, setBlock] = useState<FeatureBlock>(() => (start && face ? firstBlock(start, face, 'M3', printer) : defaultBlock('tappedHole', '', [0, 0, 0], 'M3')));
  // What a snap arm may bend in the profile's material (mechanisms.ts snapLimit), for the strain line.
  const strainLimit = useMemo(() => snapLimit(printer.material), [printer]);
  // SolidCraft's answer for a block; only the answer for the block as it is now counts (a moved one is tried anew).
  const [status, setStatus] = useState<{ ok: boolean; error?: string; block?: FeatureBlock; unmeasured?: boolean; root?: { applied: number | null; wanted: number } } | null>(null);
  const [fileProblem, setFileProblem] = useState<DrawingProblem | 'unreadable' | null>(null);
  const at = face ? `${face.body}\u0000${face.point.join(',')}\u0000${face.normal.join(',')}` : null;
  // A logo's drawing, as its file was read.
  const logoSvg = spec.block === 'logo' ? spec.svg : '';
  const logoDrawing = useMemo(() => {
    const read = logoSvg ? parseDrawing(logoSvg) : null;
    return read?.ok ? read.drawing : null;
  }, [logoSvg]);
  const drawn = logoDrawing ? drawingSize(logoDrawing) : null;
  const changeLogo = (change: { width: number } | { angle: number }) => setBlock((current) => (current.block === 'logo' ? { ...current, ...change } : current));
  const box =
    spec.block === 'logo' && drawn
      ? { width: spec.width, height: (spec.width * drawn.height) / drawn.width, angle: spec.angle ?? 0, onWidth: (width: number) => changeLogo({ width: Math.min(LOGO_WIDEST, width) }), onAngle: (angle: number) => changeLogo({ angle }) }
      : undefined;
  // Where the block sits on its face, from the face's middle; at first where it was clicked.
  const { place, centre, toMiddle, controls: position, axes } = useFacePosition({ bodies, picks, active: open, busy, testId: 'block', box, wall: round ? face : null });
  // A row of holes: how many across and up, and how far apart, laid out evenly around the position.
  const [row, setRow] = useState<{ count: [number, number]; pitch: [number, number] }>({ count: [1, 1], pitch: [10, 10] });
  const faces = useFontFaces();
  // A bold text goes to SolidCraft in its bold face's full name; the form keeps the family.
  const sent = (b: FeatureBlock): FeatureBlock => (b.block === 'text' && b.font ? { ...b, ...setFont(faces, b.font, b.bold) } : b);
  const block = useMemo<FeatureBlock | null>(() => {
    if (!at) return null;
    const [body = '', clicked = '', normal = ''] = at.split('\u0000');
    const vec = (text: string) => text.split(',').map(Number) as Vec;
    const middle = round ? vec(clicked) : centre;
    if (!middle) return null;
    const mm3 = (value: number) => Math.round(value * 1000) / 1000;
    if (!ROW_KINDS.has(spec.block)) return { ...spec, body, point: middle.map(mm3) as Vec, ...(needsNormal(spec.block) ? { normal: vec(normal) } : {}) };
    const points: Vec[] = [];
    const [nx, ny] = row.count;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const [u, v] = [(i - (nx - 1) / 2) * row.pitch[0], (j - (ny - 1) / 2) * row.pitch[1]];
        points.push(middle.map((value, k) => mm3(value + u * (place?.x[k] ?? 0) + v * (place?.y[k] ?? 0))) as Vec);
      }
    }
    return { ...spec, body, point: points[0] ?? middle, more: points.slice(1) } as FeatureBlock;
  }, [spec, at, centre, round, place, row]);

  // Its fills: with two or more it can be built a body per colour.
  const fills = useMemo(() => (logoDrawing ? drawingColours(logoDrawing) : []), [logoDrawing]);
  // The drawing as the file has it, before its colours were brought down to fewer filaments.
  const [logoFull, setLogoFull] = useState<Drawing | null>(null);
  // The file had a sheet or frame around the drawing, left out.
  const [backdrop, setBackdrop] = useState(false);
  const inlaid = spec.block === 'logo' && spec.mode === 'deboss' && Boolean(spec.colours);
  const fullDrawing = logoFull ?? logoDrawing;
  const fullCount = useMemo(() => (fullDrawing ? drawingColours(fullDrawing).length : 0), [fullDrawing]);
  const [adjusting, setAdjusting] = useState(false);
  // The width the file asks for, when the face is too small for it.
  const [tooWide, setTooWide] = useState<number | null>(null);
  // A logo waits for its file.
  const waiting = block?.block === 'logo' && !block.svg;

  // The ghost keeps up while the block is dragged or its values are typed.
  useLivePreview(
    open && block && !busy && !waiting ? block : null,
    // A size that does not print is said at once, in the interface language, without a trial (refusal.ts).
    (tried) => {
      const limit = blockLimit(tried, printer);
      return limit ? Promise.resolve({ ok: false as const, error: limitRefusal(limit) }) : platform().design.previewBlock(sent(tried));
    },
    (tried, result) => {
      setStatus(result.ok ? { ok: true, block: tried, unmeasured: result.unmeasured === true, ...(result.root ? { root: result.root } : {}) } : { ok: false, error: result.error, block: tried });
      onGhost(result.ok ? result.preview : null);
    },
  );

  const tried = status && (!status.block || status.block === block) ? status : null;
  // A font without a bold face cannot be set bold (SolidCraft refuses it).
  const boldable = canBold(faces, spec.block === 'text' ? (spec.font ?? '') : '');
  useOneEditor('block', open, () => {
    setOpen(false);
    onGhost(null);
  });
  if (!face || !block) return null;
  const kind = (next: BlockKind) => {
    setBlock(firstBlock(next, face, block.size, printer));
    setStatus(null);
    setFileProblem(null);
    onGhost(null);
  };
  const chooseLogo = (files: FileList | null) => {
    const file = files?.[0];
    if (!file || block.block !== 'logo') return;
    void file.text().then(
      (text) => {
        const logo = logoFrom(text);
        setFileProblem('problem' in logo ? logo.problem : null);
        if ('problem' in logo) return;
        setStatus(null);
        const read = parseDrawing(logo.svg);
        setLogoFull(read.ok ? read.drawing : null);
        setBackdrop(logo.backgrounds > 0);
        // A file with a size in mm keeps it unless the face is too small: past its edges an engraving cuts nothing and a raised logo hangs in the air.
        const fit = (width: number) => (place && read.ok ? widthOnFace(width, drawingSize(read.drawing), place.size, block.angle) : width);
        const shrunk = logo.width !== null && fit(logo.width) < logo.width;
        setTooWide(shrunk ? logo.width : null);
        if (shrunk) toMiddle();
        // The fields may have changed while the file was read.
        setBlock((current) => (current.block === 'logo' ? { ...current, svg: logo.svg, width: fit(logo.width ?? current.width), name: file.name.replace(/\.svg$/i, '').slice(0, 200) } : current));
      },
      () => setFileProblem('unreadable'),
    );
  };
  const size = (next: BlockSize) => {
    setBlock(block.block === 'screwHole' ? { ...block, size: next } : block.block === 'slot' ? { ...defaultBlock('slot', face.body, face.point, next, face.normal, printer), length: block.length, depth: block.depth, along: block.along } as FeatureBlock : defaultBlock(block.block, face.body, face.point, next, face.normal, printer));
    setStatus(null);
  };
  const close = () => {
    setOpen(false);
    onGhost(null);
    onClose?.();
  };
  const apply = () => {
    if (!tried?.ok) return;
    close();
    void platform()
      .design.applyBlock(sent(block))
      // A snap fit that came out without its root's radius: said after the form has closed (second review of BC-17).
      .then((built) => {
        // Built, with a sharp root: a warning, not a failure (audit VW-326).
        if (built?.rootSharp) useStudio.getState().setNotice({ tone: 'warning', text: t('blocks.rootSharp') });
      })
      .catch((error: unknown) => {
        useStudio.getState().setNotice(failureNotice(error, t));
      });
  };
  const colours =
    block.block === 'logo' && fills.length > 0 ? (
      <div className="flex w-full flex-col gap-1" data-testid="block-logo-colours">
        <div className="flex items-center gap-2">
          {inlaid ? (
            <span className="text-sm">{t('blocks.logoInlaid', { count: fills.length })}</span>
          ) : (
            <Check label={t('blocks.logoColours', { count: fills.length })} selected={Boolean(block.colours)} onChange={(colours) => setBlock({ ...block, colours })} testId="block-colours" />
          )}
          <span className="flex gap-1" aria-hidden>
            {fills.map((fill) => (
              <span key={fill} className="size-3 rounded-sm border border-border-strong" style={{ background: fill }} />
            ))}
          </span>
        </div>
        {block.colours && fullDrawing && fullCount > 2 ? (
          <Choice
            label={t('blocks.logoMost')}
            value={String(fills.length)}
            items={Array.from({ length: fullCount - 1 }, (_, k) => String(fullCount - k)).map((id) => ({ id, label: id }))}
            onChange={(id) => {
              // The nearest colours merge, the larger area keeping its colour; back up from the file as it was.
              const merged = mergedColours(fullDrawing, Number(id));
              setLogoFull(fullDrawing);
              setBlock({ ...block, svg: drawingSvg(merged, naturalWidth(merged) ?? 100) });
            }}
            testId="block-colours-most"
          />
        ) : null}
        {block.colours ? <p className="text-xs text-text-muted">{t(`blocks.logoColoursHint.${block.mode}`)}</p> : null}
      </div>
    ) : null;
  const sizes = sizesOf(block.block, block.block === 'screwHole' ? block.head : 'none');

  return (
    <div className={start ? columnForm : 'flex flex-col gap-2'} data-testid="block-panel">
      {/* The usual blocks as tiles of their own, the rest behind "More …" with its chooser. */}
      {start ? null : (
      <div className="flex flex-wrap gap-1">
        {TILES.filter((tile) => !round || ROUND_KINDS.has(tile.kind)).map((tile) => (
          <Tip key={tile.kind} label={t(`blocks.tileHints.${tile.kind}`)}>
            <ToggleButton
              isSelected={open && block.block === tile.kind}
              onChange={(next) => {
                if (next) kind(tile.kind);
                else onGhost(null);
                setOpen(next);
              }}
              isDisabled={busy}
              className={chipToggleClass}
              data-testid={`block-tile-${tile.kind}`}
            >
              {tile.icon}
              {t(`blocks.tiles.${tile.kind}`)}
            </ToggleButton>
          </Tip>
        ))}
        {round ? null : (
          <Tip label={t('blocks.moreHint')}>
          <ToggleButton
            isSelected={open && !tiled(block.block)}
            onChange={(next) => {
              if (next && tiled(block.block)) kind('tappedHole');
              if (!next) onGhost(null);
              setOpen(next);
            }}
            isDisabled={busy}
            className={chipToggleClass}
            data-testid="action-block"
          >
            <IconDots className="size-icon-sm" aria-hidden />
            {t('blocks.more')}
          </ToggleButton>
          </Tip>
        )}
      </div>
      )}
      {open ? (
        <div
          className={start ? columnForm : 'flex flex-col gap-2 rounded-md border border-border bg-surface p-2'}
          data-testid="block-form"
          // Esc leaves the form and its preview, the face stays picked.
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return;
            // Esc in a list or a field with a list closes only that list.
            if ((event.target as HTMLElement).closest('[role=combobox], [role=listbox], [role=option]')) return;
            event.preventDefault();
            event.stopPropagation();
            close();
          }}
        >
          {/* The tiles choose their own kind; the list holds only the kinds behind "More …" (audit B-06). */}
          {(start ?? tiled(block.block)) && !hasSize(block.block) ? null : (
            <div className="grid grid-cols-2 gap-2">
              {start ?? tiled(block.block) ? null : <Choice label={t('blocks.kind')} value={block.block} items={BLOCK_KINDS.filter((id) => !tiled(id)).map((id) => ({ id, label: t(`blocks.kinds.${id}`) }))} onChange={(id) => kind(id)} testId="block-kind" />}
              {hasSize(block.block) ? <Choice label={t('blocks.size')} value={block.size} items={sizes.map((id) => ({ id, label: id }))} onChange={(id) => size(id)} testId="block-size" /> : null}
            </div>
          )}
          {block.block === 'logo' ? null : position}
          {block.block === 'logo' ? null : axes}
          {place && ROW_KINDS.has(block.block) ? (
            <div className="flex flex-col gap-1" data-testid="block-row">
              <span className={fieldLabelClass}>{t('blocks.row')}</span>
              <div className="flex flex-wrap items-end gap-2">
                {([0, 1] as const).map((axis) => (
                  <NumberField
                    key={`count-${String(axis)}`}
                    label={t(axis === 0 ? 'blocks.countAcross' : 'blocks.countUp')}
                    unit="×"
                    size="sm"
                    value={row.count[axis]}
                    minValue={1}
                    maxValue={10}
                    step={1}
                    isDisabled={busy}
                    onChange={(next) => {
                      if (!Number.isFinite(next)) return;
                      const count: [number, number] = axis === 0 ? [next, row.count[1]] : [row.count[0], next];
                      setRow({ ...row, count });
                    }}
                    className="w-field-dock"
                    testId={axis === 0 ? 'block-count-x' : 'block-count-y'}
                  />
                ))}
                {([0, 1] as const)
                  .filter((axis) => row.count[axis] > 1)
                  .map((axis) => (
                    <NumberField
                      key={`pitch-${String(axis)}`}
                      label={t(axis === 0 ? 'blocks.pitchAcross' : 'blocks.pitchUp')}
                      unit={t('units.mmShort')}
                      size="sm"
                      value={row.pitch[axis]}
                      minValue={0.5}
                      maxValue={500}
                      step={0.5}
                      isDisabled={busy}
                      formatOptions={{ maximumFractionDigits: 2 }}
                      onChange={(next) => {
                        if (!Number.isFinite(next)) return;
                        const pitch: [number, number] = axis === 0 ? [next, row.pitch[1]] : [row.pitch[0], next];
                        setRow({ ...row, pitch });
                      }}
                      className="w-field-dock"
                      testId={axis === 0 ? 'block-pitch-x' : 'block-pitch-y'}
                    />
                  ))}
              </div>
            </div>
          ) : null}
          {block.block === 'tappedHole' ? (
            <div className="flex flex-col gap-2" key={`${block.block}-${block.size}`}>
              <Check label={t('blocks.through')} selected={block.depth === null} onChange={(through) => setBlock({ ...block, depth: through ? null : 10 })} testId="block-through" />
              {block.depth !== null ? <Length label={t('blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} testId="block-depth" /> : null}
              <Check label={t('blocks.modeled')} hint={t('blocks.modeledHint')} selected={block.modeled} onChange={(modeled) => setBlock({ ...block, modeled })} testId="block-modeled" />
            </div>
          ) : block.block === 'screwHole' ? (
            <div className="grid grid-cols-2 gap-2">
              <Choice
                label={t('blocks.head')}
                value={block.head}
                items={(['cap', 'countersunk', 'none'] as const).map((id) => ({ id, label: t(`blocks.heads.${id}`) }))}
                onChange={(id) => {
                  const head = id;
                  const allowed = sizesOf('screwHole', head);
                  setBlock({ ...block, head, size: allowed.includes(block.size) ? block.size : (allowed[0] ?? 'M3') });
                }}
                testId="block-head"
              />
              <Choice label={t('blocks.fit')} value={block.fit} items={(['close', 'normal', 'loose'] as const).map((id) => ({ id, label: t(`blocks.fits.${id}`) }))} onChange={(id) => setBlock({ ...block, fit: id })} testId="block-fit" />
            </div>
          ) : block.block === 'insertSeat' ? (
            <div className="grid grid-cols-2 gap-2" key={`${block.block}-${block.size}`}>
              <Length label={t('blocks.diameter')} value={block.diameter} onChange={(diameter) => setBlock({ ...block, diameter })} testId="block-diameter" />
              <Length label={t('blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} testId="block-depth" />
            </div>
          ) : block.block === 'boss' ? (
            <div className="grid grid-cols-2 gap-2" key={`${block.block}-${block.size}`}>
              <Length label={t('blocks.diameter')} value={block.diameter} onChange={(diameter) => setBlock({ ...block, diameter })} testId="block-diameter" />
              <Length label={t('blocks.height')} value={block.height} onChange={(height) => setBlock({ ...block, height })} testId="block-height" />
            </div>
          ) : block.block === 'nutTrap' ? (
            <div className="grid grid-cols-2 gap-2" key={`${block.block}-${block.size}`}>
              <Length label={t('blocks.flats')} value={block.flats} onChange={(flats) => setBlock({ ...block, flats })} testId="block-flats" />
              <Length label={t('blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} testId="block-depth" />
            </div>
          ) : block.block === 'slot' ? (
            <div className="grid grid-cols-2 gap-2" key={`${block.block}-${block.size}`}>
              <Length label={t('blocks.length')} value={block.length} onChange={(length) => setBlock({ ...block, length })} testId="block-length" />
              <Length label={t('blocks.width')} value={block.width} onChange={(width) => setBlock({ ...block, width })} testId="block-width" />
              <Choice label={t('blocks.along')} value={block.along} items={(['x', 'y'] as const).map((id) => ({ id, label: t(`blocks.alongs.${id}`) }))} onChange={(id) => setBlock({ ...block, along: id })} testId="block-along" />
              <div className="col-span-2">
                <Check label={t('blocks.through')} selected={block.depth === null} onChange={(through) => setBlock({ ...block, depth: through ? null : 5 })} testId="block-through" />
              </div>
              {block.depth !== null ? <Length label={t('blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} testId="block-depth" /> : null}
            </div>
          ) : block.block === 'text' ? (
            <div className="grid grid-cols-2 gap-2" key={block.block}>
              <Words label={t('blocks.text')} value={block.text} onChange={(text) => setBlock({ ...block, text })} testId="block-text" />
              <Choice label={t('blocks.textMode')} value={block.mode} items={(['deboss', 'emboss'] as const).map((id) => ({ id, label: t(`blocks.textModes.${id}`) }))} onChange={(id) => setBlock({ ...block, mode: id, depth: textDepth(printer) })} testId="block-mode" />
              <Length key={block.mode} label={t('blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} testId="block-depth" />
              <Length label={t('blocks.textHeight')} value={block.height} onChange={(height) => setBlock({ ...block, height })} testId="block-height" />
              <div className="flex items-end pb-1">
                <Check label={t('blocks.bold')} selected={block.bold && boldable} isDisabled={!boldable} disabledReason={t('reasons.noBoldFace')} onChange={(bold) => setBlock({ ...block, bold })} testId="block-bold" />
              </div>
              <FontChoice
                value={block.font ?? ''}
                onChange={(font, canBold) => setBlock({ ...block, font: font || undefined, bold: block.bold && canBold })}
              />
            </div>
          ) : block.block === 'logo' ? (
            <div className="flex flex-col gap-3" key={block.block} data-testid="block-logo">
              <div className="flex min-w-0 items-center gap-3 rounded-md border border-border p-2">
                {block.svg ? (
                  <>
                    {/* On paper white in the dark look too: most logos are black. */}
                    <img src={`data:image/svg+xml,${encodeURIComponent(block.svg)}`} alt="" className="size-control-xl shrink-0 rounded-sm bg-[var(--cs-brand-paper)] object-contain p-1" draggable={false} />
                    <span className="min-w-0 flex-1 truncate text-sm text-text" title={block.name} data-testid="block-logo-name">
                      {block.name}
                    </span>
                  </>
                ) : (
                  <span className="min-w-0 flex-1 text-xs text-text-muted">{t('blocks.hint.logo')}</span>
                )}
                <FileTrigger acceptedFileTypes={['image/svg+xml', '.svg']} onSelect={chooseLogo}>
                  <Button size="sm" className="shrink-0" data-testid="block-logo-file">{t(block.svg ? 'blocks.logoChange' : 'blocks.logoPick')}</Button>
                </FileTrigger>
              </div>
              {backdrop && block.svg ? (
                <p className="text-xs text-text-muted" data-testid="block-logo-backdrop">
                  {t('drawingDetail.backdrop')}
                </p>
              ) : null}
              {tooWide !== null && block.svg ? (
                <p className="text-xs text-text-muted" data-testid="block-logo-shrunk">
                  {t('blocks.logoShrunk', { width: tooWide })}
                </p>
              ) : null}
              {fileProblem ? (
                <p className="text-xs text-danger" role="alert" data-testid="block-logo-problem">
                  {t(`blocks.logoProblems.${fileProblem}`)}
                </p>
              ) : null}
              {adjusting && logoDrawing ? (
                <DrawingEditor
                  drawing={logoDrawing}
                  width={block.width}
                  build={inlaid ? 'inlaid' : block.mode === 'deboss' ? 'engraved' : 'raised'}
                  onClose={() => setAdjusting(false)}
                  onApply={({ svg, width }) => {
                    setAdjusting(false);
                    // Everything read from the file before is stale: its colours, its backdrop, the width field.
                    setLogoFull(null);
                    setBackdrop(false);
                    setTooWide(null);
                    setStatus(null);
                    setBlock({ ...block, svg, width });
                  }}
                />
              ) : null}
              <div className="flex flex-col gap-1">
                <span className={fieldLabelClass}>{t('blocks.textMode')}</span>
                {/* In colour: a pocket with the colour bodies flush in it (blocks.ts colourSteps). */}
                <SegmentedControl
                  aria-label={t('blocks.textMode')}
                  value={inlaid ? 'inlay' : block.mode}
                  options={(['deboss', 'emboss', 'inlay'] as const).map((id) => ({ id, label: t(`blocks.textModes.${id}`), testId: `block-mode-${id}` }))}
                  onChange={(id) => setBlock({ ...block, mode: id === 'emboss' ? 'emboss' : 'deboss', colours: id === 'inlay', depth: textDepth(printer) })}
                  testId="block-mode"
                />
              </div>
              {inlaid ? colours : null}
              {/* As wide as the face; a wider one can still be typed, and is then refused in words. */}
              <SlidValue label={t('blocks.width')} value={block.width} onChange={(width) => setBlock({ ...block, width })} track={[1, Math.min(LOGO_WIDEST, Math.max(10, Math.ceil(place?.size[0] ?? 100))), 0.5]} testId="block-width" />
              <DrawingDetailNote
                drawing={logoDrawing}
                width={block.width}
                build={inlaid ? 'inlaid' : block.mode === 'deboss' ? 'engraved' : 'raised'}
                {...(place && logoDrawing ? { most: widthOnFace(LOGO_WIDEST, drawingSize(logoDrawing), place.size, block.angle) } : {})}
                onWiden={(width) => setBlock({ ...block, width })}
              />
              <SlidValue key={block.mode} label={t(block.mode === 'emboss' ? 'blocks.height' : 'blocks.depth')} value={block.depth} onChange={(depth) => setBlock({ ...block, depth })} track={[Math.max(0.2, printer.layer), 4, 0.1]} testId="block-depth" />
              <SlidValue label={t('logoMove.angle')} value={block.angle ?? 0} onChange={(angle) => setBlock({ ...block, angle })} track={[-180, 180, 1]} angle testId="block-angle" />
              {/* A round wall has no place in numbers: the logo sits where it was clicked. */}
              {position}
              {axes || logoDrawing ? (
                <Disclosure className="group border-t border-border pt-2" data-testid="block-logo-more">
                  <AriaButton slot="trigger" className={`flex h-control-sm w-full items-center gap-2 rounded-sm text-sm text-text ${pressable}`} data-testid="block-logo-more-button">
                    <IconChevronRight className="size-icon-sm shrink-0 transition-transform group-data-[expanded]:rotate-90 motion-reduce:transition-none" aria-hidden />
                    {t('blocks.logoMore')}
                  </AriaButton>
                  <DisclosurePanel>
                    <div className="flex flex-col items-start gap-3 pt-2">
                      {logoDrawing ? <AdjustButton onPress={() => setAdjusting(true)} testId="block-logo-adjust" /> : null}
                      {inlaid || block.mode !== 'emboss' ? null : colours}
                      {axes}
                    </div>
                  </DisclosurePanel>
                </Disclosure>
              ) : null}
            </div>
          ) : block.block === 'snapFit' ? (
            <div className="grid grid-cols-2 gap-2" key={block.block}>
              <Length label={t('blocks.length')} value={block.length} onChange={(length) => setBlock({ ...block, length })} testId="block-length" />
              <Length label={t('blocks.thickness')} value={block.thickness} onChange={(thickness) => setBlock({ ...block, thickness })} testId="block-thickness" />
              <Length label={t('blocks.width')} value={block.width} onChange={(width) => setBlock({ ...block, width })} testId="block-width" />
              <Choice
                label={t('blocks.hook')}
                value={block.hook}
                items={HOOK_DIRECTIONS.map((id, index) => ({ id, label: hookLabel(hookVector(block.point, block.normal, id), index, t) }))}
                onChange={(id) => setBlock({ ...block, hook: id })}
                testId="block-hook"
              />
              <Length label={t('blocks.catchDepth')} value={block.catchDepth} onChange={(catchDepth) => setBlock({ ...block, catchDepth })} testId="block-catch-depth" />
              <Length label={t('blocks.catchLength')} value={block.catchLength} onChange={(catchLength) => setBlock({ ...block, catchLength })} testId="block-catch-length" />
              {/* Over what the material takes the block is refused (blockLimit, in the status); the line names both limits (audit T18, MV-12). */}
              <p className="col-span-2 text-xs text-text-subtle" data-testid="block-strain">
                {t(strainLimit.fibre ? 'blocks.strainFibre' : strainLimit.known ? 'blocks.strain' : 'blocks.strainUnknown', { strain: snapStrain(block).toLocaleString(i18n.language, { maximumFractionDigits: 1 }), most: strainLimit.strain, lying: strainLimit.lying, often: strainLimit.often, material: strainLimit.known ? strainLimit.type : strainLimit.name, fallback: strainLimit.type, share: FIBRE_SHARE })}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2" key={block.block}>
              <Choice label={t('blocks.lipType')} value={block.type} items={(['lip', 'groove'] as const).map((id) => ({ id, label: t(`blocks.lipTypes.${id}`) }))} onChange={(id) => setBlock({ ...block, type: id })} testId="block-lip-type" />
              <Length label={t('blocks.width')} value={block.width} onChange={(width) => setBlock({ ...block, width })} testId="block-width" />
              <Length label={t('blocks.height')} value={block.height} onChange={(height) => setBlock({ ...block, height })} testId="block-height" />
              {block.type === 'groove' ? <Length label={t('blocks.gap')} value={block.gap} onChange={(gap) => setBlock({ ...block, gap })} testId="block-gap" /> : null}
            </div>
          )}
          {/* A logo says it beside its file. */}
          {block.block === 'logo' ? null : <p className="text-xs text-text-subtle">{t(`blocks.hint.${block.block}`, { thread: THREAD_ALLOWANCE, shrink: holeRoom(3, printer.material), room: 2 * fitClearance('push', printer), din: (NUT_DIN_FLATS.M10 ?? 17) + 2 * fitClearance('push', printer), head: HEAD_ALLOWANCE.diameter, layer: printer.layer, depth: textDepth(printer), stroke: textStroke(printer) })}</p>}
          <div className={start ? columnFoot : 'contents'}>
          {waiting ? (
            <p className="text-xs text-text-muted" role="status" data-testid="block-status">
              {t('blocks.logoWaiting')}
            </p>
          ) : (
            <ProbeStatus state={!tried ? 'probing' : tried.ok ? 'ready' : 'refused'} error={tried?.error} ready={`${tried?.unmeasured ? t('blocks.unmeasured') : t('blocks.ready')}${block.block === 'text' && !strokesKnown(block) ? ` ${t('blocks.strokeUnchecked')}` : ''}${rootNote(tried?.root, t)}`} testId="block-status" />
          )}
          <div className="flex gap-2">
            <Button variant="primary" isDisabled={busy || !tried?.ok} disabledReason={busy ? t('reasons.assistantWorking') : undefined} onPress={apply} className="flex-1" data-testid="block-apply">
              {t('blocks.apply')}
            </Button>
            <Button onPress={close} data-testid="block-cancel">
              {t('hud.cancel')}
            </Button>
          </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
