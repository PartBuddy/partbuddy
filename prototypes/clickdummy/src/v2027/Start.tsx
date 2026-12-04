import {
  IconAlertTriangle,
  IconCircleCheckFilled,
  IconCircleDashed,
  IconClock,
  IconCopy,
  IconDots,
  IconFilePlus,
  IconFileImport,
  IconFolder,
  IconFolderOpen,
  IconLayoutGrid,
  IconList,
  IconPencil,
  IconSearch,
  IconSparkles,
  IconStack2,
  IconStar,
  IconStarFilled,
  IconTag,
  IconTrash,
} from '@tabler/icons-react';
import { useState } from 'react';
import { Button as AriaButton, Input, MenuTrigger, Popover, SearchField, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run } from './actions';
import { asset, projects, templates, type Project } from './mock';
import { useV } from './store';
import { Badge, Button, ContextMenu, EmptyState, ErrorState, IconButton, Menu, MenuItem, MenuSeparator, popoverClass, ring, Segment, Select, Skeleton, toasts } from './ui';
import { Logo, SearchButton, WindowControls } from './Workspace';

function TileMenuItems({ name }: { name: string }) {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  return (
    <>
      <MenuItem id="open" icon={IconFolderOpen} label={t('tile.open')} onAction={() => set({ view: 'workspace', work: 'done' })} />
      <MenuItem id="folder" icon={IconFolder} label={t('cmd.project.showFolder')} onAction={() => run('project.showFolder')} />
      <MenuSeparator />
      <MenuItem id="rename" icon={IconPencil} label={t('cmd.project.rename')} keys={['F2']} onAction={() => run('project.rename')} />
      <MenuItem id="duplicate" icon={IconCopy} label={t('cmd.edit.duplicate')} keys={['Ctrl', 'D']} onAction={() => run('edit.duplicate')} />
      <MenuItem id="tags" icon={IconTag} label={t('tile.tags')} onAction={() => run('tile.tags')} />
      <MenuSeparator />
      <MenuItem
        id="trash"
        icon={IconTrash}
        label={t('cmd.project.trash')}
        keys={['Del']}
        danger
        onAction={() => toasts.add({ tone: 'success', title: t('toast.trashed', { name }), actions: [{ label: t('common.undo'), onPress: () => undefined }] }, { timeout: 10_000 })}
      />
    </>
  );
}

function CheckLine({ check }: { check: Project['check'] }) {
  const { t } = useTranslation();
  if (check === 'ready')
    return (
      <span className="flex items-center gap-1 font-medium text-success">
        <IconCircleCheckFilled size={16} aria-hidden />
        {t('check.ready')}
      </span>
    );
  if (check === 'warn')
    return (
      <span className="flex items-center gap-1 rounded-xs bg-warning-subtle px-1_5 font-medium text-warning">
        <IconAlertTriangle size={16} stroke={1.5} aria-hidden />
        {t('check.hints', { count: 2 })}
      </span>
    );
  return (
    <span className="flex items-center gap-1 text-text-muted">
      <IconCircleDashed size={16} stroke={1.5} aria-hidden />
      {t('check.unchecked')}
    </span>
  );
}

