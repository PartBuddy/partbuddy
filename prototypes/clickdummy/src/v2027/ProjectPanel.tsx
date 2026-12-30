import { IconBox, IconChevronRight, IconCircleDot, IconHierarchy2, IconNote, IconTimeline, IconVariable } from '@tabler/icons-react';
import { useState } from 'react';
import { Button as AriaButton, Tab, TabList, TabPanel, Tabs, Tree, TreeItem, TreeItemContent } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run, useCmd, useCtx } from './actions';
import { bodies, parameters } from './mock';
import { offers } from './offers';
import { useV, type ProjectTab } from './store';
import { Button, ContextMenu, EmptyState, NumberField, ring } from './ui';
import { PanelShell, SelectionMenu } from './Workspace';

const tabs: { id: ProjectTab; icon: typeof IconBox }[] = [
  { id: 'structure', icon: IconHierarchy2 },
  { id: 'timeline', icon: IconTimeline },
  { id: 'parameters', icon: IconVariable },
  { id: 'notes', icon: IconNote },
];

/** Up to two offers for an empty panel: primary + secondary (concept §6). */
function EmptyOffers() {
  const c = useCtx();
  const [first, second] = offers(c, 'empty');
  return (
    <>
      {first ? <OfferButton id={first.id} primary /> : null}
      {second ? <OfferButton id={second.id} /> : null}
    </>
  );
}

function OfferButton({ id, primary = false }: { id: string; primary?: boolean }) {
  const cmd = useCmd(id);
  return (
    <Button variant={primary ? 'primary' : 'secondary'} {...(cmd.icon ? { icon: cmd.icon } : {})} onPress={cmd.run}>
      {cmd.label}
    </Button>
  );
}

function Structure() {
  const { t } = useTranslation();
  const c = useCtx();
  const work = useV((s) => s.work);
  const set = useV((s) => s.set);
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null);
  if (c.bodies === 0) {
    return (
      <EmptyState icon={IconBox} body={t('structure.empty')}>
        <EmptyOffers />
      </EmptyState>
    );
  }
  const selected = work === 'body' || work === 'face' ? ['hook'] : [];
  const openAt = (x: number, y: number) => {
    set({ work: 'body' });
    setMenuAt({ x, y });
  };
  return (
    <div
      onKeyDownCapture={(e) => {
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          e.stopPropagation();
          const r = (document.activeElement ?? e.currentTarget).getBoundingClientRect();
          openAt(r.left + 32, r.bottom);
        }
      }}
    >
      <Tree
        aria-label={t('structure.label')}
        selectionMode="single"
        selectedKeys={selected}
        onSelectionChange={(keys) => set({ work: keys === 'all' || keys.size > 0 ? 'body' : 'done' })}
        defaultExpandedKeys={['root']}
        className="px-2 py-1 outline-none"
      >
        <TreeItem id="root" textValue={t('mock.project.holder')} className={rowClass}>
          <TreeItemContent>
            {({ isExpanded }) => (
              <Row level={0} expanded={isExpanded} icon={IconBox} label={t('mock.project.holder')} onMenu={openAt} />
            )}
          </TreeItemContent>
          {bodies.map((b) => (
            <TreeItem key={b} id={b} textValue={t(`mock.${b}`)} className={rowClass}>
              <TreeItemContent>
                <Row level={1} icon={b.startsWith('hole') ? IconCircleDot : IconBox} label={t(`mock.${b}`)} onMenu={openAt} />
              </TreeItemContent>
            </TreeItem>
          ))}
        </TreeItem>
      </Tree>
      <ContextMenu at={menuAt} onClose={() => setMenuAt(null)} label={t('menu.context')}>
        <SelectionMenu />
      </ContextMenu>
    </div>
  );
}

const rowClass =
  'group flex h-row cursor-default items-center rounded-sm text-text outline-none data-hovered:bg-surface-hover data-selected:bg-surface-selected data-selected:font-medium data-focus-visible:focus-ring-inset';

