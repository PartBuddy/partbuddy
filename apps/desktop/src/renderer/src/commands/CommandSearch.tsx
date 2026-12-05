import {
  IconApps,
  IconArrowBackUp,
  IconArrowForwardUp,
  IconArrowsSplit2,
  IconArrowUpRight,
  IconBox,
  IconChecklist,
  IconCube,
  IconDownload,
  IconExternalLink,
  IconEye,
  IconFile3d,
  IconFileImport,
  IconFilePlus,
  IconFolder,
  IconFolderOpen,
  IconFocusCentered,
  IconHelpCircle,
  IconHistory,
  IconHome,
  IconKeyboard,
  IconLayoutGrid,
  IconMaximize,
  IconMessage,
  IconPackageImport,
  IconPencil,
  IconPencilPlus,
  IconPerspective,
  IconPointer,
  IconPrinter,
  IconRuler2,
  IconSearch,
  IconSettings,
  IconShare,
  IconSlice,
  IconSparkles,
  IconStack2,
  IconTemplate,
  IconTool,
  IconTransform,
  IconVariable,
  IconX,
  type Icon,
} from '@tabler/icons-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Autocomplete, Dialog, Input, Menu, Modal, ModalOverlay, SearchField } from 'react-aria-components';

import type { DesignParameter, ProjectEntry } from '../../../shared/contract';
import { TEMPLATE_IDS } from '../../../shared/templates';
import { platform } from '../platform';
import { useProjectSwitch } from '../shell/projectSwitch';
import { SETTINGS } from '../shell/settingsIndex';
import { boxOf } from '../shell/StructurePanel';
import { labelOf } from '../shell/parameterRange';
import { useStudio } from '../state/store';
import { raisedOverlayClass, modalClass } from '../ui/Dialog';
import { KeyHint } from '../ui/KeyHint';
import { MenuItem, MenuSection } from '../ui/Menu';
import { offerKey, offers, type Offer } from './offers';
import { COMMANDS, type Command, type CommandId } from './registry';
import { keywordList, rank, readRecent, splitPrefix, withRecent, writeRecent, type SearchEntry } from './search';
import { commandState, runCommand, useCommand } from './useCommand';
import { useOfferLabel, useOfferState, useRunOffer } from './useOffers';

/** The check levels a "?" explains (concept section 5: "Was heißt TG?"). */
const HELP_TERMS = ['R', 'L', 'TG', 'SC', 'SL', 'PD'] as const;

const COMMAND_ICONS: Partial<Record<CommandId, Icon>> = {
  'app.newProject': IconFilePlus,
  'app.openProject': IconFolderOpen,
  'app.settings': IconSettings,
  'app.shortcuts': IconKeyboard,
  'app.commandSearch': IconSearch,
  'project.import': IconFileImport,
  'project.insert': IconPackageImport,
  'project.fromTemplate': IconTemplate,
  'design.undo': IconArrowBackUp,
  'design.redo': IconArrowForwardUp,
  'sketch.undo': IconArrowBackUp,
  'sketch.redo': IconArrowForwardUp,
  'design.versions': IconHistory,
  'design.openInSolidCraft': IconExternalLink,
  'export.3mf': IconStack2,
  'export.stl': IconFile3d,
  'export.step': IconCube,
  'export.share': IconShare,
  'print.check': IconChecklist,
  'view.fit': IconMaximize,
  'view.selection': IconFocusCentered,
  'view.iso': IconCube,
  'view.projection': IconPerspective,
  'view.dimensions': IconRuler2,
  'view.section': IconSlice,
  'view.explode': IconArrowsSplit2,
  'view.plate': IconLayoutGrid,
  'selection.clear': IconX,
  'assistant.describe': IconMessage,
  'assistant.sketch': IconPencilPlus,
};
const GROUP_ICONS: Record<Command['group'], Icon> = {
  app: IconApps,
  design: IconTool,
  view: IconEye,
  selection: IconPointer,
  structure: IconFolder,
  chat: IconMessage,
  sketch: IconPencil,
  home: IconHome,
  settings: IconSettings,
  forms: IconApps,
};
const OFFER_ICONS = { repair: IconTool, convert: IconTransform, ask: IconSparkles, slicer: IconPrinter, export: IconDownload, suggest: IconArrowUpRight } as const;

/** What the search lists: the commands a user runs, not the keys a field or the tree handles itself. */
const SEARCHED: Command<CommandId>[] = COMMANDS.filter((entry) => !entry.via && !entry.overviewAs && entry.id !== 'app.commandSearch');

type Section = 'fits' | 'recent' | 'commands' | 'settings' | 'projects' | 'model' | 'help';

