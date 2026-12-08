import { IconAlertCircle, IconAlertTriangle, IconBan, IconBox, IconCylinder, IconPencil, IconPlayerTrackNext, IconPlayerTrackPrev, IconPoint, IconRestore, IconSparkles, IconTimeline, IconTrash, IconVariable } from '@tabler/icons-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, Popover } from 'react-aria-components';

import type { DimensionMark, TimelineCommand, TimelineFeature } from '../../../shared/contract';
import { selectedStatus, useAssistant } from '../assistant/store';
import { commandKeysText } from '../commands/registry';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { CadIcon, type CadIconName } from '../ui/CadIcon';
import { Button } from '../ui/Button';
import { TextTip, Tip } from '../ui/Tooltip';
import { POPOVER_OFFSET, popoverClass } from '../ui/Overlay';
import { ContextMenu, MenuHead, MenuItem, MenuSection, useContextMenu } from '../ui/Menu';
import { MarkList } from '../viewer/Dimensions';
import { failureNotice, rawMessage } from '../ui/failure';
import { AlertDialog, DialogClose } from '../ui/Dialog';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { NoPart } from './NoPart';
import { labelOf } from './parameterRange';
import { RenameField, rowClass, rowTone } from './Tree';

/** "ExtrudeFeature" → "Extrude": the kind of step, as the timeline names it. */
export function featureKind(type: string): string {
  return type.replace(/Feature$/, '');
}

/** CAD operations by feature kind (ADR 0023); primitives keep Tabler's box and cylinder. */
const CAD_ICONS: Record<string, CadIconName> = {
  Sketch: 'sketch',
  Extrude: 'extrude',
  Revolve: 'revolve',
  Sweep: 'sweep',
  Loft: 'loft',
  Fillet: 'fillet',
  Chamfer: 'chamfer',
  Hole: 'hole',
  Shell: 'shell',
  Mirror: 'mirror',
  Split: 'split',
  Thread: 'helix',
  Helix: 'helix',
  Combine: 'union',
  Plane: 'plane',
  ConstructionPlane: 'plane',
};

/** The step's kind as its icon; how it stands shows in the row's right column, so the kind stays readable. */
function iconOf(feature: TimelineFeature): ReactNode {
  const kind = featureKind(feature.type);
  if (kind === 'Box') return <IconBox className="size-icon" aria-hidden />;
  if (kind === 'Cylinder') return <IconCylinder className="size-icon" aria-hidden />;
  if (kind.includes('Pattern')) {
    return <CadIcon name={kind.includes('Circular') ? 'patternCircular' : 'patternLinear'} className="size-icon" />;
  }
  const name = CAD_ICONS[kind];
  return name ? <CadIcon name={name} className="size-icon" /> : <IconPoint className="size-icon" aria-hidden />;
}

/** The list's own top padding (`pt-1`, CSS px); steps are rows (`--cs-row-height`) without a gap. */
const LIST_TOP = 4;
// The slot at the rollback bar is as high as the bar's 24 px target (WCAG 2.5.8, audit AX-02).
const HANDLE_EXTRA = 24;

/**
 * The rollback bar (UI upgrade step 14): drag it between the steps (a list from top to bottom in the project panel's
 * timeline tab since UI 2027, A10), or move it with the arrow keys
 * and press Enter, to roll the design back to that place; at the end every step is active. It is
 * one element laid over the list and follows the pointer; the steps after it fade while it moves.
 * SolidCraft is asked once, when it is let go, since a rebuild can take long.
 */
