// Apart from scanHull.ts: the window reads this, and meshoptimizer's WebAssembly may only load in the worker.
/** A hull with more triangles is likely not cut in the four minutes SolidCraft is given; said before the cut. */
export const HULL_HEAVY = 40_000;
