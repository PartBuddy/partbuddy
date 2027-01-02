import { useEffect, useRef, useState, type KeyboardEventHandler, type ReactNode } from 'react';
import { IconAlertCircle, IconArrowBarToDown, IconDice5, IconHexagons, IconLayersLinked, IconPolygon } from '@tabler/icons-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { ToggleButton, ToggleButtonGroup } from 'react-aria-components';

import type { DesignAction, MeasureItem, MeasureResult } from '../../../shared/contract';
import { platform } from '../platform';
import { Button } from '../ui/Button';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { CadIcon } from '../ui/CadIcon';
import { actionPlan, actionPrint, actionsFor, bedOf, downEdges, OPENINGS_RIM, openingsDepth, openingsWeb, REPEAT_WAYS, repeatStart, startSize, wallBehind, wallNote, wayVector, type ActionKind, type ActionNote, type RepeatWay } from './actionKinds';
import { useFacePosition } from './facePosition';
import { parseLength } from './lengthInput';
import { edgePoints, lineDirection, localMeasure, type MeasurePick } from './measure';
import { ProbeStatus } from './ProbeStatus';
import { useOneEditor } from './dockEditor';
import { useLogoSpot } from './LogoPanel';
import { fieldLabelClass, passKey, NumberField, TextField } from '../ui/Field';
import { Checkbox, chipToggleClass, SegmentedControl, Select as Choice } from '../ui/Choice';
import { TextTip, Tip, tipTextClass } from '../ui/Tooltip';
import { failureNotice, rawMessage } from '../ui/failure';
import { columnFoot, columnForm } from './toolColumn';

const PREVIEW_DELAY_MS = 250;

/** The symbol of each change, in the dock, the bar at the selection and the 3D view's menu. */
export const ACTION_ICONS: Record<ActionKind, ReactNode> = {
  fillet: <CadIcon name="fillet" className="size-icon-sm" />,
  chamfer: <CadIcon name="chamfer" className="size-icon-sm" />,
  extrude: <CadIcon name="extrude" className="size-icon-sm" />,
  hole: <CadIcon name="hole" className="size-icon-sm" />,
  shell: <CadIcon name="shell" className="size-icon-sm" />,
  honeycomb: <IconHexagons className="size-icon-sm" aria-hidden />,
  voronoi: <IconPolygon className="size-icon-sm" aria-hidden />,
  mirror: <CadIcon name="mirror" className="size-icon-sm" />,
  mirrorCopy: <CadIcon name="mirror" className="size-icon-sm" />,
  patternLinear: <CadIcon name="patternLinear" className="size-icon-sm" />,
  patternCircular: <CadIcon name="patternCircular" className="size-icon-sm" />,
  repeat: <CadIcon name="patternLinear" className="size-icon-sm" />,
  layFlat: <IconArrowBarToDown className="size-icon-sm" aria-hidden />,
  combineJoin: <CadIcon name="union" className="size-icon-sm" />,
  combineCut: <CadIcon name="subtract" className="size-icon-sm" />,
  combineIntersect: <CadIcon name="intersect" className="size-icon-sm" />,
  combineSplit: <CadIcon name="split" className="size-icon-sm" />,
  alignFace: <IconLayersLinked className="size-icon-sm" aria-hidden />,
};

/** Actions without a size: chosen, they are previewed at once and wait for Apply. */
const SIZELESS: readonly ActionKind[] = ['mirror', 'mirrorCopy', 'patternCircular', 'layFlat', 'combineJoin', 'combineCut', 'combineIntersect', 'combineSplit', 'alignFace'];
/** Actions that use a second body as a tool: it goes, unless kept. */
const TOOLED: readonly ActionKind[] = ['combineJoin', 'combineCut', 'combineIntersect', 'combineSplit'];
/** Actions that make copies: a count goes with them, the body counted. */
const COUNTED: readonly ActionKind[] = ['patternLinear', 'patternCircular', 'repeat'];
/** The gap between copies in a row at first (mm, own choice): they print apart. */
const PATTERN_GAP = 5;

/** What a pattern of openings takes besides its cell size, as typed: `web` null follows the cell size, `deep` null goes all the way through. */
interface Openings {
  web: string | null;
  rim: string;
  deep: string | null;
  seed: number;
}
const OPENINGS: Openings = { web: null, rim: String(OPENINGS_RIM), deep: null, seed: 0 };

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

