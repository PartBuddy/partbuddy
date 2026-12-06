import { ZOOM_STEPS, type Navigation } from '../../../shared/contract';

/**
 * Mouse navigation like other programs (UI 2027, B14). Each preset says per button and modifier what a drag does;
 * a modifier the button has no entry for drags as the plain button. Sources per program: docs/ui-2027/viewport.md.
 */
export type DragAction = 'rotate' | 'pan' | 'zoom';
export type Button = 'left' | 'middle' | 'right';
type Modifier = 'plain' | 'shift' | 'ctrl';

interface Preset {
  drag: Partial<Record<Button, Partial<Record<Modifier, DragAction>>>>;
  /** The wheel turned away from the user zooms out (Fusion, SOLIDWORKS); elsewhere it zooms in. */
  wheelOut: boolean;
}

export const NAVIGATION: Readonly<Record<Navigation, Preset>> = {
  // camera-controls' own defaults, the navigation before B14.
  partbuddy: { drag: { left: { plain: 'rotate' }, middle: { plain: 'zoom' }, right: { plain: 'pan' } }, wheelOut: false },
  fusion: { drag: { middle: { plain: 'pan', shift: 'rotate' } }, wheelOut: true },
  solidworks: { drag: { middle: { plain: 'rotate', ctrl: 'pan', shift: 'zoom' } }, wheelOut: true },
  onshape: { drag: { right: { plain: 'rotate', ctrl: 'pan' }, middle: { plain: 'pan' } }, wheelOut: false },
  blender: { drag: { middle: { plain: 'rotate', shift: 'pan', ctrl: 'zoom' } }, wheelOut: false },
  slicer: { drag: { left: { plain: 'rotate' }, middle: { plain: 'pan' }, right: { plain: 'pan' } }, wheelOut: false },
};

/** What a drag with this button and these modifiers does in a preset, or null (the button only clicks). */
export function dragAction(navigation: Navigation, button: Button, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): DragAction | null {
  const byModifier = NAVIGATION[navigation].drag[button];
  if (!byModifier) return null;
  const modifier: Modifier = keys.ctrlKey || keys.metaKey ? 'ctrl' : keys.shiftKey ? 'shift' : 'plain';
  return byModifier[modifier] ?? byModifier.plain ?? null;
}

const TOKENS: Record<Button, string> = { left: 'drag', middle: 'middleDrag', right: 'rightDrag' };

/** The gestures of one action in a preset as the shortcut overview spells them (`commands/registry.ts` tokens). */
export function navigationKeys(navigation: Navigation, action: DragAction): string[][] {
  const keys: string[][] = action === 'zoom' ? [['wheel']] : [];
  for (const [button, byModifier] of Object.entries(NAVIGATION[navigation].drag) as [Button, Partial<Record<Modifier, DragAction>>][]) {
    for (const [modifier, done] of Object.entries(byModifier) as [Modifier, DragAction][]) {
      if (done === action) keys.push(modifier === 'plain' ? [TOKENS[button]] : [modifier, TOKENS[button]]);
    }
  }
  return keys;
}

/** A third of a wheel notch in Chromium on Windows: 3 lines of 33⅓ px make the 100 px of one notch. */
const LINE_PX = 100 / 3;

/**
 * Where a wheel event comes from, by heuristic: Chromium reports a touchpad pinch as a wheel with Ctrl, and a mouse
 * wheel as whole lines (per notch, divided by the page zoom) without a sideways part. A touchpad's two-finger swipe
 * sends small, uneven steps and mostly some sideways part. A free-spinning or tilting wheel can read as a touchpad;
 * the setting "Touchpad gestures" turns this off.
 */
export function wheelSource(event: { deltaMode: number; deltaX: number; deltaY: number; ctrlKey: boolean }): 'pinch' | 'touchpad' | 'mouse' {
  if (event.ctrlKey) return 'pinch';
  if (event.deltaMode !== 0) return 'mouse';
  if (event.deltaX !== 0) return 'touchpad';
  const lines = ZOOM_STEPS.map((zoom) => (Math.abs(event.deltaY) * zoom) / LINE_PX);
  return lines.some((count) => count >= 0.99 && Math.abs(count - Math.round(count)) < 0.01) ? 'mouse' : 'touchpad';
}
