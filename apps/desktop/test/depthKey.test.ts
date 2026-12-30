import { BoxGeometry, BufferAttribute, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, Scene, Vector2, Vector3 } from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { describe, expect, it } from 'vitest';

import { depthKey, same } from '../src/renderer/src/viewer/depthKey';

function setup() {
  const scene = new Scene();
  const geometry = new BoxGeometry(10, 10, 10);
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  const plane = new Plane(new Vector3(0, 0, 1), 0);
  const body = new Mesh(geometry, new MeshBasicMaterial({ clippingPlanes: [plane] }));
  scene.add(body);
  const camera = new PerspectiveCamera();
  const size = new Vector2(800, 600);
  const key = () => {
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    return [...depthKey(scene, camera, size, [])];
  };
  return { scene, body, plane, camera, size, key };
}

describe('the depth key that decides whether ambient occlusion is computed anew', () => {
  it('stays the same when only colours change or a fat line or a see-through ghost comes', () => {
    const { scene, body, key } = setup();
    const before = key();
    body.geometry.getAttribute('color').needsUpdate = true;
    scene.add(new Line2());
    const ghost = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ transparent: true, depthWrite: false }));
    scene.add(ghost);
    expect(same(before, key())).toBe(true);
  });

  it('changes with the camera, the buffer size, a moved or reshaped body, a section and a new material', () => {
    const { body, plane, camera, size, key } = setup();
    const changes: (() => void)[] = [
      () => camera.position.set(1, 0, 0),
      () => size.set(400, 300),
      () => body.position.set(0, 0, 5),
      () => {
        body.geometry.getAttribute('position').needsUpdate = true;
      },
      () => {
        plane.constant = 3;
      },
      () => {
        body.material = new MeshBasicMaterial();
      },
      () => {
        body.visible = false;
      },
    ];
    for (const change of changes) {
      const before = key();
      change();
      expect(same(before, key())).toBe(false);
    }
  });
});
