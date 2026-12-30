import {
  IconAlertTriangle,
  IconBoxModel2,
  IconCheck,
  IconChevronDown,
  IconCircleCheck,
  IconCircleCheckFilled,
  IconDots,
  IconFileExport,
  IconLayoutSidebarLeftExpand,
  IconLayoutSidebarRightExpand,
  IconMinus,
  IconSearch,
  IconSquare,
  IconStack2,
  IconX,
  IconBoxMultiple,
  IconClock,
  IconSettings,
  type Icon,
} from '@tabler/icons-react';
import { useRef, useState, type ReactNode } from 'react';
import {
  Button as AriaButton,
  Dialog,
  DialogTrigger,
  Heading,
  MenuSection as AriaMenuSection,
  MenuTrigger,
  OverlayArrow,
  Popover,
  SubmenuTrigger,
  Toolbar,
  MenuItem as AriaMenuItem,
} from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run, useCmd, useCtx } from './actions';
import { AssistantPanel } from './AssistantPanel';
import { offers } from './offers';
import { ProjectPanel } from './ProjectPanel';
import { Scene3d } from './Scene3d';
import { effectiveOpen, panelLimits, useV, type PanelId } from './store';
import { Banner, Button, ContextMenu, IconButton, Keys, Menu, MenuItem, MenuSection, MenuSeparator, popoverClass, ring, Select } from './ui';

/** A menu row bound to a registered command: icon, name, keys and reason all come from the register. */
export function CmdItem({ id, label }: { id: string; label?: string }) {
  const cmd = useCmd(id);
  return <MenuItem id={id} icon={cmd.icon} label={label ?? cmd.label} keys={cmd.keys} reason={cmd.reason} danger={cmd.danger} onAction={cmd.run} />;
}

/** An icon button bound to a registered command. */
export function CmdButton({ id, size, selected, placement }: { id: string; size?: 'sm' | 'md' | 'lg'; selected?: boolean; placement?: 'bottom' | 'top' | 'left' | 'right' }) {
  const cmd = useCmd(id);
  if (!cmd.icon) return null;
  return <IconButton label={cmd.label} icon={cmd.icon} keys={cmd.keys} reason={cmd.reason} selected={selected} onPress={cmd.run} {...(size ? { size } : {})} {...(placement ? { placement } : {})} />;
}

export function Logo({ withName = true }: { withName?: boolean }) {
  return (
    <span className="flex items-center gap-2 pr-2">
      <img src="/favicon.svg" alt="" className="size-5" />
      {withName ? <span className="text-lg font-semibold @max-6xl:sr-only">PartBuddy</span> : null}
    </span>
  );
}

function Divider() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-separator" />;
}

export function WindowControls() {
  const { t } = useTranslation();
  return (
    <span className="ml-1 flex">
      <IconButton label={t('cmd.window.minimize')} icon={IconMinus} onPress={() => run('window.minimize')} />
      <IconButton label={t('cmd.window.maximize')} icon={IconSquare} onPress={() => run('window.maximize')} />
      <IconButton label={t('cmd.window.close')} icon={IconX} onPress={() => run('window.close')} />
    </span>
  );
}

/** Looks like a field, opens the command search (concept §5). */
export function SearchButton() {
  const { t } = useTranslation();
  return (
    <AriaButton
      onPress={() => run('app.palette')}
      className={`flex h-control-md min-w-menu-min shrink cursor-default items-center gap-2 whitespace-nowrap rounded-sm border border-border bg-surface-sunken px-2 text-text-muted data-hovered:border-border-hover ${ring} @max-wide:min-w-0`}
    >
      <IconSearch size={16} stroke={1.5} aria-hidden className="shrink-0" />
      <span className="flex-1 text-left @max-wide:sr-only">{t('title.search')}</span>
      <Keys keys={['Ctrl', 'K']} quiet />
    </AriaButton>
  );
}

const triggerClass = `flex h-control-md shrink-0 cursor-default items-center gap-1 whitespace-nowrap rounded-sm px-2 data-hovered:bg-surface-hover data-pressed:bg-surface-pressed ${ring}`;

