import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconAlertCircle, IconArrowBarToDown, IconLayersLinked } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { CheckboxButton, CheckboxField, Input, Label, NumberField, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components';

import type { DesignAction, MeasureItem, MeasureResult } from '../../../shared/contract';
import { platform } from '../platform';
import { Button } from '../ui/Button';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { CadIcon } from '../ui/CadIcon';
import { actionPlan, actionPrint, actionsFor, bedOf, downEdges, startSize, type ActionKind, type ActionNote } from './actionKinds';
import { useFacePosition } from './facePosition';
import { parseLength } from './lengthInput';
import { edgePoints, lineDirection, localMeasure, type MeasurePick } from './measure';
import { ProbeStatus } from './ProbeStatus';
import { useOneEditor } from './dockEditor';
import { fieldLabelClass, inputClass, UnitInput } from '../ui/Field';
import { CheckMark, choiceInlineClass, chipToggleClass } from '../ui/Choice';
import { TextTip, Tip, tipTextClass } from '../ui/Tooltip';

const PREVIEW_DELAY_MS = 250;

const ICONS: Record<ActionKind, ReactNode> = {
  fillet: <CadIcon name="fillet" className="size-icon-sm" />,
  chamfer: <CadIcon name="chamfer" className="size-icon-sm" />,
  extrude: <CadIcon name="extrude" className="size-icon-sm" />,
  hole: <CadIcon name="hole" className="size-icon-sm" />,
  shell: <CadIcon name="shell" className="size-icon-sm" />,
  mirror: <CadIcon name="mirror" className="size-icon-sm" />,
  patternLinear: <CadIcon name="patternLinear" className="size-icon-sm" />,
  patternCircular: <CadIcon name="patternCircular" className="size-icon-sm" />,
  layFlat: <IconArrowBarToDown className="size-icon-sm" aria-hidden />,
  combineJoin: <CadIcon name="union" className="size-icon-sm" />,
  combineCut: <CadIcon name="subtract" className="size-icon-sm" />,
  combineIntersect: <CadIcon name="intersect" className="size-icon-sm" />,
  alignFace: <IconLayersLinked className="size-icon-sm" aria-hidden />,
};

/** Actions without a size: chosen, they are previewed at once and wait for Apply. */
const SIZELESS: readonly ActionKind[] = ['mirror', 'patternCircular', 'layFlat', 'combineJoin', 'combineCut', 'combineIntersect', 'alignFace'];
/** Actions that use a second body as a tool: it goes, unless kept. */
const TOOLED: readonly ActionKind[] = ['combineJoin', 'combineCut', 'combineIntersect'];
/** Actions that make copies: a count goes with them, the body counted. */
const COUNTED: readonly ActionKind[] = ['patternLinear', 'patternCircular'];
/** The gap between copies in a row at first (mm, own choice): they print apart. */
const PATTERN_GAP = 5;

/** The picked flat face's outward normal, for a row of copies along it. */
function faceNormal(bodies: BodyModel[], pick: Pick | undefined): [number, number, number] | null {
  const normal = pick?.kind === 'face' ? bodies[pick.body]?.model.table.faces[pick.face]?.planeNormal : undefined;
  const length = normal ? Math.hypot(...normal) : 0;
  return normal && length > 0 ? [normal[0] / length, normal[1] / length, normal[2] / length] : null;
}

/** How thick the body is along a direction (mm): its mesh's extent. */
function extentAlong(body: BodyModel | undefined, direction: readonly number[]): number {
  let [low, high] = [Infinity, -Infinity];
  const vertices = body?.model.vertices ?? [];
  for (let k = 0; k + 2 < vertices.length; k += 3) {
    const along = (vertices[k] ?? 0) * (direction[0] ?? 0) + (vertices[k + 1] ?? 0) * (direction[1] ?? 0) + (vertices[k + 2] ?? 0) * (direction[2] ?? 0);
    [low, high] = [Math.min(low, along), Math.max(high, along)];
  }
  return high > low ? high - low : 0;
}

function actionOf(kind: ActionKind, body: string, picks: Pick[], size: number, at: [number, number, number] | null, count: number, direction: [number, number, number] | null, tool = '', keep = false): DesignAction {
  const points = picks.map((pick) => pick.point);
  const [first] = points as [[number, number, number]];
  switch (kind) {
    case 'extrude':
      return { action: 'extrude', body, points: [first], size };
    case 'hole':
      // Where the fields and arrows put it on the face; at first where it was clicked.
      return { action: 'hole', body, points: [at ?? first], size };
    case 'mirror':
      return { action: 'mirror', body, points: [first] };
    case 'patternLinear':
      return { action: 'patternLinear', body, points: [first], direction: direction ?? [0, 0, 1], size, count };
    case 'patternCircular':
      return { action: 'patternCircular', body, points: [first], count };
    case 'layFlat':
      return { action: 'layFlat', body, points: [first] };
    case 'combineJoin':
    case 'combineCut':
    case 'combineIntersect':
      return { action: kind, body, tool, keep, points };
    case 'alignFace':
      return { action: 'alignFace', body, tool, points: [first, points[1] ?? first] };
    default:
      return { action: kind, body, points, size };
  }
}

/**
 * Buttons for the actions that fit the selection; the chosen one opens a size field. Typing builds
 * it on trial for the ghost preview, Enter builds it for real, Escape closes it (M1b-2).
 */
export function ActionPanel({ bodies, picks, busy, onGhost }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean; onGhost: (ghost: Uint8Array | null) => void }) {
  const { t, i18n } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  // Bodies a joint moves keep their place: the joint's slider moves them (G1).
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const jointed = new Set((joints ?? []).flatMap((joint) => joint.bodies ?? []));
  const kinds = actionsFor(bodies, picks, jointed);
  const tool = picks.length === 2 ? (bodies[picks[1]?.body ?? -1]?.name ?? '') : '';
  const [keep, setKeep] = useState(false);
  const [open, setOpen] = useState<ActionKind | null>(null);
  const [text, setText] = useState('');
  const [count, setCount] = useState(3);
  const direction = faceNormal(bodies, picks[0]);
  const [state, setState] = useState<{ text: string; ok: boolean; error?: string } | null>(null);
  const latest = useRef(0);
  const body = bodies[picks[0]?.body ?? -1]?.name;
  // The printer and material of the part: start sizes, the hole's allowance and the wall's lines come from them (audit D25, D26).
  const print = actionPrint(useStudio((s) => s.print));
  // How the body lies on the bed, with the bodies printed in one piece with it, as the print check lays it.
  const printFaces = useStudio((s) => s.printFaces);
  const groups = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.printGroups : undefined));
  const bed = bedOf(bodies, picks[0]?.body ?? -1, printFaces, groups);
  const decimal = (1.5).toLocaleString(i18n.language).charAt(1);
  // Extrude also takes a negative distance (a cut); the others are positive lengths.
  const sizeless = open !== null && SIZELESS.includes(open);
  const size = open === 'extrude' && text.trim().startsWith('-') ? -parseLength(text.trim().slice(1)) : parseLength(text);
  const valid = sizeless || (Number.isFinite(size) && size !== 0);
  const plan = open && valid ? actionPlan(open, size, bodies, picks, bed, print) : null;
  const refused = plan?.notes.find((note) => 'refuse' in note);
  // What SolidCraft builds: the hole drilled with the allowance, otherwise the size typed.
  const built = plan?.size ?? size;
  // A hole is placed on its face before it is drilled (Manuel 2026-11-09), like a block.
  const { centre, controls: position } = useFacePosition({ bodies, picks, active: open === 'hole', busy, testId: 'hole' });
  const mm3 = (value: number) => Math.round(value * 1000) / 1000;
  const at = open === 'hole' && centre ? (centre.map(mm3) as [number, number, number]) : null;

  useEffect(() => {
    if (refused) {
      // A size that is not built: an answer still on its way is dropped, and the ghost of an earlier size goes.
      ++latest.current;
      onGhost(null);
      return;
    }
    if (!open || !body || !valid || busy) return;
    const id = ++latest.current;
    const typed = text;
    const timer = setTimeout(() => {
      platform()
        .design.previewAction(actionOf(open, body, picks, built, at, count, direction, tool, keep))
        .then((result) => {
          if (latest.current !== id) return;
          setState(result.ok ? { text: typed, ok: true } : { text: typed, ok: false, error: result.error });
          onGhost(result.ok ? result.preview : null);
        })
        .catch(() => {
          if (latest.current === id) onGhost(null);
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
    // at is derived from centre; its array is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, body, picks, built, valid, busy, text, onGhost, Boolean(refused), at?.join(), count, keep]);

  useOneEditor('action', open !== null, () => {
    setOpen(null);
    setState(null);
    onGhost(null);
  });

  if (kinds.length === 0 || !body) return null;
  const current = state?.text === text ? state : null;
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 });

  const choose = (kind: ActionKind | null, start?: number) => {
    setOpen(kind);
    setState(null);
    onGhost(null);
    setCount(kind === 'patternCircular' ? 4 : 3);
    // A row's copies start apart by the body's own thickness along the face and a gap, rounded up to whole millimetres.
    const spacing = kind === 'patternLinear' && direction ? Math.ceil(extentAlong(bodies[picks[0]?.body ?? -1], direction) + PATTERN_GAP) : undefined;
    setText(kind ? String(start ?? spacing ?? startSize(kind, print.printer, downEdges(bodies, picks, bed, print.overhang).count > 0)).replace('.', decimal) : '');
  };

  const apply = () => {
    if (!open || !valid || busy || refused || !current?.ok) return;
    const action = actionOf(open, body, picks, built, at, count, direction, tool, keep);
    choose(null);
    void platform()
      .design.applyAction(action)
      .catch((error: unknown) => {
        setNotice({ tone: 'danger', text: t('actions.failed', { detail: (error as Error).message.slice(0, 200) }) });
      });
  };

  return (
    <div className="flex flex-col gap-1" data-testid="hud-actions">
      <ToggleButtonGroup
        aria-label={t('hud.actions')}
        selectionMode="single"
        selectedKeys={open ? [open] : []}
        onSelectionChange={(keys) => {
          choose(([...keys][0] as ActionKind | undefined) ?? null);
        }}
        isDisabled={busy}
        className="flex flex-wrap gap-1"
      >
        {kinds.map((kind) => (
          <Tip key={kind} label={t(`hud.actionHint.${kind}`, { tool, body })}>
            <ToggleButton id={kind} className={chipToggleClass} data-testid={`action-${kind}`}>
              {ICONS[kind]}
              {t(`hud.action.${kind}`)}
            </ToggleButton>
          </Tip>
        ))}
      </ToggleButtonGroup>
      {busy ? <p className="text-xs text-text-muted" data-testid="hud-actions-wait">{t('reasons.assistantWorking')}</p> : null}
      {open === 'hole' ? position : null}
      {open && COUNTED.includes(open) ? (
        <NumberField value={count} minValue={2} maxValue={50} step={1} onChange={(value) => setCount(Number.isFinite(value) ? Math.round(value) : 2)} isDisabled={busy} className="flex flex-col gap-1" data-testid="action-count">
          <Label className={fieldLabelClass}>{t('hud.count')}</Label>
          <Input className={`${inputClass('md')} text-right tabular-nums`} />
        </NumberField>
      ) : null}
      {open && sizeless ? (
        <div className="flex flex-col gap-1" data-testid="action-field">
          <p className="text-xs text-text-muted">{t(`hud.actionHint.${open}`, { tool, body })}</p>
          {TOOLED.includes(open) ? (
            <CheckboxField isSelected={keep} onChange={setKeep} isDisabled={busy} data-testid="action-keep">
              <CheckboxButton className={choiceInlineClass}>
                <CheckMark />
                {t('hud.keepTool', { tool })}
              </CheckboxButton>
            </CheckboxField>
          ) : null}
          <ProbeStatus state={!current ? 'probing' : current.ok ? 'ready' : 'refused'} error={current?.error} testId="action-status" />
          <div className="flex gap-2">
            <Button variant="primary" size="sm" isDisabled={busy || !current?.ok} disabledReason={busy ? t('reasons.assistantWorking') : undefined} onPress={apply} className="flex-1" data-testid="action-apply">
              {t('hud.apply')}
            </Button>
            <Button size="sm" onPress={() => choose(null)} data-testid="action-cancel">
              {t('hud.cancel')}
            </Button>
          </div>
        </div>
      ) : open ? (
        <TextField value={text} onChange={setText} inputMode="decimal" isDisabled={busy} className="flex flex-col gap-1" data-testid="action-field">
          <Label className={fieldLabelClass}>{t(`hud.size.${open}`)}</Label>
          <UnitInput
            unit={t('units.mmShort')}
            size="md"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                apply();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                choose(null);
              }
            }}
          />
          {refused ? (
            <p className="flex items-start gap-1 text-xs text-danger" role="status" data-testid="action-status" data-ok="false">
              <IconAlertCircle className="mt-px size-icon-sm shrink-0" aria-hidden />
              <span>{noteText(t, refused, number)}</span>
            </p>
          ) : (
            <ProbeStatus state={!valid ? 'invalid' : !current ? 'probing' : current.ok ? 'ready' : 'refused'} error={current?.error} testId="action-status" />
          )}
          {plan?.notes
            .filter((note) => !('refuse' in note))
            .map((note) => (
              <div key={note.note} className={`flex flex-col items-start gap-1 text-xs ${note.note === 'holeAllowance' ? 'text-text-muted' : 'text-warning'}`} data-testid={`action-note-${note.note}`}>
                <p>{noteText(t, note, number)}</p>
                {note.note === 'downFillet' ? (
                  <Button size="sm" onPress={() => choose('chamfer', note.chamfer)} data-testid="action-to-chamfer">
                    {t('hud.rule.toChamfer')}
                  </Button>
                ) : null}
              </div>
            ))}
          {/* Enter and Esc do the same; the buttons show that there is a way on and a way back. */}
          <div className="flex gap-2">
            <Button
              variant="primary"
              size="sm"
              isDisabled={busy || !valid || Boolean(refused) || !current?.ok}
              disabledReason={busy ? t('reasons.assistantWorking') : undefined}
              onPress={apply}
              className="flex-1"
              data-testid="action-apply"
            >
              {t('hud.apply')}
            </Button>
            <Button size="sm" onPress={() => choose(null)} data-testid="action-cancel">
              {t('hud.cancel')}
            </Button>
          </div>
        </TextField>
      ) : null}
    </div>
  );
}

