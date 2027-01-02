import { Html } from '@react-three/drei';
import { IconBolt, IconSparkles, IconVariable } from '@tabler/icons-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { Raycaster, Vector2, Vector3, type Color, type Group, type Mesh, type Plane } from 'three';
import { useFrame, useThree } from '@react-three/fiber';

import type { DimensionMark } from '../../../shared/contract';
import { selectedStatus, useAssistant } from '../assistant/store';
import { commandKeys, fieldKeysText, keyLabel, type CommandId } from '../commands/registry';
import { sendToAssistant } from '../assistant/send';
import { platform } from '../platform';
import { useStudio, type ModelState, type Pick } from '../state/store';
import { DimensionLines } from './DimensionLines';
import { layoutLabels, type LabelBox } from './labelLayout';
import { parseLength, stepLength } from './lengthInput';
import { keeps } from './section';
import { refusalText } from './refusal';
import { edgeLabel } from './viewState';
import { TreeExtra } from '../shell/Tree';
import { useShownName } from '../shell/shownName';
import { passKey, TextField } from '../ui/Field';
import { failureNotice } from '../ui/failure';

type MeshList = RefObject<(Mesh | null)[]>;
const PROBE_DELAY_MS = 250;
const PLAIN_NUMBER = /^\s*-?\d+(\.\d+)?\s*(mm|deg)?\s*$/;


/** The feature a picked face or edge belongs to: the number in SolidCraft's face name (`F5:…`). */
function featureOfPick(model: ModelState, pick: Pick | null): number | null {
  if (!pick || model.status !== 'ready') return null;
  const viewer = model.bodies[pick.body]?.model;
  if (!viewer) return null;
  const name = pick.kind === 'face' ? viewer.table.faces[pick.face]?.name : pick.kind === 'edge' ? edgeLabel(viewer, pick.edge).name : undefined;
  const found = name ? /F(\d+)/.exec(name) : null;
  return found ? Number(found[1]) : null;
}

/**
 * Keeps the store's dimensions in step (M2b-3): those of the feature the user picked a face or
 * edge of (kept while nothing is selected), else of the newest active feature, or all.
 */
export function useDimensionMarks(): void {
  const mode = useStudio((s) => s.dimensions);
  const model = useStudio((s) => s.model);
  const selection = useStudio((s) => s.selection);
  const setMarks = useStudio((s) => s.setMarks);
  // The last picked feature stays the target while nothing is selected (a change clears the selection).
  const [remembered, setRemembered] = useState<number | null>(null);
  const picked = featureOfPick(model, selection);
  if (picked !== null && picked !== remembered) setRemembered(picked);
  const features = model.status === 'ready' ? model.structure.features.filter((feature) => !feature.suppressed && !feature.rolledBack) : [];
  const target = remembered !== null && features.some((feature) => feature.id === remembered) ? remembered : (features.at(-1)?.id ?? null);
  const revision = model.status === 'ready' ? `${model.documentId}:${String(model.revision)}` : null;

  useEffect(() => {
    if (mode === 'off' || revision === null || (mode === 'feature' && target === null)) {
      setMarks([]);
      return;
    }
    let live = true;
    platform()
      .design.dimensions(mode === 'all' ? 'all' : [target ?? 0])
      .then((marks) => {
        if (live) setMarks(marks);
      })
      .catch(() => {
        if (live) setMarks([]);
      });
    return () => {
      live = false;
    };
  }, [mode, target, revision, setMarks]);
}

/** The label of a dimension: `40`, `Ø10`, `R2`, `30°`, and the formula when one drives it. */
export function useMarkText(): (mark: DimensionMark) => { value: string; formula: string | null; name: string; label: string } {
  const { t, i18n } = useTranslation();
  const shown = useShownName();
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  return (mark) => {
    const amount = mark.value;
    const prefix = mark.kind === 'diameter' ? 'Ø' : mark.kind === 'radius' ? 'R' : '';
    const value = `${prefix}${number.format(amount)}${mark.unit === 'deg' ? '°' : ''}`;
    // SolidCraft names its inputs in fixed English ("Wall thickness"); unknown ones stay as SolidCraft wrote them (A19b).
    // A second side's input is numbered ("Distance 2"): the word translated, the number kept.
    const [, word = mark.label, side] = /^(.*?)(?:\s+(\d+))?$/.exec(mark.label.trim()) ?? [];
    const key = `dimensions.label.${word.toLowerCase().replace(/\s+/g, '_')}`;
    const label = i18n.exists(key) ? `${t(key)}${side ? ` ${side}` : ''}` : mark.label;
    return { value, formula: PLAIN_NUMBER.test(mark.expression) ? null : mark.expression, name: `${shown(mark.feature.name)} · ${label}`, label };
  };
}

