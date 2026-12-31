import {
  IconAlertCircle,
  IconAlertTriangle,
  IconArrowsSort,
  IconCircleCheckFilled,
  IconCircleDashed,
  IconCopy,
  IconCube,
  IconDots,
  IconFileExport,
  IconFileImport,
  IconFilePlus,
  IconFolderOpen,
  IconFolders,
  IconFolderSearch,
  IconLayoutGrid,
  IconList,
  IconPencil,
  IconSortAscending,
  IconSortAscendingLetters,
  IconSortDescending,
  IconSortDescendingLetters,
  IconSparkles,
  IconStack2,
  IconStar,
  IconStarFilled,
  IconTags,
  IconTrash,
} from '@tabler/icons-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Heading, ToggleButton, ToggleButtonGroup } from 'react-aria-components';

import type { ProjectEntry, ProjectInfo, TrashEntry } from '../../../shared/contract';
import { TEMPLATE_IDS, type TemplateId } from '../../../shared/templates';
import { selectedStatus, useAssistant } from '../assistant/store';
import { askOnNextDesign } from '../assistant/useAssistantBridge';
import type { CommandId } from '../commands/registry';
import { useCommand } from '../commands/useCommand';
import { platform, revealKey } from '../platform';
import { useFileImport } from '../shell/fileImport';
import { exportProject, RenameDialog, trashProject } from '../shell/ProjectMenu';
import { useProjectSwitch } from '../shell/projectSwitch';
import { useStudio } from '../state/store';
import { Button, IconButton, IconToggle, pressable } from '../ui/Button';
import { SegmentedControl, Select } from '../ui/Choice';
import { rawMessage, failureNotice } from '../ui/failure';
import { badgeClass, Busy, EmptyState, ErrorState, Skeleton } from '../ui/Feedback';
import { SearchField, TextField } from '../ui/Field';
import { ContextMenu, MenuItem, MenuSection, useContextMenu, type ContextMenuHandle } from '../ui/Menu';
import { Tip } from '../ui/Tooltip';
import { TagsDialog } from './TagsDialog';
import { TrashSection } from './TrashSection';
import { matching, PROJECT_SORTS, relativeTime, sortProjects, tagsOf, tileStep, type ProjectSort } from './projectTiles';
import hingedBox from './templates/hingedBox.png';
import housing from './templates/housing.png';
import sign from './templates/sign.png';
import slideStop from './templates/slideStop.png';
import wallHolder from './templates/wallHolder.png';

/** Pictures of the templates, rendered by SolidCraft (tools/templates/render-previews.mjs). */
const TEMPLATE_PICTURES: Record<TemplateId, string> = { hingedBox, slideStop, housing, sign, wallHolder };

/** The tiles' grid; the loading skeleton has the same. */
const TILE_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(var(--cs-size-tile),1fr))] gap-3';
/** A section of the start page (target picture `start.webp`): a framed surface on the canvas. */
const CARD = 'flex flex-col gap-3 rounded-lg border border-border bg-surface p-4';
const CARD_TITLE = 'flex items-center gap-2 text-lg font-semibold text-text';
/**
 * "All" and "Favourites": a filter in the toolbar's height, chosen in a neutral fill, not the accent (target picture
 * review: one accent per view; click dummy).
 */
const FILTER_CLASS =
  'inline-flex h-control-md items-center gap-1 rounded-md px-3 text-md text-text-muted hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed ' +
  `selected:bg-surface-sunken selected:font-semibold selected:text-text ${pressable}`;

const LAYOUTS = ['grid', 'list'] as const;
type Layout = (typeof LAYOUTS)[number];
const FILTERS = ['all', 'favorites'] as const;
type Filter = (typeof FILTERS)[number];
/** The tag filter's "all tags". */
const ANY_TAG = '*';

/** The start page's choices (order, direction, grid or list), kept in the renderer's localStorage (P1). */
const SORT_KEY = 'partbuddy.home.sort';
const REVERSED_KEY = 'partbuddy.homeSortReversed';
const LAYOUT_KEY = 'partbuddy.home.layout';
function stored<T extends string>(key: string, values: readonly T[], fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return values.find((item) => item === value) ?? fallback;
  } catch {
    return fallback;
  }
}
function keep(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Without storage the choice is only kept until the window closes.
  }
}