function ProjectMenu() {
  const { t } = useTranslation();
  const open = useCmd('project.open');
  return (
    <MenuTrigger>
      <AriaButton className={`${triggerClass} font-semibold`}>
        {t('mock.project.holder')}
        <IconChevronDown size={16} stroke={1.5} aria-hidden className="text-text-muted" />
      </AriaButton>
      <Popover placement="bottom start" offset={4} className={popoverClass}>
        <Menu aria-label={t('title.projectMenu')}>
          <CmdItem id="project.new" />
          <MenuItem id="open" icon={open.icon} label={t('cmd.project.openDialog')} keys={open.keys} onAction={open.run} />
          <SubmenuTrigger>
            <MenuItem id="recent" icon={IconClock} label={t('menu.recent')} submenu />
            <Popover offset={-4} className={popoverClass}>
              <Menu aria-label={t('menu.recent')}>
                {(['holder', 'clip', 'sensor'] as const).map((p) => (
                  <MenuItem key={p} id={p} label={t(`mock.project.${p}`)} checked={p === 'holder'} onAction={() => run('project.open')} />
                ))}
              </Menu>
            </Popover>
          </SubmenuTrigger>
          <MenuSeparator />
          <CmdItem id="project.rename" />
          <CmdItem id="project.versions" />
          <CmdItem id="project.saveVersion" />
          <MenuSeparator />
          <SubmenuTrigger>
            <MenuItem id="export" icon={IconFileExport} label={t('menu.export')} submenu />
            <Popover offset={-4} className={popoverClass}>
              <Menu aria-label={t('menu.export')}>
                <CmdItem id="project.export3mf" />
                <CmdItem id="project.exportStep" />
                <CmdItem id="project.slicer" />
              </Menu>
            </Popover>
          </SubmenuTrigger>
          <CmdItem id="project.showFolder" />
          <MenuSeparator />
          <CmdItem id="project.trash" />
          <CmdItem id="project.deleteForever" />
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function VersionMenu() {
  const { t } = useTranslation();
  return (
    <MenuTrigger>
      <AriaButton className={`${triggerClass} text-text-muted tabular-nums @max-6xl:hidden`}>
        {t('title.version', { n: 7 })}
        <IconChevronDown size={16} stroke={1.5} aria-hidden />
      </AriaButton>
      <Popover placement="bottom start" offset={4} className={popoverClass}>
        <Menu aria-label={t('cmd.project.versions')}>
          {[7, 6, 5].map((n) => (
            <MenuItem key={n} id={String(n)} icon={IconStack2} label={`${t('title.version', { n })} · ${t(`mock.version.${n}`)}`} checked={n === 7} onAction={() => run('project.versions')} />
          ))}
          <MenuSeparator />
          <CmdItem id="project.versions" />
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function ProviderMenu() {
  const { t } = useTranslation();
  const work = useV((s) => s.work);
  return (
    <MenuTrigger>
      <AriaButton className={`${triggerClass} border border-border @max-wide:hidden`}>
        <span className={`size-2 rounded-full ${work === 'quota' ? 'bg-warning-solid' : 'bg-success-solid'}`} aria-hidden />
        {t('title.provider')}
        <IconChevronDown size={16} stroke={1.5} aria-hidden className="text-text-muted" />
      </AriaButton>
      <Popover placement="bottom end" offset={4} className={popoverClass}>
        <Menu aria-label={t('cmd.assistant.switch')}>
          <MenuItem id="claude" label={t('provider.claude')} checked />
          <MenuItem id="chatgpt" label={t('provider.chatgpt')} checked={false} onAction={() => run('assistant.switch')} />
          <MenuItem id="local" label={t('provider.local')} checked={false} reason={t('reason.noLocalModel')} />
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function CheckFinding({ n, title, detail }: { n: number; title: string; detail: string }) {
  const { t } = useTranslation();
  return (
    <li className="flex gap-3 border-t border-separator py-3">
      <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-warning-solid text-xs font-semibold text-text">
        {n}
      </span>
      <span className="flex flex-1 flex-col gap-1">
        <span className="flex items-center gap-2 font-semibold">
          <IconAlertTriangle size={16} stroke={1.5} aria-hidden className="text-warning" />
          {title}
        </span>
        <span className="text-text-muted">{detail}</span>
        <span className="mt-1 flex gap-2">
          <Button size="sm" onPress={() => run('check.show')}>
            {t('cmd.check.show')}
          </Button>
          <Button size="sm" onPress={() => run('check.fix')}>
            {t('check.fixThis')}
          </Button>
        </span>
      </span>
    </li>
  );
}

/** The check chip in the title bar opens the check as a popover anchored to it (zielbild druckpruefung A + B). */
function CheckChip() {
  const { t } = useTranslation();
  const c = useCtx();
  const isOpen = useV((s) => s.checkOpen);
  const set = useV((s) => s.set);
  const [material, setMaterial] = useState('pla');
  const [printer, setPrinter] = useState('p1s');
  if (c.check === 'none') return null;
  const warn = c.check === 'warn';
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={(open) => set({ checkOpen: open })}>
      <AriaButton
        className={`flex h-control-md shrink-0 cursor-default items-center gap-1 whitespace-nowrap rounded-sm border px-2 font-medium tabular-nums ${ring} ${warn ? 'border-warning-border bg-warning-subtle text-warning' : 'border-success-border bg-success-subtle text-success'}`}
      >
        {warn ? <IconAlertTriangle size={16} stroke={1.5} aria-hidden /> : <IconCircleCheckFilled size={16} aria-hidden />}
        <span className="text-text">{t('check.ready')}</span>
        {warn ? <span className="@max-6xl:hidden"> · {t('check.hints', { count: 2 })}</span> : null}
        <IconChevronDown size={16} stroke={1.5} aria-hidden className="text-text-muted" />
      </AriaButton>
      <Popover placement="bottom" offset={10} className={`${popoverClass} w-dialog-sm max-w-none overflow-visible p-0`}>
        <OverlayArrow className="pb-arrow">
          <span aria-hidden className="block size-3 translate-y-1_5 rotate-45 border-t border-l border-separator bg-surface-overlay shadow-none" />
        </OverlayArrow>
        <Dialog className="flex flex-col gap-3 p-4 outline-none">
          <div className="flex items-center justify-between">
            <Heading slot="title" className="m-0 text-xl font-semibold">
              {t('check.title')}
            </Heading>
            <IconButton label={t('common.close')} keys={['Esc']} icon={IconX} onPress={() => set({ checkOpen: false })} />
          </div>
          <Banner tone={warn ? 'warning' : 'success'}>{warn ? t('check.bannerWarn', { count: 2 }) : t('check.bannerOk')}</Banner>
          <div className="grid grid-cols-2 gap-3">
            <Select label={t('set.material')} options={[{ id: 'pla', label: 'PLA Matt' }, { id: 'petg', label: 'PETG' }]} value={material} onChange={setMaterial} />
            <Select label={t('set.printer')} options={[{ id: 'p1s', label: 'Bambu Lab P1S 0,4 mm' }, { id: 'mk4', label: 'Prusa MK4S 0,4 mm' }]} value={printer} onChange={setPrinter} />
          </div>
          <ul className="m-0 flex list-none flex-col p-0">
            {warn ? (
              <>
                <CheckFinding n={1} title={t('check.f1')} detail={t('check.f1d')} />
                <CheckFinding n={2} title={t('check.f2')} detail={t('check.f2d')} />
              </>
            ) : null}
            {(['bed', 'closed', 'face'] as const).map((k) => (
              <li key={k} className="flex items-center gap-3 border-t border-separator py-2">
                <IconCircleCheck size={18} stroke={1.5} aria-hidden className="text-success" />
                {t(`check.ok.${k}`)}
              </li>
            ))}
          </ul>
        </Dialog>
      </Popover>
    </DialogTrigger>
  );
}

function TitleBar() {
  const { t } = useTranslation();
  const c = useCtx();
  return (
    <header className="flex h-titlebar shrink-0 items-center gap-1 border-b border-separator bg-surface pr-1 pl-3">
      <Logo />
      <Divider />
      <ProjectMenu />
      <VersionMenu />
      <Divider />
      <CmdButton id="edit.undo" />
      <CmdButton id="edit.redo" />
      <span className="ml-2 flex items-center gap-1 whitespace-nowrap text-text-muted @max-wide:hidden">
        <IconCheck size={16} stroke={1.5} aria-hidden />
        {t(c.assistant === 'working' ? 'title.saving' : 'title.saved')}
      </span>
      <span className="flex-1" />
      <CheckChip />
      <MenuTrigger>
        <Button variant="quiet" icon={IconFileExport} isDisabled={c.bodies === 0}>
          <span className="@max-6xl:sr-only">{t('menu.export')}</span>
          <IconChevronDown size={16} stroke={1.5} aria-hidden className="text-text-muted" />
        </Button>
        <Popover placement="bottom end" offset={4} className={popoverClass}>
          <Menu aria-label={t('menu.export')}>
            <CmdItem id="project.export3mf" />
            <CmdItem id="project.exportStep" />
            <CmdItem id="project.slicer" />
          </Menu>
        </Popover>
      </MenuTrigger>
      <SearchButton />
      <ProviderMenu />
      <IconButton label={t('cmd.app.settings')} icon={IconSettings} keys={['Ctrl', ',']} onPress={() => run('app.settings')} />
      <WindowControls />
    </header>
  );
}

// ——— Panels ——————————————————————————————————————————————————————————————————

function Splitter({ id }: { id: PanelId }) {
  const { t } = useTranslation();
  const width = useV((s) => s.panels[id].width);
  const setPanel = useV((s) => s.setPanel);
  const zoom = useV((s) => s.zoom);
  const limits = panelLimits[id];
  const drag = useRef<{ x: number; w: number } | null>(null);
  const clamp = (w: number) => Math.round(Math.min(limits.max, Math.max(limits.min, w)));
  const sign = id === 'project' ? 1 : -1;
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t(`panel.${id}.resize`)}
      aria-valuenow={width}
      aria-valuemin={limits.min}
      aria-valuemax={limits.max}
      tabIndex={0}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, w: width };
      }}
      onPointerMove={(e) => {
        if (drag.current) setPanel(id, { width: clamp(drag.current.w + (sign * (e.clientX - drag.current.x)) / zoom) });
      }}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={() => setPanel(id, { width: limits.initial })}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 32 : 8;
        if (e.key === 'ArrowLeft') setPanel(id, { width: clamp(width - sign * step) });
        else if (e.key === 'ArrowRight') setPanel(id, { width: clamp(width + sign * step) });
        else if (e.key === 'Home') setPanel(id, { width: limits.min });
        else if (e.key === 'End') setPanel(id, { width: limits.max });
        else if (e.key === 'Enter') setPanel(id, { width: limits.initial });
        else return;
        e.preventDefault();
      }}
      className={`absolute top-0 bottom-0 z-10 w-2 cursor-col-resize outline-none after:absolute after:inset-y-0 after:left-1/2 after:w-px after:bg-transparent hover:after:bg-accent focus-visible:after:w-0_5 focus-visible:after:bg-focus ${id === 'project' ? '-right-1' : '-left-1'}`}
    />
  );
}

