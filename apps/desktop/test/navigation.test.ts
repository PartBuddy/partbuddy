import { describe, expect, it } from 'vitest';

import { COMMANDS, shownKeys } from '../src/renderer/src/commands/registry';
import { dragAction, navigationKeys, wheelSource } from '../src/renderer/src/viewer/navigation';

const none = { shiftKey: false, ctrlKey: false, metaKey: false };
const shift = { ...none, shiftKey: true };
const ctrl = { ...none, ctrlKey: true };

describe('navigation presets (B14)', () => {
  it('keeps the navigation before B14 as PartBuddy', () => {
    expect(['left', 'middle', 'right'].map((button) => dragAction('partbuddy', button as 'left', none))).toEqual(['rotate', 'zoom', 'pan']);
    // A modifier the button has no entry for drags as the plain button: Ctrl+drag still turns.
    expect(dragAction('partbuddy', 'left', ctrl)).toBe('rotate');
  });

  it('maps buttons and modifiers like the programs', () => {
    expect(dragAction('fusion', 'middle', none)).toBe('pan');
    expect(dragAction('fusion', 'middle', shift)).toBe('rotate');
    expect(dragAction('fusion', 'left', none)).toBeNull();
    expect(dragAction('solidworks', 'middle', ctrl)).toBe('pan');
    expect(dragAction('solidworks', 'middle', shift)).toBe('zoom');
    expect(dragAction('onshape', 'right', none)).toBe('rotate');
    expect(dragAction('onshape', 'right', { ...none, metaKey: true })).toBe('pan');
    expect(dragAction('blender', 'middle', shift)).toBe('pan');
    expect(dragAction('blender', 'right', none)).toBeNull();
    expect(dragAction('slicer', 'right', none)).toBe('pan');
  });

  it('zooms with Ctrl+Shift+middle-drag in Fusion only; elsewhere Ctrl+Shift drags as Ctrl', () => {
    const both = { ...none, ctrlKey: true, shiftKey: true };
    expect(dragAction('fusion', 'middle', both)).toBe('zoom');
    expect(dragAction('fusion', 'middle', { ...both, ctrlKey: false, metaKey: true })).toBe('zoom');
    expect(dragAction('fusion', 'middle', ctrl)).toBe('pan');
    expect(dragAction('solidworks', 'middle', both)).toBe('pan');
    expect(dragAction('blender', 'middle', both)).toBe('zoom');
    expect(navigationKeys('fusion', 'zoom')).toEqual([['wheel'], ['ctrl', 'shift', 'middleDrag']]);
  });

  it('spells the gestures for the shortcut overview', () => {
    expect(navigationKeys('fusion', 'rotate')).toEqual([['shift', 'middleDrag']]);
    expect(navigationKeys('solidworks', 'zoom')).toEqual([['wheel'], ['shift', 'middleDrag']]);
    expect(navigationKeys('onshape', 'pan')).toEqual([['ctrl', 'rightDrag'], ['middleDrag']]);
    const rotate = COMMANDS.find((entry) => entry.id === 'view.rotate');
    const undo = COMMANDS.find((entry) => entry.id === 'design.undo');
    expect(rotate && shownKeys(rotate, 'blender')).toEqual([['middleDrag']]);
    expect(rotate?.keys).toEqual([['drag']]);
    expect(undo && shownKeys(undo, 'blender')).toBe(undo?.keys);
  });
});

describe('wheel source', () => {
  const wheel = (extra: Partial<{ deltaMode: number; deltaX: number; ctrlKey: boolean }> = {}, until = 0) =>
    wheelSource({ deltaMode: 0, deltaX: 0, ctrlKey: false, timeStamp: 1000, ...extra }, until);

  it('reads a wheel without a sideways part as a mouse, whatever its step size', () => {
    expect(wheel()).toBe('mouse');
    expect(wheel({ deltaMode: 1, deltaX: 2 })).toBe('mouse');
  });

  it('reads a sideways part as a touchpad, keeps the gesture until it pauses, and Ctrl as a pinch', () => {
    expect(wheel({ deltaX: 3 })).toBe('touchpad');
    expect(wheel({}, 1100)).toBe('touchpad');
    expect(wheel({}, 999)).toBe('mouse');
    expect(wheel({ ctrlKey: true })).toBe('pinch');
  });
});