function RollbackBar({
  shown,
  position,
  count,
  names,
  busy,
  list,
  onMove,
  onRoll,
}: {
  shown: number;
  position: number;
  count: number;
  names: string[];
  busy: boolean;
  list: React.RefObject<HTMLOListElement | null>;
  onMove: (position: number | null) => void;
  onRoll: (position: number) => void;
}) {
  const { t } = useTranslation();
  const dragging = useRef(false);
  const clamp = (value: number) => Math.min(count, Math.max(1, value));
  const buttons = () => [...(list.current?.querySelectorAll<HTMLElement>('[data-testid="timeline-feature"]') ?? [])];
  const commit = (value: number) => {
    onMove(null);
    if (value !== position) onRoll(value);
  };
  // The position under the pointer: how many steps lie above it.
  const at = (y: number) =>
    clamp(
      buttons().filter((button) => {
        const box = button.getBoundingClientRect();
        return box.top + box.height / 2 < y;
      }).length,
    );
  return (
    <TextTip label={t('timeline.handleHint', { keys: commandKeysText('timeline.apply', (key, options) => t(key, options)) })} reason={busy ? t('reasons.assistantWorking') : undefined}>
      <span
        // In the middle of the slot after the last active step. Every step is a row of the same height, so the
        // place follows from the count alone: nothing to measure, right from the first frame.
        style={{ top: `calc(${String(shown)} * var(--cs-row-height) + ${String(LIST_TOP + HANDLE_EXTRA / 2)}px)` }}
        role="slider"
        // Out of the tab order while the assistant works: it would overlap the steps' targets; the reason shows on hover.
        tabIndex={busy ? -1 : 0}
        aria-label={t('timeline.handle')}
        aria-valuemin={1}
        aria-valuemax={count}
        aria-valuenow={shown}
        aria-orientation="vertical"
        aria-valuetext={shown === count ? t('timeline.handleEnd') : t('timeline.handleAfter', { name: names[shown - 1] ?? '' })}
        aria-disabled={busy}
        className={`group absolute inset-x-3 flex h-control-sm -translate-y-1/2 cursor-row-resize touch-none items-center justify-center rounded-sm outline-none focus-visible:focus-ring ${busy ? 'opacity-disabled' : ''}`}
        data-testid="timeline-handle"
        data-position={shown}
        onPointerDown={(event) => {
          if (busy || event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          dragging.current = true;
          onMove(position);
        }}
        onPointerMove={(event) => {
          if (dragging.current) onMove(at(event.clientY));
        }}
        onPointerUp={(event) => {
          if (!dragging.current) return;
          dragging.current = false;
          commit(at(event.clientY));
        }}
        onPointerCancel={() => {
          dragging.current = false;
          onMove(null);
        }}
        onKeyDown={(event) => {
          if (busy) return;
          if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') onMove(clamp(shown - 1));
          else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') onMove(clamp(shown + 1));
          else if (event.key === 'Home') onMove(1);
          else if (event.key === 'End') onMove(count);
          else if (event.key === 'Enter') commit(shown);
          else if (event.key === 'Escape') onMove(null);
          else return;
          event.preventDefault();
        }}
        onBlur={() => {
          if (!dragging.current) onMove(null);
        }}
      >
        <span aria-hidden className={`h-1 w-full rounded-full ${shown !== position ? 'bg-accent-hover' : 'bg-accent group-hover:bg-accent-hover'}`} />
      </span>
    </TextTip>
  );
}

/**
 * A step's values to change afterwards (plan step 5): its dimensions as the view has them (`design.dimensions`), each
 * field tried on SolidCraft first, which also says which later steps would fail or warn; Enter changes it.
 */
function StepValues({ feature, anchor, onClose }: { feature: { id: number; name: string }; anchor: HTMLElement; onClose: () => void }) {
  const { t } = useTranslation();
  const revision = useStudio((s) => (s.model.status === 'ready' ? `${s.model.documentId}:${String(s.model.revision)}` : ''));
  const setGhost = useStudio((s) => s.setMarkGhost);
  const [marks, setMarks] = useState<DimensionMark[] | null>(null);
  // Parameters by their formula name, read along: a value one sets says its label (A16).
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());
  // A failed read is no "no values" (audit SH-518): it says so and reads again on request.
  const [failed, setFailed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    let live = true;
    // Without the labels the values still show, with their formula names.
    Promise.all([platform().design.dimensions([feature.id]), platform().design.parameters().catch(() => [])])
      .then(([found, parameters]) => {
        if (!live) return;
        setMarks(found);
        setNames(new Map(parameters.flatMap((parameter) => (labelOf(parameter.comment) ? [[parameter.name, labelOf(parameter.comment)] as const] : []))));
        setFailed(null);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading the values of a step failed', error);
        if (live) setFailed(rawMessage(error));
      });
    return () => {
      live = false;
    };
  }, [feature.id, revision, reads]);
  useEffect(
    () => () => {
      setGhost(null);
    },
    [setGhost],
  );
  return (
    <Popover
      triggerRef={{ current: anchor }}
      isOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      // Beside the list, so the steps and the tabs stay in sight.
      placement="end top"
      // Clear of the panel's edge.
      offset={2 * POPOVER_OFFSET}
      className={`${popoverClass} w-menu p-2`}
    >
      <Dialog aria-label={t('timeline.valuesOf', { name: feature.name })} className="flex flex-col gap-1 outline-none" data-testid="step-values">
        <div className="flex items-center gap-1 pl-2">
          {/* A heading like a menu group's, above the values (W4 review: small and pale it read below them). */}
          <p className="flex-1 text-sm font-menu-heading text-text">{t('timeline.valuesOf', { name: feature.name })}</p>
          <DialogClose onPress={onClose} />
        </div>
        {failed !== null ? (
          <div className="px-2">
            <ErrorState
              compact
              text={t('timeline.valuesFailed')}
              detail={failed}
              onRetry={() => {
                setFailed(null);
                setReads((count) => count + 1);
              }}
              testId="step-values-failed"
            />
          </div>
        ) : marks === null ? (
          <div className="px-2">
            <Skeleton label={t('timeline.valuesLoading')} rows={2} testId="step-values-loading" />
          </div>
        ) : marks.length === 0 ? (
          <p className="px-2 text-xs text-text-muted" data-testid="step-values-none">
            {t('timeline.noValues')}
          </p>
        ) : (
          <MarkList marks={marks} onGhost={setGhost} bare names={names} />
        )}
      </Dialog>
    </Popover>
  );
}