/**
 * The start page (B3, rebuilt after the target picture in UI 2027, A12): the project actions, the question "What do
 * you want to build?" that starts a project with the assistant, the projects as tiles or a list with search, order and
 * favourites, the templates, and the recycle bin. The logo in the title bar opens it over the work area, which stays
 * as it is underneath; Escape or the open project's tile goes back.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const projectsChanged = useStudio((s) => s.projectsChanged);
  const setHomeOpen = useStudio((s) => s.setHomeOpen);
  const run = useProjectSwitch();
  // The template SolidCraft is building: its tile says so, and the others wait (audit P-02).
  const [building, setBuilding] = useState<TemplateId | null>(null);
  // The project being opened: its tile says so.
  const [opening, setOpening] = useState<string | null>(null);
  // Seconds since the build began, under the tiles beside "Cancel" (HO-060): SolidCraft says nothing on the way, so time it is.
  const [buildSeconds, setBuildSeconds] = useState(0);
  useEffect(() => {
    if (building === null) return;
    const started = Date.now();
    const timer = setInterval(() => setBuildSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => {
      clearInterval(timer);
      setBuildSeconds(0);
    };
  }, [building]);
  const { asProject } = useFileImport();
  const [projects, setProjects] = useState<ProjectEntry[] | null>(null);
  // The list could not be read: say so instead of greeting with "your first part" (UI 2027, A0).
  const [loadError, setLoadError] = useState<string | null>(null);
  // The folder that could not be read, named in the notice so it can be checked.
  const [failedFolder, setFailedFolder] = useState<string | null>(null);
  const [current, setCurrent] = useState<ProjectInfo>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ProjectSort>(() => stored(SORT_KEY, PROJECT_SORTS, 'modified'));
  const [reversed, setReversed] = useState(() => stored(REVERSED_KEY, ['0', '1'], '0') === '1');
  const [layout, setLayout] = useState<Layout>(() => stored(LAYOUT_KEY, LAYOUTS, 'grid'));
  const [filter, setFilter] = useState<Filter>('all');
  const [dialog, setDialog] = useState<{ kind: 'rename' | 'tags'; project: ProjectEntry } | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [trash, setTrash] = useState<TrashEntry[]>([]);
  const [trashOpen, setTrashOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const questionField = useRef<HTMLInputElement>(null);
  const agent = useAssistant((s) => selectedStatus(s.state).state);
  const ready = connection.state === 'connected' && connection.engine === 'headless';
  const notReady = connection.state === 'connected' ? t('reasons.needsHeadless') : t('reasons.notConnected');
  // The question needs a project (SolidCraft) and an assistant that can answer (A12).
  const needsSetup = ready && agent !== 'ready' && agent !== 'busy' && agent !== 'checking';
  const askReason = !ready ? notReady : agent === 'ready' || agent === 'busy' ? undefined : needsSetup ? t('reasons.assistantSetup') : t('reasons.assistantNotReady');
  const api = platform().project;

  const [loads, setLoads] = useState(0);
  const reload = useCallback(() => {
    setLoads((count) => count + 1);
  }, []);
  useEffect(() => {
    let live = true;
    void Promise.all([api.list(), api.info(), api.trashList().catch(() => [])])
      .then(([list, info, deleted]) => {
        if (!live) return;
        setNow(Date.now());
        setProjects(list);
        setLoadError(null);
        setCurrent(info);
        setTrash(deleted);
        if (deleted.length === 0) setTrashOpen(false);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: the project list could not be read', error);
        if (!live) return;
        setProjects([]);
        setLoadError(rawMessage(error));
        void platform()
          .settings.general()
          .then((general) => {
            if (live) setFailedFolder(general.projectsFolder);
          })
          .catch(() => undefined);
      });
    return () => {
      live = false;
    };
  // A rename of the open project returns before SolidCraft has reopened it: load again with its new document.
  }, [api, loads, connection.documentId, projectsChanged]);
  const failed = (error: unknown) => {
    useStudio.getState().setNotice(failureNotice(error, t));
  };
  const act = (project: ProjectEntry, action: string) => {
    if (action === 'open') openProject(project);
    else if (action === 'rename' || action === 'tags') setDialog({ kind: action, project });
    else if (action === 'trash') trashProject(project.folder, project.name, t, reload);
    else if (action === 'duplicate')
      void api.duplicate(project.folder).then(() => {
        reload();
        useStudio.getState().setNotice({ tone: 'success', text: t('home.duplicated', { name: project.name }) });
      }, failed);
    else if (action === 'reveal') void api.reveal(project.folder).catch(failed);
    else if (action === 'export') exportProject(api.exportPackage(project.folder), t);
  };

  useCommand('home.close', () => {
    setHomeOpen(false);
  });
  // Ctrl+F goes to the search, as in Explorer (HO-002).
  const searchRef = useRef<HTMLInputElement>(null);
  useCommand('home.find', () => {
    searchRef.current?.focus();
    searchRef.current?.select();
  });

  const tags = useMemo(() => tagsOf(projects ?? [], i18n.language), [projects, i18n.language]);
  // Names run A to Z, dates newest first; reversed the other way.
  const OrderIcon = (sort === 'name') !== reversed ? (sort === 'name' ? IconSortAscendingLetters : IconSortAscending) : sort === 'name' ? IconSortDescendingLetters : IconSortDescending;
  const shown = useMemo(() => {
    const kept = (projects ?? []).filter(
      (project) => (filter === 'all' || project.favorite) && (tag === null || project.tags.some((own) => own.toLocaleLowerCase() === tag.toLocaleLowerCase())),
    );
    return sortProjects(matching(kept, query), sort, i18n.language, reversed);
  }, [projects, query, sort, tag, filter, reversed, i18n.language]);
  // The search narrows the templates too (audit A-16).
  const templates = useMemo(() => {
    const words = query.trim().toLocaleLowerCase(i18n.language);
    if (!words) return TEMPLATE_IDS;
    return TEMPLATE_IDS.filter((id) => `${t(`home.templates.items.${id}.name`)} ${t(`home.templates.items.${id}.body`)}`.toLocaleLowerCase(i18n.language).includes(words));
  }, [query, t, i18n.language]);
  const favorite = (project: ProjectEntry, next: boolean) => {
    void api.setMeta(project.folder, { favorite: next }).then(reload, failed);
  };
  const openProject = (project: ProjectEntry) => {
    if (current && current.folder === project.folder) {
      setHomeOpen(false);
      return;
    }
    run(() => {
      setOpening(project.folder);
      return api.openFolder(project.folder).finally(() => {
        setOpening(null);
      });
    });
  };
  // A new project whose first message is the question; it goes once the project's conversation is loaded. Pressed
  // with nothing typed, the button leads to the field.
  const ask = () => {
    if (askReason) return;
    const text = question.trim();
    if (!text) {
      questionField.current?.focus();
      return;
    }
    askOnNextDesign(text);
    run(() =>
      api.create().catch((error: unknown) => {
        askOnNextDesign(null);
        throw error;
      }),
    );
  };

  let list: ReactNode;
  if (projects === null) list = <Skeleton label={t('home.loading')} rows={4} tiles={layout === 'grid'} testId="home-loading" />;
  else if (loadError !== null)
    list = (
      <ErrorState
        text={failedFolder ? t('home.loadFailedIn', { folder: failedFolder }) : t('home.loadFailed')}
        detail={loadError || undefined}
        onRetry={reload}
        action={
          <Button size="sm" onPress={() => useStudio.getState().setSettingsSection('general', 'projectsFolder')} data-testid="home-load-folder">
            {t('home.loadFailedFolder')}
          </Button>
        }
        testId="home-load-failed"
      />
    );
  else if (projects.length === 0)
    list = (
      <EmptyState
        icon={<IconSparkles className="size-control-md" stroke={1.5} aria-hidden />}
        title={t('home.emptyTitle')}
        body={t('home.emptyBody')}
        // The way to a first part for someone new: the question above, ready to type (usability U-06). While it is
        // locked the notice above says why, and the templates below remain.
        action={
          askReason ? undefined : (
            <Button className="mt-2" onPress={() => questionField.current?.focus()} data-testid="home-describe">
              <IconSparkles className="size-icon-sm" aria-hidden />
              {t('home.describe')}
            </Button>
          )
        }
        testId="home-empty"
      />
    );
  else if (shown.length === 0)
    list = (
      <div className="flex flex-col items-center gap-2 py-5 text-center" role="status" data-testid="home-no-match">
        <p className="text-sm text-text-muted">{query.trim() ? t('home.noMatch', { query }) : t('home.noFavorites')}</p>
        {query.trim() ? (
          <Button size="sm" onPress={() => setQuery('')} data-testid="home-no-match-clear">
            {t('home.searchClear')}
          </Button>
        ) : null}
      </div>
    );
  else
    list = (
      <ul
        aria-label={t('home.list', { count: shown.length })}
        className={layout === 'grid' ? TILE_GRID : 'flex flex-col gap-1'}
        // The arrow keys move between the tiles, Up and Down by rows (A12); Tab still reaches star and menu.
        onKeyDown={(event) => {
          if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
          const tiles = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-testid="home-tile"]')];
          const to = tileStep(
            tiles.map((tile) => tile.getBoundingClientRect()),
            tiles.indexOf(event.target as HTMLElement),
            event.key,
          );
          if (to === null) return;
          event.preventDefault();
          tiles[to]?.focus();
        }}
        data-testid="home-projects"
        data-layout={layout}
      >
        {shown.map((project) => (
          <TileItem
            key={project.folder}
            project={project}
            list={layout === 'list'}
            open={current?.folder === project.folder}
            opening={opening === project.folder}
            ready={ready}
            reason={notReady}
            when={relativeTime(project.modified, now, i18n.language) ?? t('home.justNow')}
            onOpen={() => {
              openProject(project);
            }}
            onFavorite={(next) => {
              favorite(project, next);
            }}
            onAction={(action) => {
              act(project, action);
            }}
          />
        ))}
      </ul>
    );

  return (
    <section aria-labelledby="home-title" className="absolute inset-0 z-5 animate-fade-in overflow-y-auto bg-canvas" data-testid="home-page">
      <div className="flex flex-col gap-4 p-5">
        <Heading id="home-title" level={1} className="sr-only">
          {t('home.heading')}
        </Heading>
        {/* Plain buttons, no ribbon with group names: enough for a start page (target picture review). */}
        <nav aria-label={t('home.bar')} className="flex flex-wrap items-center gap-1">
          <Button variant="quiet" tooltip={t('project.new')} command="app.newProject" isDisabled={!ready} disabledReason={notReady} onPress={() => run(() => api.create())} data-testid="home-new">
            <IconFilePlus className="size-icon" aria-hidden />
            {t('project.new')}
          </Button>
          <Button variant="quiet" tooltip={t('project.open')} command="app.openProject" isDisabled={!ready} disabledReason={notReady} onPress={() => run(() => api.open())} data-testid="home-open">
            <IconFolderOpen className="size-icon" aria-hidden />
            {t('project.open')}
          </Button>
          <Button variant="quiet" isDisabled={!ready} disabledReason={notReady} onPress={() => asProject()} data-testid="home-import">
            <IconFileImport className="size-icon" aria-hidden />
            {t('home.import')}
          </Button>
          <Button
            variant="quiet"
            className="ml-auto"
            isDisabled={trash.length === 0}
            disabledReason={projects === null || loadError !== null ? t('reasons.notNow') : t('reasons.trashEmpty')}
            aria-expanded={trashOpen && trash.length > 0}
            aria-controls="home-trash"
            onPress={() => {
              setTrashOpen(!trashOpen);
              // The section sits below the templates: brought into view as it opens.
              if (!trashOpen) requestAnimationFrame(() => document.getElementById('home-trash')?.scrollIntoView({ block: 'nearest' }));
            }}
            data-testid="home-trash-toggle"
          >
            <IconTrash className="size-icon" aria-hidden />
            <span className="tabular-nums">{t('home.trashButton', { count: trash.length })}</span>
          </Button>
        </nav>

        <HomeConnection />

        <section aria-labelledby="home-ask-title" className={CARD}>
          <Heading id="home-ask-title" level={2} className={CARD_TITLE}>
            <IconSparkles className="size-icon text-accent-text" aria-hidden />
            {t('assistant.title')}
          </Heading>
          <form
            className="flex items-start gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              ask();
            }}
          >
            <TextField
              aria-label={t('home.ask.label')}
              placeholder={t('home.ask.label')}
              value={question}
              onChange={setQuestion}
              isDisabled={askReason !== undefined}
              disabledReason={askReason}
              inputRef={questionField}
              className="flex-1"
              inputClassName="h-control-xl! px-3! text-lg!"
              inputTestId="home-ask"
            />
            <Button type="submit" variant="primary" className="h-control-xl! px-4! text-lg!" isDisabled={askReason !== undefined} disabledReason={askReason} data-testid="home-ask-send">
              <IconSparkles className="size-icon" aria-hidden />
              {t('home.ask.send')}
            </Button>
          </form>
          {/* Without an assistant the question has nobody to go to: the way to set one up, beside it (A12 review). */}
          {needsSetup ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-text-muted" data-testid="home-ask-setup">
              {t(`home.ask.state.${agent}`)}
              <Button size="sm" onPress={() => useStudio.getState().setSettingsSection('assistant')}>
                {t('home.ask.setup')}
              </Button>
            </p>
          ) : null}
        </section>

        <section aria-labelledby="home-projects-title" className={CARD}>
          <Heading id="home-projects-title" level={2} className="sr-only">
            {t('home.title')}
          </Heading>
          {/* Filters and order only where there is something to filter and order. */}
          {projects && projects.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              {/* A filter, not tabs: tabs would point to panels that do not exist (click dummy). */}
              <ToggleButtonGroup
                aria-label={t('home.filter.label')}
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={[filter]}
                onSelectionChange={(keys) => setFilter(FILTERS.find((id) => keys.has(id)) ?? 'all')}
                className="flex gap-1"
              >
                <ToggleButton id="all" className={FILTER_CLASS} data-testid="home-filter-all">
                  <IconFolders className="size-icon-sm" aria-hidden />
                  {t('home.filter.all')}
                </ToggleButton>
                <ToggleButton id="favorites" className={FILTER_CLASS} data-testid="home-filter-favorites">
                  <IconStar className="size-icon-sm" aria-hidden />
                  {t('home.filter.favorites')}
                </ToggleButton>
              </ToggleButtonGroup>
              <span className="flex-1" />
              <SearchField aria-label={t('home.search')} value={query} onChange={setQuery} placeholder={t('home.search')} clearLabel={t('home.searchClear')} inputRef={searchRef} className="w-search" inputTestId="home-search" />
              {tags.length > 0 ? (
                <Select
                  aria-label={t('home.tags.filter')}
                  tooltip={t('home.tags.filter')}
                  icon={IconTags}
                  size="md"
                  value={tag ?? ANY_TAG}
                  items={[{ id: ANY_TAG, label: t('home.tags.all') }, ...tags.map((name) => ({ id: name, label: name }))]}
                  onChange={(next) => setTag(next === ANY_TAG ? null : next)}
                  testId="home-tag-filter"
                  itemTestId="home-tag"
                />
              ) : null}
              <Select
                aria-label={t('home.sort')}
                tooltip={t('home.sort')}
                icon={IconArrowsSort}
                size="md"
                value={sort}
                items={PROJECT_SORTS.map((item) => ({ id: item, label: t(`home.${item}`) }))}
                onChange={(next) => {
                  setSort(next);
                  keep(SORT_KEY, next);
                }}
                testId="home-sort"
                itemTestId="home-sort-option"
              />
              {/* The order in force, in words and in the icon (HO-009); a press turns it round. */}
              <IconButton
                size="md"
                label={t('home.order.label', { order: t(`home.order.${sort}.${reversed ? 'reversed' : 'normal'}`) })}
                onPress={() => {
                  setReversed(!reversed);
                  keep(REVERSED_KEY, reversed ? '0' : '1');
                }}
                data-testid="home-sort-reverse"
                data-reversed={reversed}
              >
                <OrderIcon className="size-icon-sm" aria-hidden />
              </IconButton>
              <SegmentedControl
                aria-label={t('home.layout.label')}
                size="md"
                value={layout}
                options={[
                  { id: 'grid', label: t('home.layout.grid'), icon: IconLayoutGrid, iconOnly: true, testId: 'home-layout-grid' },
                  { id: 'list', label: t('home.layout.list'), icon: IconList, iconOnly: true, testId: 'home-layout-list' },
                ]}
                onChange={(next) => {
                  setLayout(next);
                  keep(LAYOUT_KEY, next);
                }}
                testId="home-layout"
              />
            </div>
          ) : null}
          {query.trim() && shown.length > 0 ? (
            <p role="status" className="text-sm text-text-muted tabular-nums" data-testid="home-found">
              {t('home.found', { count: shown.length })}
            </p>
          ) : null}
          {list}
        </section>

        {templates.length > 0 ? (
          <section aria-labelledby="home-templates-title" className={CARD} data-testid="home-templates">
            <Heading id="home-templates-title" level={2} className={CARD_TITLE}>
              <IconStack2 className="size-icon text-text-muted" aria-hidden />
              {t('home.templates.title')}
            </Heading>
            <ul className="grid grid-cols-5 gap-3">
              {templates.map((id) => (
                <li key={id}>
                  <Tip label={t(`home.templates.items.${id}.body`)} reason={!ready ? notReady : building !== null ? t('reasons.waitForAction') : undefined}>
                    <AriaButton
                      {...(ready && building === null
                        ? {
                            onPress: () => {
                              setBuilding(id);
                              run(() =>
                                api.fromTemplate(id, t(`home.templates.items.${id}.name`)).finally(() => {
                                  setBuilding(null);
                                }),
                              );
                            },
                          }
                        : {})}
                      // Locked, not disabled: it keeps its tooltip with the reason (UI 2027 principle 3).
                      render={(props) => <button {...props} aria-disabled={!ready || building !== null || undefined} />}
                      data-building={building === id || undefined}
                      className="flex w-full flex-col overflow-hidden rounded-md border border-border bg-surface text-left outline-none transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:focus-ring aria-disabled:cursor-not-allowed aria-disabled:hover:border-border aria-disabled:hover:bg-surface"
                      data-testid="home-template"
                      data-template={id}
                    >
                      <img src={TEMPLATE_PICTURES[id]} alt="" className="aspect-video w-full bg-surface-sunken object-contain" draggable={false} />
                      <span className="flex min-h-control-lg items-center px-3 py-2 text-md font-semibold text-text">
                        {building === id ? <Busy label={t('home.templates.building')} /> : t(`home.templates.items.${id}.name`)}
                      </span>
                    </AriaButton>
                  </Tip>
                </li>
              ))}
            </ul>
            {building !== null ? (
              <div className="flex items-center gap-3" data-testid="home-template-building">
                {/* Words only: the tile above carries the bar; not live, it would be read out every second. */}
                <span className="text-sm text-text-muted tabular-nums">{t('home.templates.buildingFor', { name: t(`home.templates.items.${building}.name`), seconds: buildSeconds })}</span>
                <Button size="sm" onPress={() => void api.cancelTemplate()} data-testid="home-template-cancel">
                  {t('dialog.cancel')}
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}
        {trashOpen ? <TrashSection id="home-trash" entries={trash} now={now} onChange={reload} /> : null}
      </div>
      {dialog?.kind === 'rename' ? <RenameDialog key={dialog.project.folder} open name={dialog.project.name} folder={dialog.project.folder} onClose={() => setDialog(null)} onDone={reload} /> : null}
      {dialog?.kind === 'tags' ? <TagsDialog project={dialog.project} onClose={() => setDialog(null)} onDone={reload} /> : null}
    </section>
  );
}

/**
 * Why the start page is greyed while SolidCraft is not there, and the way forward (audit A-07, A-19,
 * C-05): a busy line while it starts, otherwise a notice with "Start SolidCraft" and the settings.
 */
function HomeConnection() {
  const { t } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const [starting, setStarting] = useState(false);
  if (connection.state === 'connected') return null;
  if (connection.state === 'searching' || connection.state === 'connecting' || connection.state === 'starting') {
    return (
      <div className="flex items-center gap-2" role="status" data-testid="home-connection">
        <Busy label={t('home.offline.starting')} />
      </div>
    );
  }
  const missing = connection.state === 'notInstalled';
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning-subtle px-4 py-3" data-testid="home-connection">
      <IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-semibold text-text">{missing ? t('home.offline.missingTitle') : t('home.offline.title')}</p>
        <p className="text-sm text-text-muted">{t('home.offline.body')}</p>
      </div>
      {missing ? null : (
        <Button
          variant="primary"
          isPending={starting}
          onPress={() => {
            setStarting(true);
            void platform()
              .solidcraft.start()
              .finally(() => {
                setStarting(false);
              });
          }}
          data-testid="home-connection-start"
        >
          {t('connection.start')}
        </Button>
      )}
      <Button
        onPress={() => {
          useStudio.getState().setSettingsSection('solidcraft');
        }}
        data-testid="home-connection-settings"
      >
        {t('home.offline.settings')}
      </Button>
    </div>
  );
}

