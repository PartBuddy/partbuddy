import { IconAngle, IconArrowsExchange, IconBookmarkPlus, IconCamera, IconCopy, IconDimensions, IconPhotoDown, IconPlus, IconPresentation, IconRuler, IconRuler3, IconSpacingHorizontal, IconX, IconArrowsSplit2, IconBoxMultiple, IconChevronDown, IconDots, IconLayoutGrid, IconMaximize, IconZoomScan, IconPlayerPause, IconPlayerPlay, IconRotate3d, IconArrowAutofitWidth, IconSlice, IconStack2 } from '@tabler/icons-react';
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, DialogTrigger, MenuTrigger, Popover, Separator, ToggleButton, Toolbar } from 'react-aria-components';

import { MAX_EXTRA_SECTIONS, treeBodies, useStudio, type DisplayMode, type Section, type StandardView } from '../state/store';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import { runCommand, useCommand } from '../commands/useCommand';
import { CadIcon } from '../ui/CadIcon';
import { ScanGuide } from '../scan/ScanGuide';
import { JointPanel, playableValues } from './JointPanel';
import { CameraSections } from './CubeTools';
import { SavedViews, SavedViewsMenu } from './SavedViewsMenu';
import { hideInView, isolateInView, pickedBodies, showInView } from './viewHidden';
import { usePrintabilityLimits } from './printability';
import { useMeasureText } from './MeasureTool';
import { pickerLink } from './pickerLink';
import { measureWall } from './wallAt';
import { WALL_FADE, WALL_NEAR } from './wallTint';
import { startPresenting } from './Presentation';
import { keepShotChoice, readShotChoice, SHOT_FACTORS, takeShot, type ShotChoice } from './screenshot';
import { platform } from '../platform';
import { failureNotice } from '../ui/failure';
import { explodeAlong } from './explode';
import { useBodyBoxes, usePlaySteps } from './motion';
import { POPOVER_OFFSET, popoverPanelClass } from '../ui/Overlay';
import { bodiesBox, faceSection, leaveSection, sectionSpan } from './section';
import { PlaneNumber } from './SectionHandle';
import { ariaKeys, commandKeys, keyLabel, type CommandId } from '../commands/registry';
import { Button, iconButtonClass, lockedProps, toggleSelected } from '../ui/Button';
import { Tip as UiTip, type TipProps } from '../ui/Tooltip';
import { NumberField } from '../ui/Field';
import { SegmentedControl, Slider, Switch } from '../ui/Choice';
import { Menu, MenuItem, MenuPopover, MenuSection } from '../ui/Menu';

/** View tools: the shared icon button look; a tool that stays on shows the accent's quiet fill. */
const tool = `${iconButtonClass('md')} text-xs font-semibold ${toggleSelected}`;

/**
 * Where the whole bar fits with them, the tools say their names beside the symbols (target picture viewport-leisten,
 * W5: no longer only from a 64 rem view); narrower, the symbols alone with the names in the tooltips, and only then
 * do tools go under "More" (useOverflow).
 */
const wide = 'group-data-[words]/bar:w-auto group-data-[words]/bar:gap-1 group-data-[words]/bar:px-2';
const barTool = `${tool} ${wide}`;

function ToolWord({ children }: { children: string }) {
  return <span className="hidden text-sm font-normal group-data-[words]/bar:inline">{children}</span>;
}

/**
 * The tools' tooltips open below them, away from the model. Above, over the title bar, they covered the project name,
 * undo and "Saved" and crossed the bar's edge: rated worse than covering the camera switch's label (blind review 09.12.2026).
 */
function Tip(props: Omit<TipProps, 'placement'>) {
  return <UiTip placement="bottom" {...props} />;
}

export const DISPLAY_MODES: DisplayMode[] = ['shadedEdges', 'shaded', 'hiddenEdges', 'xray', 'wireframe', 'printed'];

/** How the bodies are drawn (UI upgrade step 9): a menu with one choice. */
function DisplayModeMenu() {
  const { t } = useTranslation();
  return (
    <MenuTrigger>
      <Tip label={t('viewer.display.title')}>
        {/* The arrow says it opens a menu (target picture viewport-leisten). */}
        <AriaButton aria-label={t('viewer.display.title')} className={`${iconButtonClass('md')} w-auto gap-hairline px-1 group-data-[words]/bar:gap-1 group-data-[words]/bar:px-2`} data-testid="display-mode" data-slot="display">
          <IconBoxMultiple className="size-icon-sm" aria-hidden />
          <ToolWord>{t('viewer.display.title')}</ToolWord>
          <IconChevronDown className="size-icon-sm text-text-subtle" aria-hidden />
        </AriaButton>
      </Tip>
      <MenuPopover placement="bottom">
        <DisplayModeList />
      </MenuPopover>
    </MenuTrigger>
  );
}

/** The six display modes, one chosen, and the camera's settings: in the bar's menu and in the 3D view's menu. */
export function DisplayModeList() {
  const { t } = useTranslation();
  const mode = useStudio((s) => s.displayMode);
  const setMode = useStudio((s) => s.setDisplayMode);
  // The layers "As printed" draws, from the printer's profile.
  const layer = useStudio((s) => s.print?.printer.layer);
  return (
    <Menu
      aria-label={t('viewer.display.title')}
      selectionMode="single"
      disallowEmptySelection
      selectedKeys={[mode]}
      onSelectionChange={(keys) => {
        if (keys === 'all') return;
        const [key] = [...keys];
        if (DISPLAY_MODES.includes(key as DisplayMode)) setMode(key as DisplayMode);
      }}
    >
      <MenuSection heading={t('viewer.display.title')}>
        {DISPLAY_MODES.filter((id) => id !== 'printed').map((id) => (
          <MenuItem key={id} id={id} label={t(`viewer.display.${id}`)} command={`view.display.${id}`} />
        ))}
      </MenuSection>
      <MenuSection aria-label={t('viewer.display.printed')}>
        <MenuItem id="printed" label={t('viewer.display.printed')} command="view.display.printed" detail={layer === undefined ? undefined : t('viewer.display.layer', { height: layer })} />
      </MenuSection>
      <CameraSections />
    </Menu>
  );
}

/**
 * The open section (B10b: up to three planes): one row per plane, a plane added on the next free axis, the
 * others removed by their cross. Together they take away the corner on their cut sides.
 */
function SectionPanel({ section }: { section: Section }) {
  const { t } = useTranslation();
  const setSection = useStudio((s) => s.setSection);
  const extra = useStudio((s) => s.extraSections);
  const setExtra = useStudio((s) => s.setExtraSections);
  const used = [section, ...extra].flatMap((entry) => (entry.face ? [] : [entry.axis]));
  const free = (['x', 'y', 'z'] as const).find((axis) => !used.includes(axis)) ?? 'x';
  return (
    <div
      role="group"
      aria-label={t('viewer.section.title')}
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="section-panel"
    >
      <span className="px-1 text-sm font-menu-heading text-text">{t('viewer.section.title')}</span>
      <SectionRow section={section} index={0} count={extra.length + 1} onChange={setSection} />
      {extra.map((entry, i) => (
        <SectionRow
          key={String(i)}
          section={entry}
          index={i + 1}
          count={extra.length + 1}
          onChange={(next) => {
            setExtra(extra.map((other, j) => (j === i ? next : other)));
          }}
          onRemove={() => {
            setExtra(extra.filter((_, j) => j !== i));
          }}
        />
      ))}
      {extra.length < MAX_EXTRA_SECTIONS ? (
        <AriaButton
          className={`${iconButtonClass('sm')} w-auto gap-1 self-start px-2 text-sm`}
          onPress={() => {
            setExtra([...extra, { axis: free, position: 0.5, flip: false }]);
          }}
          data-testid="section-add"
        >
          <IconPlus className="size-icon-sm" aria-hidden />
          {t('viewer.section.add')}
        </AriaButton>
      ) : null}
    </div>
  );
}