/**
 * Deleting a step or a sketch (W4): SolidCraft says first which later steps would go along or fail
 * (`timeline.dependents`); only then the question comes, with their number and the Undo keys. Without them it deletes
 * at once, as before. The timeline and the structure tree share it, the menu row and Delete alike.
 */
export function useDeleteStep(run: (command: TimelineCommand) => void): { remove: (feature: { id: number; name: string }) => void; dialog: ReactNode } {
  const { t } = useTranslation();
  // null counts: SolidCraft could not say; the question then comes anyway, deleting is no step to guess at.
  const [asking, setAsking] = useState<{ id: number; name: string; deleted: number | null; failing: number } | null>(null);
  const remove = (feature: { id: number; name: string }) => {
    platform()
      .design.dependents(feature.id)
      .then(({ deletedWithIt, wouldFail }) => {
        if (deletedWithIt.length + wouldFail.length === 0) run({ action: 'delete', feature: feature.id });
        else setAsking({ ...feature, deleted: deletedWithIt.length, failing: wouldFail.length });
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: reading what a deletion takes along failed', error);
        setAsking({ ...feature, deleted: null, failing: 0 });
      });
  };
  const translate = (key: string, options: { defaultValue: string }) => t(key, options);
  const dialog = asking ? (
    <AlertDialog
      onClose={() => {
        setAsking(null);
      }}
      title={t('timeline.deleteTitle', { name: asking.name })}
      body={
        <>
          {asking.deleted === null ? <p>{t('timeline.deleteUnknown')}</p> : asking.deleted > 0 ? <p>{t('timeline.deleteAlong', { count: asking.deleted })}</p> : null}
          {asking.failing > 0 ? <p>{t('timeline.deleteFailing', { count: asking.failing })}</p> : null}
          <p className="text-text-muted">{t('timeline.deleteUndo', { keys: commandKeysText('design.undo', translate) })}</p>
        </>
      }
      confirmLabel={t('structure.delete')}
      onConfirm={() => {
        run({ action: 'delete', feature: asking.id });
      }}
      testId="delete-step-dialog"
      confirmTestId="delete-step-confirm"
      cancelTestId="delete-step-cancel"
    />
  ) : null;
  return { remove, dialog };
}

/** The kind of a step in words; a kind without its own text is a "step", never the English type name (audit SH-493). */
function useKindName(): (type: string) => string {
  const { t } = useTranslation();
  return (type) => {
    const kind = featureKind(type);
    return t(`timeline.kind.${kind}`, { defaultValue: t('timeline.kind.other') });
  };
}

/** How a step stands: the one word for data-state, the look of its row and the symbol in its right column. */
function stateOf(feature: TimelineFeature, faded: boolean): 'error' | 'warning' | 'suppressed' | 'rolledBack' | 'ok' {
  if (feature.error) return 'error';
  if (feature.warning) return 'warning';
  if (feature.suppressed) return 'suppressed';
  return faded ? 'rolledBack' : 'ok';
}

/**
 * One step: a row of the project panel's kind (UI 2027, A16) with its type icon, its name and its state on the right.
 * A click, a right click, the menu key or Shift+F10 open its menu (audit SH-468: one pattern with the tree).
 */
