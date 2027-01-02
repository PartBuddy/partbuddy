import { IconArrowLeft, IconCapsuleHorizontal, IconCylinder, IconHexagon, IconNeedleThread, IconNote, IconNut, IconPaperclip, IconPrinter, IconSparkles, IconStack2, IconTypography, IconVectorBezier2, IconX } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { create } from 'zustand';

import { BLOCK_KINDS, type BlockKind } from '../../../shared/blocks';
import { MAX_NOTE_TEXT } from '../notes/NoteParts';
import { BOTH_PANELS_FROM, useLayout } from '../shell/layout';
import { useStudio, type BodyModel, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
import { CadIcon } from '../ui/CadIcon';
import { fieldLabelClass, SearchField } from '../ui/Field';
import { Tip } from '../ui/Tooltip';
import honeycombPicture from '../assets/tools/honeycomb.webp';
import logoPicture from '../assets/tools/logo.webp';
import voronoiPicture from '../assets/tools/voronoi.webp';
import type { ActionKind } from './actionKinds';
import { blockFace, BlockPanel } from './BlockPanel';
import { facePlace } from './facePosition';
import { holeDiameter } from './holeWall';
import { useLogoSpot } from './LogoPanel';
import { PartPanel } from './PartPanel';
import { printFaceOf, setPrintFace } from './PrintFaceButton';
import { ACTION_ICONS, ActionPanel, askedAction, forgetAsked, OPEN_ACTION_EVENT, useActionKinds } from './SelectionActions';
import { toolGroups, toolMatches, type ToolId } from './toolGroups';

/** Where the tools of what is picked stand: one face's in the project panel, all else in the dock; `reading` until a logo under the pick is known. */
type Place = 'column' | 'dock' | 'reading';
const usePlace = create<{ place: Place; back: (() => void) | null }>(() => ({ place: 'dock', back: null }));

/** Esc with the focus anywhere but in a field: an open tool goes back to the list first; false when none is open. */
export function leaveFaceTool(): boolean {
  const { back } = usePlace.getState();
  back?.();
  return back !== null;
}

/** Said by `ProjectPanel` alone, as a logo under the pick is asked of SolidCraft; everyone else reads `useToolPlace`. */
export function useSetToolPlace(): Place {
  const picks = useStudio((s) => s.selections);
  const elsewhere = useStudio((s) => s.viewMode === 'plate' || s.playback !== null);
  const logo = useLogoSpot(picks);
  const face = picks.length === 1 && picks[0]?.kind === 'face' && !elsewhere;
  // From face to face the column stays while the next pick's logo is asked for, with the form and what was typed in it.
  const before = usePlace((s) => s.place);
  const place: Place = !face || logo ? 'dock' : logo === undefined && before !== 'column' ? 'reading' : 'column';
  useLayoutEffect(() => {
    usePlace.setState({ place });
  }, [place]);
  return place;
}
export const useToolPlace = (): Place => usePlace((s) => s.place);

const PICTURES: Partial<Record<ToolId, string>> = { honeycomb: honeycombPicture, voronoi: voronoiPicture, logo: logoPicture };
const isBlock = (id: ToolId): id is ToolId & BlockKind => (BLOCK_KINDS as readonly string[]).includes(id);
const glyph = 'size-4 shrink-0 text-text-muted';
const ICONS: Partial<Record<ToolId, ReactNode>> = {
  logo: <IconVectorBezier2 className={glyph} aria-hidden />,
  text: <IconTypography className={glyph} aria-hidden />,
  screwHole: <CadIcon name="hole" className={glyph} />,
  tappedHole: <IconNeedleThread className={glyph} aria-hidden />,
  insertSeat: <IconNut className={glyph} aria-hidden />,
  nutTrap: <IconHexagon className={glyph} aria-hidden />,
  boss: <IconCylinder className={glyph} aria-hidden />,
  slot: <IconCapsuleHorizontal className={glyph} aria-hidden />,
  lip: <IconStack2 className={glyph} aria-hidden />,
  snapFit: <IconPaperclip className={glyph} aria-hidden />,
  part: <IconNut className={glyph} aria-hidden />,
  printFace: <IconPrinter className={glyph} aria-hidden />,
};
const iconOf = (id: ToolId): ReactNode => ICONS[id] ?? <span className="flex text-text-muted">{ACTION_ICONS[id as ActionKind]}</span>;

const focusable = 'outline-none focus-visible:focus-ring disabled:text-text-disabled';
const tileClass = `flex min-w-0 flex-col items-center gap-1 rounded-md border border-border bg-surface p-1 pb-2 text-sm text-text transition-colors hover:border-border-strong hover:bg-surface-hover pressed:bg-surface-pressed disabled:opacity-60 ${focusable}`;
const entryClass = `flex h-control-md min-w-0 items-center gap-2 rounded-sm px-2 text-left text-sm text-text transition-colors hover:bg-surface-hover pressed:bg-surface-pressed ${focusable}`;

/** The arrow keys go to the nearest tool that way; down from the search field comes to the first one. */
function moveAmongTools(event: KeyboardEvent<HTMLElement>): void {
  const way = { ArrowDown: [0, 1], ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowLeft: [-1, 0] }[event.key];
  const from = document.activeElement;
  if (!way || !(from instanceof HTMLElement)) return;
  const [dx = 0, dy = 0] = way;
  const typing = from.matches('input');
  if (typing && dy !== 1) return;
  const tools = [...event.currentTarget.querySelectorAll<HTMLElement>('button[data-tool]:not(:disabled)')];
  const at = from.getBoundingClientRect();
  const next = typing
    ? tools[0]
    : tools
        .map((tool) => {
          const to = tool.getBoundingClientRect();
          const [x, y] = [to.left - at.left, to.top - at.top];
          return { tool, along: x * dx + y * dy, aside: Math.abs(x * dy) + Math.abs(y * dx) };
        })
        // Sideways only within the row.
        .filter(({ along, aside }) => along > 4 && (dy !== 0 || aside < 4))
        .sort((a, b) => a.along - b.along || a.aside - b.aside)[0]?.tool;
  if (!next) return;
  event.preventDefault();
  next.focus();
}

/**
 * The tools of one picked face, in place of the project panel's content (decided 2027-01-01): every function in a list by
 * purpose, with a search that also takes a wish for the assistant; a click puts its form there instead.
 */
export function FaceTools({ bodies, picks, busy, assistantReady, onGhost, onAsk, onKeep, onDimension, dimension }: { bodies: BodyModel[]; picks: Pick[]; busy: boolean; assistantReady: boolean; onGhost: (ghost: Uint8Array | null, usedUp?: string | null) => void; onAsk: (words: string) => void; onKeep: (words: string) => Promise<boolean>; /** Whether the dimension's field shows, and with it its preview. */ onDimension: (shown: boolean) => void; dimension: ReactNode }) {
  const { t } = useTranslation();
  const select = useStudio((s) => s.select);
  const setTools = useLayout((s) => s.setTools);
  const actions = useActionKinds(bodies, picks);
  const at = blockFace(bodies, picks);
  const printFace = printFaceOf(bodies, picks);
  // A change asked for from the 3D view's menu opens here, also when the face was only just picked for it.
  const [chosen, setChosen] = useState<ToolId | null>(() => askedAction() as ToolId | null);
  const [words, setWords] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const left = useRef<ToolId | null>(null);
  useEffect(() => {
    forgetAsked();
    const open = (event: Event) => {
      forgetAsked();
      setChosen((event as CustomEvent<ActionKind>).detail as ToolId);
    };
    window.addEventListener(OPEN_ACTION_EVENT, open);
    return () => {
      window.removeEventListener(OPEN_ACTION_EVENT, open);
    };
  }, []);

  // The keyboard goes into the form that opens, and back in the list to where it left.
  useEffect(() => {
    if (chosen) {
      left.current = chosen;
      const form = root.current?.querySelector<HTMLElement>('[data-tool-form]');
      if (!form?.contains(document.activeElement)) form?.focus();
    } else if (left.current) {
      root.current?.querySelector<HTMLElement>(`[data-tool="${left.current}"]`)?.focus();
      left.current = null;
    }
  }, [chosen]);
  useLayoutEffect(() => {
    if (!chosen) return;
    usePlace.setState({
      back: () => {
        onGhost(null);
        setChosen(null);
      },
    });
    return () => {
      usePlace.setState({ back: null });
    };
  }, [chosen, onGhost]);
  const wish = words.trim();
  const dimensioned = !chosen && !wish;
  useEffect(() => {
    onDimension(dimensioned);
  }, [dimensioned, onDimension]);

  const [pick] = picks;
  const body = bodies[pick?.body ?? -1];
  const face = pick?.kind === 'face' ? body?.model.table.faces[pick.face] : undefined;
  if (!body || pick?.kind !== 'face' || !face) return null;

  const allowed = new Set<string>([...actions, ...(at ? BLOCK_KINDS.filter((kind) => !at.round || kind === 'text' || kind === 'logo') : []), ...(holeDiameter(bodies, picks) === null ? [] : ['part']), ...(printFace ? ['printFace'] : [])]);
  const name = (id: ToolId): string =>
    id === 'part' ? t('parts.action') : id === 'printFace' || id === 'lip' ? t(`hud.tools.${id}`) : isBlock(id) ? t(id === 'logo' || id === 'text' || id === 'screwHole' || id === 'insertSeat' ? `blocks.tiles.${id}` : `blocks.kinds.${id}`) : t(`hud.action.${id}`);
  const hint = (id: ToolId): string =>
    id === 'part' ? t('parts.hint') : id === 'printFace' ? t('printFace.hint') : isBlock(id) ? t(id === 'logo' || id === 'text' || id === 'screwHole' || id === 'insertSeat' ? `blocks.tileHints.${id}` : `hud.tools.hint.${id}`) : t(`hud.actionHint.${id}`, { body: body.name, tool: '' });

  const round = (value: number) => Math.round(value * 10) / 10;
  const size = face.planeNormal ? facePlace(body, pick.face, face.point, face.planeNormal).size : null;
  const where = size ? t('hud.tools.where', { name: body.name, across: round(size[0]), up: round(size[1]) }) : face.cylinder ? t('hud.tools.whereRound', { name: body.name, diameter: round(face.cylinder.radius * 2) }) : t('hud.tools.whereOther', { name: body.name, area: round(face.area) });

  const open = (id: ToolId) => {
    if (id === 'printFace') {
      if (printFace) setPrintFace(printFace, t);
      return;
    }
    setWords('');
    setChosen(id);
  };
  const back = () => {
    onGhost(null);
    setChosen(null);
  };

  const groups = toolGroups(allowed)
    .map(({ group, tools }) => ({ group, tools: wish ? tools.filter((id) => toolMatches(wish, name(id), hint(id))) : tools }))
    .filter(({ tools }) => tools.length > 0);
  const first = groups[0]?.tools[0];
  const keep = () => {
    void onKeep(wish).then((kept) => {
      if (kept) setWords('');
    });
  };
  const ask = () => {
    onAsk(wish);
    setWords('');
    // Where the tools took the chat's room it comes back, for the answer.
    if (window.innerWidth < BOTH_PANELS_FROM) setTools(false);
  };
  const waiting = busy ? t('reasons.assistantWorking') : undefined;

  const entry = (id: ToolId) => {
    const picture = PICTURES[id];
    const tile = picture !== undefined || id === 'text';
    return (
      <Tip key={id} label={hint(id)} placement="right">
        <AriaButton
          onPress={() => open(id)}
          isDisabled={busy}
          className={tile ? tileClass : entryClass}
          data-tool={id}
          data-testid={id === 'printFace' ? 'action-print-face' : id === 'part' ? 'action-part' : isBlock(id) ? `block-tile-${id}` : `action-${id}`}
        >
          {picture ? <img src={picture} alt="" className="aspect-[5/2] w-full object-contain" draggable={false} /> : tile ? <span className="flex aspect-[5/2] w-full items-center justify-center"><IconTypography className="size-7 text-accent" aria-hidden /></span> : iconOf(id)}
          <span className="truncate">{name(id)}</span>
        </AriaButton>
      </Tip>
    );
  };

  return (
    <div ref={root} role="region" aria-label={t('hud.dock')} className="flex min-h-0 flex-1 flex-col" data-testid="face-tools" data-tool-open={chosen ?? undefined}>
      <header className="flex min-h-titlebar shrink-0 items-center gap-1 border-b border-border py-2 pr-2 pl-3">
        {chosen ? (
          <IconButton label={t('hud.tools.back')} size="md" onPress={back} data-testid="face-tools-back">
            <IconArrowLeft className="size-icon" aria-hidden />
          </IconButton>
        ) : null}
        <div className="flex min-w-0 flex-1 flex-col" data-testid="selection-bar" data-kind="face">
          <h2 className="truncate font-display text-md font-semibold text-text">{chosen === 'honeycomb' || chosen === 'voronoi' ? t('hud.openings.title') : chosen ? name(chosen) : t('hud.wish')}</h2>
          <span className="truncate text-xs text-text-muted tabular-nums" data-testid="selected-face" data-name={face.name} title={where}>
            {where}
          </span>
        </div>
        <IconButton label={t('hud.tools.close')} size="md" onPress={() => select(null)} data-testid="face-tools-close">
          <IconX className="size-icon" aria-hidden />
        </IconButton>
      </header>
      {chosen ? (
        <div
          key={chosen}
          tabIndex={-1}
          data-tool-form
          className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 outline-none"
          // Esc goes back to the list; one in an open list or a field that takes it itself does not come this far.
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || event.defaultPrevented || (event.target as HTMLElement).closest('[role=combobox], [role=listbox], [role=option]')) return;
            event.preventDefault();
            event.stopPropagation();
            back();
          }}
        >
          {chosen === 'part' ? <PartPanel bodies={bodies} picks={picks} busy={busy} onClose={back} /> : isBlock(chosen) ? <BlockPanel bodies={bodies} picks={picks} busy={busy} onGhost={onGhost} start={chosen} onClose={back} /> : <ActionPanel bodies={bodies} picks={picks} busy={busy} onGhost={onGhost} start={chosen as ActionKind} onClose={back} />}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3" onKeyDown={moveAmongTools} data-testid="face-tools-list">
          <SearchField
            aria-label={t('hud.tools.search')}
            placeholder={t('hud.tools.search')}
            clearLabel={t('hud.tools.searchClear')}
            value={words}
            onChange={setWords}
            maxLength={MAX_NOTE_TEXT}
            inputTestId="hud-ask"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && wish) {
                event.preventDefault();
                if (busy) return;
                if (event.ctrlKey || event.metaKey) keep();
                else if (first) open(first);
                else if (assistantReady) ask();
              } else if (event.key === 'Escape' && !words) {
                // Keys typed in a field never reach the command that lets go of the face.
                event.preventDefault();
                select(null);
              } else if (event.key !== 'Escape') event.continuePropagation();
            }}
          />
          {waiting ? <p className="text-xs text-text-muted" role="status" data-testid="hud-actions-wait">{waiting}</p> : null}
          {wish ? null : dimension}
          {groups.map(({ group, tools }) => (
            <section key={group} aria-label={t(`hud.tools.group.${group}`)} className="flex flex-col gap-1" data-testid={`face-tools-${group}`}>
              <h3 className={fieldLabelClass}>{t(`hud.tools.group.${group}`)}</h3>
              <div className={`grid grid-cols-2 ${group === 'decorate' ? 'gap-2' : 'gap-x-1'}`}>{tools.map(entry)}</div>
            </section>
          ))}
          {wish ? (
            <section className="flex flex-col gap-1" data-testid="hud-wish">
              {groups.length === 0 ? <p className="text-xs text-text-muted" role="status">{t('hud.tools.none')}</p> : null}
              {(
                [
                  ['do', t('hud.tools.ask'), IconSparkles, ask, waiting ?? (assistantReady ? undefined : t('reasons.assistantNotReady'))],
                  ['note', t('hud.tools.note'), IconNote, keep, waiting],
                ] as const
              ).map(([id, label, Glyph, run, reason]) => (
                <Tip key={id} label={reason ?? label} placement="right">
                  <AriaButton onPress={run} isDisabled={reason !== undefined} className={entryClass} data-tool={id} data-testid={`hud-${id}`}>
                    <Glyph className={id === 'do' ? 'size-4 shrink-0 text-accent' : glyph} aria-hidden />
                    <span className="truncate">{label}</span>
                  </AriaButton>
                </Tip>
              ))}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
