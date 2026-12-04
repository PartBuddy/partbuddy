import { IconArrowsExchange, IconArrowsSplit2, IconBox, IconBoxMultiple, IconCheck, IconCube, IconFocusCentered, IconHandMove, IconLayoutGrid, IconMaximize, IconPerspective, IconPlayerPause, IconPlayerPlay, IconRulerMeasure, IconSlice, IconStack2 } from '@tabler/icons-react';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
  Label,
  Menu,
  MenuItem,
  MenuTrigger,
  NumberField,
  Popover,
  Slider,
  ToggleButton,
  ToggleButtonGroup,
} from 'react-aria-components';

import { useStudio, type DisplayMode, type Section, type StandardView } from '../state/store';
import { LOCAL_COMMAND_EVENT, type LocalCommand } from '../assistant/localCommand';
import { useCommand } from '../commands/useCommand';
import { CadIcon } from '../ui/CadIcon';
import { JointPanel, playableValues } from './JointPanel';
import { bodiesBox, faceSection, sectionSpan } from './section';
import { ariaKeys, commandKeys, type CommandId } from '../commands/registry';
import { iconButtonClass, lockedProps, toggleSelected } from '../ui/Button';
import { Shortcut, Tip as UiTip, type TipProps } from '../ui/Tooltip';
import { UnitInput } from '../ui/Field';
import { segmentClass, segmentGroupClass, SliderBar } from '../ui/Choice';
import { POPOVER_OFFSET, menuClass, menuItemClass, popoverClass } from '../ui/Overlay';

/** View tools: the shared icon button look; a tool that stays on shows the accent's quiet fill. */
const tool = `${iconButtonClass('md')} text-xs font-semibold ${toggleSelected}`;

/** The assembled/plate switch: a segmented control. */
const segment = segmentClass('md');

/** The tools' tooltips open below them, away from the model. */
function Tip(props: Omit<TipProps, 'placement'>) {
  return <UiTip placement="bottom" {...props} />;
}

const DISPLAY_MODES: DisplayMode[] = ['shadedEdges', 'shaded', 'hiddenEdges', 'xray', 'wireframe'];

