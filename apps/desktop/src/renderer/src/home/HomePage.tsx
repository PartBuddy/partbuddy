import { IconAlertTriangle, IconArrowsDownUp, IconArrowsSort, IconChevronDown, IconCopy, IconCube, IconDots, IconFileExport, IconFileImport, IconFilePlus, IconFolderOpen, IconFolderSearch, IconPencil, IconSearch, IconStar, IconStarFilled, IconTags, IconTrash, IconX } from '@tabler/icons-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, Heading, Input, ListBox, ListBoxItem, MenuTrigger, Popover, SearchField, Select, SelectValue, ToggleButton } from 'react-aria-components';

import type { ProjectCheck, ProjectEntry, ProjectInfo, TrashEntry } from '../../../shared/contract';
import { TEMPLATE_IDS, type TemplateId } from '../../../shared/templates';
import { useCommand } from '../commands/useCommand';
import { platform } from '../platform';
import { useFileImport } from '../shell/fileImport';
import { exportProject, RenameDialog, TrashDialog } from '../shell/ProjectMenu';
import { useProjectSwitch } from '../shell/projectSwitch';
import { useStudio } from '../state/store';
import { Button, IconButton } from '../ui/Button';
import { Busy, StatusDot, type Tone } from '../ui/Feedback';
import { Tip } from '../ui/Tooltip';
import { TagsDialog } from './TagsDialog';
import { TrashSection } from './TrashSection';
import { matching, PROJECT_SORTS, relativeTime, sortProjects, tagsOf, type ProjectSort } from './projectTiles';
import hingedBox from './templates/hingedBox.png';
import housing from './templates/housing.png';
import sign from './templates/sign.png';
import slideStop from './templates/slideStop.png';
import wallHolder from './templates/wallHolder.png';
import { iconButtonClass, pressable } from '../ui/Button';
import { inputClass } from '../ui/Field';
import { chipToggleClass, ListCheck, listItemClass, selectTriggerClass } from '../ui/Choice';
import { popoverClass } from '../ui/Overlay';
import { ContextMenu, Menu, MenuItem, MenuPopover, MenuSection, useContextMenu, type ContextMenuHandle } from '../ui/Menu';

/** Pictures of the templates, rendered by SolidCraft (tools/templates/render-previews.mjs). */
const TEMPLATE_PICTURES: Record<TemplateId, string> = { hingedBox, slideStop, housing, sign, wallHolder };

const CHECK_TONE: Record<ProjectCheck, Tone> = { ready: 'success', warn: 'warning', block: 'danger' };

/** The chosen order of the start page, kept in the renderer's localStorage (P1). */
const SORT_KEY = 'partbuddy.home.sort';
function storedSort(): ProjectSort {
  try {
    const stored = window.localStorage.getItem(SORT_KEY);
    return PROJECT_SORTS.find((sort) => sort === stored) ?? 'modified';
  } catch {
    return 'modified';
  }
}
const REVERSED_KEY = 'partbuddy.homeSortReversed';
function storedReversed(): boolean {
  try {
    return window.localStorage.getItem(REVERSED_KEY) === '1';
  } catch {
    return false;
  }
}
function keepReversed(reversed: boolean): void {
  try {
    window.localStorage.setItem(REVERSED_KEY, reversed ? '1' : '0');
  } catch {
    // Without storage the direction is only kept until the window closes.
  }
}
function keepSort(sort: ProjectSort): void {
  try {
    window.localStorage.setItem(SORT_KEY, sort);
  } catch {
    // Without storage the order is only kept until the window closes.
  }
}

