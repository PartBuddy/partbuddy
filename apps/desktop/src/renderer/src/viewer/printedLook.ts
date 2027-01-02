import { printDowns } from '@partbuddy/geometry';
import { useMemo } from 'react';
import { Vector3 } from 'three';

import { filamentKind, type FilamentKind } from '../../../shared/filamentLook';
import { filamentOf } from '../../../shared/partNotes';
import { printPoses } from '../print/printPose';
import { useStudio, type BodyModel } from '../state/store';
import { buildUp } from './jointPose';
import { DEFAULT_NOZZLE, useLaidBodies } from './printability';

interface Surface {
  roughness: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  sheen?: number;
  sheenRoughness?: number;
  specularIntensity?: number;
  ior?: number;
}
/** How light plays on each filament, set by eye against printed parts; `depth` is how far its beads stand out, `plain` what stands in for the gloss layer a slow graphics card leaves out. */
export const FILAMENT_LOOKS: Record<FilamentKind, { depth: number; fibre?: number; material: Surface; plain?: Partial<Surface> }> = {
  basic: { depth: 0.65, material: { roughness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.2 }, plain: { roughness: 0.24, ior: 1.72 } },
  matt: { depth: 0.35, material: { roughness: 1, specularIntensity: 0.1, sheen: 0.5, sheenRoughness: 0.8 } },
  silk: { depth: 0.7, material: { roughness: 0.42, metalness: 0.78, clearcoat: 0.7, clearcoatRoughness: 0.34 } },
  petg: { depth: 0.5, material: { roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, ior: 1.57 }, plain: { roughness: 0.14, ior: 2.1 } },
  asa: { depth: 0.5, material: { roughness: 0.8, specularIntensity: 0.8 } },
  cf: { depth: 0.35, fibre: 1, material: { roughness: 0.7 } },
};
/** Carbon-filled filament is sold black: what a carbon body without a colour of its own shows in. */
// eslint-disable-next-line no-restricted-syntax -- the filament's own colour, the same in light and dark
export const CARBON = '#2b2c30';

/** What a body looks like off the printer. */
export interface PrintedLook {
  kind: FilamentKind;
  /** The build direction where the view has the body (as mirrored, not as it prints). */
  up: Vector3;
  layer: number;
  /** One printed line, a little wider than the nozzle. */
  track: number;
}

const NO_LOOKS: (PrintedLook | null)[] = [];

/** Per body (as `bodies` lists them) its printed look while `on`; null for a standard part, which is bought. */
export function usePrintedLooks(bodies: readonly BodyModel[], on: boolean): (PrintedLook | null)[] {
  const parts = useStudio((s) => s.parts);
  const print = useStudio((s) => s.print);
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure : null));
  const laid = useLaidBodies(bodies);
  return useMemo(() => {
    if (!on) return NO_LOOKS;
    const downs = printDowns(laid);
    const poses = printPoses(structure?.joints);
    return bodies.map((body, i) =>
      structure?.standardParts?.includes(body.name)
        ? null
        : {
            kind: filamentKind(filamentOf(parts, body.name)) ?? filamentKind(print?.material.name) ?? 'basic',
            up: new Vector3(...buildUp(downs[i]?.toArray(), poses.get(body.name))),
            layer: print?.printer.layer ?? 0.2,
            track: (print?.printer.nozzle ?? DEFAULT_NOZZLE) * 1.05,
          },
    );
  }, [on, bodies, laid, parts, print, structure]);
}
