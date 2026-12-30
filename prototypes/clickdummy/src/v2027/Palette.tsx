import { IconBox, IconFolder, IconHelpCircle, IconSearch, IconSettings, IconVariable, type Icon } from '@tabler/icons-react';
import { useMemo } from 'react';
import {
  Autocomplete,
  Dialog,
  Header,
  Input,
  Menu,
  MenuItem,
  MenuSection,
  Modal,
  ModalOverlay,
  SearchField,
  Text,
} from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run, useCtx } from './actions';
import { byId, commandEntries, enabled, norm, rank, score, type Entry } from './commands';
import { bodies, parameters, projects, settingsIndex } from './mock';
import { offers } from './offers';
import { useV } from './store';
import { Keys, toasts } from './ui';

interface Row {
  entry: Entry;
  icon: Icon;
  area: string;
  keys?: readonly string[] | undefined;
  reason?: string | undefined;
}

const helpTopics = ['overhang', 'printFace', 'shortcuts'];

/** Strg+K: commands, settings, projects, the open model and help in one list (concept §5). */
export function Palette() {
  const { t, i18n } = useTranslation();
  const open = useV((s) => s.palette.open);
  const query = useV((s) => s.palette.query);
  const recent = useV((s) => s.recent);
  const set = useV((s) => s.set);
  const c = useCtx();

  const sections = useMemo(() => {
    const both = (key: string, kind: Entry['kind'], id: string, kw = ''): Entry => ({
      id,
      kind,
      de: i18n.getFixedT('de')(key),
      en: i18n.getFixedT('en')(key),
      keywords: kw ? [i18n.getFixedT('de')(kw), i18n.getFixedT('en')(kw)].flatMap((k) => k.split(',')).map(norm) : [],
      alias: [],
    });
    const prefix = /^[>#?]/.exec(query)?.[0] ?? '';
    const q = query.slice(prefix.length).trim();
    const commandRows = commandEntries(c);
    const asCommand = (entry: Entry): Row => {
      const cmd = byId.get(entry.id);
      const state = cmd ? enabled(cmd, c) : true;
      return {
        entry,
        icon: cmd?.icon ?? IconSearch,
        area: t(`group.${cmd?.group ?? 'app'}`),
        keys: cmd?.keys,
        reason: state === true ? undefined : t(state),
      };
    };
    const out: { id: string; title: string; rows: Row[] }[] = [];
    const shown = new Set<string>();
    const add = (id: string, rows: Row[]) => {
      const fresh = rows.filter((r) => !shown.has(r.entry.id));
      fresh.forEach((r) => shown.add(r.entry.id));
      if (fresh.length) out.push({ id, title: t(`palette.section.${id}`), rows: fresh });
    };

    if (prefix === '?') {
      add(
        'help',
        rank(helpTopics.map((h) => both(`help.${h}.q`, 'help', `help:${h}`)), q, []).map((entry) => ({ entry, icon: IconHelpCircle, area: t('palette.area.help') })),
      );
      return out;
    }
    const model = [
      ...bodies.map((b) => ({ entry: both(`mock.${b}`, 'model', `model:${b}`), icon: IconBox, area: t('palette.area.body') })),
      ...parameters.map((p) => ({ entry: both(`param.${p.id}`, 'model', `param:${p.id}`), icon: IconVariable, area: t('palette.area.parameter') })),
    ];
    if (prefix === '#') {
      const ranked = new Set(rank(model.map((m) => m.entry), q, []).map((e) => e.id));
      add('model', c.bodies ? model.filter((m) => ranked.has(m.entry.id)) : []);
      return out;
    }
    const fits = offers(c, 'palette')
      .map((o) => commandRows.find((e) => e.id === o.id))
      .filter((e): e is Entry => e !== undefined && (!q || score(e, q, []) > 0));
    add('fits', fits.map(asCommand));
    if (!q) add('recent', recent.slice(0, 5).flatMap((id) => commandRows.filter((e) => e.id === id)).map(asCommand));
    add('commands', rank(commandRows, q, recent).slice(0, q ? 12 : 60).map(asCommand));
    if (prefix === '>' || !q) return out;
    const settingRows = settingsIndex.map((s) => ({
      entry: both(`set.${s.id}`, 'setting', `setting:${s.id}`, `kw.set.${s.id}`),
      icon: IconSettings,
      area: `${t('palette.area.settings')} › ${t(`settings.section.${s.section}`)}`,
    }));
    const keep = (rows: Row[], n: number) => {
      const ranked = rank(rows.map((r) => r.entry), q, []).slice(0, n).map((e) => e.id);
      return ranked.flatMap((id) => rows.filter((r) => r.entry.id === id));
    };
    add('settings', keep(settingRows, 4));
    add(
      'projects',
      keep(
        projects.map((p) => ({ entry: both(`mock.project.${p.id}`, 'project', `project:${p.id}`), icon: IconFolder, area: t('palette.area.project') })),
        3,
      ),
    );
    if (c.bodies) add('model', keep(model, 4));
    return out;
  }, [query, c, recent, t, i18n]);

  const close = () => set({ palette: { open: false, query: '' } });
  const act = (id: string) => {
    close();
    const [kind, rest = ''] = id.includes(':') ? id.split(':') : ['command', id];
    if (kind === 'command') run(id);
    else if (kind === 'setting') set({ view: 'settings', settingsSection: settingsIndex.find((s) => s.id === rest)?.section ?? 'general' });
    else if (kind === 'project') set({ view: 'workspace', work: 'done' });
    else if (kind === 'model') set({ view: 'workspace', work: 'body' });
    else if (kind === 'param') set({ view: 'workspace', projectTab: 'parameters' });
    else toasts.add({ tone: 'info', title: t(`help.${rest}.a`) }, { timeout: 10_000 });
  };

  return (
    <ModalOverlay
      isOpen={open}
      onOpenChange={(o) => !o && close()}
      isDismissable
      className="fixed inset-0 z-50 flex items-start justify-center bg-scrim px-6 pt-palette-top data-entering:animate-fade-in data-exiting:animate-fade-out"
    >
      <Modal className="w-full max-w-palette data-entering:animate-dialog-in">
        <Dialog aria-label={t('palette.title')} className="flex max-h-palette-max flex-col overflow-hidden rounded-lg border border-separator bg-surface-overlay shadow-dialog outline-none">
          <Autocomplete inputValue={query} onInputChange={(v) => set({ palette: { open: true, query: v } })}>
            <SearchField aria-label={t('palette.title')} autoFocus className="border-b border-separator p-3">
              <span className="flex h-control-lg items-center gap-2 rounded-sm border border-accent bg-surface px-2 focus-within:focus-ring">
                <IconSearch size={18} stroke={1.5} aria-hidden className="text-text-muted" />
                <Input placeholder={t('palette.placeholder')} className="min-w-0 flex-1 bg-transparent text-lg text-text outline-none placeholder:text-text-subtle [&::-webkit-search-cancel-button]:hidden" />
              </span>
            </SearchField>
            <Menu
              aria-label={t('palette.results')}
              onAction={(key) => act(String(key))}
              renderEmptyState={() => <p className="m-0 p-4 text-text-muted">{t('palette.empty', { query })}</p>}
              className="min-h-0 flex-1 overflow-auto p-1 outline-none"
            >
              {sections.map((section) => (
                <MenuSection key={section.id} id={section.id} className="mb-1">
                  <Header className="px-3 pt-2 pb-1 text-sm font-semibold">{section.title}</Header>
                  {section.rows.map((row) => (
                    <MenuItem
                      key={row.entry.id}
                      id={row.entry.id}
                      textValue={i18n.language === 'de' ? row.entry.de : row.entry.en}
                      isDisabled={Boolean(row.reason)}
                      className="grid min-h-control-xl cursor-default grid-cols-palette-row items-center gap-3 rounded-sm px-3 py-1 text-text outline-none data-focused:bg-surface-selected data-disabled:text-text-disabled"
                    >
                      <row.icon size={20} stroke={1.5} aria-hidden className={row.reason ? '' : 'text-text-muted'} />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{i18n.language === 'de' ? row.entry.de : row.entry.en}</span>
                        <span className="truncate text-sm text-text-muted">{i18n.language === 'de' ? row.entry.en : row.entry.de}</span>
                      </span>
                      <Text slot="description" className="truncate text-sm text-text-muted">
                        {row.reason ?? row.area}
                      </Text>
                      <span className="flex justify-end">{row.keys && !row.reason ? <Keys keys={row.keys} hidden /> : null}</span>
                    </MenuItem>
                  ))}
                </MenuSection>
              ))}
            </Menu>
          </Autocomplete>
          <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-separator bg-surface-sunken px-3 py-2 text-sm text-text-muted">
            <span className="flex items-center gap-1">
              <Keys keys={['↑', '↓']} /> {t('palette.hint.choose')}
            </span>
            <span className="flex items-center gap-1">
              <Keys keys={['Enter']} /> {t('palette.hint.run')}
            </span>
            <span className="flex items-center gap-1">
              <Keys keys={['>']} /> {t('palette.hint.commands')}
            </span>
            <span className="flex items-center gap-1">
              <Keys keys={['#']} /> {t('palette.hint.model')}
            </span>
            <span className="flex items-center gap-1">
              <Keys keys={['?']} /> {t('palette.hint.help')}
            </span>
          </footer>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