type KeyEvent = { key: string; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; preventDefault: () => void };

interface TileProps {
  project: ProjectEntry;
  /** A row of the list instead of a tile of the grid. */
  list: boolean;
  /** The project open in the work area. */
  open: boolean;
  /** It is on its way there. */
  opening: boolean;
  /** SolidCraft runs without a window: opening and the open project's rename and delete can switch the design. */
  ready: boolean;
  /** Why not, while not ready. */
  reason: string;
  when: string;
  onOpen: () => void;
  onFavorite: (next: boolean) => void;
  onAction: (action: string) => void;
}

/**
 * A tile's menu, the same from the "…" button and as context menu, as in the target picture `start.webp`: open and show,
 * then rename, duplicate and tags with their keys beside them, export, and the bin last. Only opening and the open
 * project's rename and delete switch the design and wait for SolidCraft.
 */
function TileMenu({ menu, trigger, label, testId, open, ready, reason, onAction }: Pick<TileProps, 'open' | 'ready' | 'reason' | 'onAction'> & { menu: ContextMenuHandle; trigger: RefObject<HTMLElement | null>; label: string; testId: string }) {
  const { t } = useTranslation();
  const locked = (needs: boolean) => (needs && !ready ? reason : undefined);
  const row = (id: string, icon: ReactNode, text: string, rowReason?: string, command?: CommandId, danger = false) => (
    <MenuItem id={id} icon={icon} label={text} reason={rowReason} command={command} danger={danger} onAction={() => onAction(id)} testId={`home-tile-${id}`} />
  );
  return (
    <ContextMenu
      menu={menu}
      triggerRef={trigger}
      label={label}
      testId={testId}
    >
      <MenuSection>
        {row('open', <IconFolderOpen className="size-icon-sm" aria-hidden />, t('home.openProject'), locked(!open))}
        {row('reveal', <IconFolderSearch className="size-icon-sm" aria-hidden />, t(revealKey))}
      </MenuSection>
      <MenuSection>
        {row('rename', <IconPencil className="size-icon-sm" aria-hidden />, t('project.rename'), locked(open), 'home.rename')}
        {row('duplicate', <IconCopy className="size-icon-sm" aria-hidden />, t('project.duplicate'), undefined, 'home.duplicate')}
        {row('tags', <IconTags className="size-icon-sm" aria-hidden />, t('home.tags.edit'))}
        {row('export', <IconFileExport className="size-icon-sm" aria-hidden />, t('project.exportPackage'))}
      </MenuSection>
      <MenuSection>{row('trash', <IconTrash className="size-icon-sm" aria-hidden />, t('project.trash'), locked(open), 'home.trash', true)}</MenuSection>
    </ContextMenu>
  );
}

