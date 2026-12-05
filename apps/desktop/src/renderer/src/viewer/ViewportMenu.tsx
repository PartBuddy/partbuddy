import { useFrame, useThree } from '@react-three/fiber';
import { IconBoxMultiple, IconDots, IconEyeCheck, IconEyeOff, IconFocus2, IconPrinter, IconTool, IconTransform, type Icon } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Separator, SubmenuTrigger, Toolbar } from 'react-aria-components';
import { Vector3, type Camera } from 'three';

import { selectedStatus, useAssistant } from '../assistant/store';
import { COMMAND_ICONS } from '../commands/icons';
import { offerKey, offers, type Offer } from '../commands/offers';
import type { CommandId } from '../commands/registry';
import { commandState, runCommand, useCommand, useCommandStates } from '../commands/useCommand';
import { useOfferLabel, useOfferState, useRunOffer } from '../commands/useOffers';
import { useBodyVisibility } from '../shell/visibility';
import { samePick, useStudio, type BodyModel, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
import { CadIcon } from '../ui/CadIcon';
import { ContextMenu, MenuHead, MenuItem, MenuPopover, useContextMenu, type ContextMenuTool } from '../ui/Menu';
import { useDockPassThrough } from './DimensionHud';
import { printFaceOf, setPrintFace } from './PrintFaceButton';
import { placeBar, selectionPoints, type Vec3 } from './selectionBar';
import { bodiesBox, faceSection } from './section';
import { ACTION_ICONS, requestAction, useActionKinds } from './SelectionActions';
import { DisplayModeList, rowSections, type ToolRow } from './ViewTools';

/** Picking for the 3D view's menu: the view's Picker lends it while it is mounted (not in the exploded view or on the plate). */
export const pickerLink: { pickAt: ((clientX: number, clientY: number) => Pick | null) | null } = { pickAt: null };

/** Short words under the menu's symbols for commands whose names are long. */
const SHORT: Partial<Record<CommandId, string>> = { 'selection.moveBody': 'moveBody', 'view.selection': 'selection', 'selection.clear': 'clear' };

/** A right press that moves less than this is a click and opens the menu; more is panning (concept 14.4, Picker's click slop). */
const CLICK_SLOP = 4;
/** The bar at the selection (HTML beside the canvas) and what places it (in the canvas, with the camera). */
const barLink: { element: HTMLElement | null; invalidate: (() => void) | null } = { element: null, invalidate: null };

function placeElement(element: HTMLElement, points: readonly Vec3[], camera: Camera, view: { width: number; height: number }, canvas: HTMLElement): void {
  const v = new Vector3();
  const box = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  for (const point of points) {
    v.set(...point).project(camera);
    if (v.z < -1 || v.z > 1) continue;
    const x = ((v.x + 1) / 2) * view.width;
    const y = ((1 - v.y) / 2) * view.height;
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
  }
  if (box.minX === Infinity) {
    element.style.visibility = 'hidden';
    return;
  }
  // What else floats over the view (tools, cube, panels, dock): the bar keeps clear of it where it can.
  const origin = canvas.getBoundingClientRect();
  const avoid = [...(canvas.closest('main')?.querySelectorAll<HTMLElement>('[data-view-overlay]') ?? [])]
    .filter((other) => other !== element)
    .map((other) => other.getBoundingClientRect())
    .filter((rect) => rect.width > 0 && rect.height > 0)
    .map((rect) => ({ left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }));
  const { left, top } = placeBar(box, { width: element.offsetWidth, height: element.offsetHeight }, view, avoid);
  element.style.transform = `translate(${String(Math.round(left))}px, ${String(Math.round(top))}px)`;
  element.style.visibility = 'visible';
}

/** Inside the canvas: keeps the bar at the selection where the pick is on the screen, each frame the view draws. */
export function SelectionBarSync({ bodies }: { bodies: BodyModel[] }) {
  const selections = useStudio((s) => s.selections);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const canvas = useThree((state) => state.gl.domElement);
  const points = useMemo(() => selectionPoints(bodies, selections), [bodies, selections]);
  const last = useRef<{ key: string; element: HTMLElement | null }>({ key: '', element: null });
  useEffect(() => {
    barLink.invalidate = invalidate;
    invalidate();
    return () => {
      barLink.invalidate = null;
      if (barLink.element) barLink.element.style.visibility = 'hidden';
    };
  }, [invalidate, points]);
  useFrame(() => {
    const element = barLink.element;
    if (!element) return;
    const key = `${camera.matrixWorld.elements.join()}|${camera.projectionMatrix.elements.join()}|${String(size.width)}x${String(size.height)}|${String(element.offsetWidth)}|${String(points.length)}`;
    if (key === last.current.key && element === last.current.element) return;
    last.current = { key, element };
    placeElement(element, points, camera, size, canvas);
  });
  return null;
}

/** What the menu is for: the picks (a hit, the keys with a selection, "More" on the bar), or the empty view. */
type Target = 'pick' | 'empty';

/** "1 face", "2 edges", "3 selected": what the bar and the menu's head name. */
function useSelectionTitle(picks: readonly Pick[]): string {
  const { t } = useTranslation();
  const kind = picks.every((pick) => pick.kind === picks[0]?.kind) ? (picks[0]?.kind ?? 'other') : 'other';
  return t('viewer.bar.title', { kind, count: picks.length });
}

function iconOf(offer: Offer): ReactNode {
  if (offer.kind === 'action') return ACTION_ICONS[offer.action];
  // At the selection the offers are commands and changes; a repair or conversion of an imported part can lead too.
  const Glyph = offer.kind === 'command' ? COMMAND_ICONS[offer.id] : offer.kind === 'repair' ? IconTool : offer.kind === 'convert' ? IconTransform : undefined;
  return Glyph ? <Glyph className="size-icon-sm" aria-hidden /> : <IconDots className="size-icon-sm" aria-hidden />;
}

/**
 * The bar at the selection (concept section 6: four offers and "More"): it floats by what is picked and opens the
 * 3D view's menu for the rest. Only what can run now; the dock keeps the fields.
 */
function SelectionBar({ bodies, picks, faded, onMore }: { bodies: readonly BodyModel[]; picks: readonly Pick[]; faded: boolean; onMore: (button: HTMLElement) => void }) {
  const { t } = useTranslation();
  useCommandStates();
  const state = useOfferState();
  const run = useRunOffer(state.findingList);
  const label = useOfferLabel(state.findings);
  const list = offers(state, 'selection', (id) => commandState(id) === true);
  const title = useSelectionTitle(picks);
  const [body = '', tool = ''] = [...new Set(picks.map((pick) => bodies[pick.body]?.name ?? ''))];
  // Held Ctrl or Shift adds picks: the bar lets the clicks through, as the dock does.
  const passThrough = useDockPassThrough();
  return (
    <Toolbar
      ref={(element) => {
        barLink.element = element;
        barLink.invalidate?.();
      }}
      aria-label={t('viewer.bar.label')}
      // z-30: over the labels and pins drawn into the view (z 11–32 … the pins' cards stay above), under the dock (z-40).
      // Out of the way while a menu opened at the pointer covers the same place; from the keys or "More" it hangs from the bar.
      className={`absolute top-0 left-0 z-30 flex items-center gap-1 rounded-lg border border-border bg-surface-raised p-1 shadow-2 ${faded ? 'pointer-events-none opacity-0' : 'pointer-events-auto'}`}
      style={{ visibility: 'hidden', ...passThrough }}
      data-view-overlay
      data-testid="selection-bar-actions"
    >
      <span className="px-2 text-sm font-medium whitespace-nowrap text-text tabular-nums" data-testid="selection-bar-title">
        {title}
      </span>
      <Separator orientation="vertical" className="my-1 w-hairline self-stretch border-0 bg-border" />
      {list.map((offer) => (
        <IconButton
          key={offerKey(offer)}
          label={label(offer)}
          command={offer.kind === 'command' ? offer.id : undefined}
          tooltip={offer.kind === 'action' ? t(`hud.actionHint.${offer.action}`, { body, tool }) : undefined}
          size="md"
          tooltipPlacement="top"
          onPress={() => {
            void run(offer);
          }}
          data-testid={`bar-${offerKey(offer)}`}
        >
          {iconOf(offer)}
        </IconButton>
      ))}
      <IconButton
        label={t('viewer.bar.more')}
        command="view.menu"
        size="md"
        tooltipPlacement="top"
        onPress={(event) => {
          onMore(event.target as HTMLElement);
        }}
        data-testid="selection-bar-more"
      >
        <IconDots className="size-icon-sm" aria-hidden />
      </IconButton>
    </Toolbar>
  );
}

/** A command as a menu row: its keys, and why it cannot run now. */
function commandRow(id: CommandId, icon: ReactNode | undefined, t: (key: string) => string, extra: Partial<ToolRow> = {}): ToolRow {
  const state = commandState(id);
  const Glyph = COMMAND_ICONS[id];
  return {
    id,
    label: t(`commands.${id}.label`),
    // The register's symbol, as the command search shows it; one of the tools' own where it differs (dimensions).
    icon: icon ?? (Glyph ? <Glyph className="size-icon-sm" aria-hidden /> : null),
    command: id,
    reason: state === true ? undefined : t(state),
    run: () => {
      runCommand(id);
    },
    ...extra,
  };
}

const icon = (Glyph: Icon) => <Glyph className="size-icon-sm" aria-hidden />;

/** The menu's rows for what is picked: change it, look at it, the selection (concept section 7). */
function PickMenu({ bodies, picks, skip }: { bodies: BodyModel[]; picks: readonly Pick[]; skip: ReadonlySet<string> }) {
  const { t } = useTranslation();
  useCommandStates();
  const kinds = useActionKinds(bodies, [...picks]);
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.bodies : []));
  const visibility = useBodyVisibility();
  const names = [...new Set(picks.map((pick) => bodies[pick.body]?.name ?? ''))];
  const [body = ''] = names;
  const tool = names[1] ?? '';
  const waiting = busy ? t('reasons.assistantWorking') : undefined;
  const printFace = printFaceOf(bodies, [...picks]);
  const edit: ToolRow[] = [
    ...kinds.map((kind) => ({
      id: `action-${kind}`,
      label: t(`hud.action.${kind}`),
      icon: ACTION_ICONS[kind],
      hint: t(`hud.actionHint.${kind}`, { body, tool }),
      reason: waiting,
      run: () => {
        requestAction(kind);
      },
      testId: `view-menu-action-${kind}`,
    })),
    ...(printFace
      ? [
          {
            id: 'print-face',
            label: t('printFace.action'),
            icon: icon(IconPrinter),
            hint: t('printFace.hint'),
            reason: waiting,
            run: () => {
              setPrintFace(printFace, t);
            },
            testId: 'view-menu-print-face',
          },
        ]
      : []),
    commandRow('selection.moveBody', undefined, t, { testId: 'view-menu-move' }),
  ];
  const one = names.length === 1;
  const view: ToolRow[] = [
    commandRow('view.selection', undefined, t),
    ...(picks.some((pick) => pick.kind === 'face') ? [commandRow('view.sectionHere', undefined, t, { testId: 'view-menu-section-here' })] : []),
    // The same as in the structure tree, through SolidCraft.
    {
      id: 'hide',
      label: t('viewer.menu.hide'),
      icon: icon(IconEyeOff),
      reason: one ? undefined : t('reasons.oneBody'),
      run: () => {
        visibility.set({ bodies: [body], sketches: [], visible: false });
      },
      testId: 'view-menu-hide',
    },
    {
      id: 'isolate',
      label: t('viewer.menu.isolate'),
      icon: icon(IconFocus2),
      reason: one ? undefined : t('reasons.oneBody'),
      run: () => {
        visibility.isolate(structure, body);
      },
    },
  ];
  // What the symbol row on top has is not listed again (concept section 7: the row, then the groups).
  const rest = (rows: ToolRow[]) => rows.filter((row) => !skip.has(row.id.replace(/^action-/, 'action.')));
  return (
    <>
      {rowSections('edit', t('menu.group.edit'), rest(edit))}
      {rowSections('view', t('menu.group.view'), rest(view))}
      {rowSections('selection', t('viewer.menu.selection'), rest([commandRow('selection.clear', undefined, t)]))}
    </>
  );
}

