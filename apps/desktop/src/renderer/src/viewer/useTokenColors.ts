import { useEffect, useState } from 'react';
import { Color } from 'three';


const names = {
  background: '--cs-viewer-background',
  // The studio gradient behind the scene (UI 2027 B3).
  backgroundTop: '--cs-viewer-background-top',
  backgroundBottom: '--cs-viewer-background-bottom',
  sky: '--cs-viewer-sky',
  ground: '--cs-viewer-ground',
  shadow: '--cs-viewer-shadow',
  section: '--cs-viewer-section',
  sectionPlane: '--cs-viewer-section-plane',
  surface: '--cs-color-surface',
  onAccent: '--cs-color-text-on-accent',
  grid: '--cs-viewer-grid',
  gridSection: '--cs-viewer-grid-section',
  body: '--cs-viewer-body',
  edge: '--cs-viewer-edge',
  featureEdge: '--cs-viewer-feature-edge',
  hiddenEdge: '--cs-viewer-hidden-edge',
  wire: '--cs-viewer-wire',
  paper: '--cs-viewer-paper',
  scan: '--cs-viewer-scan',
  bed: '--cs-viewer-bed',
  bedEdge: '--cs-viewer-bed-edge',
  misfit: '--cs-viewer-misfit',
  // Printability on the model (B12).
  overhangBorderline: '--cs-viewer-overhang-borderline',
  overhangSupport: '--cs-viewer-overhang-support',
  thinWall: '--cs-viewer-thin-wall',
  bedContact: '--cs-viewer-bed-contact',
  hover: '--cs-viewer-hover',
  selection: '--cs-viewer-selection',
  selectionOutline: '--cs-viewer-selection-outline',
  note: '--cs-viewer-note',
  // Faces the latest step added or changed (#14).
  changed: '--cs-viewer-changed',
  removed: '--cs-viewer-removed',
  // Sketch curves (#21): free, fully constrained and construction geometry.
  sketch: '--cs-viewer-sketch',
  dimension: '--cs-viewer-dimension',
  sketchConstrained: '--cs-viewer-sketch-constrained',
  sketchConstruction: '--cs-viewer-sketch-construction',
  axisX: '--cs-viewer-axis-x',
  axisY: '--cs-viewer-axis-y',
  axisZ: '--cs-viewer-axis-z',
  axisLabel: '--cs-viewer-axis-label',
  cube: '--cs-color-surface-raised',
  cubeText: '--cs-color-text',
  cubeStroke: '--cs-color-border-strong',
} as const;

export type ViewerColors = Record<keyof typeof names, Color>;

function read(): ViewerColors {
  const style = getComputedStyle(document.documentElement);
  const entries = Object.entries(names).map(([key, variable]) => [
    key,
    new Color(style.getPropertyValue(variable).trim()),
  ]);
  return Object.fromEntries(entries) as ViewerColors;
}

/** Viewer colours come from the design tokens and follow the system theme. */
export function useTokenColors(): ViewerColors {
  const [colors, setColors] = useState<ViewerColors>(read);
  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      requestAnimationFrame(() => {
        setColors(read());
      });
    };
    query.addEventListener('change', update);
    return () => {
      query.removeEventListener('change', update);
    };
  }, []);
  return colors;
}
