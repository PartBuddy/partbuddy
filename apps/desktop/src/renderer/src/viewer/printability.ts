import { laidBodies, overhangLimits, OVERHANG_LIMITS, Overhang, minimumFloor, minimumWall, printDowns, wallThickness, type PrintCheck, type WallThickness } from '@partbuddy/geometry';
import { useEffect, useMemo, useState } from 'react';

import { overhangMapOf } from '../print/bodyMeasures';
import { asPrinted, printPoses } from '../print/printPose';
import { useStudio, type BodyModel } from '../state/store';
import { WALL_FADE, wallTint } from './wallTint';

/** What a vertex shows in the printability colours (UI 2027 B12). */
export const Printability = { None: 0, Borderline: 1, Support: 2, ThinWall: 3, Bed: 4 } as const;
export type Printability = (typeof Printability)[keyof typeof Printability];

/** The nozzle reckoned with when no printer is chosen yet. */
export const DEFAULT_NOZZLE = 0.4;

/**
 * Per body (as `bodies` lists them) a class per render vertex: overhang near or past the material's limit as the body
 * lies on the bed (the print check's map), and thin walls where the check found them, which win (`useWallTints` adds the
 * walls between the findings). Null for a body that is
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

/** The walls measured per geometry, kept while it lives, so turning the colours off and on again does not measure anew. */
const measuredWalls = new WeakMap<BodyModel['model'], { key: string; walls: WallThickness }>();

/**
 * Per body (as `bodies` lists them) the thin-wall tint per vertex (`wallTint`) while the printability colours are on, for
 * the bodies they colour (`classes` not null); null until measured. Walls are held to the nozzle's minimum, floors and
 * lids as the body lies to the layers' (`minimumFloor`), as in the check. The walls are measured once per geometry, nozzle,
 * layer and print face, in steps while the browser is idle: a part of 500 000 triangles takes up to a second (viewport.md,
 * Nachtrag B12).
 */
export function useWallTints(bodies: readonly BodyModel[], classes: readonly (Uint8Array | null)[]): (Float32Array | null)[] {
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? DEFAULT_NOZZLE);
  // 0: the check's usual layer (`minimumFloor`).
  const layer = useStudio((s) => s.print?.printer.layer ?? 0);
  const laid = useLaidBodies(bodies);
  const downs = useMemo(() => printDowns(laid), [laid]);
  const keys = useMemo(() => downs.map((down) => `${String(nozzle)}|${String(layer)}|${down?.toArray().join(',') ?? ''}`), [downs, nozzle, layer]);
  const [measured, setMeasured] = useState(0);
  // Which bodies are coloured, as a key: new findings bring new classes, but must not start the measuring over.
  const coloured = classes.map((entry) => (entry ? 1 : 0)).join('');
  useEffect(() => {
    const todo = laid.flatMap((body, i) => (coloured[i] === '1' && measuredWalls.get(body.model)?.key !== keys[i] ? [i] : []));
    let [at, ms, idle] = [0, 0, 0];
    let run: Generator<undefined, WallThickness> | null = null;
    const work = (deadline: IdleDeadline) => {
      while (at < todo.length && deadline.timeRemaining() > 0) {
        const i = todo[at] ?? 0;
        const body = laid[i];
        if (!body) break;
        run ??= wallThickness(body.model, { nozzle, layer }, WALL_FADE, downs[i]);
        const start = performance.now();
        const step = run.next();
        ms += performance.now() - start;
        if (!step.done) continue;
        measuredWalls.set(body.model, { key: keys[i] ?? '', walls: step.value });
        // For the view's measures: the time of the rays and the smoothing, without the idle gaps between the steps.
        performance.mark('wall-thickness', { detail: { body: body.name, vertices: step.value.thickness.length, ms } });
        [run, ms, at] = [null, 0, at + 1];
        setMeasured((count) => count + 1);
      }
      if (at < todo.length) idle = requestIdleCallback(work);
    };
    if (todo.length > 0) idle = requestIdleCallback(work);
    return () => cancelIdleCallback(idle);
  }, [laid, coloured, downs, keys, nozzle, layer]);
  return useMemo(
    () => {
      const minima = [minimumWall(nozzle), minimumFloor(layer)] as const;
      return laid.map((body, i) => {
        const measuredBody = measuredWalls.get(body.model);
        if (!classes[i] || !measuredBody || measuredBody.key !== keys[i]) return null;
        const { thickness, floor } = measuredBody.walls;
        return Float32Array.from(thickness, (value, v) => wallTint(value, minima[floor[v] ?? 0] ?? minima[0]));
      });
    },
    // `measured` counts the bodies done: their walls are in the WeakMap, not in state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [laid, classes, keys, measured],
  );
}

/** The bodies as the print check lays them: every joint as designed, on their print face, a print-in-place piece on one bed. */
export function useLaidBodies(bodies: readonly BodyModel[]): (BodyModel & { printFace: string | undefined; group: string | undefined })[] {
  const printFaces = useStudio((s) => s.printFaces);
  const groups = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.printGroups : undefined));
  const joints = useStudio((s) => (s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const printed = useMemo(() => asPrinted(bodies, printPoses(joints)), [bodies, joints]);
  return useMemo(() => printed.map((body) => ({ ...body, printFace: printFaces[body.name], group: groups?.find((group) => group.includes(body.name))?.[0] })), [printed, printFaces, groups]);
}

/** The classes of the bodies on screen while the printability colours are on; empty while off. */
export function usePrintability(bodies: readonly BodyModel[]): (Uint8Array | null)[] {
  const on = useStudio((s) => s.printability);
  const overhang = useStudio((s) => s.print?.material.overhang ?? OVERHANG_LIMITS.support);
  const nozzle = useStudio((s) => s.print?.printer.nozzle ?? DEFAULT_NOZZLE);
  const findings = useStudio((s) => s.printCheck?.result.findings);
  const structure = useStudio((s) => (s.model.status === 'ready' ? s.model.structure : null));
  const laid = useLaidBodies(bodies);
  return useMemo(() => {
    if (!on) return [];
    const skip = new Set([...(structure?.standardParts ?? []), ...(structure?.pendingParts ?? [])]);
    return printabilityOf(laid, { overhang, nozzle }, findings ?? [], skip);
  }, [on, laid, overhang, nozzle, findings, structure]);
}
