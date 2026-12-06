import { IconRefresh } from '@tabler/icons-react';
import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useStudio } from '../state/store';
import { hintText, SETTINGS, settingById, type SettingEntry } from './settingsIndex';

/** The id of a setting's name, for the control that it names. */
export const labelId = (id: string) => `setting-${id}-label`;

/**
 * While the settings are searched: the options found and the query. The sections render as usual, but only the rows
 * found and their groups show, so a hit is changed right in the results (click dummy, A14 open point).
 */
export const SettingsFilter = createContext<{ ids: ReadonlySet<string>; query: string } | null>(null);

/**
 * A name with the words of the query in bold, as the command search marks its hits.
 * shortcut: matches letter for letter, so "uber" finds "Über" but leaves it plain; fold like `searchSettings` if that shows.
 */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const lower = text.toLocaleLowerCase();
  const bold = new Array<boolean>(text.length).fill(false);
  for (const word of words) for (let at = lower.indexOf(word); at >= 0; at = lower.indexOf(word, at + 1)) bold.fill(true, at, at + word.length);
  const parts: ReactNode[] = [];
  for (let from = 0; from < text.length; ) {
    let to = from;
    while (to < text.length && bold[to] === bold[from]) to++;
    parts.push(bold[from] ? <b key={from} className="font-semibold" data-testid="setting-match">{text.slice(from, to)}</b> : text.slice(from, to));
    from = to;
  }
  return <>{parts}</>;
}

/** Scrolls to, focuses and briefly highlights the option the settings were opened at. */
export function useHighlight(ids: readonly string[]) {
  const target = useStudio((s) => s.settingsOption);
  const ref = useRef<HTMLDivElement>(null);
  const hit = target !== null && ids.includes(target);
  useEffect(() => {
    if (!hit) return;
    const node = ref.current;
    // The control may still be loading, and the dialog moves focus to itself when it opens: try each frame for a moment.
    let tries = 0;
    let frame = 0;
    const reach = () => {
      const control = node?.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled]), a[href]');
      node?.scrollIntoView({ block: 'center' });
      if (control) control.focus({ preventScroll: true });
      if ((!control || document.activeElement !== control) && tries++ < 30) frame = requestAnimationFrame(reach);
    };
    frame = requestAnimationFrame(reach);
    const timer = window.setTimeout(() => {
      useStudio.setState({ settingsOption: null });
    }, 2000);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [hit]);
  return { ref, hit };
}

function entryOf(id: string): SettingEntry {
  const entry = settingById(id);
  if (!entry) throw new Error(`unknown setting ${id}`);
  return entry;
}

/**
 * One row of a card (target picture `einstellungen.webp`): the name and its help text from the settings index, a
 * note if it needs a restart, and the control right beside them (`row`) or below them (`block`).
 */
export function Setting({ id, layout = 'row', hint = true, children }: { id: string; layout?: 'row' | 'block'; hint?: boolean; children: ReactNode }) {
  const { t } = useTranslation();
  const entry = entryOf(id);
  const { ref, hit } = useHighlight([id]);
  const filter = useContext(SettingsFilter);
  if (filter && !filter.ids.has(id)) return null;
  return (
    <div
      ref={ref}
      id={`setting-${id}`}
      data-setting={id}
      data-highlighted={hit || undefined}
      className={`scroll-m-4 px-4 py-3 transition-shadow data-[highlighted]:ring-2 data-[highlighted]:ring-accent data-[highlighted]:ring-inset ${layout === 'row' ? 'flex flex-wrap items-center justify-between gap-x-6 gap-y-2' : 'flex flex-col gap-3'}`}
    >
      <div className={`flex min-w-0 flex-col gap-hairline ${layout === 'row' ? 'flex-1 basis-text-max' : ''}`}>
        <span className="flex flex-wrap items-center gap-2">
          <span id={labelId(id)} className="text-md font-medium text-text">
            {filter ? <Marked text={t(entry.label)} query={filter.query} /> : t(entry.label)}
          </span>
          {/* When it applies, as a note beside the name rather than a sentence in the help (A14). */}
          {entry.applies ? (
            <span className="inline-flex items-center gap-1 rounded-sm bg-surface-sunken px-1 text-xs text-text-muted" data-testid={`setting-${id}-${entry.applies}`}>
              <IconRefresh className="size-icon-sm" aria-hidden />
              {entry.applies === 'restart' ? t('settings.restartNote') : t(`settings.appliesNote.${entry.applies}`)}
            </span>
          ) : null}
        </span>
        {entry.hint && hint ? (
          <p className="max-w-chat-max text-sm text-text-muted">
            {filter ? <Marked text={hintText(entry, (key, values) => t(key, values))} query={filter.query} /> : hintText(entry, (key, values) => t(key, values))}
          </p>
        ) : null}
      </div>
      {layout === 'row' ? <div className="flex shrink-0 items-center">{children}</div> : children}
    </div>
  );
}

/** A titled group of a section as one card of rows; `hint` says once what holds for all of them. */
export function Group({ id, hint, children }: { id: string; hint?: string; children: ReactNode }) {
  const { t } = useTranslation();
  const filter = useContext(SettingsFilter);
  // While searching only a group with a hit shows, named with its section, as the hits come from all of them.
  const found = filter ? SETTINGS.find((entry) => entry.group === id && filter.ids.has(entry.id)) : undefined;
  if (filter && !found) return null;
  return (
    <section aria-labelledby={`settings-group-${id}`} className="flex flex-col gap-2">
      <div className="flex flex-col gap-hairline px-1">
        <h3 id={`settings-group-${id}`} className="text-md font-semibold text-text">
          {found ? <span className="font-normal text-text-muted">{t(`settings.section.${found.section}`)} › </span> : null}
          {t(`settings.group.${id}`)}
        </h3>
        {hint ? <p className="max-w-chat-max text-sm text-text-muted">{hint}</p> : null}
      </div>
      <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">{children}</div>
    </section>
  );
}
