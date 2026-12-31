import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { describe, expect, it } from 'vitest';

import { BoxGeometry, type Color, Mesh, MeshBasicMaterial, PerspectiveCamera, Scene, ShaderMaterial, Texture, type WebGLRenderer } from 'three';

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
      ring.drawMask(renderer);
      ring.drawMask(renderer);
      expect(draws).toBe(1);
      camera.position.x = 1;
      camera.updateMatrixWorld();
      ring.drawMask(renderer);
      expect(draws).toBe(2);
      ring.setSize(120, 100);
      ring.drawMask(renderer);
      expect(draws).toBe(3);
      face.geometry = new BoxGeometry();
      ring.drawMask(renderer);
      ring.drawMask(renderer);
      expect(draws).toBe(4);
      expect(targets.slice(0, 2)).toEqual(['SelectionOutline.Mask', 'SelectionOutline.Share']);
    } finally {
      outlineScene.remove(face);
    }
  });
});

describe('SelectionOutline mask depth', () => {
  it('tests the depth at the centroid: on a face seen edge-on the pixel centre lies outside it (UI 2027 SL-3)', () => {
    expect(outlineMaskMaterial.vertexShader).toContain('centroid varying float vInsideZ;');
    expect(outlineMaskMaterial.fragmentShader).toContain('centroid varying float vInsideZ;');
    expect(outlineMaskMaterial.fragmentShader).toMatch(/vInsideZ >= farZ - tolerance/);
  });

  it('gives a face\'s back a fringe of even width instead of the slope: a bore\'s tube behind the plate stepped its ring (UI 2027 SL-2)', () => {
    expect(outlineMaskMaterial.fragmentShader).toContain('gl_FrontFacing ? 2.0 * slope : 0.0');
    const ring = new SelectionOutline();
    const color = new MeshBasicMaterial().color;
    const fringe = (width: number) => {
      ring.configure(color, color, width);
      return outlineMaskMaterial.uniforms.fringe?.value as number;
    };
    // The ring's 2.5 CSS px at 100, 125 and 200 % scaling.
    expect([2.5, 3.125, 5].map(fringe)).toEqual([2, 2, 3]);
  });
});

describe('SelectionOutline occlusion lift', () => {
  const composite = 'uniform sampler2D tDiffuse;\nvoid main() {\n  float finalAo = 0.5;\n  finalAo = mix(finalAo, 1.0, fogFactor);\n}';

  it("patches N8AO's composite, also when it is built anew with the shared uniforms", () => {
    // As N8AO: every build makes new materials from one definition, whose uniforms object they share.
    const uniforms = {};
    const pass = {
      standardCompositerMaterial: new ShaderMaterial({ uniforms, fragmentShader: composite }) as ShaderMaterial | null,
      neuralCompositerMaterial: null as ShaderMaterial | null,
      configureEffectCompositer(): void {
        this.standardCompositerMaterial = new ShaderMaterial({ uniforms, fragmentShader: composite });
      },
    };
    const ring = new SelectionOutline();
    ring.liftOcclusion(pass);
    const lifted = (material: ShaderMaterial | null) => material?.fragmentShader.match(/selectionLift \* texture2D\(selectionMask/g)?.length;
    expect(lifted(pass.standardCompositerMaterial)).toBe(1);
    pass.configureEffectCompositer();
    expect(lifted(pass.standardCompositerMaterial)).toBe(1);
    expect(pass.standardCompositerMaterial?.uniforms.selectionMask?.value).toBeInstanceOf(Texture);
  });

  it('finds its anchors in the installed N8AO', () => {
    const source = readFileSync(createRequire(import.meta.url).resolve('n8ao'), 'utf8');
    expect(source).toContain('uniform sampler2D tDiffuse;');
    expect(source).toContain('finalAo = mix(finalAo, 1.0, fogFactor);');
  });
});
