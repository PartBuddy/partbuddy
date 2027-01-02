import { buildViewerModel, diffFaces, disposeViewerModel, isUnchanged, type ViewerModel } from '@partbuddy/geometry';
import { Box3, Vector3 } from 'three';
import { useEffect } from 'react';

import i18n from 'i18next';

import type { ConnectionStatus, MirroredSketch, MirrorRevision, Structure } from '../../../shared/contract';
import { platform } from '../platform';
import { useStudio, type BodyChanges, type BodyModel, type LiveChanges, type SketchChanges } from '../state/store';
import type { ParseRequest, ParseResponse } from '../workers/protocol';

let changeSerial = 0;

/** Bounds of the given faces of one body, from the render vertices. */
function facesBox(model: ViewerModel, faces: Set<number>, box: Box3): void {
  const position = model.geometry.getAttribute('position');
  const point = new Vector3();
  for (let v = 0; v < model.vertexFaces.length; v += 1) {
    if (faces.has(model.vertexFaces[v] ?? -1)) box.expandByPoint(point.fromBufferAttribute(position, v));
  }
}

/** True when the curve's segments differ from the same curve in the previous revision. */
function curveMoved(before: MirroredSketch | undefined, after: MirroredSketch, curve: MirroredSketch['curves'][number]): boolean {
  const old = before?.curves.find((candidate) => candidate.id === curve.id);
  if (!before || !old || old.count !== curve.count) return true;
  const a = before.positions.subarray(old.first * 6, (old.first + old.count) * 6);
  const b = after.positions.subarray(curve.first * 6, (curve.first + curve.count) * 6);
  return a.some((value, i) => value !== b[i]);
}

function sketchChanges(previous: MirroredSketch[], next: MirroredSketch[], box: Box3): SketchChanges[] {
  const changes: SketchChanges[] = [];
  const point = new Vector3();
  for (const sketch of next) {
    const before = previous.find((candidate) => candidate.id === sketch.id);
    const curves = sketch.curves.filter((curve) => curveMoved(before, sketch, curve));
    if (curves.length === 0) continue;
    changes.push({ sketch: sketch.id, curves: curves.map((curve) => curve.id) });
    for (const curve of curves) {
      for (let i = curve.first * 6; i < (curve.first + curve.count) * 6; i += 3) {
        box.expandByPoint(point.fromArray(sketch.positions, i));
      }
    }
  }
  return changes;
}

interface Shown {
  bodies: BodyModel[];
  sketches: MirroredSketch[];
}

/**
 * Whether two revisions show the same bodies and sketches, each at the same index, so what is picked still points at the
 * same place. A new part is read again when its first save names it, 1.5 s after it was built.
 */
export function sameParts(previous: Shown, next: Shown): boolean {
  return (
    previous.bodies.length === next.bodies.length &&
    previous.sketches.length === next.sketches.length &&
    next.bodies.every((body, i) => {
      const before = previous.bodies[i];
      const [old, now] = [before?.model.table.faces ?? [], body.model.table.faces];
      return before?.name === body.name && now.every((face, k) => face.name === old[k]?.name) && isUnchanged(diffFaces(before.model.table, body.model.table));
    }) &&
    sketchChanges(previous.sketches, next.sketches, new Box3()).length === 0
  );
}

/**
 * Whether a revision left the part alone to the last digit, as one that only saves, changes or deletes a note does.
 * Stricter than `sameParts`, whose tolerance lets a small change of a size pass. How long a step took to rebuild tells nothing.
 */
export function untouched(previous: Shown & { structure: Structure | null }, next: Shown & { structure: Structure }): boolean {
  const all = ({ bodies, sketches, structure }: Shown & { structure: Structure | null }) =>
    JSON.stringify([structure, sketches, bodies.map((body) => body.model.table)], (key, value: unknown) => (key === 'ms' || key === 'positions' ? undefined : value));
  return sameParts(previous, next) && all(previous) === all(next);
}

/**
 * Faces and sketch curves that changed against the previous revision of the same design (faces
 * matched by body and face name, ADR 0004; curves by sketch and curve id). The first revision
 * PartBuddy shows of a design highlights nothing.
 */