function TimelineStep({
  feature,
  index,
  faded,
  gap,
  busy,
  marker,
  run,
  onDelete,
  onValues,
  open,
  current,
  onCurrent,
}: {
  feature: TimelineFeature;
  index: number;
  faded: boolean;
  /** The widened slot of the rollback bar above it. */
  gap: boolean;
  busy: boolean;
  marker: number | null;
  run: (command: TimelineCommand) => void;
  /** Deletes it, asking first when later steps go along (W4). */
  onDelete: () => void;
  onValues: (anchor: HTMLElement) => void;
  /** Its values are open: the row stays marked. */
  open: boolean;
  /** The list's one tab stop is on this step. */
  current: boolean;
  onCurrent: () => void;
}) {
  const { t, i18n } = useTranslation();
  const kindName = useKindName();
  const ref = useRef<HTMLButtonElement>(null);
  const menu = useContextMenu(ref);
  // Seconds to a tenth in the language's digits ("0,4 s"); a quick step reads "< 0,1 s" (re-review of #714).
  const tenths = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const kind = kindName(feature.type);
  const state = stateOf(feature, faded);
  const quiet = state === 'suppressed' || state === 'rolledBack';
  const waiting = busy ? t('reasons.waitForAction') : undefined;
  const chosen = open || menu.anchor !== null;
  const values = () => {
    if (ref.current) onValues(ref.current);
  };
  const suppress = () => run({ action: 'suppress', feature: feature.id, suppressed: !feature.suppressed });
  const roll = () => run({ action: 'rollTo', position: index + 1 });
  // Renamed in place as in the structure tree (F2; Enter or leaving keeps, Esc drops); the focus goes back to the step.
  const [renaming, setRenaming] = useState(false);
  const rename = () => {
    if (!busy) setRenaming(true);
  };
  const remove = () => {
    if (!busy) onDelete();
  };
  if (renaming) {
    return (
      <li className="flex shrink-0" style={gap ? { marginTop: HANDLE_EXTRA } : undefined}>
        <div className={`${rowClass} ${rowTone(true)} min-w-0 flex-1 pl-2`}>
          <span className="inline-flex shrink-0 text-accent-text">{iconOf(feature)}</span>
          <RenameField
            name={feature.name}
            label={t('structure.renameLabel', { name: feature.name })}
            onDone={(name) => {
              setRenaming(false);
              if (name !== null) run({ action: 'rename', feature: feature.id, name });
              requestAnimationFrame(() => ref.current?.focus());
            }}
          />
        </div>
      </li>
    );
  }
  return (
    // The item takes the right click: React Aria's button keeps no context menu handler of its own.
    <li className="flex shrink-0" style={gap ? { marginTop: HANDLE_EXTRA } : undefined} onContextMenu={menu.onContextMenu}>
      <Tip label={`${feature.name} · ${kind}`} placement="right">
        <AriaButton
          ref={ref}
          onPress={() => {
            menu.open('element');
          }}
          // One tab stop for the list, the arrow keys move in it (as in the structure tree).
          excludeFromTabOrder={!current}
          onFocus={onCurrent}
          onKeyDown={(event) => {
            if (event.key === 'F2') rename();
            else if (event.key === 'Delete' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) remove();
            else if (!menu.onKeyDown(event)) event.continuePropagation();
          }}
          aria-haspopup="menu"
          aria-expanded={menu.anchor !== null}
          className={`${rowClass} ${rowTone(chosen)} min-w-0 flex-1 pl-2 text-left ${quiet ? 'text-text-subtle' : 'text-text'}`}
          aria-label={t('timeline.step', { name: feature.name, kind })}
          data-testid="timeline-feature"
          data-state={state}
        >
          <span className={`inline-flex shrink-0 ${quiet ? 'text-text-subtle' : 'text-text-muted group-aria-expanded/row:text-accent-text'}`}>{iconOf(feature)}</span>
          <span className={`min-w-0 flex-1 truncate ${state === 'suppressed' ? 'line-through' : ''}`}>{feature.name}</span>
          {/* The right column says how the step stands; colour is never the only sign (WCAG 1.4.1). */}
          {state === 'error' ? <IconAlertCircle className="size-icon shrink-0 text-danger" aria-hidden /> : null}
          {state === 'warning' ? <IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden /> : null}
          {state === 'suppressed' ? <IconBan className="size-icon shrink-0 text-text-subtle" aria-hidden /> : null}
        </AriaButton>
      </Tip>
      <ContextMenu
        menu={menu}
        triggerRef={ref}
        label={feature.name}
        // The symbol row of every context menu (concept section 7): what a step can do most often.
        // Three fit with their words at the menu's width (W4); rolling back and deleting stay in the groups below.
        tools={[
          { id: 'rename', label: t('structure.rename'), icon: <IconPencil className="size-icon" aria-hidden />, command: 'tree.rename', reason: waiting, onAction: rename, testId: 'timeline-tool-rename' },
          { id: 'values', label: t('timeline.values'), icon: <IconVariable className="size-icon" aria-hidden />, reason: waiting, onAction: values, testId: 'timeline-tool-values' },
          { id: 'suppress', label: feature.suppressed ? t('timeline.unsuppress') : t('timeline.suppress'), icon: feature.suppressed ? <IconRestore className="size-icon" aria-hidden /> : <IconBan className="size-icon" aria-hidden />, reason: waiting, onAction: suppress, testId: 'timeline-tool-suppress' },
        ]}
        head={
          <MenuHead
            title={`${feature.name} · ${kind}`}
            // How long SolidCraft takes to build the step, in words beside it (audit SH-507).
            note={feature.ms < 100 ? t('timeline.rebuildQuick', { seconds: tenths.format(0.1) }) : t('timeline.rebuild', { seconds: tenths.format(feature.ms / 1000) })}
            problem={feature.error ? { tone: 'danger', text: feature.error } : feature.warning ? { tone: 'warning', text: feature.warning } : null}
          />
        }
        testId="timeline-menu"
      >
        <MenuSection heading={t('menu.group.edit')}>
          <MenuItem id="rename" icon={<IconPencil className="size-icon-sm" aria-hidden />} label={t('structure.rename')} command="tree.rename" reason={waiting} onAction={rename} />
          <MenuItem id="values" icon={<IconVariable className="size-icon-sm" aria-hidden />} label={t('timeline.values')} reason={waiting} onAction={values} />
          <MenuItem
            id="suppress"
            icon={feature.suppressed ? <IconRestore className="size-icon-sm" aria-hidden /> : <IconBan className="size-icon-sm" aria-hidden />}
            label={feature.suppressed ? t('timeline.unsuppress') : t('timeline.suppress')}
            reason={waiting}
            onAction={suppress}
          />
        </MenuSection>
        {/* Where the design stands is the timeline's own group, not "Structure" (grouping, material). */}
        <MenuSection heading={t('timeline.title')}>
          <MenuItem id="roll" icon={<IconPlayerTrackPrev className="size-icon-sm" aria-hidden />} label={t('timeline.rollTo')} reason={waiting} onAction={roll} />
          <MenuItem
            id="end"
            icon={<IconPlayerTrackNext className="size-icon-sm" aria-hidden />}
            label={t('timeline.toEnd')}
            reason={waiting ?? (marker === null ? t('timeline.atEnd') : undefined)}
            onAction={() => run({ action: 'rollTo', position: 'end' })}
          />
        </MenuSection>
        {/* Dangerous last under its own heading (concept section 7, target picture kontextmenue); what is built on it goes along after a question, Undo brings it back. */}
        <MenuSection heading={t('menu.group.danger')}>
          <MenuItem id="delete" icon={<IconTrash className="size-icon-sm" aria-hidden />} label={t('structure.delete')} command="tree.delete" reason={waiting} danger onAction={remove} />
        </MenuSection>
      </ContextMenu>
    </li>
  );
}