/**
 * The field of one dimension: typing tries the value in SolidCraft (ghost preview), Enter changes
 * it. A plain number is changed directly; a dimension that follows one user parameter changes
 * that parameter; a formula is never overwritten and goes to the assistant (ADR 0017).
 */
export function MarkField({ mark, onGhost, onClose, bare = false }: { mark: DimensionMark; onGhost: (ghost: Uint8Array | null) => void; onClose: () => void; bare?: boolean }) {
  const { t, i18n } = useTranslation();
  const text = useMarkText()(mark);
  const setNotice = useStudio((s) => s.setNotice);
  const assistant = selectedStatus(useAssistant((s) => s.state));
  const busy = assistant.state === 'busy';
  const decimal = (1.5).toLocaleString(i18n.language).charAt(1);
  const [draft, setDraft] = useState(() => String(Math.round(mark.value * 1000) / 1000).replace('.', decimal));
  const [probe, setProbe] = useState<{ value: number; ok: boolean; error?: string; problems?: string[] } | null>(null);
  const latest = useRef(0);
  const value = parseLength(draft);
  const changed = Number.isFinite(value) && value > 0 && Math.abs(value - mark.value) > 1e-6;
  const direct = mark.unit === 'mm' && mark.edit.mode !== 'assistant';
  const parameter = mark.edit.mode === 'parameter' ? mark.edit.name : mark.parameter;

  useEffect(() => {
    if (!changed || !direct || busy) {
      onGhost(null);
      return;
    }
    const id = ++latest.current;
    const timer = setTimeout(() => {
      platform()
        .design.probeParameter(parameter, value, mark.body)
        .then((result) => {
          if (latest.current !== id) return;
          setProbe(result.ok ? { value, ok: true, ...(result.problems ? { problems: result.problems } : {}) } : { value, ok: false, error: result.error });
          onGhost(result.ok ? result.preview : null);
        })
        .catch(() => {
          if (latest.current === id) onGhost(null);
        });
    }, PROBE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      // An answer still on its way would put a preview in the part's place after the field is closed.
      latest.current += 1;
    };
  }, [changed, direct, busy, parameter, value, mark.body, onGhost]);

  const current = probe?.value === value ? probe : null;
  const apply = () => {
    if (!changed || busy) return;
    if (direct) {
      if (!current?.ok) return;
      onClose();
      void platform()
        .design.applyDimension({ parameter, value, factor: 1, label: text.name })
        .catch((error: unknown) => {
          setNotice(failureNotice(error, t));
        });
      return;
    }
    if (assistant.state !== 'ready') return;
    onClose();
    void sendToAssistant(
      t('dimensions.assistantRequest', { name: text.name, expression: mark.expression, from: text.value, to: draft.trim(), unit: mark.unit === 'deg' ? '°' : ' mm' }),
    );
  };

  // The modifier of a step command (Shift for 10), from the register, so the text follows its keys (A19b).
  const modifier = (id: CommandId) => keyLabel(commandKeys(id)?.[0] ?? '', (key, options) => t(key, options));
  let status: string;
  if (!changed) status = mark.edit.mode === 'parameter' ? t('dimensions.followsParameter', { name: mark.edit.name, count: mark.edit.others }) : direct ? t('dimensions.typeNew', { large: modifier('field.stepLarge'), fine: modifier('field.stepFine') }) : t('dimensions.formula', { expression: mark.expression });
  else if (!direct) status = assistant.state === 'ready' ? t('dimensions.toAssistant', fieldKeysText((key, options) => t(key, options))) : t('hud.noAssistant');
  else if (!current) status = t('hud.probing');
  else if (!current.ok) status = refusalText(t, current.error ?? '');
  else status = mark.edit.mode === 'parameter' ? t('dimensions.changesParameter', { name: mark.edit.name, count: mark.edit.others, ...fieldKeysText((key, options) => t(key, options)) }) : t('dimensions.direct', fieldKeysText((key, options) => t(key, options)));

  return (
    <div
      className="pointer-events-auto flex w-menu flex-col gap-2 rounded-lg border border-border bg-surface-raised p-2 shadow-2"
      data-testid="mark-field"
      data-mode={mark.edit.mode}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
    >
      <TextField
        label={bare ? text.label : text.name}
        value={draft}
        onChange={setDraft}
        inputMode="decimal"
        isDisabled={busy}
        disabledReason={t('reasons.assistantWorking')}
        unit={mark.unit === 'deg' ? '°' : t('units.mmShort')}
        autoFocus
        aria-keyshortcuts="ArrowUp ArrowDown"
        inputTestId="mark-input"
        onKeyDown={(event) => {
            const stepped = stepLength(draft, event.key, event, decimal);
            if (stepped !== null) {
              event.preventDefault();
              setDraft(stepped);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              apply();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              onClose();
            } else passKey(event);
          }}
      />
      <p className="flex items-center gap-1 text-xs text-text-muted" role="status" data-testid="mark-status" data-ok={current ? String(current.ok) : undefined}>
        {direct && mark.edit.mode === 'direct' ? <IconBolt className="size-icon-sm shrink-0 text-accent" aria-hidden /> : null}
        {mark.edit.mode === 'parameter' ? <IconVariable className="size-icon-sm shrink-0 text-accent" aria-hidden /> : null}
        {!direct ? <IconSparkles className="size-icon-sm shrink-0 text-accent" aria-hidden /> : null}
        {status}
      </p>
      {/* SolidCraft builds it, but later steps fail or warn with it (plan step 5): said before Enter. */}
      {current?.ok && current.problems ? (
        <p className="text-xs text-warning" role="status" data-testid="mark-problems">
          {t('dimensions.problems', { list: current.problems.join(' · ') })}
        </p>
      ) : null}
    </div>
  );
}

