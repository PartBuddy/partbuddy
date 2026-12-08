// n8ao 2.1.0 ships no types: the parts of its post-processing pass PostEffects uses.
declare module 'n8ao' {
  import { Pass } from 'postprocessing';
  import type { Camera, Scene, ShaderMaterial } from 'three';

  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera);
    /** Frames accumulated since the camera last changed; at 1024 / samples it stops computing. */
    frame: number;
    /** Computes anew on the next render. */
    needsFrame: boolean;
    configuration: { accumulate: boolean; transparencyAware: boolean; halfRes: boolean; aoRadius: number; distanceFalloff: number; intensity: number };
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    /** Builds the composite materials anew (constructor, half resolution, camera type). */
    configureEffectCompositer(...args: unknown[]): void;
    standardCompositerMaterial: ShaderMaterial | null;
    /** Only at half resolution. */
    neuralCompositerMaterial: ShaderMaterial | null;
  }
}