/** A rule's word under the action field, in the interface language, with its sizes. */
function noteText(t: TFunction, note: ActionNote, number: Intl.NumberFormat): string {
  const mm = (value: number) => number.format(value);
  switch (note.note) {
    case 'downFillet':
      // Support-free only where the material takes the chamfer's 45°; the bed sentence only for edges on the bed.
      return [
        t('hud.rule.downFillet', { count: note.count }),
        ...(note.onBed > 0 ? [t('hud.rule.downFilletBed')] : []),
        t(note.free ? 'hud.rule.chamferFree' : 'hud.rule.chamferSteep', { chamfer: mm(note.chamfer), overhang: number.format(note.overhang), material: note.material }),
      ].join(' ');
    case 'holeAllowance':
      return t('hud.rule.holeAllowance', { drilled: mm(note.drilled), allowance: mm(note.allowance), material: note.material });
    case 'lyingHole':
      return t('hud.rule.lyingHole', { drilled: mm(note.drilled), most: mm(note.most) });
    case 'wallNoPrint':
      return t('hud.rule.wallNoPrint', { least: mm(note.least), better: mm(note.better) });
    case 'wallThin':
      return t('hud.rule.wallThin', { least: mm(note.least), better: mm(note.better) });
    case 'wallLines':
      return t('hud.rule.wallLines', { line: mm(note.line), better: mm(note.better) });
    case 'floorThin':
      return t('hud.rule.floorThin', { least: mm(note.least), layers: number.format(note.layers), better: mm(note.better) });
  }
}

