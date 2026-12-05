import type { QualityLevel, ViewportQuality } from '../../../shared/contract';
import { isIntegrated, type GraphicsInfo } from './graphicsInfo';

/** What a quality profile sets in the 3D view (issue #484). */
export interface QualityProfile {
  /** Device pixel ratio range of the canvas. */
  dpr: [number, number];
  /**
   * How far the resolution may drop while the camera moves (AdaptiveDpr); 1 keeps it. With
   * post-processing it stays: every change of resolution builds all its buffers anew, a visible jolt.
   */
  minDpr: number;
  /** Multisampled edges; a property of the WebGL context, so a change builds the canvas anew. */
  antialias: boolean;
  /** Side of the soft contact shadow's map in texels (SceneLook); 0 draws no shadow. */
  shadowMap: number;
  /** Post-processing (UI 2027 B2); null draws straight to the canvas. */
  post: PostProfile | null;
}

/**
 * The composer (MSAA 4× in its buffer) and its ambient occlusion (N8AO), which draws only at rest.
 * SMAA instead of MSAA was measured on the UHD 770 (B2, viewport.md): no cheaper at the same
 * resolution, and it leaves steps on the 1-px edge lines that MSAA smooths.
 */
export interface PostProfile {
  /** Ambient occlusion at half resolution: integrated graphics. */
  aoHalfRes: boolean;
  /**
   * While the camera moves, draw straight to the canvas without the composer (no MSAA, no occlusion):
   * integrated graphics, where the composer's passes alone missed frames at 60 Hz while turning
   * (UI 2027 B3 measurement, UHD 770); 8-bit buffers instead of half floats saved nothing there.
   */
  directWhileMoving: boolean;
}

export const QUALITY: Record<QualityLevel, QualityProfile> = {
  performance: { dpr: [1, 1], minDpr: 0.5, antialias: false, shadowMap: 0, post: null },
  // The context draws without MSAA while a composer smooths: its own MSAA would only cost.
  balanced: { dpr: [1, 2], minDpr: 1, antialias: false, shadowMap: 256, post: { aoHalfRes: true, directWhileMoving: true } },
  quality: { dpr: [1, 2], minDpr: 1, antialias: false, shadowMap: 512, post: { aoHalfRes: false, directWhileMoving: false } },
};

/** The level "auto" stands for (UI 2027 B1): software or no WebGL → performance, integrated → balanced, dedicated → quality. */
export function autoQuality(info: GraphicsInfo): QualityLevel {
  if (info.backend === 'none' || info.software) return 'performance';
  // A hidden adapter could be anything: the middle level.
  if (info.adapter === null || isIntegrated(info.adapter)) return 'balanced';
  return 'quality';
}

export function qualityLevel(choice: ViewportQuality, info: () => GraphicsInfo): QualityLevel {
  return choice === 'auto' ? autoQuality(info()) : choice;
}
