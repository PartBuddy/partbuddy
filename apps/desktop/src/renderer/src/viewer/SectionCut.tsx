import { Line } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { Color, DoubleSide, MeshBasicMaterial, Vector3, type Plane, type WebGLProgramParametersWithUniforms } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

import type { BodyModel } from '../state/store';
import { hatchDirection } from './section';
import { sectionCap, sectionLoops, sectionSegments } from './sectionCap';
import type { ViewerColors } from './useTokenColors';

const noRaycast = () => null;

/** Hatch lines of the cap: this dark against the cap, this strong. */
const HATCH = { ink: 0.55, strength: 0.9 };

/**
 * A section cap's material: the section colour, flat, with hatch lines as drawings show a cut (UI 2027 B10). The
 * lines lie in the plane, `spacing` mm apart (W6: drawn on the screen they wandered over the cut while the view
 * turned), a pixel wide; `turned` gives the other diagonal, so two bodies cut side by side read apart. Where they
 * would crowd closer than a few pixels they melt into their mean tone instead of a moiré.
 */
function hatchMaterial(color: Color, normal: Vector3, turned: boolean, spacing: number): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ color, side: DoubleSide });
  const ink = color.clone().multiplyScalar(HATCH.ink);
  const across = hatchDirection(normal, turned).cross(normal).divideScalar(spacing);
  material.customProgramCacheKey = () => 'hatch-plane';
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.uniforms.hatchAcross = { value: across };
    shader.uniforms.hatchInk = { value: ink };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHatchAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHatchAt = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHatchAt;\nuniform vec3 hatchAcross;\nuniform vec3 hatchInk;')
      .replace(
        'vec4 diffuseColor = vec4( diffuse, opacity );',
        `vec4 diffuseColor = vec4( diffuse, opacity );
        float hatchAt = dot(vHatchAt, hatchAcross);
        float hatchStep = max(fwidth(hatchAt), 1e-4);
        float hatchLine = 1.0 - clamp(abs(fract(hatchAt + 0.5) - 0.5) / hatchStep - 0.5, 0.0, 1.0);
        hatchLine = mix(hatchLine, min(hatchStep, 1.0), smoothstep(0.2, 0.45, hatchStep));
        diffuseColor.rgb = mix(diffuseColor.rgb, hatchInk, hatchLine * ${HATCH.strength.toFixed(2)});`,
      );
  };
  return material;
}

/** Where the section cuts one body: the hatched cap (when `filled`) and the outline as fat lines. */
export function SectionCut({ model, plane, others, turned, colors, filled, width, spacing }: { model: BodyModel['model']; plane: Plane; others: Plane[]; turned: boolean; colors: ViewerColors; filled: boolean; width: number; spacing: number }) {
  const cut = useMemo(() => {
    const bvh = model.geometry.boundsTree as unknown as MeshBVH | undefined;
    if (!bvh) return null;
    const segments = sectionSegments(bvh, plane);
    const cap = filled ? sectionCap(sectionLoops(segments), plane) : null;
    return { points: Array.from(segments), cap };
  }, [model, plane, filled]);
  // By the normal's numbers: pulling the plane makes a new one each step, the hatch stays.
  const { x, y, z } = plane.normal;
  const material = useMemo(() => hatchMaterial(colors.section, new Vector3(x, y, z), turned, spacing), [colors.section, x, y, z, turned, spacing]);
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
