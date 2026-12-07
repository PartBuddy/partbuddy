import type { Navigation } from '../../../shared/contract';

/**
 * Mouse navigation like other programs (UI 2027, B14). Each preset says per button and modifier what a drag does;
 * a modifier the button has no entry for drags as the plain button. Sources per program: docs/ui-2027/viewport.md.
 */
export type DragAction = 'rotate' | 'pan' | 'zoom';
export type Button = 'left' | 'middle' | 'right';
type Modifier = 'plain' | 'shift' | 'ctrl' | 'ctrlShift';

interface Preset {
  drag: Partial<Record<Button, Partial<Record<Modifier, DragAction>>>>;
  /** The wheel turned away from the user zooms out (Fusion, SOLIDWORKS); elsewhere it zooms in. */
  wheelOut: boolean;
}

export const NAVIGATION: Readonly<Record<Navigation, Preset>> = {
  // camera-controls' own defaults, the navigation before B14.
  partbuddy: { drag: { left: { plain: 'rotate' }, middle: { plain: 'zoom' }, right: { plain: 'pan' } }, wheelOut: false },
  fusion: { drag: { middle: { plain: 'pan', shift: 'rotate', ctrlShift: 'zoom' } }, wheelOut: true },
  solidworks: { drag: { middle: { plain: 'rotate', ctrl: 'pan', shift: 'zoom' } }, wheelOut: true },
  onshape: { drag: { right: { plain: 'rotate', ctrl: 'pan' }, middle: { plain: 'pan' } }, wheelOut: false },
  blender: { drag: { middle: { plain: 'rotate', shift: 'pan', ctrl: 'zoom' } }, wheelOut: false },
  slicer: { drag: { left: { plain: 'rotate' }, middle: { plain: 'pan' }, right: { plain: 'pan' } }, wheelOut: false },
};

/** What a drag with this button and these modifiers does in a preset, or null (the button only clicks). */
export function dragAction(navigation: Navigation, button: Button, keys: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): DragAction | null {
  const byModifier = NAVIGATION[navigation].drag[button];
  if (!byModifier) return null;
  const ctrl = keys.ctrlKey || keys.metaKey;
  // Ctrl+Shift has an entry in Fusion only (its zoom); elsewhere it drags as Ctrl.
  if (ctrl && keys.shiftKey && byModifier.ctrlShift) return byModifier.ctrlShift;
  const modifier: Modifier = ctrl ? 'ctrl' : keys.shiftKey ? 'shift' : 'plain';
  return byModifier[modifier] ?? byModifier.plain ?? null;
}

const TOKENS: Record<Button, string> = { left: 'drag', middle: 'middleDrag', right: 'rightDrag' };
const MODIFIER_KEYS: Record<Modifier, string[]> = { plain: [], shift: ['shift'], ctrl: ['ctrl'], ctrlShift: ['ctrl', 'shift'] };

/** The gestures of one action in a preset as the shortcut overview spells them (`commands/registry.ts` tokens). */
export function navigationKeys(navigation: Navigation, action: DragAction): string[][] {
  const keys: string[][] = action === 'zoom' ? [['wheel']] : [];
  for (const [button, byModifier] of Object.entries(NAVIGATION[navigation].drag) as [Button, Partial<Record<Modifier, DragAction>>][]) {
    for (const [modifier, done] of Object.entries(byModifier) as [Modifier, DragAction][]) {
      if (done === action) keys.push([...MODIFIER_KEYS[modifier], TOKENS[button]]);
    }
  }
  return keys;
}

/** How long a touchpad gesture lasts past its last step (ms): its later steps without a sideways part still pan. */
export const GESTURE_MS = 300;

/**
 * Where a wheel event comes from: Chromium reports a touchpad pinch as a wheel with Ctrl. A two-finger swipe almost
 * always has some sideways part; once one is seen, the gesture stays a touchpad's until it pauses for `GESTURE_MS`
 * (`touchpadUntil`, the time the last touchpad step allows). Everything else is a mouse: uneven steps alone are not
 * enough, high-resolution and free-spinning wheels send them too, and the wheel must zoom (shortcut: a purely
 * vertical swipe zooms as before; a step size heuristic would need real touchpads to tune).
 */
export function wheelSource(
  event: { deltaMode: number; deltaX: number; ctrlKey: boolean; timeStamp: number },
  touchpadUntil: number,
): 'pinch' | 'touchpad' | 'mouse' {
  if (event.ctrlKey) return 'pinch';
  if (event.deltaMode !== 0) return 'mouse';
  return event.deltaX !== 0 || event.timeStamp < touchpadUntil ? 'touchpad' : 'mouse';
}
