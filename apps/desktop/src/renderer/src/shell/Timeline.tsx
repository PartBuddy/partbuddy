import { IconAlertCircle, IconAlertTriangle, IconBan, IconBox, IconCylinder, IconPlayerTrackNext, IconPlayerTrackPrev, IconPoint, IconRestore, IconSparkles, IconVariable } from '@tabler/icons-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Dialog, Header, MenuSection as AriaMenuSection, MenuTrigger, Popover, Tooltip, TooltipTrigger } from 'react-aria-components';

import type { DimensionMark, TimelineCommand, TimelineFeature } from '../../../shared/contract';
import { selectedStatus, useAssistant } from '../assistant/store';
import { platform } from '../platform';
import { useStudio } from '../state/store';
import { CadIcon, type CadIconName } from '../ui/CadIcon';
import { Button, buttonClass, pressable } from '../ui/Button';
import { TextTip, tooltipClass } from '../ui/Tooltip';
import { POPOVER_OFFSET, popoverClass } from '../ui/Overlay';
import { Menu, MenuItem, MenuPopover, MenuSection, menuHeadingClass } from '../ui/Menu';
import { MarkList } from '../viewer/Dimensions';
import { failureNotice, rawMessage } from '../ui/failure';
import { DialogClose } from '../ui/Dialog';
import { EmptyState, ErrorState, Skeleton } from '../ui/Feedback';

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

function iconOf(feature: TimelineFeature): ReactNode {
  if (feature.error) return <IconAlertCircle className="size-icon-sm text-danger" aria-hidden />;
  if (feature.warning) return <IconAlertTriangle className="size-icon-sm text-warning" aria-hidden />;
  const kind = featureKind(feature.type);
  if (kind === 'Box') return <IconBox className="size-icon-sm" aria-hidden />;
  if (kind === 'Cylinder') return <IconCylinder className="size-icon-sm" aria-hidden />;
  if (kind.includes('Pattern')) {
    return <CadIcon name={kind.includes('Circular') ? 'patternCircular' : 'patternLinear'} className="size-icon-sm" />;
  }
  const name = CAD_ICONS[kind];
  return name ? <CadIcon name={name} className="size-icon-sm" /> : <IconPoint className="size-icon-sm" aria-hidden />;
}

/** Room between two steps, where the rollback bar sits (CSS px; matches `gap-2`); steps are `control-sm` high. */
const SLOT_GAP = 8;
// The gap at the rollback bar is widened to the bar's 24 px target (WCAG 2.5.8, audit AX-02).
const HANDLE_EXTRA = 16;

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
    <TextTip label={t('timeline.handleHint')} reason={busy ? t('reasons.assistantWorking') : undefined}>
      <span
        // In the middle of the widened gap after the last active step. Every step is a button of the
        // same width, so the place follows from the count alone: nothing to measure, right from the
        // first frame. The list's own padding (`py-1`) is half a gap, which takes the half gap off again.
        style={{ top: `calc(${String(shown)} * (var(--cs-control-sm) + ${String(SLOT_GAP)}px) + ${String(HANDLE_EXTRA / 2)}px)` }}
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
        className={`group absolute inset-x-2 flex h-control-sm -translate-y-1/2 cursor-row-resize touch-none items-center justify-center rounded-sm outline-none focus-visible:focus-ring ${busy ? 'opacity-disabled' : ''}`}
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
  // A failed read is no "no values" (audit SH-518): it says so and reads again on request.
  const [failed, setFailed] = useState<string | null>(null);
  const [reads, setReads] = useState(0);
  useEffect(() => {
    let live = true;
    platform()
      .design.dimensions([feature.id])
      .then((found) => {
        if (!live) return;
        setMarks(found);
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
      placement="top start"
      offset={POPOVER_OFFSET}
      className={`${popoverClass} w-menu p-2`}
    >
      <Dialog aria-label={t('timeline.valuesOf', { name: feature.name })} className="flex flex-col gap-1 outline-none" data-testid="step-values">
        <div className="flex items-center gap-1 pl-2">
          <p className="flex-1 text-xs font-medium text-text-subtle">{t('timeline.valuesOf', { name: feature.name })}</p>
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
          <MarkList marks={marks} onGhost={setGhost} bare />
        )}
      </Dialog>
    </Popover>
  );
}

/**
 * The timeline under the view (M1c, compact in UI upgrade step 14): every step of the design in
 * order as an icon with its name in a tooltip, errors and warnings marked, suppressed and
 * rolled-back steps faded, and the rollback bar after the last active step. A step's menu rolls
 * the design back to it or suppresses it; "To the end" brings back every step.
 */