function Tile({ p, list }: { p: Project; list: boolean }) {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  const [fav, setFav] = useState(p.favorite);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const name = t(`mock.project.${p.id}`);
  const open = () => set({ view: 'workspace', work: 'done' });
  return (
    <li
      className={`group relative flex overflow-hidden rounded-md border border-separator bg-surface hover:border-border-hover ${list ? 'items-center gap-3 p-1' : 'flex-col'}`}
      onContextMenu={(e) => {
        e.preventDefault();
        setMenuAt({ x: e.clientX, y: e.clientY });
      }}
    >
      <img src={asset(p.img)} alt="" className={list ? 'h-control-xl w-12 rounded-sm object-cover' : 'aspect-video w-full object-cover'} />
      <span className={`flex min-w-0 flex-1 ${list ? 'items-center gap-6' : 'flex-col gap-1 p-3'}`}>
        <AriaButton onPress={open} className={`truncate text-left text-lg font-semibold outline-none after:absolute after:inset-0 after:rounded-md data-focus-visible:after:focus-ring-inset ${list ? 'w-1/3' : ''}`}>
          {name}
        </AriaButton>
        <span className="text-text-muted">{t(`when.${p.when}`)}</span>
        <span className={`flex items-center justify-between gap-2 ${list ? 'flex-1' : 'mt-1'}`}>
          <CheckLine check={p.check} />
          <Badge>{t(`tag.${p.tag}`)}</Badge>
        </span>
      </span>
      <span className={`flex gap-0_5 ${list ? '' : 'absolute top-2 right-2 rounded-sm bg-surface-overlay/90'}`}>
        <IconButton label={t(fav ? 'tile.unfavorite' : 'tile.favorite', { name })} icon={fav ? IconStarFilled : IconStar} selected={fav} onPress={() => setFav(!fav)} size="sm" />
        <MenuTrigger>
          <AriaButton aria-label={t('tile.actions', { name })} className={`flex size-control-sm cursor-default items-center justify-center rounded-sm text-text-muted data-hovered:bg-surface-hover ${ring}`}>
            <IconDots size={16} stroke={1.5} aria-hidden />
          </AriaButton>
          <Popover placement="bottom end" offset={4} className={popoverClass}>
            <Menu aria-label={t('tile.actions', { name })}>
              <TileMenuItems name={name} />
            </Menu>
          </Popover>
        </MenuTrigger>
      </span>
      <ContextMenu at={menuAt} onClose={() => setMenuAt(null)} label={t('tile.actions', { name })}>
        <TileMenuItems name={name} />
      </ContextMenu>
    </li>
  );
}

