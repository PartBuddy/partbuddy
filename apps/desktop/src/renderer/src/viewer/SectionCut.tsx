import { Line } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { Color, DoubleSide, MeshBasicMaterial, type Plane, type WebGLProgramParametersWithUniforms } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

import type { BodyModel } from '../state/store';
import { sectionCap, sectionLoops, sectionSegments } from './sectionCap';
import type { ViewerColors } from './useTokenColors';

const noRaycast = () => null;

/** Hatch lines of the cap: this far apart on screen (CSS px), this dark against the cap, this strong. */
const HATCH = { spacing: 7, ink: 0.55, strength: 0.9 };

/**
 * A section cap's material: the section colour, flat, with hatch lines as drawings show a cut (UI 2027 B10). The
 * lines run at 45° on screen, a pixel wide and the same distance apart at any zoom; `turned` draws them at 135°, so
 * two bodies cut side by side read apart (review: in the plane, 45° looked upright from the iso view and the
 * spacing grew with the zoom).
 */
function hatchMaterial(color: Color, turned: boolean, dpr: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color, side: DoubleSide });
  const ink = color.clone().multiplyScalar(HATCH.ink);
  // The shader differs by direction: without its own key three would reuse the first one for both.
  material.customProgramCacheKey = () => (turned ? 'hatch-135' : 'hatch-45');
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.hatchSpacing = { value: HATCH.spacing * dpr };
    shader.uniforms.hatchInk = { value: ink };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float hatchSpacing;\nuniform vec3 hatchInk;')
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec4 diffuseColor = vec4( diffuse, opacity );
        float hatchAt = (gl_FragCoord.x ${turned ? '-' : '+'} gl_FragCoord.y) / hatchSpacing;
        float hatchLine = 1.0 - clamp(abs(fract(hatchAt + 0.5) - 0.5) / max(fwidth(hatchAt), 1e-4) - 0.5, 0.0, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, hatchInk, hatchLine * ${HATCH.strength.toFixed(2)});`,
      );
  };
  return material;
}

/** Where the section cuts one body: the hatched cap (when `filled`) and the outline as fat lines. */
export function SectionCut({ model, plane, others, turned, colors, filled, width }: { model: BodyModel['model']; plane: Plane; others: Plane[]; turned: boolean; colors: ViewerColors; filled: boolean; width: number }) {
  const dpr = useThree((state) => state.viewport.dpr);
  const cut = useMemo(() => {
    const bvh = model.geometry.boundsTree as unknown as MeshBVH | undefined;
    if (!bvh) return null;
    const segments = sectionSegments(bvh, plane);
    const cap = filled ? sectionCap(sectionLoops(segments), plane) : null;
    return { points: Array.from(segments), cap };
  }, [model, plane, filled]);
  const material = useMemo(() => hatchMaterial(colors.section, turned, dpr), [colors.section, turned, dpr]);
  useEffect(
    () => () => {
      cut?.cap?.dispose();
    },
    [cut],
  );
  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );
  if (!cut) return null;
  return (
    <>
      {cut.cap ? (
        <mesh geometry={cut.cap} raycast={noRaycast} name="section cap">
          {/* Clipped by the other planes: a cap shows only where they cut too. */}
          <primitive object={material} attach="material" clippingPlanes={others} />
        </mesh>
      ) : null}
      {cut.points.length > 0 ? <Line points={cut.points} segments color={colors.edge} lineWidth={width} polygonOffset polygonOffsetFactor={-1} polygonOffsetUnits={-2} clippingPlanes={others} raycast={noRaycast} /> : null}
    </>
  );
}
