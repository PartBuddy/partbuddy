import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { DEFAULT_LAYOUT, maxPanelWidth, PANEL_WIDTHS, RAIL_WIDTH, resolveLayout, VIEW_MIN, type LayoutState } from '../src/renderer/src/shell/layoutWidths';

const layout = (project: number, assistant: number, patch: Partial<LayoutState> = {}): LayoutState => ({
  ...DEFAULT_LAYOUT,
  panels: { project: { open: true, width: project }, assistant: { open: true, width: assistant } },
  ...patch,
});

const view = (shown: ReturnType<typeof resolveLayout>, windowWidth: number) =>
  windowWidth - (shown.project.open ? shown.project.width : RAIL_WIDTH) - (shown.assistant.open ? shown.assistant.width : RAIL_WIDTH);

describe('resolveLayout', () => {
  it('shows both panels at their standard widths from 1280 px', () => {
    const shown = resolveLayout(DEFAULT_LAYOUT, 1440);
    expect(shown).toEqual({ project: { open: true, width: 320 }, assistant: { open: true, width: 400 } });
  });

  it('keeps only the panel used last open below 1280 px', () => {
    expect(resolveLayout(layout(320, 400, { last: 'assistant' }), 1279)).toMatchObject({ project: { open: false }, assistant: { open: true } });
    expect(resolveLayout(layout(320, 400, { last: 'project' }), 1024)).toMatchObject({ project: { open: true }, assistant: { open: false } });
  });

  it("opens the project panel for a picked face's tools, in a narrow window in place of the chat", () => {
    const state = layout(320, 400, { last: 'assistant', tools: true });
    expect(resolveLayout(state, 1024)).toMatchObject({ project: { open: true }, assistant: { open: false } });
    state.panels.project.open = false;
    expect(resolveLayout(state, 1440)).toMatchObject({ project: { open: true }, assistant: { open: true } });
    expect(resolveLayout({ ...state, tools: false }, 1440)).toMatchObject({ project: { open: false }, assistant: { open: true } });
  });

  it('opens the other panel when the one used last is folded', () => {
    const state = layout(320, 400, { last: 'assistant' });
    state.panels.assistant.open = false;
    expect(resolveLayout(state, 1024)).toMatchObject({ project: { open: true }, assistant: { open: false } });
  });

  it('narrows the chat against the real project width so the view keeps 480 px', () => {
    const shown = resolveLayout(layout(420, 640), 1280);
    expect(shown.project.width).toBe(420);
    expect(shown.assistant.width).toBe(1280 - 420 - VIEW_MIN);
    expect(view(shown, 1280)).toBe(VIEW_MIN);
  });

  it('keeps the view at least 480 px in every window from 1024 px', () => {
    for (const width of [1024, 1100, 1279, 1280, 1366, 1440, 1920, 2560]) {
      for (const last of ['project', 'assistant'] as const) {
        const shown = resolveLayout(layout(PANEL_WIDTHS.project.max, PANEL_WIDTHS.assistant.max, { last }), width);
        expect(view(shown, width), `${String(width)} px, ${last} last`).toBeGreaterThanOrEqual(VIEW_MIN);
      }
    }
  });

  it('never makes a panel narrower than its minimum nor wider than its maximum', () => {
    const shown = resolveLayout(layout(10, 5000), 1920);
    expect(shown.project.width).toBe(PANEL_WIDTHS.project.min);
    expect(shown.assistant.width).toBe(PANEL_WIDTHS.assistant.max);
  });

  it('lets the view grow past 1920 px while the panels keep their widths', () => {
    expect(resolveLayout(layout(300, 500), 2560)).toEqual({ project: { open: true, width: 300 }, assistant: { open: true, width: 500 } });
  });
});

describe('maxPanelWidth', () => {
  it('leaves the view its 480 px beside the other panel or its rail', () => {
    const shown = resolveLayout(DEFAULT_LAYOUT, 1280);
    expect(maxPanelWidth('assistant', shown, 1280)).toBe(1280 - 320 - VIEW_MIN);
    expect(maxPanelWidth('project', resolveLayout(layout(320, 400, { last: 'project' }), 1024), 1024)).toBe(PANEL_WIDTHS.project.max);
  });
});

describe('layout tokens', () => {
  it('match the widths the layout computes with', () => {
    const css = readFileSync(new URL('../../../packages/design-tokens/src/tokens.css', import.meta.url), 'utf8');
    const token = (name: string) => Number(new RegExp(`--cs-layout-${name}:\\s*(\\d+)px`).exec(css)?.[1]);
    expect(token('navigation-width')).toBe(PANEL_WIDTHS.project.standard);
    expect(token('navigation-min')).toBe(PANEL_WIDTHS.project.min);
    expect(token('navigation-max')).toBe(PANEL_WIDTHS.project.max);
    expect(token('assistant-width')).toBe(PANEL_WIDTHS.assistant.standard);
    expect(token('assistant-min')).toBe(PANEL_WIDTHS.assistant.min);
    expect(token('assistant-max')).toBe(PANEL_WIDTHS.assistant.max);
    expect(token('rail-width')).toBe(RAIL_WIDTH);
    expect(token('viewport-min')).toBe(VIEW_MIN);
  });
});
