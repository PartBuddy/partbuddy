import { create } from 'zustand';

import type { Ctx } from './commands';

export type View = 'start' | 'workspace' | 'settings' | 'firstrun';
export type StartState = 'projects' | 'empty' | 'loading' | 'error' | 'search';
export type WorkState = 'empty' | 'working' | 'question' | 'quota' | 'done' | 'face' | 'body' | 'checkWarn';
export type Theme = 'light' | 'dark';
export type Lang = 'de' | 'en';
export type PanelId = 'project' | 'assistant';
export type ProjectTab = 'structure' | 'timeline' | 'parameters' | 'notes';
export type DialogId = null | 'saveVersion' | 'deleteForever' | 'template';
/** Window presets of the demo bar; `fill` uses the whole browser window. */
export type Frame = 'fill' | '1024x640' | '1280x800' | '1920x1080';

export const views: View[] = ['start', 'workspace', 'settings', 'firstrun'];
export const startStates: StartState[] = ['projects', 'empty', 'loading', 'error', 'search'];
export const workStates: WorkState[] = ['done', 'empty', 'working', 'question', 'quota', 'face', 'body', 'checkWarn'];
export const frames: Frame[] = ['fill', '1024x640', '1280x800', '1920x1080'];

export const panelLimits: Record<PanelId, { initial: number; min: number; max: number }> = {
  project: { initial: 264, min: 200, max: 420 },
  assistant: { initial: 400, min: 320, max: 640 },
};

interface Panel {
  open: boolean;
  width: number;
}

export interface Store {
  view: View;
  startState: StartState;
  work: WorkState;
  theme: Theme;
  contrast: boolean;
  neutral: 'sand' | 'gray';
  lang: Lang;
  zoom: number;
  frame: Frame;
  bar: boolean;
  frameWidth: number;
  panels: Record<PanelId, Panel>;
  lastPanel: PanelId;
  projectTab: ProjectTab;
  displayMode: 1 | 2 | 3 | 4 | 5;
  ortho: boolean;
  checkOpen: boolean;
  palette: { open: boolean; query: string };
  recent: string[];
  dialog: DialogId;
  settingsSection: string;
  chatDraft: string;
  chatFocus: number;
  exportProgress: number;
  set: (patch: Partial<Store>) => void;
  setPanel: (id: PanelId, patch: Partial<Panel>) => void;
  remember: (id: string) => void;
}

export const useV = create<Store>((set) => ({
  view: 'workspace',
  startState: 'projects',
  work: 'done',
  theme: 'light',
  contrast: false,
  neutral: 'sand',
  lang: 'de',
  zoom: 1,
  frame: 'fill',
  bar: true,
  frameWidth: 1440,
  panels: {
    project: { open: true, width: panelLimits.project.initial },
    assistant: { open: true, width: panelLimits.assistant.initial },
  },
  lastPanel: 'assistant',
  projectTab: 'structure',
  displayMode: 2,
  ortho: false,
  checkOpen: false,
  palette: { open: false, query: '' },
  recent: ['view.section', 'project.export3mf', 'view.measure'],
  dialog: null,
  settingsSection: 'general',
  chatDraft: '',
  chatFocus: 0,
  exportProgress: 0,
  set: (patch) => set(patch),
  setPanel: (id, patch) =>
    set((s) => ({ panels: { ...s.panels, [id]: { ...s.panels[id], ...patch } }, lastPanel: patch.open ? id : s.lastPanel })),
  remember: (id) => set((s) => ({ recent: [id, ...s.recent.filter((r) => r !== id)].slice(0, 50) })),
}));

/** Concept §9: below 1280 px one panel stays open (the last used), below 1024 px both fold to rails. */
export function effectiveOpen(s: Pick<Store, 'panels' | 'lastPanel' | 'frameWidth'>, id: PanelId): boolean {
  if (!s.panels[id].open) return false;
  if (s.frameWidth < 1024) return false;
  if (s.frameWidth < 1280) return s.lastPanel === id || !s.panels[s.lastPanel].open;
  return true;
}

/** The command and offer context of the demo state. */
export function ctxOf(s: Pick<Store, 'view' | 'work'>): Ctx {
  const inWork = s.view === 'workspace' || s.view === 'settings';
  const w = s.work;
  return {
    project: inWork,
    bodies: inWork && w !== 'empty' ? 4 : 0,
    selection: w === 'face' ? 'face' : w === 'body' ? 'body' : 'none',
    assistant:
      w === 'working' ? 'working' : w === 'question' ? 'question' : w === 'quota' ? 'quota' : w === 'done' ? 'done' : 'idle',
    check: !inWork || w === 'empty' ? 'none' : w === 'checkWarn' ? 'warn' : 'ok',
    canUndo: inWork && w !== 'empty',
    canRedo: false,
    section: false,
    solidcraft: true,
    next: w === 'done',
    changed: w === 'done',
  };
}
