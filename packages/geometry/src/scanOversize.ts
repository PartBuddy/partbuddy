import type { ScanMesh } from './scan';
import { calmNormals, facetsOf, loosePieces, withoutTriangles } from './scanEdit';
import type { ScanFace } from './scanFace';
import { surfaceThrough, withMiddles } from './scanField';
import { filledHoles, holesOf } from './scanHoles';
import { stepFor } from './scanMerge';
import { dot, sub } from './scanVec';

/**
 * A scan can be too large in two ways: by its scale, which grows with the length, or by an even layer on its whole surface,
 * which adds the same to every thickness. One size taken on the real part cannot tell them apart; a second, much longer one can.
 */

/** A size in the scan and on the real part (mm). `sides`: how often a layer on the surface adds to it, below zero where it takes away. */
export interface SizeCheck {
  scan: number;
  real: number;
  sides: number;
}

export interface Oversize {
  /** How thick the layer is (mm), below zero where surface is missing. */
  layer: number;
  /** How many times too large the scan is without the layer. */
  scale: number;
  /** Read from two sizes; false: from one, and which of the two it is was assumed. */
  told: boolean;
}

/** No scanner lays on more than this (mm): what is further off is taken for the scale. */
const THICKEST = 0.5;
/** Two sizes have to differ by this factor, or the scanner's noise decides between scale and layer. */
const LONGER = 2.5;
/** More than this and the sizes were not taken at the same places. */
const TWISTED = { layer: 1, scale: 0.1 };

type Clicked = Pick<ScanFace, 'surface' | 'point' | 'hollow'>;

/** How often a layer on the surface adds to the size of a round face, or to the distance between two faces. */
export function layerSides(a: Clicked, b?: Clicked): number {
  if (!b) return a.hollow ? -2 : 2;
  const [first, second] = [a.surface, b.surface];
  if (first.kind === 'plane' && second.kind === 'plane') {
    if (dot(first.normal, second.normal) > 0) return 0;
    return dot(sub(a.point, b.point), first.normal) > 0 ? 2 : -2;
  }
  const plane = first.kind === 'plane' ? first : second.kind === 'plane' ? second : null;
  if (!plane) return 0;
  // From a face to an axis, which no layer moves.
  const round = first.kind === 'plane' ? second : first;
  return dot(sub(plane.origin, round.origin), plane.normal) > 0 ? 1 : -1;
}

/** What makes the scan too large, or why two sizes do not tell: `alike` in length, or not of the same places (`twisted`). */
export function oversizeOf(one: SizeCheck, other?: SizeCheck): Oversize | 'alike' | 'twisted' {
  if (!other) {
    const layer = one.sides === 0 ? Infinity : (one.scan - one.real) / one.sides;
    return Math.abs(layer) <= THICKEST ? { layer, scale: 1, told: false } : { layer: 0, scale: one.scan / one.real, told: false };
  }
  // scan = scale × real + sides × layer, for both.
  const apart = one.real * other.sides - other.real * one.sides;
  if (Math.abs(apart) <= (LONGER - 1) * Math.min(one.real * Math.abs(other.sides), other.real * Math.abs(one.sides))) return 'alike';
  const scale = (one.scan * other.sides - other.scan * one.sides) / apart;
  const layer = (one.real * other.scan - other.real * one.scan) / apart;
  return Math.abs(layer) > TWISTED.layer || Math.abs(scale - 1) > TWISTED.scale ? 'twisted' : { layer, scale, told: true };
}

/**
 * The scan without its layer and brought to scale. Its surface is drawn anew through the moved corners: along ridges the old
 * triangles would run through each other.
 */
export function rightSized(mesh: ScanMesh, { layer, scale }: Pick<Oversize, 'layer' | 'scale'>): ScanMesh {
  let made = mesh;
  if (layer !== 0) {
    const { positions, colors } = mesh;
    const facing = calmNormals(mesh);
    const used = Uint32Array.from(new Set(mesh.index));
    const normals = new Float32Array(used.length * 3);
    used.forEach((v, i) => {
      normals.set(facing(v), i * 3);
    });
    const list = (of: Float32Array, under: number) => normals.map((n, i) => (of[(used[Math.floor(i / 3)] ?? 0) * 3 + (i % 3)] ?? 0) - under * n);
    const place = new Uint32Array(positions.length / 3);
    used.forEach((v, i) => (place[v] = i));
    made = surfaceThrough([withMiddles({ points: list(positions, layer), normals, colors: colors && list(colors, 0) }, mesh.index.map((v) => place[v] ?? 0))], stepFor(mesh));
    // Drawn through narrow creases it leaves crumbs and tiny gaps: a scan without either stays so.
    if (loosePieces(mesh, facetsOf(mesh)).pieces === 0) made = withoutTriangles(made, loosePieces(made, facetsOf(made)).triangles);
    const before = holesOf(mesh);
    if (before.holes.length === 0 && before.open === 0) made = { ...filledHoles(made, holesOf(made).holes), ...(made.colors ? {} : { colors: null }) };
  }
  return { ...made, positions: made.positions.map((value) => value / scale) };
}
