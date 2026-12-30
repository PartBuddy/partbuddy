import { buildViewerModel, checkPrint, withDesign, type FaceTable, type PrintCheck, type PrintCheckBody, type PrintCheckFeature, type PrintCheckProfile, type RenderMesh } from '@partbuddy/geometry';

import { measuresOf, type BodyMeasures } from './bodyMeasures';

/**
 * The mesh part of the ready-to-print check as plain data, so it runs in a worker (printCheck.worker.ts): it held the
 * renderer 0.2–0.3 s, under load up to 1.3 s (docs/ui-2027/viewport.md, Nachtrag Druckprüfung im Worker). The worker
 * rebuilds each body with `buildViewerModel` from the same buffers, so it checks what the view shows.
 */
export interface CheckRequest {
  id: number;
  bodies: (Omit<PrintCheckBody, 'model'> & { mesh: RenderMesh; table: FaceTable })[];
  /** Names of the bodies the design hints look at. */
  design: string[];
  profile: PrintCheckProfile;
  features: PrintCheckFeature[];
}

export type CheckResponse = { id: number; ok: true; result: PrintCheck; measures: { bodies: BodyMeasures[]; problem?: string } } | { id: number; ok: false; message: string };

/** The request for `bodies`: their buffers are copied on posting, the view keeps its own. */
export function checkRequestOf(bodies: readonly PrintCheckBody[], design: readonly string[], profile: PrintCheckProfile, features: readonly PrintCheckFeature[]): Omit<CheckRequest, 'id'> {
  return {
    bodies: bodies.map(({ model, ...body }) => ({
      ...body,
      table: model.table,
      mesh: {
        positions: model.geometry.getAttribute('position').array as Float32Array,
        index: (model.geometry.index?.array ?? new Uint32Array()) as Uint32Array,
        vertexFaces: model.vertexFaces,
        triangleFaces: model.triangleFaces,
        edgeSegments: model.edgeSegments,
        edgeFaces: model.edgeFaces,
        edgeRanges: model.edgeRanges,
        edgeLengths: model.edgeLengths,
        vertices: model.vertices,
        openEdges: model.openEdges,
      },
    })),
    design: [...design],
    profile,
    features: [...features],
  };
}

/** The check and the measures of every closed body, as `usePrintCheck` ran them in the renderer before. */
export function checkBodies(request: Omit<CheckRequest, 'id'>): { result: PrintCheck; measures: { bodies: BodyMeasures[]; problem?: string } } {
  const printed: PrintCheckBody[] = request.bodies.map(({ mesh, table, ...body }) => ({ ...body, model: buildViewerModel(mesh, table) }));
  const design = new Set(request.design);
  const result = withDesign(checkPrint(printed, request.profile, request.features), printed.filter((body) => design.has(body.name)), request.profile);
  return { result, measures: measuresOf(printed, request.profile) };
}