/**
 * One project of the start page: the tile (or list row), its star and its "…" menu (P1), and the same menu as context
 * menu (right click anywhere on it, the menu key or Shift+F10 on the tile). F2 renames, Ctrl+D duplicates, Delete
 * moves it to the recycle bin.
 */
function TileItem({ project, list, open, opening, ready, reason, when, onOpen, onFavorite, onAction }: TileProps) {
  const { t } = useTranslation();
  const tile = useRef<HTMLButtonElement>(null);
  const dots = useRef<HTMLButtonElement>(null);
  const menu = useContextMenu(tile);
  const dotsMenu = useContextMenu(dots);
  // Rename and delete switch the design when it is the open project: then they wait for SolidCraft.
  const switches = open && !ready;
  const keys = (event: KeyEvent): boolean => {
    const plain = !event.ctrlKey && !event.shiftKey && !event.altKey && !event.metaKey;
    const action = plain && event.key === 'F2' ? 'rename' : plain && event.key === 'Delete' ? 'trash' : event.ctrlKey && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'd' ? 'duplicate' : null;
    if (!action) return false;
    event.preventDefault();
    if (action !== 'duplicate' && switches) {
      useStudio.getState().setNotice({ tone: 'info', text: reason });
      return true;
    }
    onAction(action);
    return true;
  };
  const shared = { open, ready, reason, onAction };
  // While its menu is open the tile stays marked, so the menu shows whose it is (start.webp).
  const menuOpen = menu.anchor !== null || dotsMenu.anchor !== null;
  return (
    <li
      className={`group/tile relative rounded-lg border bg-surface transition-colors ${menuOpen ? 'border-accent' : `hover:border-border-strong ${open ? 'border-border-strong' : 'border-border'}`} ${list ? 'flex items-center gap-2 pr-2' : ''}`}
      data-menu-open={menuOpen || undefined}
      onContextMenu={menu.onContextMenu}
    >
      <ProjectTile project={project} list={list} open={open} opening={opening} disabled={!ready} reason={reason} when={when} menu={menu} tileRef={tile} onKeys={keys} onOpen={onOpen} />
      <span className={`flex gap-hairline ${list ? '' : 'absolute top-2 right-2 rounded-md border border-border bg-surface-raised p-hairline shadow-1'}`}>
        <IconToggle label={t('home.favorite', { name: project.name })} isSelected={project.favorite} onChange={onFavorite} data-testid="home-tile-favorite">
          {project.favorite ? <IconStarFilled className="size-icon-sm" aria-hidden /> : <IconStar className="size-icon-sm" aria-hidden />}
        </IconToggle>
        <IconButton ref={dots} label={t('home.actions', { name: project.name })} aria-haspopup="menu" aria-expanded={dotsMenu.anchor !== null} onPress={() => dotsMenu.open('element')} data-testid="home-tile-menu">
          <IconDots className="size-icon-sm" aria-hidden />
        </IconButton>
      </span>
      <TileMenu menu={menu} trigger={tile} label={t('home.tileMenu', { name: project.name })} testId="home-tile-context" {...shared} />
      <TileMenu menu={dotsMenu} trigger={dots} label={t('home.actions', { name: project.name })} testId="home-tile-actions" {...shared} />
    </li>
  );
}