function Row({
  level,
  expanded,
  icon: I,
  label,
  onMenu,
}: {
  level: number;
  expanded?: boolean;
  icon: typeof IconBox;
  label: string;
  onMenu: (x: number, y: number) => void;
}) {
  return (
    <div
      className={`flex h-full flex-1 items-center gap-2 pr-2 ${level ? 'pl-8' : 'pl-1'}`}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
    >
      {expanded === undefined ? null : (
        <AriaButton slot="chevron" className={`flex size-5 items-center justify-center rounded-xs text-text-muted ${ring}`}>
          <IconChevronRight size={14} stroke={1.5} aria-hidden className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
        </AriaButton>
      )}
      <I size={16} stroke={1.5} aria-hidden className="text-text-muted group-data-selected:text-accent-text" />
      <span className="truncate">{label}</span>
    </div>
  );
}

function Timeline() {
  const { t } = useTranslation();
  return (
    <ol className="m-0 flex list-none flex-col p-2 tabular-nums">
      {[7, 6, 5, 4].map((n) => (
        <li key={n} className="flex items-start gap-3 rounded-sm px-2 py-2 hover:bg-surface-hover">
          <span className="mt-0_5 flex size-5 shrink-0 items-center justify-center rounded-full border border-border text-xs">{n}</span>
          <span className="flex flex-col">
            <span className={n === 7 ? 'font-medium' : ''}>{t(`mock.version.${n}`)}</span>
            <span className="text-sm text-text-muted">{t(`mock.versionWhen.${n}`)}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function Parameters() {
  const { t } = useTranslation();
  const [values, setValues] = useState(() => Object.fromEntries(parameters.map((p) => [p.id, p.value])));
  return (
    <ul className="m-0 flex list-none flex-col p-2">
      {parameters.map((p) => (
        <li key={p.id} className="flex items-center gap-2 border-b border-separator px-2 py-1">
          <span className="flex-1">{t(`param.${p.id}`)}</span>
          <NumberField
            label={t(`param.${p.id}`)}
            hideLabel
            unit="mm"
            value={values[p.id] ?? p.value}
            step={0.1}
            min={0.4}
            max={300}
            onChange={(v) => setValues({ ...values, [p.id]: v })}
            className="w-field-number"
          />
        </li>
      ))}
    </ul>
  );
}

function Notes() {
  const { t } = useTranslation();
  const c = useCtx();
  return (
    <EmptyState icon={IconNote} body={t('notes.empty')}>
      <Button onPress={() => run('note.pin')} isDisabled={c.selection === 'none'}>
        {t('cmd.note.pin')}
      </Button>
    </EmptyState>
  );
}

export function ProjectPanel() {
  const { t } = useTranslation();
  const tab = useV((s) => s.projectTab);
  const set = useV((s) => s.set);
  return (
    <PanelShell
      id="project"
      title={t('panel.project')}
      rail={tabs.map((x) => ({ icon: x.icon, label: t(`tab.${x.id}`), onPress: () => set({ projectTab: x.id }) }))}
    >
      <Tabs selectedKey={tab} onSelectionChange={(k) => set({ projectTab: String(k) as ProjectTab })} className="flex min-h-0 flex-1 flex-col">
        <TabList aria-label={t('panel.project')} className="flex gap-1 border-b border-separator px-2">
          {tabs.map((x) => (
            <Tab
              key={x.id}
              id={x.id}
              className={`-mb-px cursor-default border-b-2 border-transparent px-1_5 py-2 text-sm text-text-muted outline-none data-hovered:text-text data-selected:border-accent data-selected:font-medium data-selected:text-text data-focus-visible:focus-ring`}
            >
              {t(`tab.${x.id}`)}
            </Tab>
          ))}
        </TabList>
        <TabPanel id="structure" className="min-h-0 flex-1 overflow-auto outline-none">
          <Structure />
        </TabPanel>
        <TabPanel id="timeline" className="min-h-0 flex-1 overflow-auto outline-none">
          <Timeline />
        </TabPanel>
        <TabPanel id="parameters" className="min-h-0 flex-1 overflow-auto outline-none">
          <Parameters />
        </TabPanel>
        <TabPanel id="notes" className="min-h-0 flex-1 overflow-auto outline-none">
          <Notes />
        </TabPanel>
      </Tabs>
    </PanelShell>
  );
}
