import { Color } from 'three';

export interface Tone {
  color: Color;
  alpha: number;
}

/**
 * Resolves a token through the browser: the computed colour comes back as `rgb(r, g, b)` or
 * `rgba(r, g, b, a)`, which also covers the space-separated syntax three's parser rejects.
 */
function tone(probe: HTMLElement, name: string): Tone {
  probe.style.color = `var(${name})`;
  const parts = getComputedStyle(probe).color.match(/[\d.]+/g)?.map(Number) ?? [];
  const [r = 0, g = 0, b = 0, alpha = 1] = parts;
  return { color: new Color().setRGB(r / 255, g / 255, b / 255, 'srgb'), alpha };
}

function number(name: string, fallback: number): number {
  const value = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) ? value : fallback;
}

export function readColors() {
  const probe = document.createElement('span');
  document.body.append(probe);
  const t = (name: string) => tone(probe, `--cs-viewer-${name}`);
  const colors = {
    backgroundTop: t('background-top'),
    backgroundBottom: t('background-bottom'),
    body: t('body'),
    imported: t('body-imported'),
    edge: t('edge'),
    silhouette: t('silhouette'),
    hiddenEdge: t('hidden-edge'),
    hover: t('hover'),
    selection: t('selection'),
    selectionFill: t('selection-fill'),
    gridMinor: t('grid-minor'),
    gridMajor: t('grid-major'),
    shadowOpacity: number('--cs-viewer-shadow-opacity', 0.3),
    aoIntensity: number('--cs-viewer-ao-intensity', 1.5),
  };
  probe.remove();
  return colors;
}

export type ViewerColors = ReturnType<typeof readColors>;

/** A translucent token laid over the floor colour, for shaders that take no alpha (drei Grid). */
export function over(top: Tone, under: Tone): Color {
  return under.color.clone().lerp(top.color, top.alpha);
}