function actionOf(kind: ActionKind, body: string, picks: Pick[], size: number, at: [number, number, number] | null, count: number, direction: [number, number, number] | null, tool = '', keep = false, openings: { depth: number; web: number; rim: number; seed: number; anchor: [number, number, number] } = { depth: 0, web: 0, rim: 0, seed: 0, anchor: [0, 0, 0] }, repeat: { way: RepeatWay; middle: [number, number, number] | null } = { way: '+X', middle: null }): DesignAction {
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
    case 'mirrorCopy':
      return { action: 'mirrorCopy', body, points: [first], direction: direction ?? [0, 0, 1] };
    case 'patternLinear':
      return { action: 'patternLinear', body, points: [first], direction: direction ?? [0, 0, 1], size, count };
    case 'patternCircular':
      return { action: 'patternCircular', body, points: [first], count };
    case 'repeat':
      return { action: 'repeat', body, points: [first], direction: wayVector(repeat.way), count, place: repeat.middle ? { origin: repeat.middle } : { spacing: size } };
    case 'layFlat':
      return { action: 'layFlat', body, points: [first] };
    case 'combineJoin':
    case 'combineCut':
    case 'combineIntersect':
      return { action: kind, body, tool, keep, points };
    case 'combineSplit':
      return { action: 'combineSplit', body, tool, keep, points: [first, points[1] ?? first] };
    case 'alignFace':
      return { action: 'alignFace', body, tool, points: [first, points[1] ?? first], direction: direction ?? [0, 0, 1] };
    case 'honeycomb':
    case 'voronoi': {
      const { seed, ...grid } = openings;
      return kind === 'voronoi' ? { action: kind, body, points: [first], size, ...grid, seed } : { action: kind, body, points: [first], size, ...grid };
    }
    default:
      return { action: kind, body, points, size };
  }
}

/** The changes that fit the picks, as the dock offers them: a body a joint moves keeps its place (G1). */
export function useActionKinds(bodies: BodyModel[], picks: Pick[]): ActionKind[] {
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  // A picked logo has its own controls in the dock, not the changes of its faces: none are offered (W5).
  const logo = useLogoSpot(picks);
  return logo ? [] : actionsFor(bodies, picks, new Set((joints ?? []).flatMap((joint) => joint.bodies ?? [])));
}

/** A change asked for outside the dock (the bar at the selection, the 3D view's menu, UI 2027 B6): the dock opens it. */
export const OPEN_ACTION_EVENT = 'partbuddy:open-action';
/** The change just asked for and not opened yet. */
export const askedAction = (): ActionKind | null => (asked && Date.now() - asked.at < 2000 ? asked.kind : null);
// With the time asked: a dock that was not there to take it (a logo picked) must not open it later.
let asked: { kind: ActionKind; at: number } | null = null;
export function forgetAsked(): void {
  asked = null;
}

export function requestAction(kind: ActionKind): void {
  asked = { kind, at: Date.now() };
  window.dispatchEvent(new CustomEvent(OPEN_ACTION_EVENT, { detail: kind }));
}

/**
 * Buttons for the actions that fit the selection; the chosen one opens a size field. Typing builds
 * it on trial for the ghost preview, Enter builds it for real, Escape closes it (M1b-2). With `start` it is that
 * change's form alone, in the tools' column.
 */
