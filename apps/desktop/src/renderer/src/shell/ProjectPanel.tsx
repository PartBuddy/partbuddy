import { IconHierarchy2, IconNote, IconTimeline, IconVariable } from '@tabler/icons-react';
import { useEffect, useLayoutEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Tab, TabList, TabPanel, Tabs } from 'react-aria-components';

import { NotesSection } from '../notes/NotesSection';
import { useStudio, type BodyModel } from '../state/store';
import { pressable } from '../ui/Button';
import { SelectionDock } from '../viewer/DimensionHud';
import { useSetToolPlace } from '../viewer/FaceTools';
import { OPEN_ACTION_EVENT } from '../viewer/SelectionActions';
import { useLayout, type ProjectTab } from './layout';
import { NoPart } from './NoPart';
import { Panel } from './Panel';
import { ParametersSection } from './ParametersSection';
import { StructurePanel } from './StructurePanel';
import { Timeline } from './Timeline';
import { Tree } from './Tree';

const TABS: { id: ProjectTab; icon: ReactNode }[] = [
  { id: 'structure', icon: <IconHierarchy2 className="size-icon" aria-hidden /> },
  { id: 'timeline', icon: <IconTimeline className="size-icon" aria-hidden /> },
  { id: 'parameters', icon: <IconVariable className="size-icon" aria-hidden /> },
  { id: 'notes', icon: <IconNote className="size-icon" aria-hidden /> },
];

const NO_BODIES: BodyModel[] = [];

/** Four short labels side by side in the narrowest panel: no padding of their own (`tabClass` has 12 px), the same states. */
const tabClass = `-mb-px inline-flex h-control-lg shrink-0 cursor-default items-center border-b-2 border-transparent text-md whitespace-nowrap text-text-muted hover:border-border-strong hover:text-text pressed:text-text selected:border-accent selected:text-text ${pressable}`;

/** Parameters and notes are one section each, filling their tab; without a part the tab says so. */
function SectionTab({ id, label, empty, children }: { id: ProjectTab; label: string; empty: string; children: ReactNode }) {
  const ready = useStudio((s) => s.model.status === 'ready');
  if (!ready) return <NoPart body={empty} testId={id} />;
  return (
    <Tree label={label} first="" testId={`${id}-tree`}>
      {children}
    </Tree>
  );
}

/**
 * The project panel on the left (UI 2027 concept, section 3): structure, timeline, parameters and notes as tabs, the
 * chosen one kept with the layout. Folded, its rail shows the four tabs as icons.
 */
export function ProjectPanel() {
  const { t } = useTranslation();
  const tab = useLayout((s) => s.tab);
  const setTab = useLayout((s) => s.setTab);
  const label = (id: ProjectTab) => t(`layout.tab.${id}`);
  const bodies = useStudio((s) => (s.model.status === 'ready' ? s.model.bodies : NO_BODIES));
  const picks = useStudio((s) => s.selections);
  const place = useSetToolPlace();
  const tooled = place === 'column';
  // A new pick opens the panel for its tools, also after they were put away; while more is added to the pick it stays as it is.
  const setTools = useLayout((s) => s.setTools);
  const tools = useLayout((s) => s.tools === true);
  useLayoutEffect(() => {
    if (tooled) setTools(true);
    else if (place === 'dock' && picks.length < 2) setTools(false);
  }, [tooled, place, picks, setTools]);
  // A change asked for from the 3D view's menu brings them back too.
  useEffect(() => {
    if (!tooled) return;
    const show = () => {
      setTools(true);
    };
    window.addEventListener(OPEN_ACTION_EVENT, show);
    return () => {
      window.removeEventListener(OPEN_ACTION_EVENT, show);
    };
  }, [tooled, setTools]);
  return (
    <Panel
      id="project"
      title={t('layout.project')}
      cover={tooled && tools ? <SelectionDock bodies={bodies} column /> : undefined}
      rail={TABS.map((entry) => ({
        id: entry.id,
        label: label(entry.id),
        icon: entry.icon,
        active: entry.id === tab,
        onPress: () => {
          setTab(entry.id);
        },
      }))}
    >
      <Tabs
        selectedKey={tab}
        onSelectionChange={(key) => {
          setTab(key as ProjectTab);
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* Spread like the target picture, never further apart than in a 320 px panel. */}
        <div className="shrink-0 border-b border-border px-3">
          <TabList aria-label={t('layout.projectViews')} className="flex max-w-text-max justify-between gap-1">
            {TABS.map((entry) => (
              <Tab key={entry.id} id={entry.id} className={tabClass} data-testid={`project-tab-${entry.id}`}>
                {label(entry.id)}
              </Tab>
            ))}
          </TabList>
        </div>
        <TabPanel id="structure" className="flex min-h-0 flex-1 flex-col outline-none">
          <StructurePanel />
        </TabPanel>
        <TabPanel id="timeline" className="flex min-h-0 flex-1 flex-col outline-none">
          <Timeline />
        </TabPanel>
        <TabPanel id="parameters" className="flex min-h-0 flex-1 flex-col outline-none">
          <SectionTab id="parameters" label={label('parameters')} empty={t('layout.empty.parameters')}>
            <ParametersSection bare />
          </SectionTab>
        </TabPanel>
        <TabPanel id="notes" className="flex min-h-0 flex-1 flex-col outline-none">
          <SectionTab id="notes" label={label('notes')} empty={t('layout.empty.notes')}>
            <NotesSection bare />
          </SectionTab>
        </TabPanel>
      </Tabs>
    </Panel>
  );
}
