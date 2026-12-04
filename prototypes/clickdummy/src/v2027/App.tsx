import { useEffect, useRef } from 'react';
import { I18nProvider } from 'react-aria-components';
import { useTranslation } from 'react-i18next';

import { run, useHotkeys } from './actions';
import { DeleteForeverDialog, FirstRun, SaveVersionDialog, TemplateDialog } from './Dialogs';
import { Palette } from './Palette';
import { SettingsDialog } from './Settings';
import { Start } from './Start';
import { frames, startStates, useV, views, workStates, type Frame, type StartState, type View, type WorkState } from './store';
import { Button, Checkbox, Segment, Select, Toasts } from './ui';
import { Workspace } from './Workspace';

/** The demo bar belongs to the clickdummy only: it switches views, states, theme and window size. */
function DemoBar() {
  const { t } = useTranslation();
  const s = useV();
  return (
    <div role="region" aria-label={t('demo.label')} className="flex shrink-0 flex-wrap items-center gap-3 border-b-2 border-dashed border-accent-border bg-accent-subtle px-3 py-1 text-sm">
      <span className="font-semibold text-accent-text">{t('demo.label')}</span>
      <Select<View> label={t('demo.view')} hideLabel className="w-menu-min" options={views.map((v) => ({ id: v, label: t(`demo.view.${v}`) }))} value={s.view} onChange={(v) => s.set({ view: v })} />
      {s.view === 'start' ? (
        <Select<StartState> label={t('demo.state')} hideLabel className="w-menu-min" options={startStates.map((v) => ({ id: v, label: t(`demo.start.${v}`) }))} value={s.startState} onChange={(v) => s.set({ startState: v })} />
      ) : s.view === 'workspace' ? (
        <Select<WorkState> label={t('demo.state')} hideLabel className="w-menu-wide" options={workStates.map((v) => ({ id: v, label: t(`demo.work.${v}`) }))} value={s.work} onChange={(v) => s.set({ work: v, checkOpen: v === 'checkWarn' })} />
      ) : null}
      <Segment label={t('set.theme')} size="sm" options={(['light', 'dark'] as const).map((id) => ({ id, label: t(`set.theme.${id}`) }))} value={s.theme} onChange={(v) => s.set({ theme: v })} />
      <Checkbox isSelected={s.contrast} onChange={(v) => s.set({ contrast: v })}>
        {t('set.contrast')}
      </Checkbox>
      <Segment label={t('set.language')} size="sm" options={[{ id: 'de', label: 'DE' }, { id: 'en', label: 'EN' }]} value={s.lang} onChange={(v) => s.set({ lang: v })} />
      <Select<Frame> label={t('demo.frame')} hideLabel className="w-menu-min" options={frames.map((f) => ({ id: f, label: f === 'fill' ? t('demo.frame.fill') : f.replace('x', ' × ') }))} value={s.frame} onChange={(v) => s.set({ frame: v })} />
      <Button size="sm" onPress={() => ['project.export3mf', 'edit.delete', 'project.exportStep'].forEach(run)}>
        {t('demo.toasts')}
      </Button>
    </div>
  );
}

export function App() {
  useHotkeys();
  const view = useV((s) => s.view);
  const frame = useV((s) => s.frame);
  const bar = useV((s) => s.bar);
  const set = useV((s) => s.set);
  const lang = useV((s) => s.lang);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) set({ frameWidth: Math.round(entry.contentRect.width) });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [set]);
  const [w, h] = frame === 'fill' ? [] : frame.split('x').map(Number);
  return (
    // React Aria's own words and number formats (7,5 mm) follow the UI language.
    <I18nProvider locale={lang === 'de' ? 'de-DE' : 'en-GB'}>
    <div className="flex h-full flex-col">
      {bar ? <DemoBar /> : null}
      <div className="flex min-h-0 flex-1 items-start justify-center overflow-auto">
        <div
          ref={ref}
          className={`pb-frame flex flex-col overflow-hidden bg-canvas ${frame === 'fill' ? 'size-full' : 'shrink-0 border border-border-strong'}`}
          style={w && h ? { width: w, height: h } : undefined}
        >
          {view === 'start' ? <Start /> : view === 'firstrun' ? <FirstRun /> : <Workspace />}
        </div>
      </div>
      <SettingsDialog />
      <Palette />
      <SaveVersionDialog />
      <DeleteForeverDialog />
      <TemplateDialog />
      <Toasts />
    </div>
    </I18nProvider>
  );
}