/** The print check of a project's last preview in words with its icon; every tile has one, "Not checked" included. */
function CheckLine({ check }: { check: ProjectEntry['check'] }) {
  const { t } = useTranslation();
  if (check === 'ready')
    return (
      <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-medium text-success">
        <IconCircleCheckFilled className="size-icon-sm" aria-hidden />
        {t('home.check.ready')}
      </span>
    );
  if (check === 'warn')
    return (
      <span className={badgeClass('warning')}>
        <IconAlertTriangle className="size-icon-sm" aria-hidden />
        {t('home.check.warn')}
      </span>
    );
  if (check === 'block')
    return (
      <span className={badgeClass('danger')}>
        <IconAlertCircle className="size-icon-sm" aria-hidden />
        {t('home.check.block')}
      </span>
    );
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-text-muted">
      <IconCircleDashed className="size-icon-sm" aria-hidden />
      {t('home.check.none')}
    </span>
  );
}

function ProjectTile({
  project,
  list,
  open,
  opening,
  disabled,
  reason,
  when,
  menu,
  tileRef,
  onKeys,
  onOpen,
}: {
  project: ProjectEntry;
  list: boolean;
  open: boolean;
  opening: boolean;
  disabled: boolean;
  reason: string;
  when: string;
  menu: ContextMenuHandle;
  tileRef: RefObject<HTMLButtonElement | null>;
  onKeys: (event: KeyEvent) => boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  // A tile that cannot open now stays focusable (aria-disabled), so the keys still reach its context menu and its
  // tooltip says why.
  const locked = disabled && !open;
  const picture = project.preview ? (
    <img src={project.preview} alt="" className="size-full object-contain" draggable={false} data-testid="home-preview" />
  ) : (
    <IconCube className={list ? 'size-icon-sm text-text-subtle' : 'size-control-lg text-text-subtle'} stroke={1.25} aria-hidden />
  );
  const meta = (
    <>
      {opening ? <Busy label={t('home.opening')} /> : <span className="truncate text-sm text-text-muted tabular-nums">{when}</span>}
      {open ? (
        <span className={badgeClass('neutral', true)} data-testid="home-tile-open-now">
          {t('home.openNow')}
        </span>
      ) : null}
      {project.progress && project.progress.total > 0 ? (
        <span className="shrink-0 text-sm text-text-muted tabular-nums" data-testid="home-tile-progress">
          {t('parts.tile', project.progress)}
        </span>
      ) : null}
    </>
  );
  const tags =
    project.tags.length > 0 ? (
      <span className={`${badgeClass()} min-w-0 max-w-full shrink!`} data-testid="home-tile-tags">
        <span className="truncate">{project.tags.join(' · ')}</span>
      </span>
    ) : null;
  return (
    <Tip reason={locked ? reason : undefined} isDisabled={!locked}>
      <AriaButton
        ref={tileRef}
        {...(locked ? {} : { onPress: onOpen })}
        render={(props) => <button {...props} aria-disabled={locked || undefined} aria-keyshortcuts="F2 Control+D Delete Shift+F10" />}
        onKeyDown={(event) => {
          if (menu.onKeyDown(event) || onKeys(event)) return;
          event.continuePropagation();
        }}
        className={`flex min-w-0 overflow-hidden rounded-lg text-left text-sm outline-none focus-visible:focus-ring aria-disabled:cursor-not-allowed ${list ? 'flex-1 items-center gap-3 p-1' : 'w-full flex-col'}`}
        data-testid="home-tile"
        data-name={project.name}
        data-open={open}
      >
        {list ? (
          <>
            <span className="flex h-control-lg w-7 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-surface-sunken">{picture}</span>
            <span className={`min-w-0 flex-1 truncate text-md font-semibold ${locked ? 'text-text-muted' : 'text-text'}`}>{project.name}</span>
            <span className="flex w-1/6 min-w-0 items-center gap-2">{meta}</span>
            <span className="flex w-1/5 min-w-0">
              <CheckLine check={project.check} />
            </span>
            <span className="flex w-1/6 min-w-0 justify-end">{tags}</span>
          </>
        ) : (
          <>
            <span className="flex aspect-video min-h-0 w-full items-center justify-center overflow-hidden rounded-t-lg bg-surface-sunken">{picture}</span>
            <span className="flex flex-col gap-1 px-3 pt-2 pb-3">
              <span className={`truncate text-lg font-semibold ${locked ? 'text-text-muted' : 'text-text'}`}>{project.name}</span>
              <span className="flex items-center justify-between gap-2">{meta}</span>
              <span className="mt-1 flex min-h-control-sm min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <CheckLine check={project.check} />
                {tags}
              </span>
            </span>
          </>
        )}
      </AriaButton>
    </Tip>
  );
}