/** The menu's rows in the empty view: the view, analysis and assembly, as the tools have them. */
function EmptyMenu() {
  const { t } = useTranslation();
  useCommandStates();
  const projection = useStudio((s) => s.projection);
  const mode = useStudio((s) => s.displayMode);
  const dimensions = useStudio((s) => s.dimensions);
  const section = useStudio((s) => s.section !== null);
  const explode = useStudio((s) => s.explode !== null);
  const plate = useStudio((s) => s.viewMode === 'plate');
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.bodies : []));
  const picked = useStudio((s) => s.selections.length > 0);
  const visibility = useBodyVisibility();
  const hidden = structure.filter((body) => !body.visible).map((body) => body.name);
  const view: ToolRow[] = [
    commandRow('view.fit', undefined, t),
    commandRow('view.iso', undefined, t),
    {
      id: 'show-all',
      label: t('structure.showAll'),
      icon: icon(IconEyeCheck),
      reason: hidden.length === 0 ? t('structure.reason.allShown') : undefined,
      run: () => {
        visibility.set({ bodies: hidden, sketches: [], visible: true });
      },
    },
    commandRow('view.projection', undefined, t, { label: t('viewer.views.ortho'), selected: projection === 'orthographic' }),
    commandRow('view.dimensions', <CadIcon name="dimension" className="size-icon-sm" />, t, { label: t('dimensions.tool'), selected: dimensions !== 'off' }),
  ];
  // The display modes as a submenu under the view's actions (target picture viewport-leisten).
  const display = (
    <SubmenuTrigger>
      <MenuItem id="display" label={t('viewer.display.title')} icon={icon(IconBoxMultiple)} detail={t(`viewer.display.${mode}`)} testId="view-menu-display" />
      <MenuPopover>
        <DisplayModeList />
      </MenuPopover>
    </SubmenuTrigger>
  );
  return (
    <>
      {rowSections('view', t('viewer.tools.group.view'), view, display)}
      {rowSections('analysis', t('viewer.tools.group.analysis'), [commandRow('view.section', undefined, t, { label: t('viewer.section.title'), selected: section, testId: 'view-menu-section' })])}
      {rowSections('assembly', t('viewer.tools.group.assembly'), [
        commandRow('view.explode', undefined, t, { label: t('viewer.explode.title'), selected: explode }),
        commandRow('view.plate', undefined, t, { label: t('plate.title'), selected: plate }),
      ])}
      {picked ? rowSections('selection', t('viewer.menu.selection'), [commandRow('selection.clear', undefined, t)]) : null}
    </>
  );
}

