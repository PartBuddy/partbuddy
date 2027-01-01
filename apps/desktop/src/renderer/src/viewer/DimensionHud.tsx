import { parseTagged3mf } from '@partbuddy/geometry';
import { IconBolt, IconChevronDown, IconChevronUp, IconNote, IconSparkles, IconX } from '@tabler/icons-react';
import { BlockPanel, blockFace, flatFace } from './BlockPanel';
import { LogoPanel, logoTitleOf, useLogoSpot } from './LogoPanel';
import { actionsFor } from './actionKinds';
import { PartPanel } from './PartPanel';
import { FaceTools, useToolPlace } from './FaceTools';
import { PrintFaceButton } from './PrintFaceButton';
import { ActionPanel, MeasureLine, OPEN_ACTION_EVENT } from './SelectionActions';
import { MAX_NOTE_TEXT, useNoteCommand } from '../notes/NoteParts';
import { sendToAssistant } from '../assistant/send';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { create } from 'zustand';
import { BufferAttribute, BufferGeometry, type Color } from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { DimensionProbeResult } from '../../../shared/contract';
import { selectedStatus, useAssistant } from '../assistant/store';
import { commandKeysText, fieldKeysText } from '../commands/registry';
import { onMac, platform } from '../platform';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { parseLength, stepLength } from './lengthInput';
import { blendWeights, GHOST_OPACITY, PREVIEW_BLEND } from './blend';
import { SelectionInfo } from './SelectionInfo';
import { selectionName, selectionOf, selectionsOf } from './viewState';
import { dimensionFor, handleOf } from './dimensionOf';
import { Button, IconButton, iconButtonClass } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { passKey, TextArea, TextField } from '../ui/Field';
import { badgeClass } from '../ui/Feedback';
import { Radio, RadioGroup } from '../ui/Choice';
import { failureNotice } from '../ui/failure';

/** Quiet time after typing before PartBuddy tries the value in SolidCraft. */
const PROBE_DELAY_MS = 250;

export function Ghost({ preview, color }: { preview: Uint8Array; color: Color }) {
  const opacity = blendWeights(PREVIEW_BLEND).after * GHOST_OPACITY;
  const geometry = useMemo(() => {
    try {
      const mesh = parseTagged3mf(preview);
      const built = new BufferGeometry();
      built.setAttribute('position', new BufferAttribute(Float32Array.from(mesh.positions), 3));
      built.setIndex(new BufferAttribute(mesh.indices, 1));
      // The preview's mesh shares corners across edges; plain vertex normals would smear every sharp
      // edge (raised text looked melted). Creased normals keep edges sharp and curves smooth.
      const creased = toCreasedNormals(built, Math.PI / 6);
      built.dispose();
      return creased;
    } catch {
      return null;
    }
  }, [preview]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} raycast={() => null} renderOrder={3} name="dimension preview">
      {/* Pulled toward the camera: faces it shares with the part would flicker in stripes against them. */}
      <meshStandardMaterial color={color} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-4} />
    </mesh>
  );
}

const round = (value: number) => Math.round(value * 1000) / 1000;


/** The ghost of what the selection dock tries, drawn in the 3D view (UI upgrade step 11). */
export function SelectionGhost({ color }: { color: Color }) {
  const ghost = useStudio((s) => s.selectionGhost);
  return ghost ? <Ghost preview={ghost} color={color} /> : null;
}

/**
 * The selection dock (M1b, docked in UI upgrade step 11): at the bottom of the view instead of on
 * the part, what is selected with its measures, the dimension field (one edge or cylinder),
 * actions with a preview (fillet, chamfer, extrude, hole, shell), a note, the distance and angle
 * between two selections, and a text field that sends any wish about the selection to the
 * assistant. The part stays visible; the ghost of a tried value shows on it.
 */
