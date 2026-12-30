import { IconBox, IconInfoCircle, IconKeyboard, IconPrinter, IconRestore, IconSearch, IconSettings, IconSparkles, IconX, type Icon } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { Dialog, Heading, Input, Modal, ModalOverlay, SearchField, Tab, TabList, TabPanel, Tabs } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { commands, norm } from './commands';
import { settingsIndex, settingsSections, type SettingsSection } from './mock';
import { useV } from './store';
import { Button, IconButton, Keys, NumberField, Segment, Select, Switch } from './ui';

const sectionIcons: Record<SettingsSection, Icon> = {
  general: IconSettings,
  assistant: IconSparkles,
  print: IconPrinter,
  viewport: IconBox,
  shortcuts: IconKeyboard,
  about: IconInfoCircle,
};

/** The control of one setting; the values that steer this page (language, theme, zoom, contrast) act right away. */
function Control({ id }: { id: string }) {
  const { t } = useTranslation();
  const s = useV();
  const [local, setLocal] = useState<Record<string, string>>({
    startWith: 'home',
    provider: 'claude',
    model: 'opus',
    printer: 'p1s',
    material: 'pla',
    navigation: 'partbuddy',
    quality: 'auto',
    projection: s.ortho ? 'ortho' : 'persp',
  });
  const [checkEachStep, setCheckEachStep] = useState(true);
  const [nozzle, setNozzle] = useState(0.4);
  const label = t(`set.${id}`);
  const pick = (key: string) => (v: string) => setLocal({ ...local, [key]: v });
  const opts = (key: string, ids: string[]) => ids.map((o) => ({ id: o, label: t(`set.${key}.${o}`) }));
  switch (id) {
    case 'language':
      return <Select label={label} hideLabel className="w-menu-wide" options={[{ id: 'de', label: 'Deutsch' }, { id: 'en', label: 'English' }]} value={s.lang} onChange={(v) => s.set({ lang: v })} />;
    case 'theme':
      return <Segment label={label} options={(['light', 'dark'] as const).map((o) => ({ id: o, label: t(`set.theme.${o}`) }))} value={s.theme} onChange={(v) => s.set({ theme: v })} />;
    case 'zoom':
      return <NumberField label={label} hideLabel unit="%" value={Math.round(s.zoom * 100)} min={50} max={200} step={10} onChange={(v) => s.set({ zoom: v / 100 })} className="w-field-number" />;
    case 'contrast':
      return (
        <Switch isSelected={s.contrast} onChange={(v) => s.set({ contrast: v })} hideLabel>
          {label}
        </Switch>
      );
    case 'checkEachStep':
      return (
        <Switch isSelected={checkEachStep} onChange={setCheckEachStep} hideLabel>
          {label}
        </Switch>
      );
    case 'nozzle':
      return <NumberField label={label} hideLabel unit="mm" value={nozzle} min={0.2} max={1.2} step={0.2} onChange={setNozzle} className="w-field-number" />;
    case 'startWith':
      return <Segment label={label} options={opts('startWith', ['home', 'last'])} value={local.startWith ?? 'home'} onChange={pick('startWith')} />;
    case 'navigation':
      return <Segment label={label} options={opts('navigation', ['partbuddy', 'fusion', 'solidworks', 'blender', 'onshape'])} value={local.navigation ?? 'partbuddy'} onChange={pick('navigation')} />;
    case 'projection':
      return (
        <Segment
          label={label}
          options={opts('projection', ['persp', 'ortho'])}
          value={local.projection ?? 'persp'}
          onChange={(v) => {
            pick('projection')(v);
            s.set({ ortho: v === 'ortho' });
          }}
        />
      );
    default: {
      const choices: Record<string, string[]> = {
        provider: ['claude', 'chatgpt'],
        model: ['opus', 'sonnet'],
        printer: ['p1s', 'mk4'],
        material: ['pla', 'petg'],
        quality: ['auto', 'quality', 'balanced', 'performance'],
      };
      return <Select label={label} hideLabel className="w-menu-wide" options={opts(id, choices[id] ?? [])} value={local[id] ?? ''} onChange={pick(id)} />;
    }
  }
}

function SettingRow({ id }: { id: string }) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-4 border-t border-separator px-4 py-3 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{t(`set.${id}`)}</span>
        <span className="text-text-muted">{t(`set.${id}.hint`)}</span>
      </span>
      <Control id={id} />
    </li>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none rounded-md border border-separator bg-surface p-0">{children}</ul>;
}

function Shortcuts() {
  const { t } = useTranslation();
  return (
    <Card>
      {commands
        .filter((c) => c.keys)
        .map((c) => (
          <li key={c.id} className="flex items-center gap-4 border-t border-separator px-4 py-1_5 first:border-t-0">
            <span className="flex-1">{t(`cmd.${c.id}`)}</span>
            <span className="text-sm text-text-muted">{t(`group.${c.group}`)}</span>
            <Keys keys={c.keys ?? []} />
          </li>
        ))}
    </Card>
  );
}