/** One plane of the section: axis, where it cuts, and which side stays. */
function SectionRow({ section, index, count, onChange, onRemove }: { section: Section; index: number; count: number; onChange: (section: Section) => void; onRemove?: () => void }) {
  const { t } = useTranslation();
  const setSection = onChange;
  // The first plane keeps the test ids it always had; the others count on.
  const id = (name: string) => (index === 0 ? name : `${name}-${String(index + 1)}`);
  const model = useStudio((s) => s.model);
  // Where the cut lies in the part, in mm along its axis (polish round 2: the slider alone said nothing).
  const bodies = model.status === 'ready' ? model.bodies : [];
  const box = bodiesBox(bodies);
  const span = box.isEmpty() ? null : sectionSpan(section, box);
  const at = span ? span.min + Math.min(1, Math.max(0, section.position)) * (span.max - span.min) : null;
  // From the face it is aligned to, the offset counts from that face.
  const fromFace = section.face && at !== null ? at - section.face.normal.reduce((sum, v, i) => sum + (v * (section.face?.origin[i] ?? 0)), 0) / Math.hypot(...section.face.normal) : null;
  // A picked flat face can carry the section (viewport CAD round).
  const pick = useStudio((s) => (s.selection?.kind === 'face' ? s.selection : null));
  const pickedNormal = pick ? bodies[pick.body]?.model.table.faces[pick.face]?.planeNormal : undefined;
  // The row of the plane whose handle is under the pointer lights up, and over the row its plane and handle do (B10).
  const lit = useStudio((s) => s.sectionHover === index);
  useEffect(() => () => leaveSection(index), [index]);
  return (
    <div
      role="group"
      aria-label={t('viewer.section.plane', { n: index + 1 })}
      className={`-mx-1 flex flex-col gap-2 rounded-md px-1 pb-1 transition-colors ${index > 0 ? 'border-t border-border pt-2' : ''} ${lit ? 'bg-surface-selected' : ''}`}
      onPointerEnter={() => {
        useStudio.setState({ sectionHover: index });
      }}
      onPointerLeave={() => {
        leaveSection(index);
      }}
      data-lit={lit || undefined}
      data-testid={id('section-row')}
    >
      {count > 1 ? (
        <span className="flex items-center gap-2 px-1 text-xs text-text-muted">
          <PlaneNumber n={index + 1} />
          {t('viewer.section.plane', { n: index + 1 })}
        </span>
      ) : null}
      <div className="flex items-center gap-2">
        <SegmentedControl
          aria-label={t('viewer.section.axis')}
          size="md"
          value={section.face ? null : section.axis}
          options={(['x', 'y', 'z'] as const).map((axis) => ({ id: axis, label: axis.toUpperCase(), tooltip: t('viewer.section.along', { axis: axis.toUpperCase() }) }))}
          onChange={(axis) => {
            setSection({ ...section, axis, face: undefined });
          }}
        />
        {/* Named beside its symbol as in the target picture (#769 review: two bare symbols); the tooltip says it in full. */}
        <Tip label={t('viewer.section.alignFace')}>
          <ToggleButton
            isSelected={section.face !== undefined}
            isDisabled={!pick || !pickedNormal}
            onChange={() => {
              if (pick && pickedNormal) setSection({ ...faceSection(pick.point, pickedNormal, box), flip: section.flip });
            }}
            className={`${iconButtonClass('md')} w-auto gap-1 px-2 text-sm ${toggleSelected}`}
            data-testid={id('section-face')}
          >
            <CadIcon name="plane" className="size-icon-sm" />
            {t('viewer.section.alignFaceShort')}
          </ToggleButton>
        </Tip>
        <span className="flex-1" />
        {onRemove ? (
          <Tip label={t('viewer.section.remove', { n: index + 1 })}>
            <AriaButton aria-label={t('viewer.section.remove', { n: index + 1 })} className={tool} onPress={onRemove} data-testid={id('section-remove')}>
              <IconX className="size-icon-sm" aria-hidden />
            </AriaButton>
          </Tip>
        ) : null}
      </div>
      <Slider
        label={t('viewer.section.position')}
        value={Math.round(section.position * 100)}
        minValue={0}
        maxValue={100}
        onChange={(value) => {
          setSection({ ...section, position: value / 100 });
        }}
        className="px-1"
        testId={id('section-position')}
        field={
          fromFace === null && at !== null && span ? (
            // Where it cuts, to type exactly (audit B-20); the slider moves the same value.
            <NumberField
              aria-label={t('viewer.section.at', { axis: section.axis.toUpperCase() })}
              value={Math.round(at * 10) / 10}
              minValue={Math.round(span.min * 10) / 10}
              maxValue={Math.round(span.max * 10) / 10}
              step={0.5}
              formatOptions={{ maximumFractionDigits: 1 }}
              unit={t('units.mmShort')}
              size="sm"
              onChange={(next) => {
                if (Number.isFinite(next) && span.max > span.min) setSection({ ...section, position: (next - span.min) / (span.max - span.min) });
              }}
              className="w-field-number"
              testId={id('section-at')}
            />
          ) : null
        }
      />
      {fromFace !== null ? (
        <span className="px-1 text-xs tabular-nums text-text-muted" data-testid={id('section-at')}>
          {t('viewer.section.fromFace', { value: Math.round(fromFace * 10) / 10 })}
        </span>
      ) : null}
      {/* A labelled action as "Add a plane" below it; one row with the axes was too narrow for both names. */}
      <Tip label={t('viewer.section.flip')}>
        <AriaButton
          className={`${iconButtonClass('sm')} w-auto gap-1 self-start px-2 text-sm`}
          onPress={() => {
            setSection({ ...section, flip: !section.flip });
          }}
          data-testid={id('section-flip')}
        >
          <IconArrowsExchange className="size-icon-sm" aria-hidden />
          {t('viewer.section.flipShort')}
        </AriaButton>
      </Tip>
      {index === 0 && !section.face && !pickedNormal ? <span className="px-1 text-xs text-text-subtle">{t('viewer.section.faceHint')}</span> : null}
    </div>
  );
}

