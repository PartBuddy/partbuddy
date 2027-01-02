import type { Pick } from '../state/store';

/** Picking for the 3D view's menu and the wall measured by keys: the view's Picker lends it while it is mounted (not in the exploded view or on the plate). */
export const pickerLink: { pickAt: ((clientX: number, clientY: number) => Pick | null) | null } = { pickAt: null };