/**
 * The timeline tab of the project panel (M1c; a list since UI 2027, A10; rows of the panel's kind since A16): every
 * step of the design in order with its icon and name, errors and warnings marked, suppressed and rolled-back steps
 * quiet, and the rollback bar after the last active step. A step's menu changes its values, rolls the design back to
 * it or suppresses it; "To the end" brings back every step.
 */
export function Timeline() {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const setNotice = useStudio((s) => s.setNotice);
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  const list = useRef<HTMLOListElement>(null);
  // Where the rollback bar is while the user moves it; null when it rests at the design's place.
  const [moving, setMoving] = useState<number | null>(null);
  // The step whose values are open, and the step's row the card is placed at.
  const [values, setValues] = useState<{ id: number; name: string; anchor: HTMLElement } | null>(null);
  // The step with the list's one tab stop; the first one until another is focused.
  const [current, setCurrent] = useState<number | null>(null);
  const typed = useRef({ text: '', at: 0 });
  const requestAssistant = useStudio((s) => s.requestAssistant);
  const run = (command: TimelineCommand) => {
    void platform()
      .design.timeline(command)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };
  const deleting = useDeleteStep(run);
  // The tab stays and says what comes here (UI 2027 concept, section 3).
  if (model.status !== 'ready') return <NoPart body={t('layout.empty.timeline')} testId="timeline" />;
  if (model.structure.features.length === 0) {
    return (
      <EmptyState
        icon={<IconTimeline className="size-control-md" stroke={1.5} aria-hidden />}
        title={t('layout.empty.noSteps')}
        body={t('layout.empty.timeline')}
        action={
          <Button size="sm" variant="primary" onPress={() => requestAssistant('describe')} data-testid="timeline-empty-describe">
            <IconSparkles className="size-icon-sm" aria-hidden />
            {t('layout.empty.describe')}
          </Button>
        }
        testId="timeline-empty"
      />
    );
  }
  const { features, marker } = model.structure;
  const position = marker ?? features.length;
  const shown = moving ?? position;

  const stop = features.some((feature) => feature.id === current) ? current : (features[0]?.id ?? null);
  // Arrow keys, Home and End move between the steps, letters jump to the next step whose name starts with them.
  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>('[data-testid="timeline-feature"]');
    if (!from || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-testid="timeline-feature"]')];
    const at = all.indexOf(from);
    let to: HTMLElement | undefined;
    if (event.key === 'ArrowDown') to = all[at + 1];
    else if (event.key === 'ArrowUp') to = all[at - 1];
    else if (event.key === 'Home') to = all[0];
    else if (event.key === 'End') to = all.at(-1);
    else if (event.key.length === 1 && event.key !== ' ') {
      const text = (event.timeStamp - typed.current.at < 600 ? typed.current.text : '') + event.key.toLocaleLowerCase();
      typed.current = { text, at: event.timeStamp };
      const skip = text.length === 1 ? 1 : 0;
      to = [...all.slice(at + skip), ...all.slice(0, at + skip)].find((step) => step.textContent.trim().toLocaleLowerCase().startsWith(text));
    }
    if (!to) return;
    event.preventDefault();
    to.focus();
  };

  return (
    <section aria-label={t('timeline.title')} className="flex min-h-0 flex-1 flex-col" data-testid="timeline" data-marker={marker ?? 'end'}>
      {/* Room below the last step for the bar at the end. */}
      <ol ref={list} onKeyDown={onKeyDown} className="relative flex min-h-0 flex-1 scroll-py-2 flex-col overflow-y-auto pt-1 pb-5" style={{ scrollbarWidth: 'thin' }}>
        {features.map((feature, index) => (
          <TimelineStep
            key={feature.id}
            feature={feature}
            index={index}
            // While the bar moves, the steps it would roll back fade already.
            faded={moving === null ? feature.rolledBack : index + 1 > moving}
            gap={index === shown && index > 0}
            busy={busy}
            marker={marker}
            run={run}
            onDelete={() => {
              deleting.remove(feature);
            }}
            open={values?.id === feature.id}
            current={feature.id === stop}
            onCurrent={() => {
              setCurrent(feature.id);
            }}
            onValues={(anchor) => {
              setValues({ id: feature.id, name: feature.name, anchor });
            }}
          />
        ))}
        {/* A list holds only items (audit AX-02); `contents` keeps the bar placed against the list. */}
        <li className="contents">
          <RollbackBar
            shown={shown}
            position={position}
            count={features.length}
            names={features.map((entry) => entry.name)}
            busy={busy}
            list={list}
            onMove={setMoving}
            onRoll={(next) => {
              run({ action: 'rollTo', position: next === features.length ? 'end' : next });
            }}
          />
        </li>
      </ol>
      {values ? (
        <StepValues
          key={values.id}
          feature={values}
          anchor={values.anchor}
          onClose={() => {
            setValues(null);
          }}
        />
      ) : null}
      {deleting.dialog}
      {marker !== null ? (
        // How many steps the bar leaves out, beside the way back: the faded rows alone read close to the others in dark (B8).
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-3 py-2">
          <span className="min-w-0 truncate text-sm text-text-muted tabular-nums" data-testid="timeline-rolled-back">
            {t('timeline.rolledBack', { count: features.filter((feature) => feature.rolledBack).length })}
          </span>
          <Button
            size="sm"
            isDisabled={busy}
            disabledReason={busy ? t('reasons.waitForAction') : undefined}
            onPress={() => {
              run({ action: 'rollTo', position: 'end' });
            }}
            data-testid="timeline-end"
          >
            <IconPlayerTrackNext className="size-icon-sm" aria-hidden />
            {t('timeline.toEnd')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
