/**
 * What a part weighs when printed, as far as its shape and the material decide it: an estimate, never a promise. The
 * shell is two wall lines on every surface and sparse infill in what is left, never more than the solid; the density
 * is the span of the material's data sheets, so the mass is a span too. Walls and infill are the slicer's.
 */

/** The infill the shell estimate reckons with: Prusa and Protolabs Network name 10 to 20 % as usual. An assumption, said as one. */
export const INFILL = 0.15;

export type Span = readonly [number, number];

/** The shell estimate in mm³ of a body of `solid` mm³ and `surface` mm² printed with a `nozzle` mm wide. */
export function shellVolume(solid: number, surface: number, nozzle: number): number {
  const walls = Math.min(solid, surface * 2 * 1.125 * nozzle);
  return walls + (solid - walls) * INFILL;
}

/** Grams of `shell` mm³ (or of a change of it, which may be negative) at a density in g/cm³, the lower figure first. */
export function gramsOf(shell: number, density: Span): [number, number] {
  const [a, b] = [(shell / 1000) * density[0], (shell / 1000) * density[1]];
  return a <= b ? [a, b] : [b, a];
}

/** An end of a span as it is named: one decimal under 10 g, whole grams from there; rounded outwards, so a span does not close to one figure. */
function outwards(grams: number, round: (value: number) => number): number {
  const steps = Math.abs(grams) < 10 ? 10 : 1;
  // Float noise must not widen an end that is exact.
  return round(Number((grams * steps).toFixed(6))) / steps;
}

/** The span as text, "12–14"; one figure only when both ends are it, "0" under 0.05 g. `signed` for a change: "+10 … +12". */
export function gramsText([low, high]: Span, language: string, signed = false): string {
  const format = new Intl.NumberFormat(language, { maximumFractionDigits: 1, ...(signed ? { signDisplay: 'exceptZero' as const } : {}) });
  if (Math.max(Math.abs(low), Math.abs(high)) < 0.05) return format.format(0);
  const [from, to] = [format.format(outwards(low, Math.floor)), format.format(outwards(high, Math.ceil))];
  return from === to ? from : `${from}${signed ? ' … ' : '–'}${to}`;
}
