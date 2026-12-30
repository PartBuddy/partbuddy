import i18next from 'i18next';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { byId, commands, enabled, visible, type Ctx } from './commands';
import { ctxOf, panelLimits, useV } from './store';
import { toasts, type ToastData } from './ui';

export function useCtx(): Ctx {
  const view = useV((s) => s.view);
  const work = useV((s) => s.work);
  return useMemo(() => ctxOf({ view, work }), [view, work]);
}

/** Name, keys, reason and action of one registered command – what every button, menu row and tooltip reads. */
export function useCmd(id: string) {
  const { t } = useTranslation();
  const c = useCtx();
  const cmd = byId.get(id);
  const state = cmd ? enabled(cmd, c) : true;
  return {
    id,
    icon: cmd?.icon,
    label: t(`cmd.${id}`),
    keys: cmd?.keys,
    danger: cmd?.danger,
    reason: state === true ? undefined : t(state),
    run: () => run(id),
  };
}

function notify(tone: ToastData['tone'], title: string, actions?: ToastData['actions']) {
  return toasts.add({ tone, title, ...(actions ? { actions } : {}) }, { timeout: actions ? 10_000 : 7_000 });
}

/** Fills the chat input with work for the assistant; it never sends by itself. */
function fillChat(text: string) {
  const s = useV.getState();
  s.setPanel('assistant', { open: true });
  s.set({ chatDraft: text, chatFocus: s.chatFocus + 1 });
}

function exportWithProgress() {
  const t = i18next.t.bind(i18next);
  const s = useV.getState();
  s.set({ exportProgress: 0 });
  let timer = 0;
  const key = toasts.add(
    {
      tone: 'progress',
      title: t('toast.exporting', { name: 'Akkuschrauber-Halter.3mf' }),
      actions: [{ label: t('common.cancel'), onPress: () => toasts.close(key) }],
    },
    {
      onClose: () => {
        window.clearInterval(timer);
      },
    },
  );
  timer = window.setInterval(() => {
    const next = Math.min(100, useV.getState().exportProgress + 4);
    useV.getState().set({ exportProgress: next });
    if (next >= 100) {
      toasts.close(key);
      notify('success', t('toast.exported', { name: 'Akkuschrauber-Halter.3mf' }), [{ label: t('toast.openFolder'), onPress: () => undefined }]);
    }
  }, 120);
}

/** Runs a command by id; disabled ones do nothing (their reason is already on screen). */
export function run(id: string): void {
  const t = i18next.t.bind(i18next);
  const s = useV.getState();
  const c = ctxOf(s);
  const cmd = byId.get(id);
  if (cmd && enabled(cmd, c) !== true) return;
  s.remember(id);
  const mode = /^view\.mode\.(shaded|edges|hidden|xray|wire)$/.exec(id)?.[1];
  if (mode) {
    s.set({ displayMode: (['shaded', 'edges', 'hidden', 'xray', 'wire'].indexOf(mode) + 1) as 1 | 2 | 3 | 4 | 5 });
    return;
  }
  switch (id) {
    case 'app.palette':
      s.set({ palette: { open: true, query: '' } });
      return;
    case 'app.settings':
      s.set({ view: 'settings', settingsSection: 'general' });
      return;
    case 'app.shortcuts':
      s.set({ view: 'settings', settingsSection: 'shortcuts' });
      return;
    case 'app.home':
    case 'project.open':
      s.set({ view: 'start', startState: 'projects' });
      return;
    case 'project.new':
      s.set({ view: 'workspace', work: 'empty' });
      return;
    case 'app.theme':
      s.set({ theme: s.theme === 'dark' ? 'light' : 'dark' });
      return;
    case 'app.contrast':
      s.set({ contrast: !s.contrast });
      return;
    case 'app.zoomIn':
    case 'app.zoomOut':
    case 'app.zoomReset': {
      const step = id === 'app.zoomIn' ? 0.1 : id === 'app.zoomOut' ? -0.1 : 0;
      s.set({ zoom: step === 0 ? 1 : Math.round(Math.min(2, Math.max(0.5, s.zoom + step)) * 10) / 10 });
      return;
    }
    case 'app.layoutReset':
      s.set({
        panels: {
          project: { open: true, width: panelLimits.project.initial },
          assistant: { open: true, width: panelLimits.assistant.initial },
        },
      });
      return;
    case 'panel.project':
    case 'panel.assistant': {
      const panel = id === 'panel.project' ? 'project' : 'assistant';
      s.setPanel(panel, { open: !s.panels[panel].open });
      return;
    }
    case 'template.pick':
      s.set({ dialog: 'template' });
      return;
    case 'project.saveVersion':
      s.set({ dialog: 'saveVersion' });
      return;
    case 'project.deleteForever':
      s.set({ dialog: 'deleteForever' });
      return;
    case 'project.trash':
      s.set({ view: 'start', startState: 'projects' });
      notify('success', t('toast.trashed', { name: 'Akkuschrauber-Halter' }), [
        { label: t('common.undo'), onPress: () => useV.getState().set({ view: 'workspace' }) },
      ]);
      return;
    case 'project.export3mf':
      exportWithProgress();
      return;
    case 'project.exportStep':
      notify('danger', t('toast.exportFailed'), [
        { label: t('toast.otherPlace'), onPress: () => undefined },
        { label: t('common.details'), onPress: () => undefined },
      ]);
      return;
    case 'project.slicer':
      notify('success', t('toast.sentToSlicer'));
      return;
    case 'edit.undo':
      notify('info', t('toast.undone'), [{ label: t('cmd.edit.redo'), onPress: () => undefined }]);
      return;
    case 'edit.delete':
      notify('success', t('toast.deleted', { name: t('mock.hook') }), [{ label: t('common.undo'), onPress: () => undefined }]);
      return;
    case 'view.projection':
      s.set({ ortho: !s.ortho });
      return;
    case 'check.open':
      s.set({ checkOpen: true });
      return;
    case 'check.fix':
    case 'edit.pushPull':
    case 'edit.fillet':
    case 'assistant.next':
      fillChat(t(`fill.${id}`));
      return;
    case 'assistant.focus':
      fillChat(s.chatDraft);
      return;
    case 'assistant.stop':
      s.set({ work: 'done' });
      notify('info', t('toast.stopped'));
      return;
    case 'assistant.switch':
      s.set({ work: 'done' });
      notify('success', t('toast.switched'));
      return;
    default:
      notify('info', t('toast.notBuilt', { name: t(`cmd.${id}`) }));
  }
}

