import { Box3, BufferGeometry, TorusKnotGeometry, Vector3 } from 'three';

import { parseTagged3mf, type FaceTable } from '@partbuddy/geometry';
import cableClipTable from '@partbuddy/geometry/fixtures/cable-clip.faces.json?url';
import cableClip from '@partbuddy/geometry/fixtures/cable-clip.3mf?url';
import rootsTables from '@partbuddy/geometry/fixtures/roots.faces.json?url';
import snapArm from '@partbuddy/geometry/fixtures/roots-SnapArm.3mf?url';
import sharpTables from '@partbuddy/geometry/fixtures/sharp.faces.json?url';
import roundedCup from '@partbuddy/geometry/fixtures/sharp-RoundedCup.3mf?url';
import templateTables from '@partbuddy/geometry/fixtures/templates.faces.json?url';
import hingedBox from '@partbuddy/geometry/fixtures/templates-hingedBox-Box.3mf?url';
import hingedLid from '@partbuddy/geometry/fixtures/templates-hingedBox-Lid.3mf?url';
import housing from '@partbuddy/geometry/fixtures/templates-housing-Housing.3mf?url';
import housingLid from '@partbuddy/geometry/fixtures/templates-housing-Lid.3mf?url';
import sign from '@partbuddy/geometry/fixtures/templates-sign-Sign.3mf?url';
import slideBase from '@partbuddy/geometry/fixtures/templates-slideStop-Base.3mf?url';
import slideStop from '@partbuddy/geometry/fixtures/templates-slideStop-Stop.3mf?url';
import wallHolder from '@partbuddy/geometry/fixtures/templates-wallHolder-Wallholder.3mf?url';
import { buildViewerModel, type ViewerModel } from '../viewer/model';
import type { ModelName } from './params';

export interface Body {
  name: string;
  geometry: BufferGeometry;
  /** Feature edges, xyz xyz per segment; empty for a mesh body without B-rep. */
  edges: Float32Array;
  /** Where the body stands in the assembly. */
  offset: Vector3;
  imported: boolean;
  /** B-rep data for face picks; null for an imported mesh. */
  model: ViewerModel | null;
}

export interface Scene {
  bodies: Body[];
  /** Box around all bodies, floor at z = 0. */
  box: Box3;
}

/** One fixture: 3MF, its face table file and the key inside a grouped table. */
interface Source {
  mesh: string;
  table: string;
  key?: string;
  /** Bodies of one group keep their relative placement (box and lid). */
  group: string;
}

const assembly: Source[] = [
  { mesh: housing, table: templateTables, key: 'housing/Housing', group: 'housing' },
  { mesh: housingLid, table: templateTables, key: 'housing/Lid', group: 'housing' },
  { mesh: hingedBox, table: templateTables, key: 'hingedBox/Box', group: 'hingedBox' },
  { mesh: hingedLid, table: templateTables, key: 'hingedBox/Lid', group: 'hingedBox' },
  { mesh: slideBase, table: templateTables, key: 'slideStop/Base', group: 'slideStop' },
  { mesh: slideStop, table: templateTables, key: 'slideStop/Stop', group: 'slideStop' },
  { mesh: sign, table: templateTables, key: 'sign/Sign', group: 'sign' },
  { mesh: wallHolder, table: templateTables, key: 'wallHolder/Wall holder', group: 'wallHolder' },
  { mesh: cableClip, table: cableClipTable, group: 'cableClip' },
  { mesh: roundedCup, table: sharpTables, key: 'RoundedCup', group: 'cup' },
  { mesh: snapArm, table: rootsTables, key: 'SnapArm', group: 'snapArm' },
];

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function loadFixture(source: Source, tables: Map<string, Promise<unknown>>): Promise<Body> {
  let table = tables.get(source.table);
  if (!table) {
    table = fetchOk(source.table).then((r) => r.json());
    tables.set(source.table, table);
  }
  const [bytes, json] = await Promise.all([fetchOk(source.mesh).then((r) => r.arrayBuffer()), table]);
  const faces = (source.key ? (json as Record<string, FaceTable | undefined>)[source.key] : json) as FaceTable | undefined;
  if (!faces) throw new Error(`face table ${source.key ?? source.table} missing`);
  const model = buildViewerModel(parseTagged3mf(new Uint8Array(bytes)), faces);
  return {
    name: source.key ?? 'cable-clip',
    geometry: model.geometry,
    edges: model.edgeSegments,
    offset: new Vector3(),
    imported: false,
    model,
  };
}

/** Packs the groups side by side in rows on the floor, centred on the origin. */
function layOut(bodies: Body[], groups: string[]): void {
  const boxes = new Map<string, Box3>();
  bodies.forEach((body, i) => {
    const group = groups[i] ?? body.name;
    const box = boxes.get(group) ?? new Box3();
    if (body.geometry.boundingBox) box.union(body.geometry.boundingBox);
    boxes.set(group, box);
  });
  const gap = 12;
  const area = [...boxes.values()].reduce((sum, b) => sum + (b.max.x - b.min.x + gap) * (b.max.y - b.min.y + gap), 0);
  const rowWidth = Math.sqrt(area) * 1.3;
  const shift = new Map<string, Vector3>();
  let x = 0;
  let y = 0;
  let rowDepth = 0;
  for (const [group, box] of boxes) {
    const size = box.getSize(new Vector3());
    if (x > 0 && x + size.x > rowWidth) {
      x = 0;
      y += rowDepth + gap;
      rowDepth = 0;
    }
    shift.set(group, new Vector3(x - box.min.x, y - box.min.y, -box.min.z));
    x += size.x + gap;
    rowDepth = Math.max(rowDepth, size.y);
  }
  bodies.forEach((body, i) => body.offset.copy(shift.get(groups[i] ?? body.name) ?? new Vector3()));
}

/** Box of all bodies in place; recentres them on the origin with the floor at z = 0. */
function centre(bodies: Body[]): Box3 {
  const box = new Box3();
  for (const body of bodies) {
    if (body.geometry.boundingBox) box.union(body.geometry.boundingBox.clone().translate(body.offset));
  }
  const shift = new Vector3(-(box.min.x + box.max.x) / 2, -(box.min.y + box.max.y) / 2, -box.min.z);
  for (const body of bodies) body.offset.add(shift);
  return box.translate(shift);
}

/**
 * The large mesh: the same closed torus knot as the baseline STL (p 2, q 3, scale 30, tube 6),
 * built here so the page needs no file. three's knot uses that curve; triangles = 2 × tubular × radial.
 */
function knot(tubular: number, radial: number): Body {
  const geometry = new TorusKnotGeometry(60, 6, tubular, radial, 2, 3);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return { name: 'knot', geometry, edges: new Float32Array(0), offset: new Vector3(), imported: true, model: null };
}

export async function loadScene(name: ModelName): Promise<Scene> {
  let bodies: Body[];
  if (name === 'gross100k') bodies = [knot(800, 64)];
  else if (name === 'gross500k') bodies = [knot(2000, 128)];
  else {
    const sources = name === 'klein' ? assembly.filter((s) => s.mesh === cableClip) : assembly;
    const tables = new Map<string, Promise<unknown>>();
    bodies = await Promise.all(sources.map((s) => loadFixture(s, tables)));
    layOut(bodies, sources.map((s) => s.group));
  }
  return { bodies, box: centre(bodies) };
}