interface Row extends SearchEntry {
  icon: Icon;
  /** The shown name, in the interface language only. */
  label: string;
  area: string;
  keys?: readonly string[] | undefined;
  description?: string | undefined;
  /** Why it cannot run now. */
  reason?: string | undefined;
  run: () => void;
}

/**
 * Ctrl+K (and Ctrl+Shift+P): every command, setting, project, template, body and parameter of the open project and
 * the help in one list (UI 2027, A8; concept section 5). Enter runs, Esc closes, the focus goes back where it was.
 */
export function CommandSearch() {
  const query = useStudio((s) => s.commandSearch);
  const setQuery = useStudio((s) => s.setCommandSearch);
  useCommand('app.commandSearch', () => {
    if (useStudio.getState().commandSearch === null) setQuery('');
  });
  return query === null ? null : <SearchDialog text={query} onText={setQuery} />;
}

function SearchDialog({ text, onText }: { text: string; onText: (text: string | null) => void }) {
  const { t, i18n } = useTranslation();
  const model = useStudio((s) => s.model);
  const connection = useStudio((s) => s.connection);
  const switchProject = useProjectSwitch();
  const offerState = useOfferState();
  const runOffer = useRunOffer(offerState.findingList);
  const offerLabel = useOfferLabel(offerState.findings);
  const [recent, setRecent] = useState(readRecent);
  const [projects, setProjects] = useState<{ list: ProjectEntry[]; current: string | null }>({ list: [], current: null });
  const [parameters, setParameters] = useState<DesignParameter[]>([]);
  const ready = model.status === 'ready';

  // Read once per opening: the projects, and the open design's parameters.
  useEffect(() => {
    let live = true;
    const api = platform().project;
    void Promise.all([api.list(), api.info()])
      .then(([list, info]) => {
        if (live) setProjects({ list, current: info?.folder ?? null });
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: the command search could not read the projects', error);
      });
    if (ready)
      void platform()
        .design.parameters()
        .then((list) => {
          if (live) setParameters(list);
        })
        .catch((error: unknown) => {
          console.warn('PartBuddy: the command search could not read the parameters', error);
        });
    return () => {
      live = false;
    };
  }, [ready]);

  const close = () => {
    onText(null);
  };
  /** Closes first, so the focus is back where it was before the command acts (a dialog it opens keeps its own). */
  const act = (id: string, run: () => void) => {
    const next = withRecent(recent, id);
    writeRecent(next);
    setRecent(next);
    close();
    setTimeout(run, 0);
  };

  const { prefix, query } = splitPrefix(text);
  const sections = (() => {
    const de = i18n.getFixedT('de');
    const en = i18n.getFixedT('en');
    const both = (key: string) => (i18n.language === 'de' ? [de(key), en(key)] : [en(key), de(key)]);
    const words = (key: string) => keywordList(de(key), en(key));
    const projectReason = connection.state !== 'connected' ? t('reasons.notConnected') : connection.engine !== 'headless' ? t('reasons.needsHeadless') : undefined;

    const commandRow = (entry: Command<CommandId>): Row => {
      const state = commandState(entry.id);
      return {
        id: `command:${entry.id}`,
        names: both(entry.label),
        keywords: words(entry.keywords),
        icon: COMMAND_ICONS[entry.id] ?? GROUP_ICONS[entry.group],
        label: t(entry.label),
        area: t(`settings.group.keys.${entry.group}`),
        keys: entry.keys[0],
        reason: state === true ? undefined : t(state),
        run: () => runCommand(entry.id),
      };
    };
    const commands = SEARCHED.map(commandRow);
    const settings: Row[] = SETTINGS.filter((entry) => !entry.id.startsWith('key.')).map((entry) => ({
      id: `setting:${entry.id}`,
      names: both(entry.label),
      keywords: [...(entry.keywords ? words(entry.keywords) : []), ...keywordList(...both(`settings.section.${entry.section}`))],
      icon: IconSettings,
      label: t(entry.label),
      area: `${t('commandSearch.area.settings')} › ${t(`settings.section.${entry.section}`)}`,
      run: () => {
        useStudio.getState().setSettingsSection(entry.section, entry.id);
      },
    }));
    const projectRows: Row[] = [
      ...projects.list.map((project) => ({
        id: `project:${project.folder}`,
        names: [project.name],
        keywords: [],
        icon: IconFolder,
        label: project.name,
        area: t('commandSearch.area.project'),
        reason: project.folder === projects.current ? undefined : projectReason,
        run: () => {
          if (project.folder === projects.current) useStudio.getState().setHomeOpen(false);
          else switchProject(() => platform().project.openFolder(project.folder));
        },
      })),
      ...TEMPLATE_IDS.map((id) => ({
        id: `template:${id}`,
        names: both(`home.templates.items.${id}.name`),
        keywords: keywordList(...both('commandSearch.templateWords')),
        icon: IconTemplate,
        label: t(`home.templates.items.${id}.name`),
        area: t('commandSearch.area.template'),
        reason: projectReason,
        run: () => {
          switchProject(() => platform().project.fromTemplate(id, t(`home.templates.items.${id}.name`)));
        },
      })),
    ];
    const modelRows: Row[] =
      model.status === 'ready'
        ? [
            ...model.structure.bodies.map((body) => ({
              id: `body:${body.name}`,
              names: [body.name],
              keywords: [],
              icon: IconBox,
              label: body.name,
              area: t('commandSearch.area.body'),
              run: () => {
                const now = useStudio.getState();
                now.setHomeOpen(false);
                now.selectInTree({ kind: 'body', name: body.name });
                if (now.model.status !== 'ready') return;
                const box = boxOf(now.model, { kind: 'body', name: body.name });
                if (box) now.requestFocus(box);
              },
            })),
            ...parameters.map((parameter) => {
              const label = labelOf(parameter.comment) || parameter.name;
              return {
                id: `param:${parameter.name}`,
                names: [label, parameter.name],
                keywords: [],
                icon: IconVariable,
                label,
                area: t('commandSearch.area.parameter'),
                run: () => {
                  useStudio.getState().setHomeOpen(false);
                  // shortcut: a folded parameter section has no row to focus; open it when users ask for that.
                  const row = document.querySelector<HTMLElement>(`[role="treeitem"][data-testid="parameter"][data-name="${CSS.escape(parameter.name)}"]`);
                  row?.scrollIntoView({ block: 'nearest' });
                  row?.focus();
                },
              };
            }),
          ]
        : [];
    const help: Row[] = HELP_TERMS.map((term) => ({
      id: `help:${term}`,
      names: [term, ...both(`commandSearch.help.${term}.name`)],
      keywords: keywordList(...both('commandSearch.helpWords')),
      icon: IconHelpCircle,
      label: t('commandSearch.help.question', { term }),
      description: `${t(`commandSearch.help.${term}.name`)}: ${t(`commandSearch.help.${term}.text`)}`,
      area: t('commandSearch.area.level'),
      run: () => {
        useStudio.getState().setNotice({ tone: 'info', text: `${term} · ${t(`commandSearch.help.${term}.name`)}: ${t(`commandSearch.help.${term}.text`)}` });
      },
    }));

    const fitRow = (offer: Offer): Row => {
      // The 3MF export is a command of its own: one row, not two (it asks first on a red light as well).
      const id = offer.kind === 'command' ? offer.id : offer.kind === 'export' ? 'export.3mf' : null;
      const entry = id ? SEARCHED.find((candidate) => candidate.id === id) : undefined;
      if (entry) return commandRow(entry);
      const Icon = offer.kind === 'command' ? IconSparkles : OFFER_ICONS[offer.kind];
      const label = offerLabel(offer);
      return { id: `offer:${offerKey(offer)}`, names: [label], keywords: [], icon: Icon, label, area: t('commandSearch.area.offer'), run: () => void runOffer(offer) };
    };
    const fits = offers(offerState, 'palette', (id) => commandState(id) === true).map(fitRow);

    const out: { id: Section; rows: Row[] }[] = [];
    const shown = new Set<string>();
    const add = (id: Section, rows: Row[], limit = rows.length) => {
      const fresh = rows.filter((row) => !shown.has(row.id)).slice(0, limit);
      for (const row of fresh) shown.add(row.id);
      if (fresh.length > 0) out.push({ id, rows: fresh });
    };
    // Without a query only what runs now; searching finds the locked ones too, with their reason.
    const pick = (rows: Row[], limit: number) => (query ? rank(rows, query, recent).slice(0, limit) : rows.filter((row) => row.reason === undefined).slice(0, limit));

    if (prefix === '?') {
      add('help', query ? rank(help, query) : help);
      return out;
    }
    if (prefix === '#') {
      add('model', query ? rank(modelRows, query) : modelRows);
      return out;
    }
    // ">" keeps the fitting commands only, not the other next steps.
    const fitting = prefix === '>' ? fits.filter((row) => row.id.startsWith('command:')) : fits;
    add('fits', query ? rank(fitting, query) : fitting);
    if (!query && prefix === '') {
      const all = [...commands, ...settings, ...projectRows, ...modelRows, ...help];
      add('recent', recent.flatMap((id) => all.filter((row) => row.id === id)), 8);
    }
    add('commands', pick(commands, query ? 12 : commands.length));
    if (prefix === '>' || !query) return out;
    add('settings', rank(settings, query).slice(0, 5));
    add('projects', rank(projectRows, query).slice(0, 5));
    add('model', rank(modelRows, query).slice(0, 6));
    add('help', rank(help, query).slice(0, 3));
    return out;
  })();

  const rowCount = sections.reduce((sum, section) => sum + section.rows.length, 0);

  /** Delete on a row of "Recent" takes it out of the list (concept section 5: one by one). */
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== 'Delete' || text !== '') return;
    // The row that shows as focused (`data-focused`). A pointer resting on a row focuses it without moving the input's
    // aria-activedescendant, which stays on the first row: Delete then hit "Fits the selection" (A10 CI, trace 05.12.2026).
    const active = event.currentTarget.getAttribute('aria-activedescendant');
    const row = event.currentTarget.closest('[data-testid="command-search"]')?.querySelector('[data-entry][data-focused="true"]') ?? (active ? document.getElementById(active) : null);
    const id = row?.getAttribute('data-entry');
    if (!id || row?.getAttribute('data-section') !== 'recent') return;
    event.preventDefault();
    const next = recent.filter((entry) => entry !== id);
    writeRecent(next);
    setRecent(next);
  };

  return (
    <ModalOverlay
      isOpen
      isDismissable
      onOpenChange={(open) => {
        if (!open) close();
      }}
      // Above every dialog, the first start included: Ctrl+K works over them and must not open beneath.
      className={raisedOverlayClass}
    >
      <Modal className={modalClass('lg')}>
        <Dialog aria-label={t('commandSearch.title')} className="flex max-h-dialog-max flex-col outline-none" data-testid="command-search">
          <Autocomplete inputValue={text} onInputChange={onText}>
            <SearchField aria-label={t('commandSearch.title')} autoFocus className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-3">
              <IconSearch className="size-icon shrink-0 text-text-subtle" aria-hidden />
              <Input
                placeholder={t('commandSearch.placeholder')}
                onKeyDown={onKeyDown}
                className="min-w-0 flex-1 bg-transparent text-lg text-text outline-none placeholder:text-text-subtle [&::-webkit-search-cancel-button]:hidden"
                data-testid="command-search-input"
              />
            </SearchField>
            <Menu
              aria-label={t('commandSearch.results')}
              renderEmptyState={() => (
                <p className="m-0 px-4 py-6 text-center text-sm text-text-muted" data-testid="command-search-empty">
                  {t('commandSearch.empty', { query })}
                </p>
              )}
              className="min-h-0 flex-1 overflow-auto p-1 outline-none"
              data-testid="command-search-results"
            >
              {sections.map((section) => (
                <MenuSection key={section.id} id={section.id} heading={t(`commandSearch.section.${section.id}`)}>
                  {section.rows.map((row) => (
                    <MenuItem
                      key={`${section.id}:${row.id}`}
                      id={`${section.id}:${row.id}`}
                      icon={<row.icon className="size-icon-sm" aria-hidden />}
                      label={row.label}
                      description={row.description}
                      detail={row.area}
                      keys={row.keys}
                      reason={row.reason}
                      onAction={() => {
                        act(row.id, row.run);
                      }}
                      testId="command-search-row"
                      data={{ entry: row.id, section: section.id }}
                    />
                  ))}
                </MenuSection>
              ))}
            </Menu>
          </Autocomplete>
          <footer className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-surface-sunken px-4 py-2 text-xs text-text-muted">
            <span className="sr-only" role="status">
              {t('commandSearch.count', { count: rowCount })}
            </span>
            <Hint keys={['up', 'down']} text={t('commandSearch.hint.choose')} />
            <Hint keys={['enter']} text={t('commandSearch.hint.run')} />
            <Hint keys={['esc']} text={t('commandSearch.hint.close')} />
            {text === '' && sections.some((section) => section.id === 'recent') ? <Hint keys={['del']} text={t('commandSearch.hint.forget')} /> : null}
            <span className="ml-auto flex items-center gap-3">
              <Hint keys={['>']} text={t('commandSearch.hint.commands')} />
              <Hint keys={['#']} text={t('commandSearch.hint.model')} />
              <Hint keys={['?']} text={t('commandSearch.hint.help')} />
            </span>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

function Hint({ keys, text }: { keys: readonly string[]; text: string }) {
  return (
    <span className="flex items-center gap-1">
      <KeyHint keys={keys} />
      {text}
    </span>
  );
}