/**
 * The start page (B3, decided 2026-11-05): the projects in the project folder as tiles with
 * preview, name, last change and ready-to-print light, a search, and new, open and import, and
 * templates to start from (F3). The
 * logo in the title bar opens it over the work area, which stays as it is underneath; Escape or
 * the open project's tile goes back.
 */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const connection = useStudio((s) => s.connection);
  const setHomeOpen = useStudio((s) => s.setHomeOpen);
  const requestAssistant = useStudio((s) => s.requestAssistant);
  const run = useProjectSwitch();
  // The template SolidCraft is building: its tile says so, and the others wait (audit P-02).
  const [building, setBuilding] = useState<TemplateId | null>(null);
  const { asProject } = useFileImport();
  const [projects, setProjects] = useState<ProjectEntry[] | null>(null);
  // The list could not be read: say so instead of greeting with "your first part" (UI 2027, A0).
  const [loadFailed, setLoadFailed] = useState(false);
  const [retrying, setRetrying] = useState(false);
  // The folder that could not be read, named in the notice so it can be checked.
  const [failedFolder, setFailedFolder] = useState<string | null>(null);
  const setSettingsSection = useStudio((s) => s.setSettingsSection);
  const [current, setCurrent] = useState<ProjectInfo>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ProjectSort>(storedSort);
  const [reversed, setReversed] = useState(storedReversed);
  const [dialog, setDialog] = useState<{ kind: 'rename' | 'trash' | 'tags'; project: ProjectEntry } | null>(null);
  const [tag, setTag] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [trash, setTrash] = useState<TrashEntry[]>([]);
  const ready = connection.state === 'connected' && connection.engine === 'headless';
  const notReady = connection.state === 'connected' ? t('reasons.needsHeadless') : t('reasons.notConnected');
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
        setLoadFailed(false);
        setRetrying(false);
        setCurrent(info);
        setTrash(deleted);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: the project list could not be read', error);
        if (!live) return;
        setProjects([]);
        setLoadFailed(true);
        setRetrying(false);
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
  }, [api, loads, connection.documentId]);
  const failed = (error: unknown) => {
    useStudio.getState().setNotice({ tone: 'danger', text: t('project.failed', { detail: (error as Error).message.slice(0, 200) }) });
  };
  const act = (project: ProjectEntry, action: string) => {
    if (action === 'open') openProject(project);
    else if (action === 'rename' || action === 'trash' || action === 'tags') setDialog({ kind: action, project });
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

  const tags = useMemo(() => tagsOf(projects ?? [], i18n.language), [projects, i18n.language]);
  const shown = useMemo(() => {
    const tagged = tag === null ? (projects ?? []) : (projects ?? []).filter((project) => project.tags.some((own) => own.toLocaleLowerCase() === tag.toLocaleLowerCase()));
    return sortProjects(matching(tagged, query), sort, i18n.language, reversed);
  }, [projects, query, sort, tag, reversed, i18n.language]);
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
    run(() => api.openFolder(project.folder));
  };

  return (
    <section
      aria-labelledby="home-title"
      className="absolute inset-0 z-5 animate-fade-in overflow-y-auto bg-canvas"
      data-testid="home-page"
    >
      <div className="mx-auto flex max-w-[100rem] flex-col gap-5 px-6 pb-6">
        {/* Stays on top while the page scrolls (audit A-33). */}
        <div className="sticky top-0 z-10 -mx-6 flex flex-wrap items-center gap-3 border-b border-border bg-canvas px-6 pt-6 pb-3">
          <Heading id="home-title" level={1} className="mr-auto font-display text-xl font-semibold text-text">
            {t('home.title')}
          </Heading>
          <SearchField aria-label={t('home.search')} value={query} onChange={setQuery} className="group relative flex w-search items-center">
            <IconSearch className="pointer-events-none absolute left-2 size-icon-sm text-text-subtle" aria-hidden />
            <Input
              placeholder={t('home.search')}
              className={`${inputClass('md')} pr-6 pl-6 [&::-webkit-search-cancel-button]:hidden`}
              data-testid="home-search"
            />
            <IconButton label={t('home.searchClear')} className="absolute right-1 group-empty:hidden">
              <IconX className="size-icon-sm" aria-hidden />
            </IconButton>
          </SearchField>
          <Select
            aria-label={t('home.sort')}
            value={sort}
            onChange={(key) => {
              const next = PROJECT_SORTS.find((item) => item === key) ?? 'modified';
              setSort(next);
              keepSort(next);
            }}
            data-testid="home-sort"
          >
            <Tip label={t('home.sort')}>
              <AriaButton className={selectTriggerClass('md')}>
                <IconArrowsSort className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
                <SelectValue className="truncate">{({ selectedText }) => selectedText}</SelectValue>
                <IconChevronDown className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
              </AriaButton>
            </Tip>
            <Popover offset={4} className={popoverClass}>
              <ListBox className="max-h-menu-max overflow-auto outline-none">
                {PROJECT_SORTS.map((item) => (
                  <ListBoxItem key={item} id={item} textValue={t(`home.${item}`)} className={listItemClass} data-testid="home-sort-option" data-sort={item}>
                    <ListCheck />
                    {t(`home.${item}`)}
                  </ListBoxItem>
                ))}
              </ListBox>
            </Popover>
          </Select>
          <Tip label={t('home.reverse')}>
            <ToggleButton
              aria-label={t('home.reverse')}
              isSelected={reversed}
              onChange={(next) => {
                setReversed(next);
                keepReversed(next);
              }}
              className={`${iconButtonClass('md')} selected:bg-surface-selected selected:text-accent-text`}
              data-testid="home-sort-reverse"
            >
              <IconArrowsDownUp className="size-icon-sm" aria-hidden />
            </ToggleButton>
          </Tip>
          <Button variant="primary" isDisabled={!ready} disabledReason={notReady} onPress={() => run(() => api.create())} data-testid="home-new">
            <IconFilePlus className="size-icon" aria-hidden />
            {t('project.new')}
          </Button>
          <Button isDisabled={!ready} disabledReason={notReady} onPress={() => run(() => api.open())} data-testid="home-open">
            <IconFolderOpen className="size-icon" aria-hidden />
            {t('project.open')}
          </Button>
          <Button isDisabled={!ready} disabledReason={notReady} onPress={() => asProject()} data-testid="home-import">
            <IconFileImport className="size-icon" aria-hidden />
            {t('home.import')}
          </Button>
        </div>


        <HomeConnection />
        <Heading level={2} className="text-sm font-semibold text-text-muted" data-testid="home-mine">
          {query.trim() && projects?.length ? t('home.found', { count: shown.length }) : t('home.mine')}
        </Heading>
        {tags.length > 0 ? (
          <div role="group" aria-label={t('home.tags.filter')} className="flex flex-wrap items-center gap-2" data-testid="home-tags">
            <IconTags className="size-icon-sm text-text-subtle" aria-hidden />
            {tags.map((name) => (
              <ToggleButton
                key={name}
                isSelected={tag !== null && tag.toLocaleLowerCase() === name.toLocaleLowerCase()}
                onChange={(on) => setTag(on ? name : null)}
                className={chipToggleClass}
                data-testid="home-tag"
                data-tag={name}
              >
                {name}
              </ToggleButton>
            ))}
          </div>
        ) : null}

        {projects === null ? (
          <Busy label={t('home.loading')} />
        ) : loadFailed ? (
          // Same build as the SolidCraft notice above, in the danger tone: one look for every page-level problem.
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-danger bg-danger-subtle px-4 py-3" data-testid="home-load-failed">
            <IconAlertTriangle className="size-icon shrink-0 text-danger" aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-sm font-semibold text-text">{t('home.loadFailedTitle')}</p>
              <p className="text-sm text-text-muted">{t('home.loadFailedBody')}</p>
              {failedFolder ? (
                <p className="text-sm text-text-muted [overflow-wrap:anywhere]" data-testid="home-load-folder-path">
                  {failedFolder}
                </p>
              ) : null}
            </div>
            <Button
              variant="primary"
              isPending={retrying}
              onPress={() => {
                setRetrying(true);
                reload();
              }}
              data-testid="home-load-retry"
            >
              {t('home.loadFailedRetry')}
            </Button>
            <Button onPress={() => setSettingsSection('general', 'projectsFolder')} data-testid="home-load-folder">
              {t('home.loadFailedFolder')}
            </Button>
          </div>
        ) : projects.length === 0 && !ready ? null : projects.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-7 text-center" data-testid="home-empty">
            <p className="text-md font-semibold text-text">{t('home.emptyTitle')}</p>
            <p className="max-w-text-max text-sm text-text-muted">{t('home.emptyBody')}</p>
            {/* The way to a first part for someone new: a project, and the chat ready to type (usability U-06). */}
            <Button
              variant="primary"
              className="mt-2"
              onPress={() =>
                run(async () => {
                  await api.create();
                  requestAssistant('describe');
                })
              }
              data-testid="home-describe"
            >
              {t('home.describe')}
            </Button>
          </div>
        ) : shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-7 text-center" role="status" data-testid="home-no-match">
            <p className="text-sm text-text-muted">{t('home.noMatch', { query })}</p>
            <Button size="sm" onPress={() => setQuery('')} data-testid="home-no-match-clear">
              {t('home.searchClear')}
            </Button>
          </div>
        ) : (
          <ul aria-label={t('home.list', { count: shown.length })} className="grid grid-cols-[repeat(auto-fill,minmax(var(--cs-size-tile),1fr))] gap-4" data-testid="home-projects">
            {shown.map((project) => (
              <TileItem
                key={project.folder}
                project={project}
                open={current?.folder === project.folder}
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
        )}
        {templates.length > 0 ? (
        <section aria-labelledby="home-templates-title" className="flex flex-col gap-2" data-testid="home-templates">
          <Heading id="home-templates-title" level={2} className="text-sm font-semibold text-text-muted">
            {t('home.templates.title')}
          </Heading>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(var(--cs-size-tile),1fr))] gap-4">
            {templates.map((id) => (
              <li key={id}>
                <AriaButton
                  isDisabled={!ready || building !== null}
                  onPress={() => {
                    setBuilding(id);
                    run(() =>
                      api.fromTemplate(id, t(`home.templates.items.${id}.name`)).finally(() => {
                        setBuilding(null);
                      }),
                    );
                  }}
                  data-building={building === id || undefined}
                  className="group flex w-full items-center gap-3 overflow-hidden rounded-lg border border-border bg-surface p-2 text-left outline-none transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:focus-ring disabled:cursor-default disabled:opacity-disabled data-[building]:opacity-100"
                  data-testid="home-template"
                  data-template={id}
                >
                  <img src={TEMPLATE_PICTURES[id]} alt="" className="aspect-[4/3] w-1/3 shrink-0 rounded-md object-cover" draggable={false} />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="truncate text-sm font-medium text-text">{t(`home.templates.items.${id}.name`)}</span>
                    {building === id ? (
                      <Busy label={t('home.templates.building')} />
                    ) : (
                      <span className="line-clamp-3 text-xs text-text-subtle" title={t(`home.templates.items.${id}.body`)}>
                        {t(`home.templates.items.${id}.body`)}
                      </span>
                    )}
                  </span>
                </AriaButton>
              </li>
            ))}
          </ul>
        </section>
        ) : null}
        <TrashSection entries={trash} now={now} onChange={reload} />
      </div>
      {dialog?.kind === 'rename' ? <RenameDialog key={dialog.project.folder} open name={dialog.project.name} folder={dialog.project.folder} onClose={() => setDialog(null)} onDone={reload} /> : null}
      {dialog?.kind === 'tags' ? <TagsDialog project={dialog.project} onClose={() => setDialog(null)} onDone={reload} /> : null}
      {dialog?.kind === 'trash' ? (
        <TrashDialog
          open
          name={dialog.project.name}
          opensNew={current?.folder === dialog.project.folder}
          onClose={() => setDialog(null)}
          onConfirm={() => {
            void api.trash(dialog.project.folder).then(reload, failed);
          }}
        />
      ) : null}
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
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-warning bg-warning-subtle px-4 py-3" data-testid="home-connection">
      <IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="text-sm font-semibold text-text">{t('home.offline.title')}</p>
        <p className="text-sm text-text-muted">{t('home.offline.body')}</p>
      </div>
      {connection.state === 'notInstalled' ? null : (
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

interface TileProps {
  project: ProjectEntry;
  /** The project open in the work area. */
  open: boolean;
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
 * The rows of a tile's menus (UI 2027 concept, section 7): open and show first, then edit, the recycle bin last and
 * red, groups by dividers only. The context menu has duplicate, rename and the bin in its symbol row (`withTools`),
 * so its list leaves them out. Only opening and the open project's rename and delete switch the design and wait for
 * SolidCraft.
 */
function TileMenuItems({ open, ready, reason, withTools, onAction }: Pick<TileProps, 'open' | 'ready' | 'reason' | 'onAction'> & { withTools?: boolean }) {
  const { t } = useTranslation();
  const locked = (needs: boolean) => (needs && !ready ? reason : undefined);
  const row = (id: string, icon: ReactNode, label: string, extra: { command?: 'home.rename'; reason?: string | undefined; danger?: boolean } = {}) => (
    <MenuItem id={id} icon={icon} label={label} {...extra} onAction={() => onAction(id)} testId={`home-tile-${id}`} />
  );
  return (
    <>
      <MenuSection>
        {row('open', <IconFolderOpen className="size-icon-sm" aria-hidden />, t('home.openProject'), { reason: locked(!open) })}
        {row('reveal', <IconFolderSearch className="size-icon-sm" aria-hidden />, t('project.reveal'))}
      </MenuSection>
      <MenuSection>
        {withTools ? null : row('rename', <IconPencil className="size-icon-sm" aria-hidden />, t('project.rename'), { command: 'home.rename', reason: locked(open) })}
        {withTools ? null : row('duplicate', <IconCopy className="size-icon-sm" aria-hidden />, t('project.duplicate'))}
        {row('tags', <IconTags className="size-icon-sm" aria-hidden />, t('home.tags.edit'))}
        {row('export', <IconFileExport className="size-icon-sm" aria-hidden />, t('project.exportPackage'))}
      </MenuSection>
      {withTools ? null : <MenuSection>{row('trash', <IconTrash className="size-icon-sm" aria-hidden />, t('project.trash'), { reason: locked(open), danger: true })}</MenuSection>}
    </>
  );
}

/**
 * One project of the start page: the tile, its star, its "…" menu (P1) and its context menu (right click anywhere on
 * it, the menu key or Shift+F10 on the tile; F2 renames).
 */
function TileItem({ project, open, ready, reason, when, onOpen, onFavorite, onAction }: TileProps) {
  const { t } = useTranslation();
  const tile = useRef<HTMLButtonElement>(null);
  const menu = useContextMenu(tile);
  const rename = open && !ready ? undefined : () => onAction('rename');
  return (
    <li className="group/tile relative" onContextMenu={menu.onContextMenu}>
      <ProjectTile
        project={project}
        open={open}
        disabled={!ready}
        when={when}
        menu={menu}
        tileRef={tile}
        onRename={rename}
        onOpen={onOpen}
      />
      <Tip label={t(project.favorite ? 'home.unfavorite' : 'home.favorite', { name: project.name })}>
        <ToggleButton
          isSelected={project.favorite}
          onChange={onFavorite}
          aria-label={t(project.favorite ? 'home.unfavorite' : 'home.favorite', { name: project.name })}
          className={`absolute top-2 left-2 inline-flex size-control-sm items-center justify-center rounded-md border border-border bg-surface-raised text-text-muted shadow-1 transition-[opacity,background-color,color] hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed focus-visible:opacity-100 selected:text-accent-text ${pressable} ${project.favorite ? '' : 'opacity-0 group-hover/tile:opacity-100'}`}
          data-testid="home-tile-favorite"
        >
          {project.favorite ? <IconStarFilled className="size-icon-sm" aria-hidden /> : <IconStar className="size-icon-sm" aria-hidden />}
        </ToggleButton>
      </Tip>
      <MenuTrigger>
        <Tip label={t('home.actions', { name: project.name })}>
          <AriaButton
            aria-label={t('home.actions', { name: project.name })}
            className={`absolute top-2 right-2 inline-flex size-control-sm items-center justify-center rounded-md border border-border bg-surface-raised text-text-muted opacity-0 shadow-1 transition-[opacity,background-color,color] group-hover/tile:opacity-100 hover:bg-surface-hover hover:text-text pressed:bg-surface-pressed pressed:opacity-100 focus-visible:opacity-100 ${pressable}`}
            data-testid="home-tile-menu"
          >
            <IconDots className="size-icon-sm" aria-hidden />
          </AriaButton>
        </Tip>
        <MenuPopover placement="bottom end">
          <Menu aria-label={t('home.actions', { name: project.name })}>
            <TileMenuItems open={open} ready={ready} reason={reason} onAction={onAction} />
          </Menu>
        </MenuPopover>
      </MenuTrigger>
      <ContextMenu
        menu={menu}
        triggerRef={tile}
        label={t('home.tileMenu', { name: project.name })}
        testId="home-tile-context"
        tools={[
          { id: 'duplicate', label: t('project.duplicate'), icon: <IconCopy className="size-icon-sm" aria-hidden />, onAction: () => onAction('duplicate'), testId: 'home-tool-duplicate' },
          { id: 'rename', label: t('project.rename'), icon: <IconPencil className="size-icon-sm" aria-hidden />, command: 'home.rename', reason: open && !ready ? reason : undefined, onAction: () => onAction('rename'), testId: 'home-tool-rename' },
          { id: 'trash', label: t('project.trash'), caption: t('menu.tool.trash'), danger: true, icon: <IconTrash className="size-icon-sm" aria-hidden />, reason: open && !ready ? reason : undefined, onAction: () => onAction('trash'), testId: 'home-tool-trash' },
        ]}
      >
        <TileMenuItems open={open} ready={ready} reason={reason} withTools onAction={onAction} />
      </ContextMenu>
    </li>
  );
}

function ProjectTile({
  project,
  open,
  disabled,
  when,
  menu,
  tileRef,
  onRename,
  onOpen,
}: {
  project: ProjectEntry;
  open: boolean;
  disabled: boolean;
  when: string;
  menu: ContextMenuHandle;
  tileRef: RefObject<HTMLButtonElement | null>;
  onRename: (() => void) | undefined;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const light = project.check ? t(`home.check.${project.check}`) : null;
  // A tile that cannot open now stays focusable (aria-disabled), so the keys still reach its context menu.
  const locked = disabled && !open;
  return (
    <AriaButton
      ref={tileRef}
      {...(locked ? {} : { onPress: onOpen })}
      render={(props) => <button {...props} aria-disabled={locked || undefined} />}
      onKeyDown={(event) => {
        if (menu.onKeyDown(event)) return;
        if (event.key === 'F2' && onRename) {
          event.preventDefault();
          onRename();
          return;
        }
        event.continuePropagation();
      }}
      className={`group flex w-full flex-col overflow-hidden rounded-lg border bg-surface text-left outline-none transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:focus-ring aria-disabled:cursor-default ${open ? 'border-accent' : 'border-border'}`}
      data-testid="home-tile"
      data-name={project.name}
      data-open={open}
    >
      <div className="flex aspect-[4/3] w-full items-center justify-center border-b border-border bg-surface-sunken">
        {project.preview ? (
          <img src={project.preview} alt="" className="size-full object-contain" draggable={false} data-testid="home-preview" />
        ) : (
          <IconCube className="size-control-lg text-text-subtle" stroke={1.25} aria-hidden />
        )}
      </div>
      <div className="flex flex-col gap-1 px-3 py-2">
        <span className="truncate text-md font-medium text-text" title={project.name}>
          {project.name}
        </span>
        {project.tags.length > 0 ? (
          <span className="truncate text-xs text-text-muted" data-testid="home-tile-tags">
            {project.tags.join(' · ')}
          </span>
        ) : null}
        <span className="flex items-center justify-between gap-2 text-xs text-text-subtle">
          <span className="truncate tabular-nums">{open ? t('home.openNow') : when}</span>
          {project.progress && project.progress.total > 0 ? (
            <span className="shrink-0 tabular-nums" data-testid="home-tile-progress">
              {t('parts.tile', project.progress)}
            </span>
          ) : null}
          {project.check && light ? <StatusDot tone={CHECK_TONE[project.check]} label={light} /> : null}
        </span>
      </div>
    </AriaButton>
  );
}
