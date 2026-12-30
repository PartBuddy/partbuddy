import type { ScanMesh } from '@partbuddy/geometry';
import { Box3, BufferAttribute, BufferGeometry } from 'three';
import { MeshBVH, type SerializedBVH } from 'three-mesh-bvh';

/** A scan ready to draw: its search tree comes along, since building it holds the interface up for seconds. */
export interface PreparedScan {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array | null;
  /** Holds the triangles as well, in the tree's order. */
  tree: SerializedBVH;
}

/** The size of the box around a scan, in the file's unit. */
export function scanSize({ positions, index }: ScanMesh): [number, number, number] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  // Over the triangles: a scanner's file may hold stray points far off that no triangle uses.
  for (const vertex of index) {
    for (let axis = 0; axis < 3; axis += 1) {
      const value = positions[vertex * 3 + axis] ?? 0;
      if (value < (min[axis] ?? 0)) min[axis] = value;
      if (value > (max[axis] ?? 0)) max[axis] = value;
    }
  }
  return [0, 1, 2].map((axis) => (max[axis] ?? 0) - (min[axis] ?? 0)) as [number, number, number];
}

/**
 * Builds what the view needs of a scan in millimetres. Building the tree puts the triangles in its order; `mesh` takes that
 * order too, so a triangle has the same number here and in the view.
 */
export function prepareScan(mesh: ScanMesh): PreparedScan {
  const geometry = new BufferGeometry();
  const positions = mesh.positions.slice();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setIndex(new BufferAttribute(mesh.index, 1));
  geometry.computeVertexNormals();
  const tree = MeshBVH.serialize(new MeshBVH(geometry), { cloneBuffers: true });
  return { positions, normals: geometry.getAttribute('normal').array as Float32Array, colors: mesh.colors?.slice() ?? null, tree };
}

/** The geometry of a prepared scan, with its tree in place for raycasts. */
export function scanGeometry({ positions, normals, colors, tree }: PreparedScan): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  if (colors) geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.boundsTree = MeshBVH.deserialize(tree, geometry);
  geometry.boundingBox = geometry.boundsTree.getBoundingBox(new Box3());
  geometry.computeBoundingSphere();
  return geometry;
}