export function Timeline() {
  const { t } = useTranslation();
  const model = useStudio((s) => s.model);
  const setNotice = useStudio((s) => s.setNotice);
  const busy = selectedStatus(useAssistant((s) => s.state)).state === 'busy';
  const list = useRef<HTMLOListElement>(null);
  // Where the rollback bar is while the user moves it; null when it rests at the design's place.
  const [moving, setMoving] = useState<number | null>(null);
  // The step whose values are open, and the step buttons the card is placed at.
  const [values, setValues] = useState<{ id: number; name: string; anchor: HTMLElement } | null>(null);
  const anchors = useRef(new Map<number, HTMLElement>());
  const requestAssistant = useStudio((s) => s.requestAssistant);
  // The tab stays and says what comes here (UI 2027 concept, section 3).
  if (model.status !== 'ready') return <EmptyState title={t('layout.empty.noPart')} body={t('layout.empty.timeline')} />;
  if (model.structure.features.length === 0) {
    return (
      <EmptyState
        title={t('layout.empty.noSteps')}
        body={t('layout.empty.timeline')}
        action={
          <Button size="sm" onPress={() => requestAssistant('describe')} data-testid="timeline-empty-describe">
            <IconSparkles className="size-icon-sm" aria-hidden />
            {t('layout.empty.describe')}
          </Button>
        }
      />
    );
  }
  const { features, marker } = model.structure;
  const position = marker ?? features.length;
  const shown = moving ?? position;

  const run = (command: TimelineCommand) => {
    void platform()
      .design.timeline(command)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };

  return (
    <section aria-label={t('timeline.title')} className="flex min-h-0 flex-1 flex-col" data-testid="timeline" data-marker={marker ?? 'end'}>
      <ol ref={list} className="relative flex min-h-0 flex-1 scroll-py-2 flex-col gap-2 overflow-y-auto px-2 py-1" style={{ scrollbarWidth: 'thin' }}>
        {features.map((feature, index) => {
          // While the bar moves, the steps it would roll back fade already.
          const faded = feature.suppressed || (moving === null ? feature.rolledBack : index + 1 > moving);
          const kind = featureKind(feature.type);
          return (
            <li key={feature.id} className="flex shrink-0 items-center gap-1" style={index === shown && index > 0 ? { marginTop: HANDLE_EXTRA } : undefined}>
              <MenuTrigger>
                <TooltipTrigger delay={500} closeDelay={0}>
                <AriaButton
                  ref={(element) => {
                    if (element) anchors.current.set(feature.id, element);
                    else anchors.current.delete(feature.id);
                  }}
                  className={`flex h-control-sm min-w-0 flex-1 cursor-default items-center gap-2 rounded-md border px-1 text-left text-sm hover:bg-surface-hover pressed:bg-surface-pressed ${pressable} ${
                    feature.error ? 'border-danger text-danger' : feature.warning ? 'border-warning text-text' : 'border-transparent text-text'
                  } ${faded ? 'opacity-40' : ''}`}
                  aria-label={t('timeline.step', { name: feature.name, kind: t(`timeline.kind.${kind}`, { defaultValue: kind }) })}
                  data-testid="timeline-feature"
                  data-state={feature.error ? 'error' : feature.warning ? 'warning' : feature.suppressed ? 'suppressed' : feature.rolledBack ? 'rolledBack' : 'ok'}
                >
                  <span className="relative inline-flex shrink-0 items-center justify-center">
                    {iconOf(feature)}
                    {feature.suppressed ? <span aria-hidden className="pointer-events-none absolute h-hairline w-4 rotate-45 bg-text-subtle" /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{feature.name}</span>
                </AriaButton>
                <Tooltip placement="right" offset={6} className={tooltipClass}>
                  {feature.name}
                  <span className="text-text-subtle"> · {t(`timeline.kind.${kind}`, { defaultValue: kind })}</span>
                </Tooltip>
                </TooltipTrigger>
                <MenuPopover placement="bottom start">
                  <Menu aria-label={feature.name}>
                    <AriaMenuSection>
                      <Header className={`${menuHeadingClass} truncate`} title={t('timeline.rebuild', { ms: Math.round(feature.ms) })}>
                        {feature.name} · {t(`timeline.kind.${kind}`, { defaultValue: kind })}
                      </Header>
                      {feature.error || feature.warning ? (
                        <Header className={`px-2 pb-1 text-xs ${feature.error ? 'text-danger' : 'text-warning'}`} data-testid="timeline-problem">
                          {feature.error ?? feature.warning}
                        </Header>
                      ) : null}
                    </AriaMenuSection>
                    <MenuSection>
                      <MenuItem
                        id="values"
                        icon={<IconVariable className="size-icon-sm" aria-hidden />}
                        label={t('timeline.values')}
                        reason={busy ? t('reasons.waitForAction') : undefined}
                        onAction={() => {
                          const anchor = anchors.current.get(feature.id);
                          if (anchor) setValues({ id: feature.id, name: feature.name, anchor });
                        }}
                      />
                      <MenuItem
                        id="suppress"
                        icon={feature.suppressed ? <IconRestore className="size-icon-sm" aria-hidden /> : <IconBan className="size-icon-sm" aria-hidden />}
                        label={feature.suppressed ? t('timeline.unsuppress') : t('timeline.suppress')}
                        reason={busy ? t('reasons.waitForAction') : undefined}
                        onAction={() => run({ action: 'suppress', feature: feature.id, suppressed: !feature.suppressed })}
                      />
                    </MenuSection>
                    <MenuSection>
                      <MenuItem
                        id="roll"
                        icon={<IconPlayerTrackPrev className="size-icon-sm" aria-hidden />}
                        label={t('timeline.rollTo')}
                        reason={busy ? t('reasons.waitForAction') : undefined}
                        onAction={() => run({ action: 'rollTo', position: index + 1 })}
                      />
                      <MenuItem
                        id="end"
                        icon={<IconPlayerTrackNext className="size-icon-sm" aria-hidden />}
                        label={t('timeline.toEnd')}
                        reason={busy ? t('reasons.waitForAction') : marker === null ? t('timeline.atEnd') : undefined}
                        onAction={() => run({ action: 'rollTo', position: 'end' })}
                      />
                    </MenuSection>
                  </Menu>
                </MenuPopover>
              </MenuTrigger>
            </li>
          );
        })}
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
      {marker !== null ? (
        <AriaButton
          isDisabled={busy}
          onPress={() => {
            run({ action: 'rollTo', position: 'end' });
          }}
          className={`${buttonClass('quiet', 'sm')} m-2 shrink-0 self-start border border-accent`}
          data-testid="timeline-end"
        >
          <IconPlayerTrackNext className="size-icon-sm" aria-hidden />
          {t('timeline.toEnd')}
        </AriaButton>
      ) : null}
    </section>
  );
}
