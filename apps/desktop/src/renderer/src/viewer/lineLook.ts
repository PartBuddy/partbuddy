/**
 * How lines read at any zoom (UI 2027 B7, W6): dashes of the hidden edges keep their length on screen, and the
 * wireframe's far lines step back toward the background, so its depth reads (both were open after B7).
 */
import type { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type ComponentRef, type RefObject } from 'react';
import { OrthographicCamera, Vector3, type BufferGeometry, type Camera, type Color, type WebGLProgramParametersWithUniforms } from 'three';

/** What drei's Line hands its ref: a fat line with a LineMaterial. */
export type FatLine = ComponentRef<typeof Line>;

/** CSS pixels on screen per mm at `distance` from the camera. */
function pixelsPerMm(camera: Camera, distance: number, height: number, fov: number): number {
  if (camera instanceof OrthographicCamera) return camera.zoom;
  return height / 2 / (Math.max(1e-3, distance) * Math.tan((fov * Math.PI) / 360));
}

/** The middle and radius of a geometry's bounds, computed once. */
function sphereOf(geometry: BufferGeometry): { center: Vector3; radius: number } {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  return { center: geometry.boundingSphere?.center.clone() ?? new Vector3(), radius: geometry.boundingSphere?.radius ?? 1 };
}

/**
 * Dashes `dashSize`/`gapSize` given in CSS pixels: the line material's `dashScale` follows the zoom, read at the middle
 * of the geometry (W6: dashes in mm grew long when zoomed in and ran together when zoomed out).
 */
export function useScreenDashes(geometry: BufferGeometry, fov: number): RefObject<FatLine | null> {
  const sphere = useMemo(() => sphereOf(geometry), [geometry]);
  const line = useRef<FatLine>(null);
  useFrame(({ camera, size }) => {
    const material = line.current?.material;
    if (!material) return;
    const scale = pixelsPerMm(camera, camera.position.distanceTo(sphere.center), size.height, fov);
    // Only a real change: a constant write would recompile nothing, but it keeps the uniform still while idle.
    if (Math.abs(material.dashScale - scale) > material.dashScale * 0.01) material.dashScale = scale;
  });
  return line;
}

/**
 * Depth cue for fat lines: a line's colour moves toward `background` with its depth across the geometry's bounds, up
 * to `far` at the back. Returns the material props for drei's Line; the uniforms follow the camera each frame.
 */
export function useDepthCue(geometry: BufferGeometry, background: Color, far: number) {
  const sphere = useMemo(() => sphereOf(geometry), [geometry]);
  const uniforms = useRef({ cueNear: { value: 0 }, cueFar: { value: 1 }, cueColor: { value: background.clone() }, cueStrength: { value: far } });
  useFrame(({ camera }) => {
    uniforms.current.cueColor.value.copy(background);
    const distance = camera.position.distanceTo(sphere.center);
    uniforms.current.cueNear.value = distance - sphere.radius;
    uniforms.current.cueFar.value = distance + sphere.radius;
  });
  return useMemo(
    () => ({
      customProgramCacheKey: () => 'depth-cue',
      onBeforeCompile: (shader: WebGLProgramParametersWithUniforms) => {
        Object.assign(shader.uniforms, uniforms.current);
        shader.vertexShader = shader.vertexShader
          .replace('void main() {', 'varying float vCueDepth;\nvoid main() {')
          .replace('#include <fog_vertex>', '#include <fog_vertex>\nvCueDepth = -mvPosition.z;');
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', 'varying float vCueDepth;\nuniform float cueNear;\nuniform float cueFar;\nuniform vec3 cueColor;\nuniform float cueStrength;\nvoid main() {')
          .replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, cueColor, cueStrength * smoothstep(cueNear, cueFar, vCueDepth));');
      },
    }),
    [],
  );
}