function SectionBody({ section }: { section: SettingsSection }) {
  const { t } = useTranslation();
  if (section === 'shortcuts') return <Shortcuts />;
  if (section === 'about') return <p className="m-0 text-text-muted">{t('settings.about')}</p>;
  return (
    <>
      <Card>
        {settingsIndex
          .filter((s) => s.section === section)
          .map((s) => (
            <SettingRow key={s.id} id={s.id} />
          ))}
      </Card>
      <Button variant="quiet" icon={IconRestore} className="mt-3 self-start text-danger" onPress={() => undefined}>
        {t('settings.reset')}
      </Button>
    </>
  );
}

export function SettingsDialog() {
  const { t, i18n } = useTranslation();
  const view = useV((s) => s.view);
  const section = useV((s) => s.settingsSection) as SettingsSection;
  const set = useV((s) => s.set);
  const [query, setQuery] = useState('');
  const close = () => set({ view: 'workspace' });
  const q = norm(query);
  const de = i18n.getFixedT('de');
  const en = i18n.getFixedT('en');
  const hits = q
    ? settingsIndex.filter((s) =>
        [de(`set.${s.id}`), en(`set.${s.id}`), de(`set.${s.id}.hint`), en(`set.${s.id}.hint`), de(`kw.set.${s.id}`), en(`kw.set.${s.id}`)].some((x) => norm(x).includes(q)),
      )
    : [];
  return (
    <ModalOverlay
      isOpen={view === 'settings'}
      onOpenChange={(o) => !o && close()}
      isDismissable
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-6 data-entering:animate-fade-in"
    >
      <Modal className="flex h-dialog-settings-height w-full max-w-dialog-xl data-entering:animate-dialog-in">
        <Dialog className="flex min-h-0 w-full flex-col rounded-lg bg-surface shadow-dialog outline-none">
          <header className="flex items-center gap-3 border-b border-separator py-3 pr-3 pl-6">
            <Heading slot="title" className="m-0 flex-1 text-xl font-semibold">
              {t('settings.title')}
            </Heading>
            <SearchField aria-label={t('settings.search')} value={query} onChange={setQuery} className="w-menu-wide">
              <span className="flex h-control-md items-center gap-2 rounded-sm border border-border bg-surface px-2 focus-within:focus-ring">
                <IconSearch size={16} stroke={1.5} aria-hidden className="text-text-muted" />
                <Input placeholder={t('settings.search')} className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text-subtle [&::-webkit-search-cancel-button]:hidden" />
              </span>
            </SearchField>
            <IconButton label={t('common.close')} keys={['Esc']} icon={IconX} onPress={close} />
          </header>
          <Tabs orientation="vertical" selectedKey={section} onSelectionChange={(k) => set({ settingsSection: String(k) })} className="flex min-h-0 flex-1">
            <TabList aria-label={t('settings.title')} className="flex w-settings-nav shrink-0 flex-col gap-0_5 border-r border-separator bg-surface-sunken p-2">
              {settingsSections.map((id) => {
                const I = sectionIcons[id];
                return (
                  <Tab
                    key={id}
                    id={id}
                    className={`flex h-control-lg cursor-default items-center gap-3 rounded-sm px-3 text-text outline-none data-hovered:bg-surface-hover data-selected:bg-surface-selected data-selected:font-medium data-focus-visible:focus-ring-inset`}
                  >
                    <I size={18} stroke={1.5} aria-hidden className="text-text-muted" />
                    {t(`settings.section.${id}`)}
                  </Tab>
                );
              })}
            </TabList>
            {settingsSections.map((id) => (
              <TabPanel key={id} id={id} className="flex min-h-0 flex-1 flex-col overflow-auto p-6 outline-none">
                {q ? (
                  // While searching, the open panel lists the hits from every section.
                  hits.length ? (
                    <>
                      <h3 className="m-0 mb-3 text-xl font-semibold">{t('settings.results')}</h3>
                      <p role="status" className="m-0 mb-3 text-text-muted">
                        {t('settings.found', { count: hits.length })}
                      </p>
                      <Card>
                        {hits.map((s) => (
                          <SettingRow key={s.id} id={s.id} />
                        ))}
                      </Card>
                    </>
                  ) : (
                    <p role="status" className="m-0 text-text-muted">
                      {t('settings.none', { query })}
                    </p>
                  )
                ) : (
                  <>
                    <h3 className="m-0 mb-3 text-xl font-semibold">{t(`settings.section.${id}`)}</h3>
                    <SectionBody section={id} />
                  </>
                )}
              </TabPanel>
            ))}
          </Tabs>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
