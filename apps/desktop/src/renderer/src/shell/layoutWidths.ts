/**
 * The work area's layout (UI 2027 concept, sections 3 and 9): the project panel on the left, the assistant on
 * the right, each open at a width the user drags or folded to a 48 px rail. The widths match the layout tokens
 * in `packages/design-tokens/src/tokens.css` (`--cs-layout-*`, checked by `test/layout.test.ts`). Pure; `layout.ts` keeps the
 * state in the renderer's localStorage, which lives in the user's profile folder.
 */
export type PanelId = 'project' | 'assistant';
export type ProjectTab = 'structure' | 'timeline' | 'parameters' | 'notes';

export const PANEL_WIDTHS: Readonly<Record<PanelId, { standard: number; min: number; max: number }>> = {
  // At its narrowest the four tab names still stand apart, in German too; the standard is the target picture's
  // width, so parameter names fit (concept: 200/264; A10 review rounds 1 and 2).
  project: { standard: 320, min: 280, max: 420 },
  assistant: { standard: 400, min: 320, max: 640 },
};
/** A folded panel. */
export const RAIL_WIDTH = 48;
/** What the 3D view keeps at least between the panels. */
export const VIEW_MIN = 480;
/** Below this window width only one panel is open, the one used last; the other is a rail. */
export const BOTH_PANELS_FROM = 1280;

export interface PanelState {
  open: boolean;
  width: number;
}

export interface LayoutState {
  panels: Record<PanelId, PanelState>;
  /** The panel used last: it stays open when the window has room for one only. */
  last: PanelId;
  tab: ProjectTab;
  /** The picked face's tools show in the project panel: it is open for them, whatever is kept; not stored. */
  tools?: boolean;
}

export const DEFAULT_LAYOUT: LayoutState = {
  panels: {
    project: { open: true, width: PANEL_WIDTHS.project.standard },
    assistant: { open: true, width: PANEL_WIDTHS.assistant.standard },
  },
  last: 'assistant',
  tab: 'structure',
};

export const other = (id: PanelId): PanelId => (id === 'project' ? 'assistant' : 'project');
export const clamp = (value: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, value)));

/**
 * What a window this wide shows: which panel is open and how wide. Below 1280 px only the panel used last stays
 * open. The assistant gives way first, measured against the project panel's real width (not a fixed one), then
 * the project panel, so the view keeps its 480 px; neither gets narrower than its minimum.
 * shortcut: under 1024 CSS px (only at an interface size above 100 %) the one open panel may leave the view less
 * than 480 px; the concept folds both there, worth it once someone works that narrow.
 */
export function resolveLayout(state: LayoutState, windowWidth: number): Record<PanelId, PanelState> {
  const open = { project: state.tools === true || state.panels.project.open, assistant: state.panels.assistant.open };
  if (windowWidth < BOTH_PANELS_FROM && open.project && open.assistant) open[other(state.tools ? 'project' : state.last)] = false;
  const room = (id: PanelId, width: number) => (open[id] ? width : RAIL_WIDTH);
  const fit = (id: PanelId, besides: number) => {
    const { min, max } = PANEL_WIDTHS[id];
    return Math.max(min, clamp(state.panels[id].width, min, Math.min(max, windowWidth - besides - VIEW_MIN)));
  };
  const project = clamp(state.panels.project.width, PANEL_WIDTHS.project.min, PANEL_WIDTHS.project.max);
  const assistant = open.assistant ? fit('assistant', room('project', project)) : state.panels.assistant.width;
  const projectFitted = open.project ? fit('project', room('assistant', assistant)) : project;
  return {
    project: { open: open.project, width: projectFitted },
    assistant: { open: open.assistant, width: assistant },
  };
}

/** The widest a panel may be dragged in this window, beside what the other one takes now. */
export function maxPanelWidth(id: PanelId, shown: Record<PanelId, PanelState>, windowWidth: number): number {
  const beside = shown[other(id)].open ? shown[other(id)].width : RAIL_WIDTH;
  const { min, max } = PANEL_WIDTHS[id];
  return Math.max(min, Math.min(max, windowWidth - beside - VIEW_MIN));
}
