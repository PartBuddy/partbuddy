import { IconAlertTriangle, IconCheck, IconLoader2, IconSearch } from '@tabler/icons-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import type { ConnectionStatus } from '../../../shared/contract';
import { AgentChip } from '../assistant/AgentChip';
import { PrintCheckChip } from '../print/PrintCheckChip';
import { platform } from '../platform';
import { TextTip, Tip, tipTextClass } from '../ui/Tooltip';
import { useStudio } from '../state/store';
import { barGroup } from './barGroup';
import { BrandMark } from './BrandMark';
import { hexColor } from './hexColor';
import { DesignActions } from './DesignActions';
import { ProjectMenu } from './ProjectMenu';
import { SettingsMenu } from './SettingsMenu';
import { pressable } from '../ui/Button';
import { fieldBox } from '../ui/Field';
import { KeyHint } from '../ui/KeyHint';

const group = `${barGroup} shrink-0 gap-1 before:mx-1`;

/**
 * Colours the system's window buttons like the title bar, from the design tokens, now and on
 * every theme change (the main process cannot read CSS).
 */
function useWindowButtonColors(): void {
  useEffect(() => {
    const report = () => {
      const style = getComputedStyle(document.documentElement);
      const read = (name: string) => style.getPropertyValue(name).trim();
      const height = Number.parseInt(read('--cs-titlebar-height'), 10);
      const color = hexColor(read('--cs-color-surface'));
      const symbolColor = hexColor(read('--cs-color-text'));
      if (!Number.isInteger(height) || !color || !symbolColor) return;
      // One pixel less, so the bar's bottom border stays visible under the buttons.
      void platform().window.setTitleBarColors({ color, symbolColor, height: height - 1 });
    };
    report();
    const query = matchMedia('(prefers-color-scheme: dark)');
    const changed = () => {
      requestAnimationFrame(report);
    };
    query.addEventListener('change', changed);
    return () => {
      query.removeEventListener('change', changed);
    };
  }, []);
}

/**
 * The title bar after the target picture (UI 2027, A11): logo | project, versions | undo, redo, save state, then on
 * the right the print check, export, the command search, the assistant (A15b) and the settings; the system's window
 * buttons beside it. The start page is no project: logo, search and settings only (usability U-11, audit A-14); its
 * own assistant card says how the assistant stands, as the click dummy's start page has no assistant menu. The
 * connection sits in the status bar.
 */
export function TitleBar() {
  useWindowButtonColors();
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const model = useStudio((s) => s.model);
  const homeOpen = useStudio((s) => s.homeOpen);
  const setHomeOpen = useStudio((s) => s.setHomeOpen);
  // SolidCraft calls a design "Untitled" until it is saved under a name; PartBuddy names it after
  // its first body on the first autosave (UI upgrade, 2026-11-04).
  const untitled = model.status === 'ready' && (model.designName.trim() === '' || model.designName === 'Untitled');
  const designName = model.status !== 'ready' ? t('app.noDesign') : untitled ? t('app.untitled') : model.designName;

  return (
    <header className="title-bar @container flex h-titlebar shrink-0 items-center gap-1 border-b border-border bg-surface text-md select-none" data-testid="title-bar">
      {/* The logo opens the start page with the projects (B3) and closes it again. */}
      <Tip label={homeOpen ? t('home.close') : t('home.open')} placement="bottom">
        <AriaButton
          onPress={() => {
            setHomeOpen(!homeOpen);
          }}
          // The visible name starts the accessible one (WCAG 2.5.3).
          aria-label={`${t('app.name')}, ${homeOpen ? t('home.close') : t('home.open')}`}
          aria-pressed={homeOpen}
          className={`flex h-control-md shrink-0 items-center gap-2 rounded-md px-2 hover:bg-surface-hover pressed:bg-surface-pressed aria-pressed:bg-surface-pressed ${pressable}`}
          data-testid="home-button"
        >
          <BrandMark />
          <span className="font-display text-lg font-semibold text-text @max-4xl:sr-only">{t('app.name')}</span>
        </AriaButton>
      </Tip>
      {homeOpen ? (
        <>
          <span aria-hidden className="flex-1" />
          <CommandSearchField />
          <SettingsMenu />
        </>
      ) : (
        <DesignActions>
          {({ versions, history, exporting }) => (
            <>
              {/* The project keeps its name up to a width of its own; the search gives way first (A15b: the assistant joined the bar). */}
              <nav aria-label={t('app.design')} className={`${barGroup} shrink-0 gap-1 before:mx-1`}>
                <ProjectMenu designName={designName} />
                {versions}
              </nav>
              <div className={group}>
                {history}
                {model.status === 'ready' && connection.save ? <SaveState state={connection.save} /> : null}
              </div>
              <span aria-hidden className="flex-1" />
              <PrintCheckChip />
              {exporting}
              <CommandSearchField />
              <AgentChip />
              <SettingsMenu />
            </>
          )}
        </DesignActions>
      )}
    </header>
  );
}