/** How the bodies are drawn (UI upgrade step 9): a menu with one choice. */
function DisplayModeMenu() {
  const { t } = useTranslation();
  const mode = useStudio((s) => s.displayMode);
  const setMode = useStudio((s) => s.setDisplayMode);
  return (
    <MenuTrigger>
      <Tip label={t('viewer.display.title')}>
        <AriaButton aria-label={t('viewer.display.title')} className={tool} data-testid="display-mode">
          <IconBoxMultiple className="size-icon-sm" aria-hidden />
        </AriaButton>
      </Tip>
      <Popover placement="bottom" offset={POPOVER_OFFSET} className={popoverClass}>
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
          className={menuClass}
        >
          {DISPLAY_MODES.map((id, i) => (
            <MenuItem
              key={id}
              id={id}
              aria-keyshortcuts={`Shift+${String(i + 1)}`}
              className={menuItemClass}
            >
              {({ isSelected }) => (
                <>
                  <span className="flex size-icon-sm items-center justify-center">{isSelected ? <IconCheck className="size-icon-sm text-accent-text" aria-hidden /> : null}</span>
                  <span className="flex-1">{t(`viewer.display.${id}`)}</span>
                  <span aria-hidden>
                    <Shortcut keys={`Shift+${String(i + 1)}`} className="text-xs" />
                  </span>
                </>
              )}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/** The settings of an open section: axis, where it cuts, and which side stays. */
function SectionPanel({ section }: { section: Section }) {
  const { t } = useTranslation();
  const setSection = useStudio((s) => s.setSection);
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
  return (
    <div
      role="group"
      aria-label={t('viewer.section.title')}
      className="pointer-events-auto flex w-menu animate-pop-in flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-view-overlay
      data-testid="section-panel"
    >
      <span className="px-1 text-xs font-semibold text-text-muted">{t('viewer.section.title')}</span>
      <div className="flex items-center gap-2">
        <ToggleButtonGroup
          aria-label={t('viewer.section.axis')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={section.face ? [] : [section.axis]}
          onSelectionChange={(keys) => {
            const [axis] = [...keys];
            if (axis === 'x' || axis === 'y' || axis === 'z') setSection({ ...section, axis, face: undefined });
          }}
          className="flex gap-1"
        >
          {(['x', 'y', 'z'] as const).map((axis) => (
            <Tip key={axis} label={t('viewer.section.along', { axis: axis.toUpperCase() })}>
              <ToggleButton id={axis} aria-label={t('viewer.section.along', { axis: axis.toUpperCase() })} className={tool}>
                {axis.toUpperCase()}
              </ToggleButton>
            </Tip>
          ))}
        </ToggleButtonGroup>
        <Tip label={t('viewer.section.alignFace')}>
          <ToggleButton
            aria-label={t('viewer.section.alignFace')}
            isSelected={section.face !== undefined}
            isDisabled={!pick || !pickedNormal}
            onChange={() => {
              if (pick && pickedNormal) setSection({ ...faceSection(pick.point, pickedNormal, box), flip: section.flip });
            }}
            className={tool}
            data-testid="section-face"
          >
            <CadIcon name="plane" className="size-icon-sm" />
          </ToggleButton>
        </Tip>
        <span className="flex-1" />
        <Tip label={t('viewer.section.flip')}>
          <AriaButton
            aria-label={t('viewer.section.flip')}
            className={tool}
            onPress={() => {
              setSection({ ...section, flip: !section.flip });
            }}
            data-testid="section-flip"
          >
            <IconArrowsExchange className="size-icon-sm" aria-hidden />
          </AriaButton>
        </Tip>
      </div>
      <Slider
        aria-label={t('viewer.section.position')}
        value={Math.round(section.position * 100)}
        minValue={0}
        maxValue={100}
        onChange={(value) => {
          setSection({ ...section, position: value / 100 });
        }}
        className="w-full"
        data-testid="section-position"
      >
        <SliderBar />
      </Slider>
      {fromFace !== null ? (
        <span className="px-1 text-xs tabular-nums text-text-muted" data-testid="section-at">
          {t('viewer.section.fromFace', { value: Math.round(fromFace * 10) / 10 })}
        </span>
      ) : at !== null && span ? (
        // Where it cuts, to type exactly (audit B-20); the slider moves the same value.
        <NumberField
          value={Math.round(at * 10) / 10}
          minValue={Math.round(span.min * 10) / 10}
          maxValue={Math.round(span.max * 10) / 10}
          step={0.5}
          formatOptions={{ maximumFractionDigits: 1 }}
          onChange={(next) => {
            if (Number.isFinite(next) && span.max > span.min) setSection({ ...section, position: (next - span.min) / (span.max - span.min) });
          }}
          className="flex items-center gap-2 px-1"
          data-testid="section-at"
        >
          <Label className="text-xs text-text-muted">{section.axis.toUpperCase()} =</Label>
          <UnitInput unit={t('units.mmShort')} />
        </NumberField>
      ) : null}
      {!section.face && !pickedNormal ? <span className="px-1 text-xs text-text-subtle">{t('viewer.section.faceHint')}</span> : null}
    </div>
  );
}

/** The exploded view (F7): one slider from assembled to fully apart. */
function ExplodePanel({ amount }: { amount: number }) {
  const { t } = useTranslation();
  const setExplode = useStudio((s) => s.setExplode);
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
        className="w-full"
        data-testid="explode-amount"
      >
        <div className="flex justify-between text-xs text-text-muted">
          <span>{t('viewer.explode.assembled')}</span>
          <span>{t('viewer.explode.apart')}</span>
        </div>
        <SliderBar />
      </Slider>
      <p className="text-xs text-text-muted">{t('viewer.explode.hint')}</p>
    </div>
  );
}

/** Standard views and the projection switch, beside the view cube (M1a). */
export function ViewTools() {
  const { t } = useTranslation();
  const projection = useStudio((s) => s.projection);
  const setProjection = useStudio((s) => s.setProjection);
  const requestView = useStudio((s) => s.requestView);
  const ortho = projection === 'orthographic';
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

  // Keys as in Blender's number pad, which many makers know: 1 front, 3 right, 7 top, 0 iso, 5 projection;
  // Ctrl with them looks from the opposite side. Shift with 1 to 5 picks a display mode.
  useCommand('view.fit', () => {
    requestView('fit');
  });
  useCommand('view.selection', () => {
    requestView('selection');
  });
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

  const views: { view: StandardView; command: CommandId; icon: ReactNode }[] = [
    { view: 'fit', command: 'view.fit', icon: <IconMaximize className="size-icon-sm" aria-hidden /> },
    { view: 'selection', command: 'view.selection', icon: <IconFocusCentered className="size-icon-sm" aria-hidden /> },
    // Front, right, top and the rest come from the view cube and the keys 1–9 (audit B-17): one row.
    { view: 'iso', command: 'view.iso', icon: <IconCube className="size-icon-sm" aria-hidden /> },
  ];
  const keysOf = (command: CommandId) => ariaKeys(commandKeys(command) ?? []);

  return (
    <>
    <div
      role="toolbar"
      aria-orientation="horizontal"
      aria-label={t('viewer.views.toolbar')}
      className="pointer-events-auto relative flex max-w-full flex-row flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-raised p-1 shadow-2"
      data-view-overlay
      data-testid="view-tools"
    >
      {views.map(({ view, command, icon }) => (
        <Tip key={view} label={t(`viewer.views.${view}`)} command={command}>
          <AriaButton
            aria-label={t(`viewer.views.${view}`)}
            aria-keyshortcuts={keysOf(command)}
            className={tool}
            onPress={() => {
              requestView(view);
            }}
          >
            {icon}
          </AriaButton>
        </Tip>
      ))}
      <span aria-hidden className="my-1 w-hairline self-stretch bg-border" />
      <Tip label={t('dimensions.tool')} command="view.dimensions">
        <ToggleButton
          aria-label={t('dimensions.tool')}
          aria-keyshortcuts={keysOf('view.dimensions')}
          isSelected={dimensions !== 'off'}
          onChange={(on) => {
            setDimensions(on ? 'feature' : 'off');
          }}
          className={tool}
          data-testid="dimensions"
        >
          <CadIcon name="dimension" className="size-icon-sm" />
        </ToggleButton>
      </Tip>
      {/* Always there, greyed while dimensions are off, so the tools after it keep their place (B-28). */}
      <Tip label={t('dimensions.all')} reason={dimensions === 'off' ? t('reasons.dimensionsOff') : undefined}>
        <ToggleButton
          aria-label={t('dimensions.all')}
          {...lockedProps(t('reasons.dimensionsOff'), dimensions === 'off')}
          isSelected={dimensions === 'all'}
          onChange={(all) => {
            setDimensions(all ? 'all' : 'feature');
          }}
          className={dimensions === 'off' ? iconButtonClass('md', 'quiet', true) : tool}
          data-testid="dimensions-all"
        >
          <IconRulerMeasure className="size-icon-sm" aria-hidden />
        </ToggleButton>
      </Tip>
      <Tip label={t(ortho ? 'viewer.views.ortho' : 'viewer.views.perspective')} command="view.projection">
        <ToggleButton
          aria-label={t('viewer.views.ortho')}
          aria-keyshortcuts={keysOf('view.projection')}
          isSelected={ortho}
          onChange={(selected) => {
            setProjection(selected ? 'orthographic' : 'perspective');
          }}
          className={tool}
          data-testid="projection"
        >
          {ortho ? <IconBox className="size-icon-sm" aria-hidden /> : <IconPerspective className="size-icon-sm" aria-hidden />}
        </ToggleButton>
      </Tip>
      <span aria-hidden className="my-1 w-hairline self-stretch bg-border" />
      <DisplayModeMenu />
      <Tip label={t('viewer.section.title')}>
        <ToggleButton
          aria-label={t('viewer.section.title')}
          isSelected={section !== null}
          onChange={(on) => {
            setSection(on ? { axis: 'z', position: 0.5, flip: false } : null);
          }}
          className={tool}
          data-testid="section"
        >
          <IconSlice className="size-icon-sm" aria-hidden />
        </ToggleButton>
      </Tip>
      {parts > 1 ? (
        <Tip label={t('viewer.explode.title')}>
          <ToggleButton
            aria-label={t('viewer.explode.title')}
            isSelected={explode !== null}
            onChange={(on) => {
              setExplode(on ? 0.6 : null);
            }}
            className={tool}
            data-testid="explode"
          >
            <IconArrowsSplit2 className="size-icon-sm" aria-hidden />
          </ToggleButton>
        </Tip>
      ) : null}
      {joints ? (
        <Tip label={t('viewer.joints.title')}>
          <ToggleButton aria-label={t('viewer.joints.title')} isSelected={moving} onChange={setMoving} className={tool} data-testid="joints">
            <IconHandMove className="size-icon-sm" aria-hidden />
          </ToggleButton>
        </Tip>
      ) : null}
      {/* One click from a design with a joint to its parts moving, and one to pause them. */}
      {joints && playable.length > 0 ? (
        <Tip label={t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool')}>
          <AriaButton
            aria-label={t(playing ? 'viewer.joints.pauseTool' : 'viewer.joints.playTool')}
            className={tool}
            onPress={() => {
              if (!moving) setMoving(true);
              setJointPlay(playing ? null : playable);
            }}
            data-testid="joints-play"
            data-playing={String(playing)}
          >
            {playing ? <IconPlayerPause className="size-icon-sm" aria-hidden /> : <IconPlayerPlay className="size-icon-sm" aria-hidden />}
          </AriaButton>
        </Tip>
      ) : null}
      {parts > 1 ? (
        <Tip label={t('assembly.title')}>
          <ToggleButton
            aria-label={t('assembly.title')}
            isSelected={playback}
            onChange={(on) => {
              // Opens at the start and plays at once; closing glides the parts back together.
              setPlayback(on ? { position: 0, playing: true } : null);
            }}
            className={tool}
            data-testid="assembly"
          >
            <IconStack2 className="size-icon-sm" aria-hidden />
          </ToggleButton>
        </Tip>
      ) : null}
      {parts > 1 ? (
        <>
          <span aria-hidden className="my-1 w-hairline self-stretch bg-border" />
          <ToggleButtonGroup
            aria-label={t('plate.switch')}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[viewMode]}
            onSelectionChange={(keys) => {
              const [key] = [...keys];
              if (key === 'assembled' || key === 'plate') setViewMode(key);
            }}
            className={segmentGroupClass}
          >
            <ToggleButton id="assembled" className={segment} data-testid="view-assembled">
              <IconBox className="size-icon-sm" aria-hidden />
              {t('plate.assembled')}
            </ToggleButton>
            <ToggleButton id="plate" className={segment} data-testid="view-plate">
              <IconLayoutGrid className="size-icon-sm" aria-hidden />
              {t('plate.plate')}
            </ToggleButton>
          </ToggleButtonGroup>
        </>
      ) : null}
    </div>
    {section ? <SectionPanel section={section} /> : null}
    {explode !== null && parts > 1 ? <ExplodePanel amount={explode} /> : null}
    {moving && joints ? <JointPanel joints={joints} /> : null}
    </>
  );
}
