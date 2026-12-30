import type { Vec3 } from './scanVec';

// Apart from scanRestore.ts: the window reads this colour, and meshoptimizer's WebAssembly may only load in the worker.
/** Linear RGB of what was put back, so it never passes for scanned. */
export const RESTORED: Vec3 = [0.05, 0.45, 0.15];