export function PanelShell({
  id,
  title,
  rail,
  actions,
  children,
}: {
  id: PanelId;
  title: string;
  rail: { icon: Icon; label: string; onPress: () => void }[];
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const open = useV((s) => effectiveOpen(s, id));
  const width = useV((s) => s.panels[id].width);
  const setPanel = useV((s) => s.setPanel);
  const left = id === 'project';
  const border = left ? 'border-r' : 'border-l';
  const toggleKeys = left ? ['Ctrl', 'B'] : ['Ctrl', 'J'];
  if (!open) {
    return (
      <nav data-region={id} tabIndex={-1} aria-label={title} className={`flex w-rail shrink-0 flex-col items-center gap-1 ${border} border-separator bg-surface py-2 outline-none focus-visible:focus-ring-inset`}>
        <IconButton
          label={t(`panel.${id}.expand`)}
          keys={toggleKeys}
          icon={left ? IconLayoutSidebarLeftExpand : IconLayoutSidebarRightExpand}
          placement={left ? 'right' : 'left'}
          onPress={() => setPanel(id, { open: true })}
        />
        <span aria-hidden className="my-1 h-px w-6 bg-separator" />
        {rail.map((r) => (
          <IconButton
            key={r.label}
            label={r.label}
            icon={r.icon}
            placement={left ? 'right' : 'left'}
            onPress={() => {
              r.onPress();
              setPanel(id, { open: true });
            }}
          />
        ))}
      </nav>
    );
  }
  return (
    <section
      data-region={id}
      tabIndex={-1}
      aria-label={title}
      style={{ width }}
      className={`relative flex min-h-0 shrink-0 flex-col ${border} border-separator bg-surface outline-none focus-visible:focus-ring-inset`}
    >
      <header className="flex h-control-xl shrink-0 items-center gap-1 pr-2 pl-4">
        <h2 className="m-0 flex-1 text-lg font-semibold">{title}</h2>
        {actions}
        <IconButton
          label={t(`panel.${id}.collapse`)}
          keys={toggleKeys}
          icon={left ? IconLayoutSidebarRightExpand : IconLayoutSidebarLeftExpand}
          onPress={() => setPanel(id, { open: false })}
        />
      </header>
      {children}
      <Splitter id={id} />
    </section>
  );
}

// ——— Context menu shared by tree and viewport (concept §7) ——————————————————————

function SymbolItem({ id, icon: I, label, reason, onAction }: { id: string; icon: Icon; label: string; reason?: string | undefined; onAction: () => void }) {
  return (
    <AriaMenuItem
      id={id}
      textValue={label}
      isDisabled={Boolean(reason)}
      onAction={onAction}
      className="flex cursor-default flex-col items-center gap-1 rounded-sm px-1 py-2 text-xs text-text outline-none data-focused:bg-surface-hover data-disabled:text-text-disabled data-focus-visible:focus-ring-inset"
    >
      <I size={20} stroke={1.5} aria-hidden />
      {label}
    </AriaMenuItem>
  );
}

function CmdSymbol({ id }: { id: string }) {
  const { t } = useTranslation();
  const cmd = useCmd(id);
  if (!cmd.icon) return null;
  return <SymbolItem id={`quick:${id}`} icon={cmd.icon} label={t(`quick.${id}`, { defaultValue: cmd.label })} reason={cmd.reason} onAction={cmd.run} />;
}

const swatch = { pla: 'bg-material-pla', petg: 'bg-material-petg', abs: 'bg-material-abs' };

export function SelectionMenu() {
  const { t } = useTranslation();
  const c = useCtx();
  const head = c.selection === 'body' ? ['edit.copy', 'edit.duplicate', 'edit.rename', 'edit.delete'] : offers(c, 'context').map((o) => o.id);
  if (c.selection === 'face') {
    return (
      <>
        <AriaMenuSection aria-label={t('menu.quick')} className="grid grid-cols-4 gap-0_5 border-b border-separator pb-1">
          {head.map((id) => (
            <CmdSymbol key={id} id={id} />
          ))}
        </AriaMenuSection>
        <MenuSection title={t('menu.edit')}>
          <CmdItem id="edit.dimensions" />
          <CmdItem id="edit.pushPull" />
        </MenuSection>
        <MenuSeparator />
        <MenuSection title={t('menu.view')}>
          <CmdItem id="view.zoomSelection" />
          <CmdItem id="check.faceHere" />
        </MenuSection>
      </>
    );
  }
  return (
    <>
      <AriaMenuSection aria-label={t('menu.quick')} className="grid grid-cols-4 gap-0_5 border-b border-separator pb-1">
        {head.map((id) => (
          <CmdSymbol key={id} id={id} />
        ))}
      </AriaMenuSection>
      <MenuSection title={t('menu.edit')}>
        <CmdItem id="edit.dimensions" />
        <SubmenuTrigger>
          <MenuItem id="material" icon={IconBoxModel2} label={t('cmd.edit.material')} submenu />
          <Popover offset={-4} className={popoverClass}>
            <Menu aria-label={t('cmd.edit.material')} onAction={() => run('edit.material')}>
              {(['pla', 'petg', 'abs'] as const).map((m) => (
                <AriaMenuItem key={m} id={m} textValue={m.toUpperCase()} className="flex min-h-control-md cursor-default items-center gap-2 rounded-sm px-2 outline-none data-focused:bg-surface-hover">
                  <span aria-hidden className={`size-4 rounded-xs border border-border ${swatch[m]}`} />
                  {m.toUpperCase()}
                </AriaMenuItem>
              ))}
            </Menu>
          </Popover>
        </SubmenuTrigger>
        <CmdItem id="edit.move" />
        <CmdItem id="assembly.connect" />
      </MenuSection>
      <MenuSeparator />
      <MenuSection title={t('menu.view')}>
        <CmdItem id="view.isolate" />
        <CmdItem id="view.hide" />
        <CmdItem id="view.zoomSelection" />
        <CmdItem id="view.section" label={t('menu.sectionHere')} />
      </MenuSection>
      <MenuSeparator />
      <MenuSection title={t('menu.structure')}>
        <CmdItem id="assembly.group" />
        <MenuItem id="standard" icon={IconBoxMultiple} label={t('menu.markStandard')} onAction={() => run('menu.markStandard')} />
      </MenuSection>
      <MenuSeparator />
      <MenuSection title={t('menu.danger')}>
        <CmdItem id="edit.delete" />
      </MenuSection>
    </>
  );
}

// ——— Viewport ———————————————————————————————————————————————————————————————

function DisplayMenu() {
  const { t } = useTranslation();
  const mode = useV((s) => s.displayMode);
  const c = useCtx();
  const ids = ['view.mode.edges', 'view.mode.shaded', 'view.mode.hidden', 'view.mode.xray', 'view.mode.wire'];
  const current = ['view.mode.shaded', 'view.mode.edges', 'view.mode.hidden', 'view.mode.xray', 'view.mode.wire'][mode - 1];
  return (
    <MenuTrigger>
      <TooltipButton label={t('toolbar.display')} isDisabled={c.bodies === 0}>
        <IconBoxModel2 size={18} stroke={1.5} aria-hidden />
        <IconChevronDown size={14} stroke={1.5} aria-hidden />
      </TooltipButton>
      <Popover placement="bottom start" offset={6} className={popoverClass}>
        <Menu aria-label={t('toolbar.display')} selectionMode="single" selectedKeys={current ? [current] : []}>
          {ids.map((id) => (
            <ModeItem key={id} id={id} checked={id === current} />
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

function ModeItem({ id, checked }: { id: string; checked: boolean }) {
  const cmd = useCmd(id);
  return <MenuItem id={id} label={cmd.label} keys={cmd.keys} checked={checked} onAction={cmd.run} />;
}

/** A toolbar trigger with a visible label in its tooltip (menu triggers cannot use IconButton). */
function TooltipButton({ label, isDisabled, children }: { label: string; isDisabled?: boolean; children: ReactNode }) {
  return (
    <AriaButton
      aria-label={label}
      isDisabled={isDisabled ?? false}
      className={`flex h-control-md cursor-default items-center gap-0_5 rounded-sm px-1_5 text-text-muted data-hovered:bg-surface-hover data-hovered:text-text data-disabled:text-text-disabled ${ring}`}
    >
      {children}
    </AriaButton>
  );
}

function ViewToolbar() {
  const { t } = useTranslation();
  const ortho = useV((s) => s.ortho);
  return (
    <Toolbar aria-label={t('toolbar.label')} className="pb-floating absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0_5 rounded-md p-1">
      <DisplayMenu />
      <CmdButton id="view.projection" selected={ortho} />
      <CmdButton id="view.fit" />
      <Divider />
      <CmdButton id="view.section" />
      <CmdButton id="view.measure" />
      <CmdButton id="view.overhang" />
      <CmdButton id="view.wall" />
      <Divider />
      <CmdButton id="view.explode" />
      <CmdButton id="assembly.plate" />
      <Divider />
      <CmdButton id="view.screenshot" />
    </Toolbar>
  );
}

function SelectionBar() {
  const { t } = useTranslation();
  const c = useCtx();
  const set = useV((s) => s.set);
  const list = offers(c, 'selection');
  return (
    <Toolbar aria-label={t('selection.bar')} className="pb-floating absolute bottom-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-0_5 rounded-md py-1 pr-1 pl-3">
      <span className="mr-2 font-semibold">{t(c.selection === 'face' ? 'selection.face' : 'selection.body', { count: 1 })}</span>
      <Divider />
      {list.map((o) => (
        <CmdButton key={o.id} id={o.id} placement="top" />
      ))}
      <IconButton
        label={t('selection.more')}
        keys={['Ctrl', 'K']}
        icon={IconDots}
        placement="top"
        onPress={() => set({ palette: { open: true, query: '' } })}
      />
    </Toolbar>
  );
}

function Viewport() {
  const { t } = useTranslation();
  const c = useCtx();
  const mode = useV((s) => s.displayMode);
  const theme = useV((s) => s.theme);
  const contrast = useV((s) => s.contrast);
  const work = useV((s) => s.work);
  const set = useV((s) => s.set);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const select = c.selection === 'face' ? 'face' : c.selection === 'body' ? 'body' : 'none';
  const openMenu = (x: number, y: number) => {
    if (c.bodies === 0) return;
    if (c.selection === 'none') set({ work: 'body' });
    setMenuAt({ x, y });
  };
  return (
    <main
      data-region="viewport"
      tabIndex={-1}
      aria-label={t('viewport.label')}
      className="pb-viewport-bg relative min-w-0 flex-1 overflow-hidden outline-none focus-visible:focus-ring-inset"
      onPointerDown={(e) => {
        if (e.button === 2) down.current = { x: e.clientX, y: e.clientY };
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        // Right drag pans the camera; only a right click (< 4 px) opens the menu (concept §7).
        const start = down.current ?? { x: e.clientX, y: e.clientY };
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4) openMenu(e.clientX, e.clientY);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          openMenu(r.left + r.width / 2, r.top + r.height / 2);
        }
      }}
    >
      {c.bodies > 0 ? (
        <Scene3d mode={mode} select={select} look={`${theme}-${String(contrast)}`} />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <p className="m-0 max-w-text-max text-center text-text-muted">{t('viewport.empty')}</p>
        </div>
      )}
      <ViewToolbar />
      <Toolbar aria-label={t('toolbar.camera')} orientation="vertical" className="pb-floating absolute top-3 right-3 z-20 flex flex-col gap-0_5 rounded-md p-1">
        <CmdButton id="view.home" placement="left" />
        <CmdButton id="view.zoomSelection" placement="left" />
      </Toolbar>
      {work === 'face' || work === 'body' ? <SelectionBar /> : null}
      <ContextMenu at={menuAt} onClose={() => setMenuAt(null)} label={t('menu.context')}>
        <SelectionMenu />
      </ContextMenu>
    </main>
  );
}

function StatusBar() {
  const { t } = useTranslation();
  const c = useCtx();
  const zoom = useV((s) => s.zoom);
  const offer = offers(c, 'status')[0];
  const info = c.selection === 'face' ? t('status.face') : c.selection === 'body' ? t('status.body') : t('status.nothing');
  return (
    <footer
      data-region="status"
      tabIndex={-1}
      aria-label={t('status.label')}
      className="flex h-statusbar shrink-0 items-center gap-3 border-t tabular-nums border-separator bg-surface px-3 text-sm text-text-muted outline-none focus-visible:focus-ring-inset"
    >
      <span className="flex items-center gap-1_5">
        <span aria-hidden className="size-2 rounded-full bg-success-solid" />
        {t('status.solidcraft')}
      </span>
      <Divider />
      <span>{t('status.mesh', { bodies: c.bodies, faces: c.bodies ? 38 : 0 })}</span>
      <Divider />
      <span>{info}</span>
      {offer ? <StatusOffer id={offer.id} /> : null}
      <span className="flex-1" />
      <span>{Math.round(zoom * 100)} %</span>
      <Divider />
      <span>{t('status.units')}</span>
    </footer>
  );
}

function StatusOffer({ id }: { id: string }) {
  const cmd = useCmd(id);
  return (
    <AriaButton onPress={cmd.run} className={`cursor-default rounded-xs text-text underline underline-offset-2 data-hovered:text-accent-text ${ring}`}>
      {cmd.label}
    </AriaButton>
  );
}

export function Workspace() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <ProjectPanel />
        <Viewport />
        <AssistantPanel />
      </div>
      <StatusBar />
    </div>
  );
}

