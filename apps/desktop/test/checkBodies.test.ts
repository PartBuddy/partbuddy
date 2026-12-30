import { readFileSync } from 'node:fs';

import { buildRenderMesh, buildViewerModel, checkPrint, parseTagged3mf, withDesign, type FaceTable, type PrintCheckBody, type PrintCheckProfile } from '@partbuddy/geometry';
import { describe, expect, it } from 'vitest';

import { measuresOf } from '../src/renderer/src/print/bodyMeasures';
import { checkBodies, checkRequestOf } from '../src/renderer/src/print/checkBodies';

const fixture = new URL('../../../packages/geometry/fixtures/', import.meta.url);
const PROFILE: PrintCheckProfile = { bed: [256, 256, 256], nozzle: 0.4, layer: 0.2, overhang: 45, off: ['edgeRadii'] };

function body(file: string, table: FaceTable & { printFace?: string; group?: string }): PrintCheckBody {
  const mesh = parseTagged3mf(new Uint8Array(readFileSync(new URL(file, fixture))));
  return { name: table.body, model: buildViewerModel(buildRenderMesh(mesh, table), table), printFace: table.printFace, group: table.group };
}

const clip = body('cable-clip.3mf', JSON.parse(readFileSync(new URL('cable-clip.faces.json', fixture), 'utf8')) as FaceTable);
const tables = JSON.parse(readFileSync(new URL('templates.faces.json', fixture), 'utf8')) as Record<string, FaceTable & { printFace?: string; group?: string }>;
const templates = [...new Set(Object.keys(tables).map((key) => key.split('/')[0] ?? ''))].map((id) => ({
  id,
  bodies: Object.entries(tables)
    .filter(([key]) => key.startsWith(`${id}/`))
    .map(([, table]) => body(`templates-${id}-${table.body.replace(/\W/g, '')}.3mf`, table)),
}));
const cases = [{ id: 'cable-clip', bodies: [clip] }, ...templates];

describe('the print check in the worker', () => {
  it.each(cases)('finds for $id what the renderer found', ({ bodies }) => {
    const features = [{ name: 'Fillet1', error: null, warning: 'radius small', suppressed: false, rolledBack: false }];
    // The design hints leave the last body out, as usePrintCheck does with a logo.
    const design = bodies.slice(0, Math.max(1, bodies.length - 1));
    const direct = { result: withDesign(checkPrint(bodies, PROFILE, features), design, PROFILE), measures: measuresOf(bodies, PROFILE) };
    // structuredClone: what postMessage hands the worker.
    const posted = structuredClone(checkRequestOf(bodies, design.map((each) => each.name), PROFILE, features));
    expect(checkBodies(posted)).toEqual(direct);
    expect(direct.measures.bodies.length).toBeGreaterThan(0);
  }, 60_000);

  it('finds the same faces where there is something to find', () => {
    // Under a 2 mm nozzle the clip's walls are thin: a finding with faces, found by rays through the rebuilt BVH.
    const strict: PrintCheckProfile = { bed: [256, 256, 256], nozzle: 2, layer: 1, overhang: 45 };
    const direct = withDesign(checkPrint([clip], strict), [clip], strict);
    expect(checkBodies(structuredClone(checkRequestOf([clip], [clip.name], strict, []))).result).toEqual(direct);
    expect(direct.findings.length).toBeGreaterThan(0);
  });
});