// ——— Keyboard: one handler, one "typing in a field" check (concept §4) ————————————————

const modifiers = ['ctrl', 'alt', 'shift'];

function comboOf(keys: readonly string[]): string {
  const lower = keys.map((k) => k.toLowerCase());
  return [...modifiers.filter((m) => lower.includes(m)), ...lower.filter((k) => !modifiers.includes(k))].join('+');
}

const keyNames: Record<string, string> = { Delete: 'del', Escape: 'esc', Home: 'home', Enter: 'enter', '+': '=' };

function eventCombo(e: KeyboardEvent): string {
  const key = keyNames[e.key] ?? e.key.toLowerCase();
  // Punctuation already carries its shift (? on a German keyboard), so only letters and digits count it.
  const shift = e.shiftKey && (key.length > 1 || /[a-z0-9]/.test(key));
  return [e.ctrlKey || e.metaKey ? 'ctrl' : '', e.altKey ? 'alt' : '', shift ? 'shift' : '', key].filter(Boolean).join('+');
}

const regions = ['project', 'viewport', 'assistant', 'status'];

/** F6 / Shift+F6 cycle Projekt → Viewport → Assistent → Statusleiste (concept §3). */
function cycleRegion(back: boolean) {
  const present = regions.filter((r) => document.querySelector(`[data-region="${r}"]`));
  if (present.length === 0) return;
  const current = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-region]')?.dataset.region ?? '';
  const at = present.indexOf(current);
  const next = present[(at + (back ? -1 : 1) + present.length) % present.length] ?? present[0];
  document.querySelector<HTMLElement>(`[data-region="${next ?? ''}"]`)?.focus();
}

function typing(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select, [role="textbox"]');
}

const alwaysAllowed = new Set(['app.zoomIn', 'app.zoomOut', 'app.zoomReset']);
const notInFields = new Set(['edit.undo', 'edit.redo', 'edit.copy']);

export function useHotkeys() {
  useEffect(() => {
    const table = new Map(commands.filter((c) => c.keys).map((c) => [comboOf(c.keys ?? []), c.id]));
    table.set('ctrl+shift+p', 'app.palette');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F6') {
        e.preventDefault();
        cycleRegion(e.shiftKey);
        return;
      }
      const id = table.get(eventCombo(e));
      if (!id) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      // Toasts are alertdialogs too, but they do not block the keyboard.
      const overlay = target?.closest('[role="dialog"], [role="alertdialog"]:not(.pb-toast-in), [role="menu"], [role="listbox"]') ?? document.querySelector('[role="alertdialog"]:not(.pb-toast-in), [data-rac][role="dialog"]');
      if (overlay && !alwaysAllowed.has(id)) return;
      if (typing(target) && !alwaysAllowed.has(id) && (!(e.ctrlKey || e.metaKey) || notInFields.has(id))) return;
      const s = useV.getState();
      const cmd = byId.get(id);
      if (!cmd || !visible(cmd, ctxOf(s))) return;
      if (s.view === 'firstrun' && !alwaysAllowed.has(id)) return;
      e.preventDefault();
      run(id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