/** The printability colours' legend (B12): the material's overhang angles and the nozzle's thinnest wall, as printed, and the walls fading out above it. */
function PrintabilityLegend() {
  const { t, i18n } = useTranslation();
  const { borderline, support, wall } = usePrintabilityLimits();
  const setMeasureMode = useStudio((s) => s.setMeasureMode);
  const setMeasuring = useStudio((s) => s.setMeasuring);
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  const rows = [
    { id: 'fine', swatch: 'var(--cs-viewer-body)', text: t('printability.fine', { angle: borderline }) },
    { id: 'borderline', swatch: 'var(--cs-viewer-overhang-borderline)', text: t('printability.borderline', { from: borderline, to: support }) },
    { id: 'support', swatch: 'var(--cs-viewer-overhang-support)', text: t('printability.support', { angle: support }) },
    { id: 'thin', swatch: 'var(--cs-viewer-thin-wall)', text: t('printability.thin', { value: number.format(wall) }) },
    // The thickness map above the minimum (`wallTint`), mixed as the view mixes them (linear light), as a strip under its
    // text. It starts with a sliver of the full colour, the step at the minimum: in the dark theme the half mix and the body
    // are about as light, and the fade alone read as one grey (B12 review).
    { id: 'wall', scale: true, swatch: `linear-gradient(to right, var(--cs-viewer-thin-wall) 0 15%, color-mix(in srgb-linear, var(--cs-viewer-thin-wall) ${String(WALL_NEAR * 100)}%, var(--cs-viewer-body)) 15%, var(--cs-viewer-body))`, text: t('printability.wall', { from: number.format(wall), to: number.format(wall * WALL_FADE) }) },
    { id: 'bed', swatch: 'var(--cs-viewer-bed-contact)', text: t('printability.bed') },
  ];
  return (
    <div
      role="group"
      aria-label={t('printability.title')}
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="printability-legend"
    >
      <span className="px-1 text-sm font-menu-heading text-text">{t('printability.title')}</span>
      {/* One column for the square swatches: the texts start in one line with the panels' other rows (B12 review). The fade
          stands as a strip under its text, a wide swatch pushed every text about 24 px right (#769 review). */}
      <ul className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 px-1">
        {rows.map((row) => (
          <li key={row.id} className="col-span-2 grid grid-cols-subgrid items-center text-sm text-text" data-testid={`printability-${row.id}`}>
            {'scale' in row ? (
              <>
                <span />
                <span className="flex flex-col gap-1">
                  {row.text}
                  <span aria-hidden className="h-2 rounded-sm border border-border" style={{ background: row.swatch }} />
                </span>
              </>
            ) : (
              <>
                <span aria-hidden className="size-icon-sm shrink-0 rounded-sm border border-border" style={{ background: row.swatch }} />
                {row.text}
              </>
            )}
          </li>
        ))}
      </ul>
      <p className="px-1 text-xs text-text-muted">{t('printability.asPrinted')}</p>
      {/* The colours show where walls are thin; how thick one is, a click on it says. */}
      <Button
        size="sm"
        variant="text"
        onPress={() => {
          setMeasureMode('wall');
          setMeasuring(true);
        }}
        data-testid="printability-measure-wall"
      >
        {t('printability.measureWall')}
      </Button>
    </div>
  );
}

/**
 * What a change since a version lights up on the model (W6b): shown while its faces are lit, with one row per side
 * present, so the colours need no guessing (W6 review: the shown change carried no word in the view).
 */
