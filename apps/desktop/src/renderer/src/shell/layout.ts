import { useEffect, useState } from 'react';
import { create } from 'zustand';

import { BOTH_PANELS_FROM, clamp, DEFAULT_LAYOUT, other, PANEL_WIDTHS, resolveLayout, type LayoutState, type PanelId, type PanelState, type ProjectTab } from './layoutWidths';

export * from './layoutWidths';

const STORAGE_KEY = 'partbuddy.layout';

function load(): LayoutState {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null') as Partial<LayoutState> | null;
    if (!stored) return DEFAULT_LAYOUT;
    const panel = (id: PanelId): PanelState => {
      const saved = stored.panels?.[id];
      const { min, max, standard } = PANEL_WIDTHS[id];
      return { open: typeof saved?.open === 'boolean' ? saved.open : true, width: typeof saved?.width === 'number' ? clamp(saved.width, min, max) : standard };
    };
    const tabs: ProjectTab[] = ['structure', 'timeline', 'parameters', 'notes'];
    return {
      panels: { project: panel('project'), assistant: panel('assistant') },
      last: stored.last === 'project' ? 'project' : 'assistant',
      tab: tabs.includes(stored.tab as ProjectTab) ? (stored.tab as ProjectTab) : 'structure',
    };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

function save(state: LayoutState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ panels: state.panels, last: state.last, tab: state.tab }));
  } catch {
    // Without storage the layout lasts until the window closes.
  }
}

/** The layout state with its changes, kept in the renderer's localStorage. */
interface LayoutStore extends LayoutState {
  /** Opens or folds a panel. Folding keeps the other as it is on screen, so a rail does not jump open. */
  setOpen: (id: PanelId, open: boolean, windowWidth: number) => void;
  setWidth: (id: PanelId, width: number) => void;
  /** The user works in a panel: it is the one kept open when room runs short. */
  use: (id: PanelId) => void;
  setTab: (tab: ProjectTab) => void;
  setTools: (tools: boolean) => void;
  reset: () => void;
}

export const useLayout = create<LayoutStore>((set, get) => {
  const change = (next: Partial<LayoutState>) => {
    set(next);
    save(get());
  };
  return {
    ...load(),
    setOpen: (id, open, windowWidth) => {
      const state = get();
      // As it is without a face's tools, which leave no trace in what is kept.
      const shown = resolveLayout({ ...state, tools: false }, windowWidth);
      const panels = { ...state.panels, [id]: { ...state.panels[id], open } };
      if (!open) panels[other(id)] = { ...panels[other(id)], open: shown[other(id)].open };
      // Folding the project panel, or opening the chat where there is room for one, puts the tools away until the next pick.
      const tools = state.tools === true && (id === 'project' ? open : !open || windowWidth >= BOTH_PANELS_FROM);
      change({ panels, last: open ? id : state.last, tools });
    },
    setWidth: (id, width) => {
      const { min, max } = PANEL_WIDTHS[id];
      const state = get();
      change({ panels: { ...state.panels, [id]: { ...state.panels[id], width: clamp(width, min, max) } } });
    },
    use: (id) => {
      // Work in a face's tools is none in the project panel: without them the chat comes back.
      if (get().last !== id && !(id === 'project' && get().tools)) change({ last: id });
    },
    setTab: (tab) => {
      change({ tab });
    },
    setTools: (tools) => {
      set({ tools });
    },
    reset: () => {
      change(DEFAULT_LAYOUT);
    },
  };
});

/** The window's width in CSS px (the interface size included), following every resize. */
export function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => {
      setWidth(window.innerWidth);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);
  return width;
}

/** The panels as this window shows them. */
export function useShownLayout(): { shown: Record<PanelId, PanelState>; windowWidth: number } {
  const windowWidth = useWindowWidth();
  const panels = useLayout((s) => s.panels);
  const last = useLayout((s) => s.last);
  const tab = useLayout((s) => s.tab);
  const tools = useLayout((s) => s.tools === true);
  return { shown: resolveLayout({ panels, last, tab, tools }, windowWidth), windowWidth };
}

/** F6 and Shift+F6 go round these regions (concept section 3); a region that is not there is skipped. */
const REGIONS = ['project', 'viewport', 'assistant', 'status'] as const;

export function cycleRegion(back: boolean): void {
  const present = REGIONS.map((region) => document.querySelector<HTMLElement>(`[data-region="${region}"]`)).filter((element) => element !== null);
  if (present.length === 0) return;
  const current = present.findIndex((element) => element.contains(document.activeElement));
  const next = current === -1 ? (back ? present.length - 1 : 0) : (current + (back ? -1 : 1) + present.length) % present.length;
  present[next]?.focus();
}