function liveChanges(previous: Shown, next: Shown): LiveChanges | null {
  const bodies: BodyChanges[] = [];
  const box = new Box3();
  next.bodies.forEach((body, index) => {
    const before = previous.bodies.find((candidate) => candidate.name === body.name);
    const diff = diffFaces(before?.model.table ?? null, body.model.table);
    const faces = [...diff.added, ...diff.changed];
    if (faces.length === 0) return;
    bodies.push({ body: index, faces });
    facesBox(body.model, new Set(faces), box);
  });
  const sketches = sketchChanges(previous.sketches, next.sketches, box);
  if (bodies.length === 0 && sketches.length === 0) return null;
  changeSerial += 1;
  return {
    bodies,
    count: bodies.reduce((sum, body) => sum + body.faces.length, 0),
    sketches,
    sketchCurves: sketches.reduce((sum, sketch) => sum + sketch.curves.length, 0),
    box: box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() },
    serial: changeSerial,
  };
}

/**
 * Follows the SolidCraft connection and the mirrored revisions from the main process: each
 * revision is parsed in a worker and swapped into the view in one step. The previous model
 * stays visible until the next one is ready (ADR 0004).
 */
export function useMirror(): void {
  useEffect(() => {
    const api = platform();
    const worker = new Worker(new URL('../workers/geometry.worker.ts', import.meta.url), { type: 'module' });
    let nextId = 1;
    let newest = 0;
    let shown: Shown & { structure: Structure | null } = { bodies: [], sketches: [], structure: null };
    let shownDocument: string | null = null;
    let shownName: string | null = null;
    const postedAt = new Map<number, number>();
    let disposed = false;

    worker.onmessage = (event: MessageEvent<ParseResponse>) => {
      const response = event.data;
      if (disposed || response.id !== newest) return;
      const pending = requests.get(response.id);
      requests.clear();
      if (!pending) return;
      if (!response.ok) {
        useStudio.getState().setModel({ status: 'error', message: response.message });
        return;
      }
      const bodies = response.bodies.map((body) => ({ name: body.name, model: buildViewerModel(body.render, body.faces) }));
      const { sketches } = pending;
      const previous = shown;
      const sameDesign = shownDocument === pending.documentId;
      const next = { bodies, sketches, structure: pending.structure };
      shown = next;
      shownDocument = pending.documentId;
      // The save that names a new part keeps the selection, and so does a revision that left the part alone (a note). Any other ends it.
      const named = sameDesign && pending.designName !== shownName && sameParts(previous, next);
      const unchanged = named || (sameDesign && untouched(previous, next));
      shownName = pending.designName;
      // The name comes right after the step that built the part: what that step changed stays told.
      const changes = named ? useStudio.getState().changes : sameDesign ? liveChanges(previous, next) : null;
      useStudio.getState().showRevision(
        { status: 'ready', documentId: pending.documentId, revision: pending.revision, designName: pending.designName, bodies, sketches, structure: pending.structure },
        changes,
        unchanged,
        { mirrorMs: pending.mirrorMs, parseMs: Math.round(performance.now() - (postedAt.get(response.id) ?? performance.now())) },
      );
      for (const body of previous.bodies) disposeViewerModel(body.model);
    };

    const requests = new Map<number, MirrorRevision>();
    const show = (revision: MirrorRevision) => {
      useStudio.getState().setHistory(revision.history);
      // The light of the revision on screen no longer holds for this one while it is read (audit X-1).
      useStudio.getState().checkPending();
      const id = nextId;
      nextId += 1;
      newest = id;
      requests.set(id, revision);
      postedAt.clear();
      postedAt.set(id, performance.now());
      const request: ParseRequest = { id, bodies: revision.bodies };
      worker.postMessage(request);
    };

    const connected = (status: ConnectionStatus) => {
      const { connection, setConnection, setNotice } = useStudio.getState();
      setConnection(status);
      // Said once per opened design; the status comes again with every change.
      if (status.openWarnings && status.openWarnings.join('\n') !== connection.openWarnings?.join('\n')) setNotice({ tone: 'warning', text: i18n.t('project.openWarnings'), detail: status.openWarnings.join('\n') });
      if (status.elsewhere && status.elsewhere !== connection.elsewhere) setNotice({ tone: 'warning', text: i18n.t(`project.elsewhere.${status.elsewhere}`) });
    };
    const offStatus = api.solidcraft.onStatus(connected);
    const offRevision = api.mirror.onRevision(show);
    void api.solidcraft.status().then(connected);
    void api.mirror.current().then((revision) => {
      if (revision && newest === 0) show(revision);
    });

    return () => {
      disposed = true;
      offStatus();
      offRevision();
      worker.terminate();
      for (const body of shown.bodies) disposeViewerModel(body.model);
    };
  }, []);
}
