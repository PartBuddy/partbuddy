import { strToU8, Zip, ZipDeflate } from 'fflate';
import { MeshoptSimplifier } from 'meshoptimizer';

import type { ScanMesh } from './scan';
import { ScanSurfaceTree } from './scanSurface';

/** Making a scan smaller for other programs, with what that costs measured, and writing it as a 3MF. */

export interface SmallerScan {
  mesh: ScanMesh;
  /** What 95 % of the scan's corners lie within of the smaller mesh, and the one furthest off, in mm. */
  usual: number;
  most: number;
}

/** The scan with as few triangles as go with about `within` mm; how far it really lies off is measured at every corner. */
export async function smallerScan(scan: ScanMesh, within: number): Promise<SmallerScan> {
  await MeshoptSimplifier.ready;
  const mesh = { ...scan, index: MeshoptSimplifier.simplify(scan.index, scan.positions, 3, 0, within, ['ErrorAbsolute'])[0] };
  // What a tiny scan would vanish into is no scan any more.
  if (mesh.index.length === 0) return { mesh: scan, usual: 0, most: 0 };
  const tree = new ScanSurfaceTree(mesh);
  // The corners that stayed are where they were.
  const stayed = new Uint8Array(scan.positions.length / 3);
  for (const v of mesh.index) stayed[v] = 1;
  const seen = stayed.slice();
  const off: number[] = [];
  for (const v of scan.index) {
    if (seen[v]) continue;
    seen[v] = 1;
    off.push(tree.near([scan.positions[v * 3] ?? 0, scan.positions[v * 3 + 1] ?? 0, scan.positions[v * 3 + 2] ?? 0])?.distance ?? 0);
  }
  const sorted = Float64Array.from(off).sort();
  const beyond = Math.ceil(0.05 * (off.length + stayed.reduce((sum, value) => sum + value, 0)));
  return { mesh, usual: sorted[sorted.length - beyond] ?? 0, most: sorted.at(-1) ?? 0 };
}

const HEAD = '<?xml version="1.0" encoding="UTF-8"?>';
/** So many corners or triangles are written at a time: the text of a whole scan is longer than a string may be. */
const CHUNK = 20_000;

/** The mesh as a 3MF in millimetres with one object; its colours stay behind. */
export function write3mf({ positions, index }: ScanMesh): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [];
  const zip = new Zip((error, part) => {
    if (error) throw error;
    parts.push(part);
  });
  const file = (name: string, write: (text: (value: string) => void) => void) => {
    const entry = new ZipDeflate(name);
    zip.add(entry);
    write((value) => { entry.push(strToU8(value)); });
    entry.push(new Uint8Array(0), true);
  };
  file('[Content_Types].xml', (text) => { text(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`); });
  file('_rels/.rels', (text) => { text(`${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`); });
  file('3D/3dmodel.model', (text) => {
    const rows = (count: number, row: (i: number) => string) => {
      for (let from = 0; from < count; from += CHUNK) text(Array.from({ length: Math.min(CHUNK, count - from) }, (_, i) => row(from + i)).join(''));
    };
    // Only the corners a triangle uses: what was cut away left its own behind.
    const place = new Int32Array(positions.length / 3).fill(-1);
    const used: number[] = [];
    for (const v of index) if (place[v] === -1) place[v] = used.push(v) - 1;
    const mm = (value = 0) => String(Math.round(value * 1e4) / 1e4);
    text(`${HEAD}<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><resources><object id="1" type="model"><mesh><vertices>`);
    rows(used.length, (i) => {
      const at = (used[i] ?? 0) * 3;
      return `<vertex x="${mm(positions[at])}" y="${mm(positions[at + 1])}" z="${mm(positions[at + 2])}"/>`;
    });
    text('</vertices><triangles>');
    rows(index.length / 3, (i) => `<triangle v1="${String(place[index[i * 3] ?? 0])}" v2="${String(place[index[i * 3 + 1] ?? 0])}" v3="${String(place[index[i * 3 + 2] ?? 0])}"/>`);
    text('</triangles></mesh></object></resources><build><item objectid="1"/></build></model>');
  });
  zip.end();
  const bytes = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  parts.reduce((at, part) => {
    bytes.set(part, at);
    return at + part.length;
  }, 0);
  return bytes;
}