function ChangeLegend({ tones, since }: { tones: ('added' | 'removed')[]; since: string }) {
  const { t } = useTranslation();
  const rows = [
    { tone: 'added', swatch: 'var(--cs-viewer-changed)', text: t('versions.shownAdded') },
    { tone: 'removed', swatch: 'var(--cs-viewer-removed)', text: t('versions.shownRemoved') },
  ].filter((row) => tones.includes(row.tone as 'added' | 'removed'));
  return (
    <div
      role="status"
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="version-shown-legend"
    >
      <span className="px-1 text-sm font-menu-heading text-text">{t('versions.shownTitle', { name: since })}</span>
      <ul className="flex flex-col gap-1 px-1">
        {rows.map((row) => (
          <li key={row.tone} className="flex items-center gap-2 text-sm text-text" data-testid={`version-shown-${row.tone}`}>
            <span aria-hidden className="size-icon-sm shrink-0 rounded-sm border border-border" style={{ background: row.swatch }} />
            {row.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

let shooting = false;

/**
 * Takes a picture of the view with the size and background chosen last (B13) and copies it or asks where to save it;
 * the notice says how it went.
 */
async function shoot(action: 'copy' | 'save', t: TFunction): Promise<void> {
  if (shooting) return;
  shooting = true;
  const { setNotice } = useStudio.getState();
  setNotice({ tone: 'progress', text: t('screenshot.taking') });
  try {
    const png = await takeShot(readShotChoice());
    if (action === 'copy') {
      await platform().design.copyImage(png);
      setNotice({ tone: 'success', text: t('screenshot.copied') });
    } else {
      // The picture is taken; what is left is the user's choice of a place.
      setNotice(null);
      const saved = await platform().design.saveImage(png);
      if (saved) setNotice({ tone: 'success', text: t('actions.exported', { file: saved.file }) });
    }
  } catch (error) {
    console.warn('PartBuddy: the screenshot failed', error);
    setNotice({ tone: 'danger', text: t('screenshot.failed'), detail: error instanceof Error ? error.message : String(error) });
  } finally {
    shooting = false;
  }
}

/**
 * The screenshot tool (B13): one click opens the size (the view's pixels, twice or four times), the transparent
 * background and the two ways out, clipboard or file. The choice is kept for the next picture and for the S key.
 */
function ScreenshotMenu() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState(readShotChoice);
  const choose = (next: ShotChoice) => {
    setChoice(next);
    keepShotChoice(next);
  };
  const run = (action: 'copy' | 'save') => () => {
    setOpen(false);
    void shoot(action, t);
  };
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Tip label={t('screenshot.title')} command="view.screenshot">
        <AriaButton aria-label={t('screenshot.title')} className={barTool} data-testid="screenshot" data-slot="screenshot">
          <IconCamera className="size-icon-sm" aria-hidden />
          <ToolWord>{t('screenshot.title')}</ToolWord>
        </AriaButton>
      </Tip>
      <Popover placement="bottom" offset={POPOVER_OFFSET} className={popoverPanelClass}>
        <Dialog aria-label={t('screenshot.title')} className="flex flex-col gap-3 p-3 outline-none" data-testid="screenshot-panel">
          <span className="text-xs font-semibold text-text-muted">{t('screenshot.title')}</span>
          <SegmentedControl
            aria-label={t('screenshot.size')}
            value={String(choice.factor)}
            options={SHOT_FACTORS.map((factor) => ({ id: String(factor), label: `${String(factor)}×`, testId: `screenshot-size-${String(factor)}` }))}
            onChange={(next) => {
              choose({ ...choice, factor: SHOT_FACTORS.find((factor) => String(factor) === next) ?? 1 });
            }}
            className="tabular-nums"
          />
          <Switch
            isSelected={choice.transparent}
            onChange={(transparent) => {
              choose({ ...choice, transparent });
            }}
            testId="screenshot-transparent"
          >
            {t('screenshot.transparent')}
          </Switch>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onPress={run('copy')} data-testid="screenshot-copy">
              <IconCopy className="size-icon-sm" aria-hidden />
              {t('screenshot.copy')}
            </Button>
            <Button size="sm" onPress={run('save')} data-testid="screenshot-save">
              <IconPhotoDown className="size-icon-sm" aria-hidden />
              {t('screenshot.save')}
            </Button>
          </div>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

/** How far an arrow key moves the point of `WallByKeys`, in CSS pixels; with Shift, `large`. */
const AIM = { step: 6, large: 40 };
const AIM_KEYS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** The wall without a mouse: while this button has the focus a point stands on the part, the arrows move it, Enter measures there. */
function WallByKeys() {
  const { t } = useTranslation();
  const last = useStudio((s) => s.measurements.findLast(({ kind }) => kind === 'wall'));
  const count = useStudio((s) => s.measurements.length);
  const [missed, setMissed] = useState(false);
  // Closed by a key while it has the focus, the button says no blur: its point would stay on the part.
  useEffect(
    () => () => {
      useStudio.getState().setHover(null);
    },
    [],
  );
  const text = useMeasureText();
  const aim = useRef<{ x: number; y: number } | null>(null);
  const bodies = () => {
    const { model } = useStudio.getState();
    return model.status === 'ready' ? model.bodies : [];
  };
  const look = (dx = 0, dy = 0) => {
    const view = document.querySelector('[data-testid="viewport"] canvas')?.getBoundingClientRect();
    if (!view) return null;
    const from = aim.current ?? { x: view.width / 2, y: view.height / 2 };
    aim.current = { x: Math.min(view.width, Math.max(0, from.x + dx)), y: Math.min(view.height, Math.max(0, from.y + dy)) };
    const pick = pickerLink.pickAt?.(view.left + aim.current.x, view.top + aim.current.y) ?? null;
    useStudio.getState().setHover(pick);
    return pick;
  };
  return (
    <>
      <Button
        size="sm"
        onFocusChange={(focused) => {
          if (focused) look();
          else useStudio.getState().setHover(null);
        }}
        onKeyDown={(event) => {
          const way = AIM_KEYS[event.key];
          if (!way) {
            event.continuePropagation();
            return;
          }
          event.preventDefault();
          setMissed(false);
          const step = event.shiftKey ? AIM.large : AIM.step;
          look(way[0] * step, way[1] * step);
        }}
        onPress={() => {
          setMissed(!measureWall(bodies(), look()));
        }}
        data-testid="measure-wall-here"
      >
        {t('measure.wallHere')}
      </Button>
      <span className="sr-only" role="status" data-testid="measure-wall-said">
        {/* The space makes a second wall of the same thickness another text, so it is said too. */}
        {missed ? t('measure.wallNone') : last ? `${text(last)}${count % 2 ? '\u00a0' : ''}` : ''}
      </span>
    </>
  );
}

/** While measuring (B11): distance, angle (W5) or the wall under a click, what a click does, clear the measures, done. */
function MeasurePanel() {
  const { t } = useTranslation();
  const count = useStudio((s) => s.measurements.length);
  const setMeasuring = useStudio((s) => s.setMeasuring);
  const mode = useStudio((s) => s.measureMode);
  const setMode = useStudio((s) => s.setMeasureMode);
  return (
    <div
      role="group"
      aria-label={t('measure.title')}
      className="pointer-events-auto flex w-min min-w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="measure-panel"
    >
      <span className="px-1 text-sm font-menu-heading text-text">{t('measure.title')}</span>
      <SegmentedControl
        aria-label={t('measure.mode')}
        size="md"
        value={mode}
        options={[
          { id: 'distance', label: t('measure.modeDistance'), icon: IconRuler, testId: 'measure-mode-distance' },
          { id: 'angle', label: t('measure.modeAngle'), icon: IconAngle, testId: 'measure-mode-angle' },
          { id: 'wall', label: t('measure.modeWall'), tooltip: t('measure.wallTitle'), icon: IconSpacingHorizontal, testId: 'measure-mode-wall' },
        ]}
        onChange={setMode}
      />
      <p className="px-1 text-xs text-text-muted">{t(mode === 'angle' ? 'measure.hintAngle' : mode === 'wall' ? 'measure.hintWall' : 'measure.hint', { esc: keyLabel('esc', (key, options) => t(key, options)) })}</p>
      {mode === 'wall' ? <WallByKeys /> : null}
      <div className="flex items-center justify-end gap-2">
        <AriaButton
          className={`${iconButtonClass('sm')} w-auto px-2 text-sm`}
          isDisabled={count === 0}
          onPress={() => {
            runCommand('view.measureClear');
          }}
          data-testid="measure-clear"
        >
          {t('measure.clear')}
        </AriaButton>
        <AriaButton
          className={`${iconButtonClass('sm')} w-auto px-2 text-sm`}
          onPress={() => {
            setMeasuring(false);
          }}
          data-testid="measure-done"
        >
          {t('measure.done')}
        </AriaButton>
      </div>
    </div>
  );
}

/** The exploded view (F7): one slider from assembled to fully apart, and the assembly sheet of it as a PDF. */
function ExplodePanel({ amount }: { amount: number }) {
  const { t } = useTranslation();
  const setExplode = useStudio((s) => s.setExplode);
  const setNotice = useStudio((s) => s.setNotice);
  const model = useStudio((s) => s.model);
  const bodies = model.status === 'ready' ? model.bodies : [];
  const { steps } = usePlaySteps(bodies);
  const boxes = useBodyBoxes(bodies);
  const [making, setMaking] = useState(false);
  // The parts fully apart, as the slider's end shows them, drawn by SolidCraft with a parts list (2026-12-12).
  const sheet = () => {
    const moves = [...explodeAlong(steps, boxes, 1)].map(([body, offset]) => ({ body, offset }));
    setMaking(true);
    setNotice({ tone: 'progress', text: t('viewer.explode.sheetMaking') });
    platform()
      .design.assemblySheet({ moves })
      .then(({ file }) => {
        setNotice({ tone: 'success', text: t('viewer.explode.sheetDone', { file }) });
      })
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t, { title: t('viewer.explode.sheetFailed') }));
      })
      .finally(() => {
        setMaking(false);
      });
  };
  return (
    <div
      role="group"
      aria-label={t('viewer.explode.title')}
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="explode-panel"
    >
      <Slider
        aria-label={t('viewer.explode.amount')}
        value={Math.round(amount * 100)}
        minValue={0}
        maxValue={100}
        onChange={(value) => {
          setExplode(value / 100);
        }}
        ends={[t('viewer.explode.assembled'), t('viewer.explode.apart')]}
        testId="explode-amount"
      />
      <p className="text-xs text-text-muted">{t('viewer.explode.hint')}</p>
      <Button size="sm" onPress={sheet} isDisabled={making} data-testid="explode-sheet">
        {t('viewer.explode.sheet')}
      </Button>
    </div>
  );
}

/** Standard views and the projection switch, beside the view cube (M1a). */
export function ViewTools() {
  const { t } = useTranslation();
  const setProjection = useStudio((s) => s.setProjection);
  const requestView = useStudio((s) => s.requestView);
  const dimensions = useStudio((s) => s.dimensions);
  const setDimensions = useStudio((s) => s.setDimensions);
  const section = useStudio((s) => s.section);
  const setSection = useStudio((s) => s.setSection);
  const explode = useStudio((s) => s.explode);
  const setExplode = useStudio((s) => s.setExplode);
  // The exploded view only means something for a print of several parts.
  const parts = useStudio((s) => (s.model.status === 'ready' ? s.model.bodies.length : 0));
  const viewMode = useStudio((s) => s.viewMode);
  const setViewMode = useStudio((s) => s.setViewMode);
  const playback = useStudio((s) => s.playback !== null);
  const setPlayback = useStudio((s) => s.setPlayback);
  // Parts that move (ADR 0027): the tool is there once the design has a joint.
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const moving = useStudio((s) => s.jointsOpen);
  const setMoving = useStudio((s) => s.setJointsOpen);
  const playing = useStudio((s) => s.jointPlay !== null);
  const setJointPlay = useStudio((s) => s.setJointPlay);
  const playable = useMemo(() => (joints ? playableValues(joints).map((entry) => entry.key) : []), [joints]);
  // Fitting the selection needs one: in the view or the tree (VW-020: it fitted everything without saying so).
  const picked = useStudio((s) => s.selection !== null || s.treeSelection !== null);
  const play = () => {
    if (!moving) setMoving(true);
    setJointPlay(playing ? null : playable);
  };

  // Keys as in Blender's number pad, which many makers know: 1 front, 3 right, 7 top, 0 iso, 5 projection;
  // Ctrl with them looks from the opposite side. Shift with 1 to 6 picks a display mode.
  useCommand('view.fit', () => {
    requestView('fit');
  });
  useCommand(
    'view.selection',
    () => {
      requestView('selection');
    },
    { enabled: picked || 'reasons.pickPlace' },
  );
  useCommand('view.front', () => {
    requestView('front');
  });
  useCommand('view.right', () => {
    requestView('right');
  });
  useCommand('view.top', () => {
    requestView('top');
  });
  useCommand('view.iso', () => {
    requestView('iso');
  });
  useCommand('view.back', () => {
    requestView('back');
  });
  useCommand('view.left', () => {
    requestView('left');
  });
  useCommand('view.bottom', () => {
    requestView('bottom');
  });
  useCommand('view.projection', () => {
    setProjection(useStudio.getState().projection === 'orthographic' ? 'perspective' : 'orthographic');
  });
  useCommand('view.dimensions', () => {
    setDimensions(useStudio.getState().dimensions === 'off' ? 'feature' : 'off');
  });
  const setDisplayMode = useStudio((s) => s.setDisplayMode);
  useCommand('view.display.shadedEdges', () => {
    setDisplayMode('shadedEdges');
  });
  useCommand('view.display.shaded', () => {
    setDisplayMode('shaded');
  });
  useCommand('view.display.hiddenEdges', () => {
    setDisplayMode('hiddenEdges');
  });
  useCommand('view.display.xray', () => {
    setDisplayMode('xray');
  });
  useCommand('view.display.wireframe', () => {
    setDisplayMode('wireframe');
  });
  useCommand('view.display.printed', () => {
    setDisplayMode('printed');
  });
  const measuring = useStudio((s) => s.measuring);
  const scan = useStudio((s) => s.scanGuide.open && s.scans.some(({ status }) => status === 'ready'));
  const setMeasuring = useStudio((s) => s.setMeasuring);
  const printability = useStudio((s) => s.printability);
  // The sides of a change since a version being shown (W6b), joined so the selector stays a string.
  const shownTones = useStudio((s) => [...new Set(s.stepHighlight?.flatMap((entry) => entry.tone ?? []))].sort().join(','));
  const shownSince = useStudio((s) => s.stepHighlight?.find((entry) => entry.since !== undefined)?.since ?? '');
  const setPrintability = useStudio((s) => s.setPrintability);
  useCommand('view.printability', () => {
    setPrintability(!useStudio.getState().printability);
  });
  useCommand('view.measure', () => {
    const { measuring: on, measureMode, setMeasureMode } = useStudio.getState();
    if (on && measureMode === 'wall') setMeasureMode('distance');
    else setMeasuring(!on);
  });
  useCommand('view.wall', () => {
    const { measuring: on, measureMode, setMeasureMode } = useStudio.getState();
    const open = on && measureMode === 'wall';
    if (!open) setMeasureMode('wall');
    setMeasuring(!open);
  });
  const measured = useStudio((s) => s.measurements.length > 0);
  useCommand(
    'view.measureClear',
    () => {
      useStudio.getState().clearMeasurements();
    },
    { enabled: measured || 'reasons.noMeasurements' },
  );
  // Output (B13): S copies a picture with the last choice, P presents; the turntable holds still for the picture.
  const presenting = useStudio((s) => s.presenting !== null);
  const setPresenting = useStudio((s) => s.setPresenting);
  const present = () => {
    if (useStudio.getState().presenting) setPresenting(null);
    else startPresenting();
  };
  useCommand('view.present', present);
  const shootStill = (action: 'copy' | 'save') => {
    const turning = useStudio.getState().presenting?.paused === false;
    if (turning) setPresenting({ paused: true });
    void shoot(action, t).finally(() => {
      // Turns on again unless the presentation ended or Space already turned it on.
      if (turning && useStudio.getState().presenting?.paused === true) setPresenting({ paused: false });
    });
  };
  useCommand('view.screenshot', () => {
    shootStill('copy');
  });
  useCommand('view.screenshotSave', () => {
    shootStill('save');
  });
  // Hide and isolate what is picked, in the view only (B8).
  const pickedBody = useStudio((s) => s.selections.length > 0 || treeBodies(s.treeSelection).length > 0);
  const anyHidden = useStudio((s) => s.viewHidden.length > 0);
  useCommand(
    'view.hide',
    () => {
      hideInView(pickedBodies());
    },
    { enabled: pickedBody || 'reasons.pickBody' },
  );
  useCommand(
    'view.isolate',
    () => {
      isolateInView(pickedBodies());
    },
    { enabled: pickedBody || 'reasons.pickBody' },
  );
  useCommand(
    'view.showAll',
    () => {
      showInView();
    },
    { enabled: anyHidden || 'structure.reason.allShown' },
  );
  // Without a key; the command search runs them (A8). A section needs a part to cut, the exploded and plate views two.
  useCommand(
    'view.section',
    () => {
      setSection(useStudio.getState().section ? null : { axis: 'z', position: 0.5, flip: false });
    },
    { enabled: parts > 0 || 'reasons.noBody' },
  );
  useCommand(
    'view.explode',
    () => {
      setExplode(useStudio.getState().explode === null ? 1 : null);
    },
    { enabled: parts > 1 || 'reasons.twoBodies' },
  );
  useCommand(
    'view.plate',
    () => {
      setViewMode(useStudio.getState().viewMode === 'plate' ? 'assembled' : 'plate');
    },
    { enabled: parts > 1 || 'reasons.twoBodies' },
  );

  // A view typed in the chat ("Ansicht von oben") turns the camera as its key does (issue #446).
  useEffect(() => {
    const onCommand = (event: Event) => {
      const command = (event as CustomEvent<LocalCommand>).detail;
      if (command.kind === 'view') requestView(command.view);
    };
    window.addEventListener(LOCAL_COMMAND_EVENT, onCommand);
    return () => {
      window.removeEventListener(LOCAL_COMMAND_EVENT, onCommand);
    };
  }, [requestView]);

  const keysOf = (command: CommandId) => ariaKeys(commandKeys(command) ?? []);
  const fit = (view: StandardView) => () => {
    requestView(view);
  };

  // The tools in their groups (concept section 13): view, analysis, assembly. One that does not fit moves into
  // "More" from the end instead of wrapping (elemente.md VW-016, B-17); the display menu always stays.
  const slots: Slot[] = [
    // Named views (B9); under "More" it saves the view, the keys and the command search reach the rest.
    {
      id: 'views',
      group: 'view',
      control: <SavedViewsMenu />,
      row: {
        label: t('commands.view.saveView.label'),
        icon: <IconBookmarkPlus className="size-icon-sm" aria-hidden />,
        command: 'view.saveView',
        run: () => {
          runCommand('view.saveView');
        },
      },
    },
    {
      id: 'fit',
      group: 'view',
      control: (
        <Tip label={t('viewer.views.fit')} command="view.fit">
          <AriaButton aria-label={t('viewer.views.fit')} aria-keyshortcuts={keysOf('view.fit')} className={barTool} onPress={fit('fit')} data-slot="fit">
            <IconMaximize className="size-icon-sm" aria-hidden />
            <ToolWord>{t('viewer.views.fit')}</ToolWord>
          </AriaButton>
        </Tip>
      ),
      row: { label: t('viewer.views.fit'), icon: <IconMaximize className="size-icon-sm" aria-hidden />, command: 'view.fit', run: fit('fit') },
    },
    {
      id: 'selection',
      group: 'view',
      control: (
        <Tip label={t('viewer.views.selection')} command="view.selection" reason={picked ? undefined : t('reasons.pickPlace')}>
          <AriaButton
            aria-label={t('viewer.views.selection')}
            aria-keyshortcuts={keysOf('view.selection')}
            {...lockedProps(t('reasons.pickPlace'), !picked)}
            className={picked ? barTool : `${iconButtonClass('md', 'quiet', true)} ${wide}`}
            onPress={fit('selection')}
            data-slot="selection"
          >
            <IconZoomScan className="size-icon-sm" aria-hidden />
            <ToolWord>{t('viewer.views.selection')}</ToolWord>
          </AriaButton>
        </Tip>
      ),
      row: { label: t('viewer.views.selection'), icon: <IconZoomScan className="size-icon-sm" aria-hidden />, command: 'view.selection', reason: picked ? undefined : t('reasons.pickPlace'), run: fit('selection') },
    },
    {
      id: 'dimensions',
      group: 'view',
      control: (
        <Tip label={t('dimensions.tool')} command="view.dimensions">
          <ToggleButton
            aria-label={t('dimensions.tool')}
            aria-keyshortcuts={keysOf('view.dimensions')}
            isSelected={dimensions !== 'off'}
            onChange={(on) => {
              setDimensions(on ? 'feature' : 'off');
            }}
            className={barTool}
            data-testid="dimensions"
            data-slot="dimensions"
          >
            <IconDimensions className="size-icon-sm" aria-hidden />
            <ToolWord>{t('dimensions.tool')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: {
        label: t('dimensions.tool'),
        icon: <IconDimensions className="size-icon-sm" aria-hidden />,
        command: 'view.dimensions',
        selected: dimensions !== 'off',
        run: () => {
          setDimensions(dimensions === 'off' ? 'feature' : 'off');
        },
      },
    },
    {
      id: 'dimensions-all',
      group: 'view',
      // Always there, greyed while dimensions are off, so the tools after it keep their place (B-28).
      control: (
        <Tip label={t('dimensions.all')} reason={dimensions === 'off' ? t('reasons.dimensionsOff') : undefined}>
          <ToggleButton
            aria-label={t('dimensions.all')}
            {...lockedProps(t('reasons.dimensionsOff'), dimensions === 'off')}
            isSelected={dimensions === 'all'}
            onChange={(all) => {
              setDimensions(all ? 'all' : 'feature');
            }}
            className={dimensions === 'off' ? `${iconButtonClass('md', 'quiet', true)} ${wide}` : barTool}
            data-testid="dimensions-all"
            data-slot="dimensions-all"
          >
            <IconArrowAutofitWidth className="size-icon-sm" aria-hidden />
            <ToolWord>{t('dimensions.all')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: {
        label: t('dimensions.all'),
        icon: <IconArrowAutofitWidth className="size-icon-sm" aria-hidden />,
        reason: dimensions === 'off' ? t('reasons.dimensionsOff') : undefined,
        selected: dimensions === 'all',
        run: () => {
          setDimensions(dimensions === 'all' ? 'feature' : 'all');
        },
      },
    },
    // B12: overhang by angle as printed and thin walls, coloured on the model.
    {
      id: 'printability',
      group: 'analysis',
      control: (
        <Tip label={t('printability.title')} command="view.printability">
          <ToggleButton aria-label={t('printability.title')} isSelected={printability} onChange={setPrintability} className={barTool} data-testid="printability" data-slot="printability">
            <IconAngle className="size-icon-sm" aria-hidden />
            <ToolWord>{t('printability.title')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: {
        label: t('printability.title'),
        icon: <IconAngle className="size-icon-sm" aria-hidden />,
        command: 'view.printability',
        selected: printability,
        run: () => {
          setPrintability(!printability);
        },
      },
    },
    // B11: clicks set measure points while it is on.
    {
      id: 'measure',
      group: 'analysis',
      control: (
        <Tip label={t('measure.title')} command="view.measure">
          <ToggleButton aria-label={t('measure.title')} isSelected={measuring} onChange={setMeasuring} className={barTool} data-testid="measure" data-slot="measure">
            <IconRuler3 className="size-icon-sm" aria-hidden />
            <ToolWord>{t('measure.title')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: {
        label: t('measure.title'),
        icon: <IconRuler3 className="size-icon-sm" aria-hidden />,
        command: 'view.measure',
        selected: measuring,
        run: () => {
          setMeasuring(!measuring);
        },
      },
    },
    {
      id: 'section',
      group: 'analysis',
      control: (
        <Tip label={t('viewer.section.title')} command="view.section">
          <ToggleButton
            aria-label={t('viewer.section.title')}
            isSelected={section !== null}
            onChange={(on) => {
              setSection(on ? { axis: 'z', position: 0.5, flip: false } : null);
            }}
            className={barTool}
            data-testid="section"
            data-slot="section"
          >
            <IconSlice className="size-icon-sm" aria-hidden />
            <ToolWord>{t('viewer.section.title')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: {
        label: t('viewer.section.title'),
        icon: <IconSlice className="size-icon-sm" aria-hidden />,
        selected: section !== null,
        run: () => {
          setSection(section ? null : { axis: 'z', position: 0.5, flip: false });
        },
      },
    },
    ...(parts > 1
      ? [
          {
            id: 'explode',
            group: 'assembly',
            control: (
              <Tip label={t('viewer.explode.title')} command="view.explode">
                <ToggleButton
                  aria-label={t('viewer.explode.title')}
                  isSelected={explode !== null}
                  onChange={(on) => {
                    setExplode(on ? 1 : null);
                  }}
                  className={barTool}
                  data-testid="explode"
                  data-slot="explode"
                >
                  <IconArrowsSplit2 className="size-icon-sm" aria-hidden />
                  <ToolWord>{t('viewer.explode.title')}</ToolWord>
                </ToggleButton>
              </Tip>
            ),
            row: {
              label: t('viewer.explode.title'),
              icon: <IconArrowsSplit2 className="size-icon-sm" aria-hidden />,
              selected: explode !== null,
              run: () => {
                setExplode(explode === null ? 1 : null);
              },
            },
          } satisfies Slot,
        ]
      : []),
    ...(joints
      ? [
          {
            id: 'joints',
            group: 'assembly',
            control: (
              <Tip label={t('viewer.joints.title')}>
                <ToggleButton aria-label={t('viewer.joints.title')} isSelected={moving} onChange={setMoving} className={barTool} data-testid="joints" data-slot="joints">
                  <IconRotate3d className="size-icon-sm" aria-hidden />
                  <ToolWord>{t('viewer.joints.title')}</ToolWord>
                </ToggleButton>
              </Tip>
            ),
            row: {
              label: t('viewer.joints.title'),
              icon: <IconRotate3d className="size-icon-sm" aria-hidden />,
              selected: moving,
              run: () => {
                setMoving(!moving);
              },
            },
          } satisfies Slot,
        ]
      : []),
    // One click from a design with a joint to its parts moving, and one to pause them.
    ...(joints && playable.length > 0
      ? [
          {
            id: 'joints-play',
            group: 'assembly',
            control: (
              <Tip label={t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool')}>
                <AriaButton
                  aria-label={t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool')}
                  className={barTool}
                  onPress={play}
                  data-testid="joints-play"
                  data-playing={String(playing)}
                  data-slot="joints-play"
                >
                  {playing ? <IconPlayerPause className="size-icon-sm" aria-hidden /> : <IconPlayerPlay className="size-icon-sm" aria-hidden />}
                  <ToolWord>{t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool')}</ToolWord>
                </AriaButton>
              </Tip>
            ),
            row: {
              label: t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool'),
              icon: playing ? <IconPlayerPause className="size-icon-sm" aria-hidden /> : <IconPlayerPlay className="size-icon-sm" aria-hidden />,
              run: play,
            },
          } satisfies Slot,
        ]
      : []),
    ...(parts > 1
      ? [
          {
            id: 'assembly',
            group: 'assembly',
            control: (
              <Tip label={t('assembly.title')}>
                <ToggleButton
                  aria-label={t('assembly.title')}
                  isSelected={playback}
                  onChange={(on) => {
                    // Opens at the start and plays at once; closing glides the parts back together.
                    setPlayback(on ? { position: 0, playing: true } : null);
                  }}
                  className={barTool}
                  data-testid="assembly"
                  data-slot="assembly"
                >
                  <IconStack2 className="size-icon-sm" aria-hidden />
                  <ToolWord>{t('assembly.title')}</ToolWord>
                </ToggleButton>
              </Tip>
            ),
            row: {
              label: t('assembly.title'),
              icon: <IconStack2 className="size-icon-sm" aria-hidden />,
              selected: playback,
              run: () => {
                setPlayback(playback ? null : { position: 0, playing: true });
              },
            },
          } satisfies Slot,
          // The print plate as a tool like the others (target picture viewport-leisten); the text segment wrapped (B-17).
          {
            id: 'plate',
            group: 'assembly',
            control: (
              <Tip label={t('plate.title')} command="view.plate">
                <ToggleButton
                  aria-label={t('plate.title')}
                  isSelected={viewMode === 'plate'}
                  onChange={(on) => {
                    setViewMode(on ? 'plate' : 'assembled');
                  }}
                  className={barTool}
                  data-testid="view-plate"
                  data-slot="plate"
                >
                  <IconLayoutGrid className="size-icon-sm" aria-hidden />
                  <ToolWord>{t('plate.title')}</ToolWord>
                </ToggleButton>
              </Tip>
            ),
            row: {
              label: t('plate.title'),
              icon: <IconLayoutGrid className="size-icon-sm" aria-hidden />,
              selected: viewMode === 'plate',
              run: () => {
                setViewMode(viewMode === 'plate' ? 'assembled' : 'plate');
              },
            },
          } satisfies Slot,
        ]
      : []),
    // B13: a picture of the view; under "More" it copies one with the size and background chosen last.
    {
      id: 'screenshot',
      group: 'output',
      control: <ScreenshotMenu />,
      row: {
        label: t('commands.view.screenshot.label'),
        icon: <IconCamera className="size-icon-sm" aria-hidden />,
        command: 'view.screenshot',
        run: () => {
          void shoot('copy', t);
        },
      },
    },
    {
      id: 'present',
      group: 'output',
      control: (
        <Tip label={t('present.title')} command="view.present">
          <ToggleButton aria-label={t('present.title')} isSelected={presenting} onChange={present} className={barTool} data-testid="present" data-slot="present">
            <IconPresentation className="size-icon-sm" aria-hidden />
            <ToolWord>{t('present.title')}</ToolWord>
          </ToggleButton>
        </Tip>
      ),
      row: { label: t('present.title'), icon: <IconPresentation className="size-icon-sm" aria-hidden />, command: 'view.present', selected: presenting, run: present },
    },
  ];
  const { room, bar, hidden, words } = useOverflow();
  const panels = useScrolls([printability, shownTones, measuring, section, explode !== null && parts > 1, moving && joints].map(Boolean).join());
  // Most kept first: the bar gives up the end of this list (YIELD_FIRST last), so the common tools stay in reach.
  const kept = [...slots.filter((slot) => !YIELD_FIRST.includes(slot.id)), ...YIELD_FIRST.flatMap((id) => slots.filter((slot) => slot.id === id)).reverse()];
  const gone = new Set(kept.slice(kept.length - hidden).map((slot) => slot.id));
  const shown = slots.filter((slot) => !gone.has(slot.id));
  const more = slots.filter((slot) => gone.has(slot.id));

  return (
    <>
      <div ref={room} className="flex w-full min-w-0 justify-start">
        <Toolbar
          ref={bar}
          aria-label={t('viewer.views.toolbar')}
          className="group/bar pointer-events-auto flex w-max shrink-0 flex-row items-center gap-1 rounded-lg border border-border bg-surface-raised p-1 shadow-2"
          data-view-overlay
          data-words={words || undefined}
          data-testid="view-tools"
          data-slots={kept.map((slot) => slot.id).join(',')}
          data-hidden={hidden}
        >
          <DisplayModeMenu />
          {shown.map((slot, index) => (
            <Fragment key={slot.id}>
              {index > 0 && shown[index - 1]?.group !== slot.group ? <Separator orientation="vertical" className="my-1 w-hairline self-stretch border-0 bg-border" /> : null}
              {slot.control}
            </Fragment>
          ))}
          {more.length > 0 ? <MoreMenu slots={more} /> : null}
        </Toolbar>
      </div>
      <SavedViews />
      {printability || shownTones || measuring || section || (explode !== null && parts > 1) || (moving && joints) || scan ? (
        // Where the view is too low for the open panels (1024 × 640), they scroll here instead of running over the status
        // bar; the 12 px around them keep their shadow and lie in the column's padding.
        // While they scroll, the area takes the pointer, so its bar can be dragged. No track over the scene (it looked
        // foreign, #777 review): the thumb carries a 1 px rim of the panels' surface and keeps 3:1 against it over any part.
        <div
          ref={panels}
          className="-m-3 flex min-h-0 flex-col items-start gap-2 overflow-y-auto p-3 data-scrolls:pointer-events-auto [&::-webkit-scrollbar-thumb]:[box-shadow:inset_0_0_0_1px_var(--cs-color-surface-raised)]"
          data-testid="view-panels"
        >
          {printability ? <PrintabilityLegend /> : null}
          {shownTones ? <ChangeLegend tones={shownTones.split(',') as ('added' | 'removed')[]} since={shownSince} /> : null}
          {scan ? <ScanGuide /> : null}
          {measuring ? <MeasurePanel /> : null}
          {section ? <SectionPanel section={section} /> : null}
          {explode !== null && parts > 1 ? <ExplodePanel amount={explode} /> : null}
          {moving && joints ? <JointPanel joints={joints} /> : null}
        </div>
      ) : null}
    </>
  );
}

type ToolGroup = 'view' | 'analysis' | 'assembly' | 'output';

/**
 * The tools that go under "More" first when the bar is too narrow, rarest first (UI 2027 B11: with the measure tool the
 * motion's play button went there and was out of reach). Tools not named here go last, from the end of the bar.
 */
const YIELD_FIRST = ['dimensions-all', 'present', 'selection', 'views', 'plate', 'printability', 'measure', 'dimensions'];

/** One tool of the bar and its row in "More". */
interface Slot {
  id: string;
  group: ToolGroup;
  control: ReactNode;
  row: Omit<ToolRow, 'id'>;
}

/** A row of a view menu ("More", the 3D view's menu); `selected` marks a switch, whose row shows a check. */
export interface ToolRow {
  id: string;
  label: string;
  icon: ReactNode;
  command?: CommandId | undefined;
  reason?: string | undefined;
  hint?: string | undefined;
  selected?: boolean;
  run: () => void;
  testId?: string | undefined;
}

/**
 * One group of a view menu under its heading: actions first, then switches with their checks. They stand apart: a check
 * belongs to a switch only (menuitemcheckbox), an action is a plain item.
 */
export function rowSections(key: string, heading: string | undefined, rows: readonly ToolRow[], extra?: ReactNode): ReactNode[] {
  const item = (row: ToolRow) => (
    <MenuItem key={row.id} id={row.id} label={row.label} icon={row.icon} command={row.command} reason={row.reason} hint={row.hint} onAction={row.run} testId={row.testId} />
  );
  const actions = rows.filter((row) => row.selected === undefined);
  const switches = rows.filter((row) => row.selected !== undefined);
  const lead = actions.length > 0 || extra !== undefined;
  return [
    ...(lead
      ? [
          <MenuSection key={`${key}-actions`} heading={heading}>
            {actions.map(item)}
            {extra}
          </MenuSection>,
        ]
      : []),
    ...(switches.length > 0
      ? [
          <MenuSection
            key={`${key}-switches`}
            heading={lead ? undefined : heading}
            selectionMode="multiple"
            selectedKeys={switches.filter((row) => row.selected).map((row) => row.id)}
            shouldCloseOnSelect
          >
            {switches.map(item)}
          </MenuSection>,
        ]
      : []),
  ];
}

/** Room a tool takes beside its neighbours: the gap, and a divider with its gap where a group starts (px, upper bound). */
const SLOT_EXTRA = 12;
/** The gap beside a tool alone (gap-1), the least a tool that goes gives back: hiding counts with it, so it never hides too few. */
const TOOL_GAP = 4;

/**
 * Marks an area with `data-scrolls` while its content runs past it. The view's overlay column passes the pointer
 * through to the view (pointer-events-none is inherited), and so did the area's own scrollbar (#769: wheel and keys
 * scrolled, dragging the bar turned the view). `content` names what the area holds, so new panels are watched too.
 */
function useScrolls(content: string) {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = area.current;
    if (!element) return;
    const observer = new ResizeObserver(() => element.toggleAttribute('data-scrolls', element.scrollHeight > element.clientHeight));
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => {
      observer.disconnect();
    };
  }, [content]);
  return area;
}

/**
 * How many tools at the end go into "More": the bar never wraps (elemente.md, 1024 px). Measured after layout on every
 * change of the room or the bar; a tool comes back only when it surely fits, so it never flickers between the two.
 */
function useOverflow() {
  const room = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(0);
  // Names beside the symbols while the whole bar fits with them; they go before any tool does.
  const [words, setWords] = useState(true);
  useEffect(() => {
    const roomElement = room.current;
    const barElement = bar.current;
    if (!roomElement || !barElement) return;
    const widths = new Map<string, number>();
    let frame = 0;
    let rounds = 0;
    // The bar's width with the names, measured the last time they did not fit: exact, so they come back as soon as it fits.
    let wordsWidth = Infinity;
    const check = () => {
      const named = barElement.dataset.words !== undefined;
      const room = roomElement.clientWidth;
      if (named && room < barElement.offsetWidth) {
        wordsWidth = barElement.offsetWidth;
        setWords(false);
        if (rounds++ < 20) frame = requestAnimationFrame(check);
        return;
      }
      if (!named && Number(barElement.dataset.hidden ?? 0) === 0 && room >= wordsWidth) {
        setWords(true);
        if (rounds++ < 20) frame = requestAnimationFrame(check);
        return;
      }
      for (const element of barElement.querySelectorAll<HTMLElement>('[data-slot]')) widths.set(element.dataset.slot ?? '', element.offsetWidth);
      const ids = (barElement.dataset.slots ?? '').split(',').filter(Boolean);
      const more = barElement.querySelector<HTMLElement>('[data-more]')?.offsetWidth ?? 0;
      const free = roomElement.clientWidth - barElement.offsetWidth;
      const current = Math.min(Number(barElement.dataset.hidden ?? 0), ids.length);
      const next = ids[ids.length - current] ?? '';
      const need = (widths.get(next) ?? more) + SLOT_EXTRA - (current === 1 ? more + 4 : 0);
      // Too narrow: as many tools go at once as the room asks for. One per frame walked the bar over 4–5 frames after
      // the model came, seconds under software GL, and a click in between missed its tool (PR #755). The first one's
      // place goes to "More", as wide as a tool without its name.
      let wanted = current;
      for (let over = -free; over > 0 && wanted < ids.length; wanted += 1) {
        over -= (widths.get(ids[ids.length - 1 - wanted] ?? '') ?? 0) + TOOL_GAP;
        if (wanted === 0) over += (more || Math.min(...widths.values())) + TOOL_GAP;
      }
      if (free >= 0 && current > 0 && free >= need) wanted = current - 1;
      // Centred over the whole view where it fits: the room ends at the cube, so the middle lies half the cube's room
      // (the column's right padding, which grows with the cube, less the 12 px margin on the left) further right.
      const column = roomElement.parentElement;
      const shift = column ? (parseFloat(getComputedStyle(column).paddingRight) - 12) / 2 : 0;
      barElement.style.marginLeft = `${String(Math.max(0, Math.min(free, free / 2 + shift)))}px`;
      if (wanted === current) {
        rounds = 0;
        return;
      }
      setHidden(wanted);
      // The first tool that goes leaves the bar as wide as before ("More" takes its place): no resize reports it, so
      // look again once React has drawn the change.
      if (rounds++ < 20) frame = requestAnimationFrame(check);
    };
    const observer = new ResizeObserver(check);
    observer.observe(roomElement);
    observer.observe(barElement);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);
  return { room, bar, hidden, words };
}

const GROUP_ORDER: readonly ToolGroup[] = ['view', 'analysis', 'assembly', 'output'];

/** The tools that did not fit, in their groups; a switch shows a check while it is on. */
function MoreMenu({ slots }: { slots: Slot[] }) {
  const { t } = useTranslation();
  return (
    <MenuTrigger>
      <Tip label={t('viewer.tools.more')}>
        <AriaButton aria-label={t('viewer.tools.more')} className={tool} data-testid="view-tools-more" data-more>
          <IconDots className="size-icon-sm" aria-hidden />
        </AriaButton>
      </Tip>
      <MenuPopover placement="bottom end">
        <Menu aria-label={t('viewer.tools.more')} data-testid="view-tools-more-menu">
          {GROUP_ORDER.flatMap((group) =>
            rowSections(
              group,
              t(`viewer.tools.group.${group}`),
              slots.filter((slot) => slot.group === group).map((slot) => ({ id: slot.id, ...slot.row, testId: `more-${slot.id}` })),
            ),
          )}
        </Menu>
      </MenuPopover>
    </MenuTrigger>
  );
}