function MarkLabel({ mark, open, onToggle }: { mark: DimensionMark; open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const text = useMarkText()(mark);
  return (
    <AriaButton
      aria-label={t('dimensions.edit', { name: text.name, value: text.value })}
      aria-expanded={open}
      onPress={onToggle}
      className={`pointer-events-auto flex min-h-control-sm -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-xs font-semibold tabular-nums text-text shadow-1 outline-none focus-visible:focus-ring ${
        open ? 'border-dimension bg-surface-selected' : 'border-dimension/35 bg-surface-raised/95 hover:border-dimension'
      }`}
      {...(text.formula ? { title: `${text.name}: ${text.formula}` } : {})}
      data-testid="mark-label"
      data-mark={mark.id}
      data-parameter={mark.parameter}
    >
      {/* The value only; a formula shows as ƒ and in full on hover, so labels stay short (audit B-10). */}
      {text.formula ? (
        <span className="font-normal text-text-subtle" aria-hidden>
          ƒ
        </span>
      ) : null}
      <span>{text.value}</span>
    </AriaButton>
  );
}

/** What the layout reaches of one mark: its label's wrapper and its lines. */
interface Slot {
  wrapper: HTMLDivElement | null;
  lines: Group | null;
}

type Shown = 'shown' | 'behind' | 'crowded';

/** What the layout keeps between frames; all of it lives in one ref. */
interface Layout {
  slots: Map<string, Slot>;
  /** Set when a label mounted or the marks changed: lay out on the next frame even if the view did not move. */
  dirty: boolean;
  /** What the last layout was made for: the view and the places of the bars on it. */
  last: string;
  raycaster: Raycaster;
  ndc: Vector3;
  pointer: Vector2;
  anchor: Vector3;
}

const newLayout = (): Layout => ({
  slots: new Map(),
  dirty: true,
  last: '',
  raycaster: new Raycaster(),
  ndc: new Vector3(),
  pointer: new Vector2(),
  anchor: new Vector3(),
});

/** The view's bars and panels (tools, chips, the selection dock), in canvas pixels: no label covers them. */
export function overlayRects(canvas: HTMLCanvasElement): { left: number; top: number; right: number; bottom: number }[] {
  const origin = canvas.getBoundingClientRect();
  return [...(canvas.closest('main')?.querySelectorAll<HTMLElement>('[data-view-overlay]') ?? [])].map((element) => {
    const r = element.getBoundingClientRect();
    return { left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top };
  });
}

/**
 * Keeps the labels readable (UI upgrade step 10): a label whose anchor the part hides is left out
 * with its lines, labels that would cover each other move apart or, without room, are left out;
 * the open one always shows. Runs when the view, the marks or the open label change. Returns
 * the slot of a mark, for its label and lines to register in when they mount.
 */
function useLabelLayout(marks: readonly DimensionMark[], meshes: MeshList, planes: readonly Plane[], openMark: string | null): (id: string) => Slot {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const canvas = useThree((state) => state.gl.domElement);
  const invalidate = useThree((state) => state.invalidate);
  const layout = useRef<Layout>(newLayout());

  useEffect(() => {
    // Marks that left take their slots with them; new ones are laid out on the next frame.
    const { slots } = layout.current;
    for (const id of slots.keys()) if (!marks.some((mark) => mark.id === id)) slots.delete(id);
    layout.current.dirty = true;
    invalidate();
  }, [marks, openMark, invalidate]);

  useEffect(() => {
    if (marks.length === 0) return;
    // The view draws on demand: a panel that opens or slides over a label asks for a frame of its own.
    let seen = '';
    let frame = requestAnimationFrame(function watch() {
      const now = JSON.stringify(overlayRects(canvas));
      if (now !== seen) {
        seen = now;
        invalidate();
      }
      frame = requestAnimationFrame(watch);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [marks.length, canvas, invalidate]);

  useFrame(() => {
    const state = layout.current;
    const blocked = overlayRects(canvas);
    // Skip frames in which nothing that moves a label changed.
    const key = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, size.width, size.height, ...blocked.flatMap((r) => [r.left, r.top, r.right, r.bottom])].join(',');
    if (!state.dirty && key === state.last) return;
    state.last = key;
    state.dirty = false;

    const { raycaster, ndc, pointer, anchor, slots } = state;
    // With a section the first hit may lie in the part that is cut away; then every hit is needed.
    (raycaster as Raycaster & { firstHitOnly?: boolean }).firstHitOnly = planes.length === 0;
    const bodies = meshes.current.filter((mesh): mesh is Mesh => mesh !== null);
    const hidden = new Map<string, Shown>();
    const boxes: (LabelBox & { distance: number; open: boolean })[] = [];
    for (const mark of marks) {
      const label = slots.get(mark.id)?.wrapper?.firstElementChild as HTMLElement | null | undefined;
      if (!mark.geometry || !label) continue;
      if (label.offsetWidth === 0) state.dirty = true;
      anchor.set(...mark.geometry.anchor);
      ndc.copy(anchor).project(camera);
      raycaster.setFromCamera(pointer.set(ndc.x, ndc.y), camera);
      const distance = raycaster.ray.origin.distanceTo(anchor);
      const open = mark.id === openMark;
      const hit = open || ndc.z > 1 ? null : raycaster.intersectObjects(bodies, false).find((entry) => keeps(planes, entry.point));
      if (hit && hit.distance < distance - Math.max(0.3, distance * 0.004)) {
        hidden.set(mark.id, 'behind');
        continue;
      }
      boxes.push({
        id: mark.id,
        x: ((ndc.x + 1) / 2) * size.width,
        y: ((1 - ndc.y) / 2) * size.height,
        width: label.offsetWidth,
        height: label.offsetHeight,
        distance,
        open,
      });
    }
    // The open label first, then the nearest: what the user looks at keeps its place.
    boxes.sort((a, b) => Number(b.open) - Number(a.open) || a.distance - b.distance);
    const placed = layoutLabels(boxes, size, blocked);
    for (const mark of marks) {
      const slot = slots.get(mark.id);
      if (!slot?.wrapper) continue;
      const place = placed.get(mark.id);
      const shown: Shown = hidden.get(mark.id) ?? (place ? 'shown' : 'crowded');
      slot.wrapper.style.transform = place ? `translate(${String(place.dx)}px, ${String(place.dy)}px)` : '';
      slot.wrapper.style.visibility = shown === 'shown' ? '' : 'hidden';
      slot.wrapper.dataset.shown = shown;
      if (slot.lines) slot.lines.visible = shown === 'shown';
    }
  });

  return (id) => {
    const { slots } = layout.current;
    const found = slots.get(id) ?? { wrapper: null, lines: null };
    slots.set(id, found);
    layout.current.dirty = true;
    // Html mounts its label in a root of its own, on a busy computer after the last frame drew: ask for one, or the label stays hidden.
    invalidate();
    return found;
  };
}

/** Dimension lines and labels in the 3D view; a label opens its field (M2b-3, ADR 0020). */
export function DimensionMarks({ color, meshes, planes }: { color: Color; meshes: MeshList; planes: readonly Plane[] }) {
  const marks = useStudio((s) => s.marks);
  const openMark = useStudio((s) => s.openMark);
  const setOpenMark = useStudio((s) => s.setOpenMark);
  const setGhost = useStudio((s) => s.setMarkGhost);
  useEffect(() => {
    // A closed field leaves no ghost behind.
    if (openMark === null) setGhost(null);
  }, [openMark, setGhost]);
  const slot = useLabelLayout(marks, meshes, planes, openMark);
  // Like the note pins: Html attaches one frame after the scene first mounts.
  const [attached, setAttached] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setAttached(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  if (!attached) return null;
  return (
    <group name="dimensions">
      {marks.map((mark) => {
        const g = mark.geometry;
        if (!g) return null;
        const open = openMark === mark.id;
        return (
          <group key={mark.id}>
            <group
              ref={(group) => {
                slot(mark.id).lines = group;
              }}
              // Hidden until the layout has placed the label, so nothing flashes on top of another.
              visible={false}
            >
              <DimensionLines geometry={g} kind={mark.kind} color={color} />
            </group>
            <Html position={g.anchor} zIndexRange={open ? [32, 26] : [16, 11]} style={{ pointerEvents: 'none' }}>
              <div
                className="relative"
                style={{ visibility: 'hidden' }}
                data-testid="mark-slot"
                ref={(wrapper) => {
                  slot(mark.id).wrapper = wrapper;
                }}
              >
                <MarkLabel
                  mark={mark}
                  open={open}
                  onToggle={() => {
                    setOpenMark(open ? null : mark.id);
                  }}
                />
                {open ? (
                  <div className="absolute left-4 top-0 -translate-y-1/2">
                    <MarkField
                      mark={mark}
                      onGhost={setGhost}
                      onClose={() => {
                        setOpenMark(null);
                      }}
                    />
                  </div>
                ) : null}
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

/**
 * Inputs PartBuddy cannot place on the model (pattern counts, a countersink's tip angle …): a
 * section of the structure panel under the parameters, so no list covers the part (step 10).
 */
export function LooseDimensions() {
  const { t } = useTranslation();
  const all = useStudio((s) => s.marks);
  const marks = all.filter((mark) => mark.geometry === null);
  if (marks.length === 0) return null;
  return (
    <TreeExtra className="flex flex-col gap-1 pl-5" testId="loose-dimensions">
      <p className="px-2 pt-1 text-xs font-medium text-text-subtle">
        {t('dimensions.loose')}
      </p>
      <MarkList marks={marks} onGhost={() => undefined} />
    </TreeExtra>
  );
}

/**
 * Dimensions as rows of name and value; a press opens the row's field (the loose ones, a step's values). `bare`: the
 * rows of one step, under its name, leave the step's name out.
 */
/** `names`: a parameter's readable label by its formula name, so a value set by one says "= Wall thickness", not "= wall" (A16). */
export function MarkList({ marks, onGhost, bare = false, names }: { marks: DimensionMark[]; onGhost: (ghost: Uint8Array | null) => void; bare?: boolean; names?: ReadonlyMap<string, string> }) {
  const openMark = useStudio((s) => s.openMark);
  const setOpenMark = useStudio((s) => s.setOpenMark);
  const text = useMarkText();
  const { t } = useTranslation();
  return (
    <>
      {marks.map((mark) => {
        const shown = text(mark);
        const open = openMark === mark.id;
        // A parameter's label says what the value follows; only a real formula keeps its "=" (re-review A16).
        const follows = shown.formula ? names?.get(shown.formula) : undefined;
        return (
          <div key={mark.id} className="flex flex-col gap-1">
            <AriaButton
              aria-expanded={open}
              onPress={() => {
                setOpenMark(open ? null : mark.id);
              }}
              className="flex items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm text-text outline-none transition-colors hover:bg-surface-hover pressed:bg-surface-pressed focus-visible:focus-ring"
              data-testid="loose-mark"
            >
              {/* Name and value on the line; what the value follows (a parameter's label, or its formula) quieter below it. */}
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{bare ? shown.label : shown.name}</span>
                {follows ? (
                  <span className="flex items-start gap-1 text-xs wrap-break-word text-text-muted">
                    <IconVariable className="mt-hairline size-icon-sm shrink-0" aria-hidden />
                    {follows}
                  </span>
                ) : shown.formula ? (
                  <span className="text-xs wrap-break-word text-text-muted">{`= ${shown.formula}`}</span>
                ) : null}
              </span>
              <span className="shrink-0 self-start tabular-nums">{mark.unit === 'mm' ? `${shown.value} ${t('units.mmShort')}` : shown.value}</span>
            </AriaButton>
            {open ? (
              <MarkField
                mark={mark}
                onGhost={onGhost}
                bare={bare}
                onClose={() => {
                  setOpenMark(null);
                }}
              />
            ) : null}
          </div>
        );
      })}
    </>
  );
}
