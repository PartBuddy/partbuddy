import { describe, expect, it } from 'vitest';

import { BoxGeometry, type Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, Texture, type WebGLRenderer } from 'three';

import { faceGeometry, outlineMaskMaterial, outlineScene, SelectionOutline } from '../src/renderer/src/viewer/selectionOutline';

describe('faceGeometry', () => {
  it('keeps only the triangles of one face, with their vertices renumbered', () => {
    // A quad of two faces: triangles 0 and 2 belong to face 1, triangle 1 to face 0.
    const positions = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 2, 0, 0];
    const index = [0, 1, 2, 1, 4, 2, 0, 2, 3];
    const geometry = faceGeometry(positions, index, [1, 0, 1], 1);
    expect(Array.from(geometry.getIndex()?.array ?? [])).toEqual([0, 1, 2, 0, 2, 3]);
    expect(Array.from(geometry.getAttribute('position').array)).toEqual([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]);
  });
});

describe('SelectionOutline mask', () => {
  it('draws the mask again only when the depth or the outlined faces change', () => {
    let draws = 0;
    // Each drawing goes into the mask and then into the small square one for the seen share.
    const targets: string[] = [];
    const renderer = {
      getRenderTarget: () => null,
      setRenderTarget: (target: { texture: { name: string } } | null) => {
        if (target) targets.push(target.texture.name);
      },
      getClearColor: (color: Color) => color,
      getClearAlpha: () => 1,
      setClearColor: () => undefined,
      clear: () => undefined,
      render: () => {
        if (targets.at(-1) === 'SelectionOutline.Mask') draws += 1;
      },
    } as unknown as WebGLRenderer;
    const scene = new Scene();
    scene.add(new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    const camera = new PerspectiveCamera();
    camera.updateMatrixWorld();
    const ring = new SelectionOutline();
    ring.setView(scene, camera);
    ring.setDepthTexture(new Texture());
    ring.setSize(100, 100);
    const face = new Mesh(new BoxGeometry(), outlineMaskMaterial);
    outlineScene.add(face);
    try {
      ring.update(renderer);
      ring.update(renderer);
      expect(draws).toBe(1);
      camera.position.x = 1;
      camera.updateMatrixWorld();
      ring.update(renderer);
      expect(draws).toBe(2);
      ring.setSize(120, 100);
      ring.update(renderer);
      expect(draws).toBe(3);
      face.geometry = new BoxGeometry();
      ring.update(renderer);
      ring.update(renderer);
      expect(draws).toBe(4);
      expect(targets.slice(0, 2)).toEqual(['SelectionOutline.Mask', 'SelectionOutline.Share']);
    } finally {
      outlineScene.remove(face);
    }
  });
});