/** The dock's frame, also the move fields' (MoveHandle). */
export const dockClass =
  'pointer-events-auto absolute right-3 bottom-3 z-40 flex max-h-[calc(100%_-_10rem)] w-dialog-sm max-w-[calc(100%_-_1.5rem)] animate-panel-in flex-col gap-2 overflow-y-auto rounded-lg border border-border bg-surface-raised p-3 shadow-2 @max-[40rem]:left-3 @max-[40rem]:max-h-[45%] @max-[40rem]:w-auto';

/** Kept outside the docks: one that appears with a pick added by Ctrl must let the next click through too. */
const useThrough = create(() => ({ through: false }));
if (typeof window !== 'undefined') {
  const typing = () => document.activeElement instanceof HTMLElement && document.activeElement.matches('input, textarea, [contenteditable="true"]');
  const on = (event: KeyboardEvent) => {
    // Off a Mac the Windows key adds nothing to a selection: Win+Shift+S takes a picture of the dock as it is.
    const adding = onMac ? event.ctrlKey || event.shiftKey || event.metaKey : (event.ctrlKey || event.shiftKey) && !event.metaKey;
    // Letting a key go never fades it: Shift is often the last one of Win+Shift+S.
    useThrough.setState(({ through }) => ({ through: (event.type === 'keydown' || through) && adding && !typing() }));
  };
  window.addEventListener('keydown', on);
  window.addEventListener('keyup', on);
  window.addEventListener('blur', () => {
    useThrough.setState({ through: false });
  });
}

/**
 * While Ctrl, Shift or Cmd is held (a pick added to the selection) and no field is being typed in, the dock fades and lets
 * clicks through to the view: it sits over the part's bottom right, where a second face otherwise could not be added.
 */
export function useDockPassThrough(): CSSProperties | undefined {
  return useThrough((s) => s.through) ? { pointerEvents: 'none', opacity: 0.35 } : undefined;
}

/** What is picked: one face has its tools in the project panel (`column`), everything else the dock in the view. */
export function SelectionDock({ bodies, column = false }: { bodies: BodyModel[]; column?: boolean }) {
  const selection = useStudio((s) => s.selection);
  const selections = useStudio((s) => s.selections);
  const place = useToolPlace();
  if (!selection || place !== (column ? 'column' : 'dock')) return null;
  // A new selection gets a fresh dock that starts from its current size.
  const key = selections.map((pick) => `${pick.kind}:${pick.body}:${pick.kind === 'face' ? pick.face : pick.kind === 'edge' ? pick.edge : pick.vertex}`).join(',');
  return <HudCard key={key} bodies={bodies} selection={selection} picks={selections} column={column} />;
}

/** One group of the dock's actions under a small heading. */
/** Kept in the renderer's localStorage: the dock folded to its head, so it covers less of the part. */
const DOCK_FOLDED_KEY = 'partbuddy.dockFolded';
function readFolded(): boolean {
  try {
    return window.localStorage.getItem(DOCK_FOLDED_KEY) === '1';
  } catch {
    return false;
  }
}

/** Kept in the renderer's localStorage: the dock's first-pick hint was read. */
const DOCK_HINT_KEY = 'partbuddy.dockHintSeen';

/** Once, on the first pick: what the dock offers and where the explanations are. */
function DockHint() {
  const { t } = useTranslation();
  const [seen, setSeen] = useState(() => window.localStorage.getItem(DOCK_HINT_KEY) === '1');
  if (seen) return null;
  return (
    // One short closable line, so the actions stay in view (audit N-12).
    <div className="flex items-center gap-1 rounded-md bg-accent-subtle py-px pr-px pl-2 text-xs text-text" role="note" data-testid="dock-hint">
      <span className="flex-1">{t('hud.firstHint')}</span>
      <IconButton
        label={t('hud.firstHintOk')}
        onPress={() => {
          window.localStorage.setItem(DOCK_HINT_KEY, '1');
          setSeen(true);
        }}
        data-testid="dock-hint-ok"
      >
        <IconX className="size-icon-sm" aria-hidden />
      </IconButton>
    </div>
  );
}

function DockGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-1" data-testid="dock-group">
      <h4 className="text-xs font-medium text-text-subtle">{title}</h4>
      {children}
    </section>
  );
}

function HudCard({ bodies, selection, picks, column }: { bodies: BodyModel[]; selection: Pick; picks: Pick[]; column: boolean }) {
  const { t, i18n } = useTranslation();
  const model = useStudio((s) => s.model);
  const setNotice = useStudio((s) => s.setNotice);
  const assistant = selectedStatus(useAssistant((s) => s.state));
  const busy = assistant.state === 'busy';
  const assistantReady = assistant.state === 'ready';
  // A plain click on a placed logo picks the whole logo: its controls instead of the face's or edge's.
  const logo = useLogoSpot(picks);
  const dimension = useMemo(() => dimensionFor(bodies, picks), [bodies, picks]);
  const decimal = (1.5).toLocaleString(i18n.language).charAt(1);
  const show = useCallback((number: number) => String(round(number)).replace('.', decimal), [decimal]);
  // The field's text; every keystroke tries the new value, not only leaving the field.
  const [text, setText] = useState(() => (dimension ? show(dimension.value) : ''));
  const value = parseLength(text);
  // The newest probe answer and the value it was for; an answer for another value is outdated.
  const [probe, setProbe] = useState<{ value: number; result: DimensionProbeResult } | null>(null);
  // The ghost of an open action, which takes the place of the dimension preview.
  const [actionGhost, setActionGhost] = useState<Uint8Array | null>(null);
  const [dimensioned, setDimensioned] = useState(true);
  const [wish, setWish] = useState('');
  const [folded, setFolded] = useState(readFolded);
  // A change asked for from the bar at the selection or the menu opens in the dock: folded, it unfolds for it.
  useEffect(() => {
    const unfold = () => {
      setFolded(false);
    };
    window.addEventListener(OPEN_ACTION_EVENT, unfold);
    return () => {
      window.removeEventListener(OPEN_ACTION_EVENT, unfold);
    };
  }, []);
  const passThrough = useDockPassThrough();
  // The same words kept as a note on the one picked spot, for later or for the assistant to read.
  const runNote = useNoteCommand();
  const latest = useRef(0);
  const field = useRef<HTMLInputElement>(null);
  // The value the drag arrow was let go at, before SolidCraft had tried it.
  const letGo = useRef<number | null>(null);
  const applyDirect = useCallback(
    (driver: { parameter: string; factor: 1 | 2; label: string }, shown: number) => {
      if (!dimension) return;
      void platform()
        .design.applyDimension({ parameter: driver.parameter, value: shown * dimension.scale, factor: driver.factor, label: driver.label })
        .catch((error: unknown) => {
          setNotice(failureNotice(error, t));
        });
    },
    [dimension, setNotice, t],
  );

  // Against the value as the field shows it: an arc of 7.8539… mm reads 7.854 and is unchanged.
  const changed = dimension !== null && Number.isFinite(value) && value > 0 && Math.abs(value - round(dimension.value)) > 1e-6;

  useEffect(() => {
    if (!dimension || !changed || busy) return;
    const id = ++latest.current;
    const timer = setTimeout(() => {
      platform()
        .design.probeDimension({ target: dimension.target, current: dimension.value * dimension.scale, value: value * dimension.scale })
        .then((result) => {
          if (latest.current !== id) return;
          setProbe({ value, result });
          // A change only the assistant can make waits for Enter, like a typed one.
          if (letGo.current === value && result.mode === 'direct') applyDirect(result, value);
          if (letGo.current === value) letGo.current = null;
        })
        .catch(() => {
          if (latest.current === id) setProbe({ value, result: { mode: 'assistant', reason: 'noDriver' } });
        });
    }, PROBE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [dimension, value, changed, busy, applyDirect]);

  const result = probe !== null && probe.value === value ? probe.result : null;
  // Several parameters drive it: the one the user picked, for this value only.
  const [chosen, setChosen] = useState<{ value: number; parameter: string } | null>(null);
  const option = result?.mode === 'choice' && chosen?.value === value ? (result.options.find((entry) => entry.parameter === chosen.parameter) ?? null) : null;
  const [choiceGhost, setChoiceGhost] = useState<{ value: number; parameter: string; preview: Uint8Array | null } | null>(null);
  useEffect(() => {
    if (!dimension || !option || busy) return;
    let live = true;
    platform()
      .design.probeParameter(option.parameter, value * dimension.scale * option.factor, dimension.target.body)
      .then((answer) => {
        if (live) setChoiceGhost({ value, parameter: option.parameter, preview: answer.ok ? answer.preview : null });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [dimension, option, value, busy]);
  const optionGhost = option && choiceGhost?.value === value && choiceGhost.parameter === option.parameter ? choiceGhost.preview : null;
  const ghost = actionGhost ?? (!dimensioned ? null : result?.mode === 'direct' ? result.preview : optionGhost);
  const setSelectionGhost = useStudio((s) => s.setSelectionGhost);
  useEffect(() => {
    setSelectionGhost(ghost);
  }, [ghost, setSelectionGhost]);
  useEffect(
    () => () => {
      setSelectionGhost(null);
    },
    [setSelectionGhost],
  );

  // The drag arrow on the part (step 4): placed while the field can change something, its value fills the field.
  const setDimensionHandle = useStudio((s) => s.setDimensionHandle);
  const handle = useMemo(() => (dimension ? handleOf(bodies, picks, dimension) : null), [bodies, picks, dimension]);
  useEffect(() => {
    if (!handle || !dimension || busy) {
      setDimensionHandle(null);
      return;
    }
    setDimensionHandle({
      ...handle,
      value: dimension.value,
      onDrag: (dragged, done) => {
        setText(show(dragged));
        // Let go: apply at once when SolidCraft has tried this value already, else when its answer comes.
        const tried = probe?.value === dragged ? probe.result : null;
        letGo.current = null;
        if (!done) return;
        if (tried?.mode === 'direct') applyDirect(tried, dragged);
        else if (!tried) letGo.current = dragged;
      },
    });
    return () => {
      setDimensionHandle(null);
    };
  }, [handle, dimension, busy, probe, setDimensionHandle, show, applyDirect]);

  const current = selectionOf(model, selection);
  const all = selectionsOf(model, picks);
  if (!current) return null;
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 });

  const apply = () => {
    if (!dimension || !changed || busy) return;
    const driver = result?.mode === 'direct' ? result : option;
    if (driver) {
      applyDirect(driver, value);
      return;
    }
    if (result?.mode === 'assistant' && assistantReady) {
      const request = t('hud.assistantRequest', {
        what: t(`hud.${dimension.shown}`),
        name: all.map(selectionName).join(' – '),
        from: number.format(round(dimension.value)),
        to: number.format(value),
      });
      void platform().agent.send(request, all);
    }
  };

  const ask = (words = wish) => {
    const message = words.trim();
    if (!message || !assistantReady) return;
    setWish('');
    void sendToAssistant(message, all);
  };
  const keep = async (words = wish): Promise<boolean> => {
    const text = words.trim();
    if (!text || picks.length !== 1) return false;
    const kept = await runNote(() => platform().notes.add(current, text));
    if (kept) setWish('');
    return kept;
  };

  // Enter and Esc as the register names them, platform and language alike (A19b).
  const keys = fieldKeysText((key, options) => t(key, options));
  let status: string | null = null;
  if (changed) {
    if (!result) status = t('hud.probing');
    else if (result.mode === 'direct') status = t('hud.direct', { label: result.label, ...keys });
    else if (result.mode === 'choice') status = option ? t('hud.direct', { label: option.label, ...keys }) : t('hud.choose', keys);
    else status = assistantReady ? t(`hud.assistant.${result.reason}`, keys) : t('hud.noAssistant');
  }
  const dimensionField = dimension && !logo ? (
          <TextField
            label={t(`hud.field.${dimension.shown}`)}
            value={text}
            onChange={setText}
            inputMode="decimal"
            isDisabled={busy}
            disabledReason={t('reasons.assistantWorking')}
            unit={t('units.mmShort')}
            size="sm"
            inputRef={field}
            aria-keyshortcuts="ArrowUp ArrowDown"
            className="w-field-dock"
            testId="dimension-field"
            onKeyDown={(event) => {
                const stepped = stepLength(text, event.key, event, decimal);
                if (stepped !== null) {
                  event.preventDefault();
                  setText(stepped);
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                  apply();
                } else if (event.key === 'Escape' && changed) {
                  event.preventDefault();
                  event.stopPropagation();
                  setText(show(dimension.value));
                } else passKey(event);
              }}
          />
        ) : null;
  const dimensionStatus = (
    <>
      {status && !logo ? (
        <p className="flex items-center gap-1 text-xs text-text-muted" role="status" data-testid="dimension-status" data-mode={result?.mode ?? 'probing'}>
          {result?.mode === 'direct' ? <IconBolt className="size-icon-sm text-accent" aria-hidden /> : null}
          {result?.mode === 'assistant' ? <IconSparkles className="size-icon-sm text-accent" aria-hidden /> : null}
          {status}
        </p>
      ) : null}
      {result?.mode === 'choice' && !logo ? (
        <RadioGroup
          aria-label={t('hud.choose', keys)}
          value={option?.parameter ?? null}
          onChange={(parameter) => {
            setChosen({ value, parameter });
            // Back to the field, where Enter applies the pick.
            field.current?.focus();
          }}
          isDisabled={busy}
          testId="dimension-choice"
        >
          {result.options.map((entry) => (
            <Radio key={entry.parameter} value={entry.parameter}>
              {entry.label}
            </Radio>
          ))}
        </RadioGroup>
      ) : null}
    </>
  );
  if (column) {
    return (
      <FaceTools
        bodies={bodies}
        picks={picks}
        busy={busy}
        assistantReady={assistantReady}
        onGhost={setActionGhost}
        onAsk={ask}
        onKeep={keep}
        onDimension={setDimensioned}
        dimension={dimensionField ? <div className="flex flex-col gap-1">{dimensionField}{dimensionStatus}</div> : null}
      />
    );
  }
  return (
    <div
      role="region"
      aria-label={t('hud.dock')}
      // Bottom right, clear of the axis triad (bottom left); it stops 10rem under the top so the view
      // tools and the view cube stay free (audit N-06). In a narrow view it is a sheet along the bottom
      // that leaves the upper half to the part (B-05). Scrolls inside.
      // z-40: above the labels, pins and drag arrows drawn into the view (drei Html, z 11–32), which would cover its fields.
      className={dockClass}
      style={passThrough}
      data-pass-through={passThrough ? 'true' : undefined}
      data-testid="selection-hud"
      data-view-overlay
    >
      <div className="flex items-start justify-between gap-3">
        {logo ? (
          <div className="flex min-w-0 flex-col" data-testid="logo-picked">
            <span className="truncate text-sm font-medium text-text">{t(logo.text ? 'logoMove.titleText' : 'logoMove.title', { name: logoTitleOf(logo) })}</span>
            <span className="text-xs text-text-subtle">{t('logoMove.exactHint', { keys: commandKeysText('selection.exact', (key, options) => t(key, options)) })}</span>
          </div>
        ) : (
          <SelectionInfo bodies={bodies} selection={selection} />
        )}
        <div className="flex shrink-0 items-center gap-1">
          {picks.length > 1 ? (
            <span className={badgeClass('accent')} data-testid="hud-count">
              {t('hud.selected', { count: picks.length })}
            </span>
          ) : null}
          {/* Folded to its head the dock leaves the part free; it stays so until unfolded. */}
          <Tip label={t(folded ? 'hud.unfold' : 'hud.fold')}>
            <AriaButton
              aria-label={t(folded ? 'hud.unfold' : 'hud.fold')}
              aria-expanded={!folded}
              onPress={() => {
                const next = !folded;
                setFolded(next);
                try {
                  window.localStorage.setItem(DOCK_FOLDED_KEY, next ? '1' : '0');
                } catch {
                  // Not kept: the dock still folds for now.
                }
              }}
              className={iconButtonClass('sm')}
              data-testid="hud-fold"
            >
              {folded ? <IconChevronUp className="size-icon-sm" aria-hidden /> : <IconChevronDown className="size-icon-sm" aria-hidden />}
            </AriaButton>
          </Tip>
        </div>
      </div>
      {folded ? null : (
      <>
      <DockHint />
      {picks.length === 2 ? <MeasureLine bodies={bodies} picks={picks} /> : null}
      <div className="flex flex-wrap items-start gap-3">
        {dimensionField}
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {/* What the pick allows, in three groups (decided 2026-11-09): change it, add to it, print on it. */}
          {logo === null && actionsFor(bodies, picks).length > 0 ? (
            <DockGroup title={t('hud.group.change')}>
              <ActionPanel bodies={bodies} picks={picks} busy={busy} onGhost={setActionGhost} />
            </DockGroup>
          ) : null}
          {logo === null && blockFace(bodies, picks) ? (
            <>
              <DockGroup title={t('hud.group.add')}>
                {/* A standard part goes into a picked hole wall, the offer that fits it best, so it leads; PartPanel shows only there (it was behind the flat-face test, UI 2027 A0c). */}
                <PartPanel bodies={bodies} picks={picks} busy={busy} />
                <BlockPanel bodies={bodies} picks={picks} busy={busy} onGhost={setActionGhost} />
              </DockGroup>
              {flatFace(bodies, picks) ? (
                <DockGroup title={t('hud.group.print')}>
                  <PrintFaceButton bodies={bodies} picks={picks} busy={busy} />
                </DockGroup>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
      {logo ? <LogoPanel key={`${logo.logo}|${logo.origin.join()}|${String(logo.angle)}|${logo.box.join()}|${String(logo.depth?.value)}`} spot={logo} busy={busy} onGhost={setActionGhost} /> : null}
      {dimensionStatus}
      {/* One field for what should happen here: done now by the assistant, or kept as a note on the spot. */}
      <div className="flex flex-col gap-1" data-testid="hud-wish">
        <TextArea
          label={t('hud.wish')}
          value={wish}
          onChange={setWish}
          maxLength={MAX_NOTE_TEXT}
          isDisabled={busy}
          disabledReason={t('reasons.assistantWorking')}
          rows={1}
          autoGrow
          placeholder={t('hud.wishExample')}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
              event.preventDefault();
              if (picks.length === 1) void keep();
            } else if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              ask();
            } else passKey(event);
          }}
          inputTestId="hud-ask"
        />
        <div className="flex flex-wrap gap-1">
          <Button
            variant="primary"
            size="sm"
            isDisabled={busy || !assistantReady || wish.trim() === ''}
            disabledReason={busy ? t('reasons.assistantWorking') : !assistantReady ? t('reasons.assistantNotReady') : t('reasons.writeFirst')}
            onPress={() => ask()}
            data-testid="hud-do"
          >
            <IconSparkles className="size-icon-sm" aria-hidden />
            {t('hud.doNow')}
          </Button>
          {picks.length === 1 ? (
            <Button size="sm" isDisabled={busy || wish.trim() === ''} disabledReason={busy ? t('reasons.assistantWorking') : t('reasons.writeFirst')} onPress={() => void keep()} data-testid="hud-note">
              <IconNote className="size-icon-sm" aria-hidden />
              {t('hud.keepNote')}
            </Button>
          ) : null}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
