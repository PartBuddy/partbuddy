/** The page is steered by its URL only, so a measurement run and a photo are reproducible. */
export type ModelName = 'klein' | 'baugruppe' | 'gross100k' | 'gross500k';
export type Look = 'neu' | 'flach';
/** 1 shaded, 2 shaded with edges (default), 3 hidden edges, 4 x-ray, 5 wireframe. */
export type Mode = 1 | 2 | 3 | 4 | 5;

export interface Params {
  model: ModelName;
  look: Look;
  theme: 'hell' | 'dunkel';
  mode: Mode;
  select: boolean;
}

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}

export function readParams(search: string): Params {
  const q = new URLSearchParams(search);
  const mode = Number(q.get('mode') ?? 2);
  return {
    model: pick(q.get('model'), ['klein', 'baugruppe', 'gross100k', 'gross500k'], 'klein'),
    look: pick(q.get('look'), ['neu', 'flach'], 'neu'),
    theme: pick(q.get('theme'), ['hell', 'dunkel'], 'hell'),
    mode: mode >= 1 && mode <= 5 ? (Math.round(mode) as Mode) : 2,
    select: q.get('select') === '1',
  };
}
