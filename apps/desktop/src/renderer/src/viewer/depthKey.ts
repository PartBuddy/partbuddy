import { Mesh, type Camera, type Material, type Object3D, type Vector2 } from 'three';

/** Frames of occlusion summed at rest (16 samples each): enough to smooth the grain of a single frame. */
export const AO_FRAMES = 12;

/**
 * What the depth buffer depends on (PostEffects reuses the ambient occlusion while it stays the same): the camera, every mesh that writes depth, its geometry, place
 * and clipping, and the buffer size. Colours (vertex colours of hover and selection) and fat lines
 * (outlines, edges) leave it alone; a new revision, a section, a display mode or a moving part change it.
 */
export function depthKey(scene: Object3D, camera: Camera, size: Vector2, out: number[]): number[] {
  out.length = 0;
  out.push(size.x, size.y, ...camera.matrixWorld.elements, ...camera.projectionMatrix.elements);
  scene.traverseVisible((object) => {
    // Fat lines (drei Line, LineSegments2) are meshes too.
    if (!(object instanceof Mesh) || 'isLine2' in object || 'isLineSegments2' in object) return;
    const mesh = object as Mesh;
    const materials: Material[] = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (!materials.some((material) => material.visible && material.depthWrite)) return;
    const { geometry } = mesh;
    const position = geometry.getAttribute('position');
    out.push(mesh.id, geometry.id, 'data' in position ? position.data.version : position.version, geometry.index?.version ?? -1, geometry.drawRange.start, geometry.drawRange.count, ...mesh.matrixWorld.elements);
    for (const material of materials) {
      out.push(material.id, material.version);
      for (const plane of material.clippingPlanes ?? []) out.push(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    }
  });
  return out;
}

export function same(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}