/**
 * The 3D view's context menu and the bar at the selection (UI 2027, B6). A right click that does not move (< 4 px)
 * opens the menu for what is under the pointer, which it picks first; a right drag still pans. The menu key and
 * Shift+F10 open it with the focus on the view. "More" on the bar opens the same menu there.
 */
export function ViewportControls({ bodies }: { bodies: BodyModel[] }) {
  const { t } = useTranslation();
  useCommandStates();
  const selections = useStudio((s) => s.selections);
  const select = useStudio((s) => s.select);
  const selectInTree = useStudio((s) => s.selectInTree);
  const setSection = useStudio((s) => s.setSection);
  const viewMode = useStudio((s) => s.viewMode);
  const exploded = useStudio((s) => s.explode !== null || s.playback !== null);
  // Picks, the bar and their menu sit on the assembled part, as the highlights do (Viewer's Scene).
  const moved = useStudio((s) => s.explode !== null || s.viewMode === 'plate' || s.playback !== null || s.jointPreview !== null);
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const centre = useRef<HTMLSpanElement>(null);
  // The element the menu opens at from the keys or "More"; a right click opens it at the pointer.
  const anchor = useRef<HTMLElement | null>(null);
  const menu = useContextMenu(anchor);
  const [target, setTarget] = useState<Target>('empty');
  const offerState = useOfferState();
  const runOffer = useRunOffer(offerState.findingList);
  const offerLabel = useOfferLabel(offerState.findings);
  const title = useSelectionTitle(selections);

  // A section at the picked flat face (concept section 6: "Schnitt hier").
  const [first] = selections;
  const flat = first?.kind === 'face' ? bodies[first.body]?.model.table.faces[first.face]?.planeNormal : undefined;
  useCommand(
    'view.sectionHere',
    () => {
      if (first && flat) setSection({ ...faceSection(first.point, flat, bodiesBox(bodies)), flip: false });
    },
    { enabled: !first ? 'reasons.pickPlace' : flat ? true : 'reasons.flatFace' },
  );
  // The picked body with the move handle: what picking it in the structure tree does (viewport.md, function 17).
  const names = [...new Set(selections.map((pick) => bodies[pick.body]?.name ?? ''))];
  const jointed = (joints ?? []).some((joint) => (joint.bodies ?? []).includes(names[0] ?? ''));
  useCommand(
    'selection.moveBody',
    () => {
      if (names[0]) selectInTree({ kind: 'body', name: names[0] });
    },
    { enabled: names.length === 0 ? 'reasons.pickPlace' : names.length > 1 ? 'reasons.oneBody' : jointed ? 'reasons.jointMoves' : viewMode === 'plate' || exploded ? 'reasons.notNow' : true },
  );

  const open = (where: Target) => {
    setTarget(where);
  };
  // Right click and the keys on the view itself; everything over it (tools, dock, labels) keeps its own.
  const live = useRef({ menu, selections, select, open });
  useEffect(() => {
    live.current = { menu, selections, select, open };
  });
  useEffect(() => {
    const main = centre.current?.closest<HTMLElement>('[data-region="viewport"]');
    if (!main) return;
    let down: { x: number; y: number } | null = null;
    const onDown = (event: PointerEvent) => {
      down = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
    };
    // The browser's own menu never shows on the view. Linux and macOS send `contextmenu` when the button goes down,
    // Windows when it comes up: the menu opens on the button's release, once it is clear the pointer did not drag.
    const onContextMenu = (event: MouseEvent) => {
      if (event.target instanceof HTMLCanvasElement) event.preventDefault();
    };
    const onUp = (event: PointerEvent) => {
      if (event.button !== 2) return;
      const start = down;
      down = null;
      if (!start || !(event.target instanceof HTMLCanvasElement)) return;
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > CLICK_SLOP) return;
      const { menu: handle, selections: picks, select: pick, open: openFor } = live.current;
      const hit = pickerLink.pickAt?.(event.clientX, event.clientY) ?? null;
      // A hit outside the selection becomes the selection, as in the tree and in CAD apps; one inside keeps it.
      if (hit && !picks.some((other) => samePick(other, hit))) pick(hit);
      openFor(hit ? 'pick' : 'empty');
      handle.open({ x: event.clientX, y: event.clientY });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      const inBar = event.target instanceof Node && barLink.element?.contains(event.target) === true;
      if (event.target !== main && !(event.target instanceof HTMLCanvasElement) && !inBar) return;
      const { menu: handle, selections: picks, open: openFor } = live.current;
      if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
      // At the bar when it shows the selection, else in the middle of the view.
      anchor.current = picks.length > 0 && barLink.element?.style.visibility === 'visible' ? barLink.element : centre.current;
      openFor(picks.length > 0 ? 'pick' : 'empty');
      handle.onKeyDown(event);
    };
    main.addEventListener('pointerdown', onDown, true);
    main.addEventListener('pointerup', onUp, true);
    main.addEventListener('contextmenu', onContextMenu, true);
    main.addEventListener('keydown', onKeyDown);
    return () => {
      main.removeEventListener('pointerdown', onDown, true);
      main.removeEventListener('pointerup', onUp, true);
      main.removeEventListener('contextmenu', onContextMenu, true);
      main.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const showPick = target === 'pick' && selections.length > 0 && !moved;
  const tools: ContextMenuTool[] = showPick
    ? offers(offerState, 'context', (id) => commandState(id) === true).map((offer) => ({
        id: offerKey(offer),
        label: offerLabel(offer),
        // The word under the symbol stays short; the tooltip has the full name.
        ...(offer.kind === 'command' && offer.id in SHORT ? { caption: t(`viewer.menu.short.${SHORT[offer.id] ?? ''}`) } : {}),
        icon: iconOf(offer),
        command: offer.kind === 'command' ? offer.id : undefined,
        onAction: () => {
          void runOffer(offer);
        },
        testId: `view-tool-${offerKey(offer)}`,
      }))
    : [];
  return (
    <>
      {/* Where the menu opens from the keys: the middle of the view. */}
      <span ref={centre} aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-0" />
      {selections.length > 0 && !moved ? (
        <SelectionBar
          bodies={bodies}
          picks={selections}
          faded={menu.anchor !== null && menu.anchor !== 'element'}
          onMore={(button) => {
            anchor.current = button;
            open('pick');
            menu.open('element');
          }}
        />
      ) : null}
      <ContextMenu
        menu={menu}
        triggerRef={anchor}
        label={t('viewer.menu.label')}
        tools={tools}
        head={showPick ? <MenuHead title={title} note={names.length === 1 ? names[0] : undefined} /> : undefined}
        testId="view-menu"
      >
        {showPick ? <PickMenu bodies={bodies} picks={selections} skip={new Set(tools.map((tool) => tool.id))} /> : <EmptyMenu />}
      </ContextMenu>
    </>
  );
}