export function ActionPanel({ bodies, picks, busy, onGhost, start, onClose }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean; onGhost: (ghost: Uint8Array | null) => void; start?: ActionKind; onClose?: () => void }) {
  const { t, i18n } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const kinds = useActionKinds(bodies, picks);
  const tool = picks.length === 2 ? (bodies[picks[1]?.body ?? -1]?.name ?? '') : '';
  const [keep, setKeep] = useState(false);
  const [open, setOpen] = useState<ActionKind | null>(null);
  const started = useRef(false);
  const [text, setText] = useState('');
  const [count, setCount] = useState(3);
  // A repeated pocket, hole or boss: in a row along a way, or in a ring about it through the body's middle (`middle`).
  const [repeat, setRepeat] = useState<{ way: RepeatWay; middle: [number, number, number] | null }>({ way: '+X', middle: null });
  const [openings, setOpenings] = useState(OPENINGS);
  const direction = faceNormal(bodies, picks[0]);
  // `key`: the action the answer is for, so an answer to other values never frees Apply.
  const [state, setState] = useState<{ key: string; ok: boolean; error?: string } | null>(null);
  const body = bodies[picks[0]?.body ?? -1]?.name;
  // The printer and material of the part: start sizes, the hole's allowance and the wall's lines come from them (audit D25, D26).
  const print = actionPrint(useStudio((s) => s.print));
  // How the body lies on the bed, with the bodies printed in one piece with it, as the print check lays it.
  const printFaces = useStudio((s) => s.printFaces);
  const groups = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.printGroups : undefined));
  const bed = bedOf(bodies, picks[0]?.body ?? -1, printFaces, groups);
  const decimal = (1.5).toLocaleString(i18n.language).charAt(1);
  // Extrude also takes a negative distance (a cut); the others are positive lengths.
  const sizeless = open !== null && (SIZELESS.includes(open) || (open === 'repeat' && repeat.middle !== null));
  const size = open === 'extrude' && text.trim().startsWith('-') ? -parseLength(text.trim().slice(1)) : parseLength(text);
  const valid = sizeless || (Number.isFinite(size) && size !== 0);
  const plan = open && valid ? actionPlan(open, size, bodies, picks, bed, print) : null;
  const number = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 3 });
  // What SolidCraft builds: the hole drilled with the allowance, otherwise the size typed.
  const built = plan?.size ?? size;
  // A hole is placed on its face before it is drilled (Manuel 2026-11-09), like a block.
  const { place, centre, controls: position } = useFacePosition({ bodies, picks, active: open === 'hole', busy, testId: 'hole' });
  const mm3 = (value: number) => Math.round(value * 1000) / 1000;
  const at = open === 'hole' && centre ? (centre.map(mm3) as [number, number, number]) : null;
  // A pattern cuts through the wall behind the face; a body without a hit through its whole thickness along the face.
  const patterned = open === 'honeycomb' || open === 'voronoi';
  const behind = patterned && direction && picks[0] ? (wallBehind(bodies[picks[0].body], picks[0].point, direction) ?? extentAlong(bodies[picks[0].body], direction)) : 0;
  const webText = openings.web ?? (valid ? String(openingsWeb(size, print.printer)).replace('.', decimal) : '');
  const [web, rim] = [parseLength(webText), parseLength(openings.rim)];
  const flat = direction !== null && Math.abs(direction.reduce((sum, value, i) => sum + value * (bed.down[i] ?? 0), 0)) >= Math.SQRT1_2;
  const cut = openingsDepth(openings.deep === null ? null : parseLength(openings.deep), behind, print.printer, flat);
  const wallField = (value: number): { error?: string; hint?: ReactNode } => {
    if (!Number.isFinite(value)) return { error: t('hud.invalid') };
    const note = wallNote(value, print.printer);
    if (!note) return {};
    return 'refuse' in note ? { error: noteText(t, note, number) } : { hint: <span className="text-warning">{noteText(t, note, number)}</span> };
  };
  const webField = patterned && valid ? wallField(web) : {};
  const rimField = patterned ? wallField(rim) : {};
  const refusal = plan?.notes.find((note) => 'refuse' in note);
  // A field of the pattern says itself what is wrong with it.
  const refused = refusal !== undefined || (patterned && (webField.error !== undefined || rimField.error !== undefined || !cut));
  // One cell's centre on the face's middle, so the rim is as wide on both sides.
  const middle = (picks[0]?.point ?? [0, 0, 0]).map((value, i) => mm3(value + (place ? place.middle[0] * (place.x[i] ?? 0) + place.middle[1] * (place.y[i] ?? 0) : 0))) as [number, number, number];
  const action = open && body && valid && !refused ? actionOf(open, body, picks, built, at, count, direction, tool, keep, { depth: cut?.depth ?? 0, web, rim, seed: openings.seed, anchor: middle }, repeat) : null;
  const key = action ? JSON.stringify(action) : '';

  useEffect(() => {
    if (refused) {
      // A size that is not built: the ghost of an earlier size goes.
      onGhost(null);
      return;
    }
    if (!action || busy) return;
    // An answer still on its way when the values change or the form closes is dropped.
    let live = true;
    const timer = setTimeout(() => {
      platform()
        .design.previewAction(action)
        .then((result) => {
          if (!live) return;
          setState(result.ok ? { key, ok: true } : { key, ok: false, error: result.error });
          onGhost(result.ok ? result.preview : null);
        })
        .catch((error: unknown) => {
          if (!live) return;
          // A value PartBuddy itself does not take (far too large): said like a refusal, not checked for ever.
          setState({ key, ok: false, error: rawMessage(error) });
          onGhost(null);
        });
    }, PREVIEW_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // key stands for action, which is new on every render; repeat and openings are new when a form opens again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, busy, onGhost, refused, repeat, openings]);

  // Where the repeated feature goes at first, and the row's spacing: the picked face's size that way and a gap, in whole millimetres.
  const [pick] = picks;
  const startOf = () => (pick?.kind === 'face' && bodies[pick.body] ? repeatStart(bodies[pick.body] as BodyModel, pick.face, pick.point) : null);
  const spacingAlong = (way: RepeatWay) => Math.ceil((startOf()?.size['XYZ'.indexOf(way.charAt(1))] ?? 0) + PATTERN_GAP);

  const choose = (kind: ActionKind | null, from?: number) => {
    const first = kind === 'repeat' ? startOf() : null;
    if (first) setRepeat({ way: first.row, middle: null });
    if (!kind) onClose?.();
    setOpenings({ ...OPENINGS });
    setOpen(kind);
    setState(null);
    onGhost(null);
    setCount(kind === 'patternCircular' ? 4 : 3);
    // A row's copies start apart by the body's own thickness along the face and a gap, rounded up to whole millimetres.
    const spacing = kind === 'patternLinear' && direction ? Math.ceil(extentAlong(bodies[picks[0]?.body ?? -1], direction) + PATTERN_GAP) : first ? spacingAlong(first.row) : undefined;
    setText(kind ? String(from ?? spacing ?? startSize(kind, print.printer, downEdges(bodies, picks, bed, print.overhang).count > 0)).replace('.', decimal) : '');
  };

  // Asked for from the bar or the menu: opens here, also when the dock mounts for it.
  useEffect(() => {
    const take = () => {
      const kind = start ?? askedAction();
      forgetAsked();
      if (kind && kinds.includes(kind)) choose(kind);
    };
    // The column's form opens once; it mounts a new one for another change.
    if (start) {
      if (!started.current) take();
      started.current = true;
      return;
    }
    take();
    window.addEventListener(OPEN_ACTION_EVENT, take);
    return () => {
      window.removeEventListener(OPEN_ACTION_EVENT, take);
    };
  });

  useOneEditor('action', open !== null, () => {
    setOpen(null);
    setState(null);
    onGhost(null);
  });

  if (kinds.length === 0 || !body) return null;
  const current = state?.key === key ? state : null;

  const apply = () => {
    if (!action || busy || !current?.ok) return;
    choose(null);
    void platform()
      .design.applyAction(action)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };

  // Enter and Esc in a field do what Apply and Cancel do.
  const fieldKeys: KeyboardEventHandler<HTMLInputElement> = (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      apply();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      choose(null);
    } else passKey(event);
  };
  const lengthField = { inputMode: 'decimal', isDisabled: busy, disabledReason: t('reasons.assistantWorking'), unit: t('units.mmShort'), onKeyDown: fieldKeys } as const;

  return (
    <div className={start ? columnForm : 'flex flex-col gap-1'} data-testid="hud-actions">
      {start ? null : (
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
              {ACTION_ICONS[kind]}
              {t(`hud.action.${kind}`)}
            </ToggleButton>
          </Tip>
        ))}
      </ToggleButtonGroup>
      )}
      {busy ? <p className="text-xs text-text-muted" data-testid="hud-actions-wait">{t('reasons.assistantWorking')}</p> : null}
      {open === 'hole' ? position : null}
      {open === 'repeat' ? (
        <div className="grid grid-cols-2 gap-2">
          <Choice
            label={t('hud.repeat.as')}
            value={repeat.middle ? 'ring' : 'row'}
            items={(['row', 'ring'] as const).map((id) => ({ id, label: t(`hud.repeat.${id}`) }))}
            onChange={(id) => {
              const first = startOf();
              if (!first) return;
              setState(null);
              setRepeat(id === 'ring' ? { way: first.ring, middle: first.middle } : { way: first.row, middle: null });
            }}
            testId="action-repeat-as"
          />
          <Choice
            label={t(repeat.middle ? 'hud.repeat.axis' : 'hud.repeat.way')}
            value={repeat.way}
            items={REPEAT_WAYS.filter((way) => !repeat.middle || way.startsWith('+')).map((id) => ({ id, label: repeat.middle ? id.charAt(1) : id }))}
            onChange={(way) => {
              setState(null);
              setRepeat({ ...repeat, way });
            }}
            testId="action-repeat-way"
          />
        </div>
      ) : null}
      {open && COUNTED.includes(open) ? (
        <NumberField label={t('hud.count')} value={count} minValue={2} maxValue={50} step={1} onChange={(value) => setCount(Number.isFinite(value) ? Math.round(value) : 2)} isDisabled={busy} disabledReason={t('reasons.assistantWorking')} testId="action-count" />
      ) : null}
      {open && sizeless ? (
        <div className={start ? columnForm : 'flex flex-col gap-1'} data-testid="action-field">
          <p className="text-xs text-text-muted">{t(`hud.actionHint.${open}`, { tool, body })}</p>
          {TOOLED.includes(open) ? (
            <Checkbox isSelected={keep} onChange={setKeep} isDisabled={busy} disabledReason={t('reasons.assistantWorking')} className="self-start" testId="action-keep">
              {t('hud.keepTool', { tool })}
            </Checkbox>
          ) : null}
          <div className={start ? columnFoot : 'contents'}>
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
        </div>
      ) : open ? (
        <div className={start ? columnForm : 'flex flex-col gap-1'} data-testid="action-field">
          <div className={patterned ? 'grid grid-cols-2 items-start gap-2' : 'contents'}>
            <TextField label={t(`hud.size.${open}`)} value={text} onChange={setText} autoFocus inputTestId="action-size" {...lengthField} />
            {open === 'voronoi' ? (
              <Button isDisabled={busy} disabledReason={t('reasons.assistantWorking')} onPress={() => setOpenings({ ...openings, seed: openings.seed + 1 })} className="self-end" data-testid="action-reroll">
                <IconDice5 className="size-icon-sm" aria-hidden />
                {t('hud.openings.reroll')}
              </Button>
            ) : null}
            {patterned ? (
              <>
                <TextField label={t('hud.openings.web')} value={webText} onChange={(next) => setOpenings({ ...openings, web: next })} {...webField} {...lengthField} className="col-start-1" inputTestId="action-web" errorTestId="action-web-error" />
                <TextField label={t('hud.openings.rim')} value={openings.rim} onChange={(next) => setOpenings({ ...openings, rim: next })} {...rimField} {...lengthField} inputTestId="action-rim" errorTestId="action-rim-error" />
              </>
            ) : null}
          </div>
          {patterned ? (
            <>
              <span className={fieldLabelClass}>{t('hud.openings.depth')}</span>
              <div className="flex items-start gap-2">
                <SegmentedControl
                  aria-label={t('hud.openings.depth')}
                  value={openings.deep === null ? 'through' : 'deep'}
                  options={[
                    { id: 'through', label: t('hud.openings.through'), testId: 'action-through' },
                    { id: 'deep', label: t('hud.openings.deep'), testId: 'action-deep' },
                  ]}
                  size="md"
                  onChange={(id) => setOpenings({ ...openings, deep: id === 'deep' ? String(Math.max(print.printer.layer, Math.round(behind * 5) / 10)).replace('.', decimal) : null })}
                  isDisabled={busy}
                  disabledReason={t('reasons.assistantWorking')}
                />
                {openings.deep !== null ? (
                  <TextField
                    aria-label={t('hud.openings.depth')}
                    value={openings.deep}
                    onChange={(next) => setOpenings({ ...openings, deep: next })}
                    error={cut ? undefined : t('field.range', { min: `${number.format(print.printer.layer)} mm`, max: `${number.format(behind)} mm` })}
                    hint={cut?.skin ? <span className="text-warning">{t('hud.openings.skin', { left: number.format(cut.skin.left), least: number.format(cut.skin.least) })}</span> : undefined}
                    {...lengthField}
                    className="flex-1"
                    inputTestId="action-depth"
                    errorTestId="action-depth-error"
                  />
                ) : null}
              </div>
            </>
          ) : null}
          <div className={start ? columnFoot : 'contents'}>
          {refusal ? (
            <p className="flex items-start gap-1 text-xs text-danger" role="status" data-testid="action-status" data-ok="false">
              <IconAlertCircle className="mt-px size-icon-sm shrink-0" aria-hidden />
              <span>{noteText(t, refusal, number)}</span>
            </p>
          ) : refused ? null : (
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
              isDisabled={busy || !action || !current?.ok}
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
          </div>
        </div>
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