function Projects() {
  const { t } = useTranslation();
  const state = useV((s) => s.startState);
  const set = useV((s) => s.set);
  const [query, setQuery] = useState(state === 'search' ? 'halter' : '');
  const [tab, setTab] = useState('recent');
  const [sort, setSort] = useState('modified');
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const q = query.trim().toLowerCase();
  const shown = projects.filter((p) => (tab === 'recent' || p.favorite) && t(`mock.project.${p.id}`).toLowerCase().includes(q));
  return (
    <section aria-labelledby="projects-title" className="flex flex-col gap-3 rounded-md border border-separator bg-surface p-4">
      <h2 id="projects-title" className="sr-only">
        {t('start.projects')}
      </h2>
      <div className="flex flex-wrap items-center gap-3">
        {/* A filter, not tabs: a toggle group (tabs would point to panels that do not exist). */}
        <ToggleButtonGroup
          aria-label={t('start.projects')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[tab]}
          onSelectionChange={(keys) => setTab(String([...keys][0] ?? 'recent'))}
          className="flex gap-1"
        >
          {(['recent', 'favorites'] as const).map((id) => (
            <ToggleButton
              key={id}
              id={id}
              className={`flex h-control-lg cursor-default items-center gap-2 rounded-sm px-3 text-text-muted data-hovered:bg-surface-hover data-selected:bg-surface-sunken data-selected:font-semibold data-selected:text-text ${ring}`}
            >
              {id === 'recent' ? <IconClock size={16} stroke={1.5} aria-hidden /> : <IconStar size={16} stroke={1.5} aria-hidden />}
              {t(`start.${id}`)}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <span className="flex-1" />
        <SearchField aria-label={t('start.search')} value={query} onChange={setQuery} className="w-menu-wide">
          <span className="flex h-control-md items-center gap-2 rounded-sm border border-border bg-surface px-2 focus-within:focus-ring">
            <IconSearch size={16} stroke={1.5} aria-hidden className="text-text-muted" />
            <Input placeholder={t('start.search')} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-subtle [&::-webkit-search-cancel-button]:hidden" />
          </span>
        </SearchField>
        <Select
          label={t('start.sort')}
          hideLabel
          className="w-menu-min"
          options={[
            { id: 'modified', label: t('start.sortModified') },
            { id: 'name', label: t('start.sortName') },
            { id: 'created', label: t('start.sortCreated') },
          ]}
          value={sort}
          onChange={setSort}
        />
        <Segment
          label={t('start.layout')}
          value={layout}
          onChange={setLayout}
          options={[
            { id: 'grid', label: t('start.grid'), icon: IconLayoutGrid, iconOnly: true },
            { id: 'list', label: t('start.list'), icon: IconList, iconOnly: true },
          ]}
        />
      </div>
      {state === 'loading' ? (
        <Skeleton label={t('start.loading')} />
      ) : state === 'error' ? (
        <ErrorState title={t('start.errorTitle')} cause={t('start.errorCause')} details={t('start.errorDetails')} onRetry={() => set({ startState: 'projects' })} />
      ) : state === 'empty' ? (
        <EmptyState icon={IconSparkles} title={t('start.emptyTitle')} body={t('start.emptyBody')}>
          <Button variant="primary" icon={IconSparkles} onPress={() => document.getElementById('start-ask')?.focus()}>
            {t('start.describe')}
          </Button>
          <Button icon={IconStack2} onPress={() => run('template.pick')}>
            {t('cmd.template.pick')}
          </Button>
        </EmptyState>
      ) : shown.length === 0 ? (
        <p className="m-0 p-4 text-text-muted">{t('start.noMatch', { query })}</p>
      ) : (
        <>
          {q ? (
            <p role="status" className="m-0 text-text-muted">
              {t('start.found', { count: shown.length })}
            </p>
          ) : null}
          <ul className={`m-0 list-none p-0 ${layout === 'grid' ? 'grid grid-cols-2 gap-3 @4xl:grid-cols-3 @6xl:grid-cols-4' : 'flex flex-col gap-1'}`}>
            {shown.map((p) => (
              <Tile key={p.id} p={p} list={layout === 'list'} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export function Start() {
  const { t } = useTranslation();
  const set = useV((s) => s.set);
  const [ask, setAsk] = useState('');
  const state = useV((s) => s.startState);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-titlebar shrink-0 items-center gap-1 border-b border-separator bg-surface pr-1 pl-3">
        <Logo />
        <span className="flex-1" />
        <SearchButton />
        <WindowControls />
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <div className="flex flex-col gap-4 p-5">
          <nav aria-label={t('start.actions')} className="flex gap-1">
            <Button variant="quiet" icon={IconFilePlus} onPress={() => run('project.new')}>
              {t('cmd.project.new')}
            </Button>
            <Button variant="quiet" icon={IconFolderOpen} onPress={() => run('project.open')}>
              {t('cmd.project.openDialog')}
            </Button>
            <Button variant="quiet" icon={IconFileImport} onPress={() => run('project.import')}>
              {t('cmd.project.importDialog')}
            </Button>
            <span className="flex-1" />
            <Button variant="quiet" icon={IconTrash} onPress={() => run('start.trash')}>
              {t('start.trash', { count: 2 })}
            </Button>
          </nav>
          <section aria-labelledby="ask-title" className="flex flex-col gap-3 rounded-md border border-separator bg-surface p-4">
            <h2 id="ask-title" className="m-0 flex items-center gap-2 text-lg font-semibold">
              <IconSparkles size={20} stroke={1.5} aria-hidden className="text-accent-text" />
              {t('panel.assistant')}
            </h2>
            <form
              className="flex gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                set({ view: 'workspace', work: 'working' });
              }}
            >
              <TextField aria-label={t('start.ask')} value={ask} onChange={setAsk} className="flex flex-1">
                <Input id="start-ask" placeholder={t('start.ask')} className={`h-control-xl flex-1 rounded-sm border border-border bg-surface px-3 text-lg placeholder:text-text-subtle ${ring}`} />
              </TextField>
              <Button type="submit" variant="primary" size="lg" icon={IconSparkles} className="h-control-xl">
                {t('start.askButton')}
              </Button>
            </form>
          </section>
          <Projects />
          {state === 'loading' || state === 'error' ? null : (
            <section aria-labelledby="templates-title" className="flex flex-col gap-3 rounded-md border border-separator bg-surface p-4">
              <h2 id="templates-title" className="m-0 flex items-center gap-2 text-lg font-semibold">
                <IconStack2 size={20} stroke={1.5} aria-hidden />
                {t('start.templates')}
              </h2>
              <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 @5xl:grid-cols-5">
                {templates.map((tpl) => (
                  <li key={tpl.id} className="relative overflow-hidden rounded-md border border-separator hover:border-border-hover">
                    <img src={asset(tpl.img)} alt="" className="aspect-video w-full object-cover" />
                    <AriaButton
                      onPress={() => set({ dialog: 'template' })}
                      className="block w-full px-3 py-2 text-left font-semibold outline-none after:absolute after:inset-0 after:rounded-md data-focus-visible:after:focus-ring-inset"
                    >
                      {t(`template.${tpl.id}`)}
                    </AriaButton>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