/** Looks like a search field and opens the command search (A8), as Ctrl+K does; the focus comes back here. */
function CommandSearchField() {
  const { t } = useTranslation();
  const open = useStudio((s) => s.commandSearch !== null);
  const setCommandSearch = useStudio((s) => s.setCommandSearch);
  return (
    // The slot takes the room the bar leaves, the field inside only what it shows: by the slot's width the words, the
    // short word, the keys, the icon alone (A17 rests: at 1024 a 75-px field held only its icon). Never narrower than
    // the icon with even padding (A17 review). The steps fit the wider of the German and English words and keys.
    <span className="flex min-w-[calc(var(--spacing-icon)+1rem+2px)] shrink basis-search justify-end @container/search @max-5xl:basis-[6rem]">
      {/* Once its words and keys give way, the tooltip still names it and its keys, like the other buttons of the bar. */}
      <Tip label={t('commandSearch.field')} command="app.commandSearch" placement="bottom">
        <AriaButton
          onPress={() => {
            setCommandSearch('');
          }}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-keyshortcuts="Control+K"
          className={`flex h-control-md w-full max-w-full items-center gap-2 px-2 text-sm @max-[10.5rem]/search:w-auto ${fieldBox}`}
          data-testid="command-search-field"
        >
          <IconSearch className="size-icon shrink-0 text-text-subtle" aria-hidden />
          {/* The name from content, not aria-label: an aria-label left the visible short word or keys outside the name
              (axe label-content-name-mismatch, WCAG 2.5.3). What shows below is the same words, short, or gone. */}
          <span className="sr-only">{t('commandSearch.field')}</span>
          {/* Whole or not at all, should a font run wider than the steps: placed from the right, the words wrap onto
              the hidden second line first, the keys after them (A17 review). */}
          <span aria-hidden className="flex h-[1lh] min-w-0 flex-1 flex-row-reverse flex-wrap items-center overflow-hidden @max-[6rem]/search:hidden">
            {/* A full line high, so what wraps lands below the clip instead of on an empty first line. */}
            <span className="h-[1lh] w-0" />
            <span className="shrink-0" data-testid="command-search-keys">
              <KeyHint command="app.commandSearch" />
            </span>
            <span className="mr-auto whitespace-nowrap pr-2 text-left text-text-subtle @max-[17.5rem]/search:hidden" data-testid="command-search-words">
              {t('commandSearch.field')}
            </span>
            <span className="mr-auto whitespace-nowrap pr-2 text-left text-text-subtle @max-[10.5rem]/search:hidden @min-[17.5rem]/search:hidden" data-testid="command-search-short">
              {t('commandSearch.short')}
            </span>
          </span>
        </AriaButton>
      </Tip>
    </span>
  );
}

/**
 * Whether the design PartBuddy runs without a window is saved; it saves after every change. Not saved says why on
 * hover and focus; the next change saves again (there is no way to save on demand). Its words stay longer than those of the
 * versions; only on the narrowest bar "Saved" keeps just its tick, "Not saved" stays in words.
 */
function SaveState({ state }: { state: NonNullable<ConnectionStatus['save']> }) {
  const { t } = useTranslation();
  const icon =
    state === 'saving' ? (
      <IconLoader2 className="size-icon animate-spin motion-reduce:animate-none" aria-hidden />
    ) : state === 'saved' ? (
      <IconCheck className="size-icon" aria-hidden />
    ) : (
      <IconAlertTriangle className="size-icon text-warning" aria-hidden />
    );
  return (
    <TextTip label={t(state === 'failed' ? 'app.save.failedHint' : 'app.save.hint')} placement="bottom">
      <span
        role="status"
        className={`ml-2 flex shrink-0 items-center gap-1 ${state === 'failed' ? 'text-warning' : 'text-text-muted'} ${tipTextClass}`}
        data-testid="save-state"
        data-state={state}
      >
        {icon}
        <span className={state === 'failed' ? undefined : '@max-3xl:sr-only'}>{t(`app.save.${state}`)}</span>
      </span>
    </TextTip>
  );
}