/** A pick as the local measure sees it: plane normal of a flat face, axis of a cylinder, direction of a straight edge. */
function measurePick(bodies: BodyModel[], pick: Pick): MeasurePick {
  const model = bodies[pick.body]?.model;
  if (!model) return { point: pick.point };
  if (pick.kind === 'face') {
    const face = model.table.faces[pick.face];
    return { point: pick.point, normal: face?.planeNormal, direction: face?.cylinder?.axis };
  }
  if (pick.kind === 'edge') return { point: pick.point, direction: lineDirection(edgePoints(model.edgeSegments, model.edgeRanges, pick.edge)) };
  return { point: pick.point };
}

/**
 * Distance and angle between two selections: read from the mirrored geometry at once (marked ≈),
 * then SolidCraft's exact measure in its place when it answers.
 */
export function MeasureLine({ bodies, picks }: { bodies: BodyModel[]; picks: Pick[] }) {
  const { t, i18n } = useTranslation();
  const [exact, setResult] = useState<{ picks: Pick[]; result: MeasureResult } | null>(null);
  const [a, b] = picks;
  const local = picks.length === 2 && a && b ? localMeasure(measurePick(bodies, a), measurePick(bodies, b)) : null;
  const result = exact?.picks === picks && exact.result.distance !== null ? exact.result : local;
  useEffect(() => {
    const items: MeasureItem[] = [];
    for (const pick of picks) {
      const body = bodies[pick.body]?.name;
      if (body) items.push({ type: pick.kind, body, point: pick.point });
    }
    if (items.length !== 2) return;
    let live = true;
    platform()
      .design.measure(items)
      .then((measured) => {
        if (live) setResult({ picks, result: measured });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [bodies, picks]);
  if (!result || result.distance === null) return null;
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  const approximate = result === local;
  const text = (
    <p className={`text-sm tabular-nums text-text ${tipTextClass}`} data-testid="hud-measure" data-exact={String(!approximate)}>
      {approximate ? '≈ ' : ''}
      {t('hud.distance', { value: number.format(result.distance) })}
      {result.angle !== null ? ` · ${t('hud.angle', { value: number.format(result.angle) })}` : ''}
    </p>
  );
  return approximate ? <TextTip label={t('hud.approximate')}>{text}</TextTip> : text;
}
