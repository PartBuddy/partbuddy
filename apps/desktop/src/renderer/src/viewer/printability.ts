import { laidBodies, overhangLimits, OVERHANG_LIMITS, Overhang, minimumWall, type PrintCheck } from '@partbuddy/geometry';
import { useMemo } from 'react';

import { overhangMapOf } from '../print/bodyMeasures';
import { useStudio, type BodyModel } from '../state/store';

/** What a vertex shows in the printability colours (UI 2027 B12). */
export const Printability = { None: 0, Borderline: 1, Support: 2, ThinWall: 3, Bed: 4 } as const;
export type Printability = (typeof Printability)[keyof typeof Printability];

/** The nozzle reckoned with when no printer is chosen yet. */
const DEFAULT_NOZZLE = 0.4;

/**
 * Per body (as `bodies` lists them) a class per render vertex: overhang near or past the material's limit as the body
 * lies on the bed (the print check's map), and thin walls where the check found them, which win. Null for a body that is
 * not printed (a standard part) or not closed.
 */
export function printabilityOf(
  bodies: readonly (BodyModel & { printFace?: string | undefined; group?: string | undefined })[],
  profile: { overhang: number; nozzle: number },
  findings: PrintCheck['findings'],
  skip: ReadonlySet<string>,
): (Uint8Array | null)[] {
  const printed = bodies.filter((body) => !skip.has(body.name) && body.model.table.faces.length > 0 && !(body.model.openEdges > 0));
  const lying = laidBodies(printed);
  const thin = new Map<string, Set<string>>();
  for (const finding of findings) {
    if (finding.kind !== 'thinWall') continue;
    for (const place of finding.places) thin.set(place.body, new Set([...(thin.get(place.body) ?? []), ...place.faces]));
  }
  return bodies.map((body) => {
    const at = printed.indexOf(body);
    if (at < 0) return null;
    const { map } = overhangMapOf(body, profile, lying[at]);
    const classes = new Uint8Array(map.vertices.length);
    const thinFaces = thin.get(body.name);
    const thinIndex = new Set(thinFaces ? body.model.table.faces.filter((face) => thinFaces.has(face.name)).map((face) => face.index) : []);
    for (let v = 0; v < classes.length; v += 1) {
      if (thinIndex.has(body.model.vertexFaces[v] ?? -1)) classes[v] = Printability.ThinWall;
      else if (map.vertices[v] === Overhang.Support) classes[v] = Printability.Support;
      else if (map.vertices[v] === Overhang.Borderline) classes[v] = Printability.Borderline;
      // The faces it stands on, the first layer (W6, target picture `druckbarkeit-overlay.webp`).
      else if (map.vertices[v] === Overhang.Bed) classes[v] = Printability.Bed;
    }
    return classes;
  });
}

/** The limits the legend names: the overhang angles of the material and the thinnest printable wall of the nozzle. */
export function usePrintabilityLimits(): { borderline: number; support: number; wall: number } {
  const overhang = useStudio((s) => s.print?.material.overhang ?? OVERHANG_LIMITS.support);
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? DEFAULT_NOZZLE);
  const limits = overhangLimits(overhang);
  return { ...limits, wall: minimumWall(nozzle) };
}

/** The classes of the bodies on screen while the printability colours are on; empty while off. */
export function usePrintability(bodies: readonly BodyModel[]): (Uint8Array | null)[] {
  const on = useStudio((s) => s.printability);
  const overhang = useStudio((s) => s.print?.material.overhang ?? OVERHANG_LIMITS.support);
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? DEFAULT_NOZZLE);
  const findings = useStudio((s) => s.printCheck?.result.findings);
  const printFaces = useStudio((s) => s.printFaces);
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure : null));
  return useMemo(() => {
    if (!on) return [];
    const skip = new Set([...(structure?.standardParts ?? []), ...(structure?.pendingParts ?? [])]);
    // As the print check lays them: on their print face, a print-in-place piece on one bed.
    const groupOf = (name: string) => structure?.printGroups?.find((group) => group.includes(name))?.[0];
    const laid = bodies.map((body) => ({ ...body, printFace: printFaces[body.name], group: groupOf(body.name) }));
    return printabilityOf(laid, { overhang, nozzle }, findings ?? [], skip);
  }, [on, bodies, overhang, nozzle, findings, printFaces, structure]);
}
