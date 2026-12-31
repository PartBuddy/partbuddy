import { Quaternion, Vector3 } from 'three';

import { buildViewerModel, type ViewerModel } from './viewerModel';

type Vec3 = [number, number, number];

/** The model turned about the world origin, then shifted: mesh, edges, corners and face table alike, faces and vertices in their order. */
export function movedModel(model: ViewerModel, move: { position: Vec3; quaternion: [number, number, number, number] }): ViewerModel {
  const turn = new Quaternion(...move.quaternion);
  const shift = new Vector3(...move.position);
  const at = new Vector3();
  const buffer = (xyz: ArrayLike<number>) => {
    const out = new Float32Array(xyz.length);
    for (let i = 0; i < out.length; i += 3) at.set(xyz[i] ?? 0, xyz[i + 1] ?? 0, xyz[i + 2] ?? 0).applyQuaternion(turn).add(shift).toArray(out, i);
    return out;
  };
  const point = (p: Vec3): Vec3 => at.set(...p).applyQuaternion(turn).add(shift).toArray();
  const way = (v: Vec3): Vec3 => at.set(...v).applyQuaternion(turn).toArray();
  const faces = model.table.faces.map((face) => ({
    ...face,
    centroid: point(face.centroid),
    point: point(face.point),
    ...(face.planeNormal ? { planeNormal: way(face.planeNormal) } : {}),
    ...(face.cylinder ? { cylinder: { ...face.cylinder, origin: point(face.cylinder.origin), axis: way(face.cylinder.axis) } } : {}),
    ...(face.torus ? { torus: { ...face.torus, center: point(face.torus.center), axis: way(face.torus.axis) } } : {}),
  }));
  return buildViewerModel(
    {
      positions: buffer(model.geometry.getAttribute('position').array),
      index: (model.geometry.index?.array ?? new Uint32Array()) as Uint32Array,
      vertexFaces: model.vertexFaces,
      triangleFaces: model.triangleFaces,
      edgeSegments: buffer(model.edgeSegments),
      edgeFaces: model.edgeFaces,
      edgeRanges: model.edgeRanges,
      edgeLengths: model.edgeLengths,
      vertices: buffer(model.vertices),
      openEdges: model.openEdges,
    },
    { ...model.table, faces },
  );
}
