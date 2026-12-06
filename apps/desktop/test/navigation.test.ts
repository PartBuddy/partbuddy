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
  const wheel = (deltaY: number, extra: Partial<{ deltaMode: number; deltaX: number; ctrlKey: boolean }> = {}) => wheelSource({ deltaMode: 0, deltaX: 0, deltaY, ctrlKey: false, ...extra });

  it('reads a wheel notch at every interface zoom as a mouse', () => {
    for (const deltaY of [100, -100, 200, 100 / 1.1, 80, 100 / 1.5, -100 / 0.9, 100 / 3]) expect(wheel(deltaY), String(deltaY)).toBe('mouse');
    expect(wheel(3, { deltaMode: 1 })).toBe('mouse');
  });

  it('reads small, uneven or sideways steps as a touchpad and Ctrl as a pinch', () => {
    for (const deltaY of [1, -4, 12.5, 47, 7.25]) expect(wheel(deltaY), String(deltaY)).toBe('touchpad');
    expect(wheel(100, { deltaX: 3 })).toBe('touchpad');
    expect(wheel(-2.5, { ctrlKey: true })).toBe('pinch');
  });
});
