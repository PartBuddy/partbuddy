import type { CSSProperties } from 'react';

import './viewCube.css';
import { bevels, FACE_ORDER, partTransform, type CubeFace, type CubePart, type Mat3, type Vec3 } from './navCube';

/** The cube's edge, and the room round it for the arrows, in px. */
export const CUBE_SIZE = 80;
export const CUBE_MARGIN = 26;
/** How deep its edges and corners are cut, in px. */
const CHAMFER = 1;

/**
 * Each part carries the perspective itself, not a shared 3D space: there the browser cuts the parts at each other and draws
 * the cuts jagged. A closed body whose back sides are hidden needs no depth, only bevels first and faces over them.
 */
export const PERSPECTIVE = `perspective(${String(CUBE_SIZE * 6)}px)`;

/** How far a bevel runs on under the faces beside it, in px, so no background shines through the seam. */
const UNDER = 1;
/** Its ends taper to the bevel's own height, so nothing stands out at the cube's corners. */
const EDGE_CLIP = 'polygon(0 1px, 1px 0, calc(100% - 1px) 0, 100% 1px, 100% calc(100% - 1px), calc(100% - 1px) 100%, 1px 100%, 0 calc(100% - 1px))';

const NORMALS: Record<CubeFace, { normal: Vec3; right: Vec3 }> = {
  front: { normal: [0, -1, 0], right: [1, 0, 0] },
  back: { normal: [0, 1, 0], right: [-1, 0, 0] },
  right: { normal: [1, 0, 0], right: [0, 1, 0] },
  left: { normal: [-1, 0, 0], right: [0, -1, 0] },
  top: { normal: [0, 0, 1], right: [1, 0, 0] },
  bottom: { normal: [0, 0, -1], right: [-1, 0, 0] },
};

/** A fixed light from above, the front and a little left: how far a part is in shade, in percent. */
const LIGHT: Vec3 = [-0.25, -0.45, 0.85];
const shade = (normal: Vec3) => Math.round((1 - normal.reduce((sum, value, i) => sum + value * (LIGHT[i] ?? 0), 0)) * 50);

type Placed = Pick<CubePart, 'centre' | 'normal' | 'right'>;
const placed = new WeakMap<Element, Placed>();

const depth = (rotation: Mat3, [x, y, z]: Vec3) => rotation[6] * x + rotation[7] * y + rotation[8] * z;

/** Turns the drawn parts with the camera, beside the faces that take the pointer. */
export function turnSolid(root: Element, rotation: Mat3, push: number): void {
  for (const element of root.querySelectorAll<HTMLElement>('[data-part]')) {
    const part = placed.get(element);
    if (!part) continue;
    element.style.transform = `${PERSPECTIVE} ${partTransform(rotation, part, push)}`;
    // A corner seen nearly from the side is a ragged sliver of a pixel: left out.
    if (element.classList.contains('cube-corner')) element.style.opacity = depth(rotation, part.normal) > 0.45 ? '1' : '0';
  }
}

function Part({ part, kind, colour, clip }: { part: CubePart; kind: string; colour?: 'face' | 'edge'; clip?: string }) {
  const style: CSSProperties = { width: part.width, height: part.height, marginLeft: -part.width / 2, marginTop: -part.height / 2, clipPath: clip };
  if (colour) style.background = `color-mix(in oklab, var(--cs-viewer-cube-${colour}-lit), var(--cs-viewer-cube-${colour}-dim) ${String(shade(part.normal))}%)`;
  return (
    <div
      aria-hidden
      className={`cube-part cube-${kind}`}
      data-part
      data-dir={part.direction.join(',')}
      style={style}
      ref={(element) => {
        if (element) placed.set(element, part);
      }}
    />
  );
}

/** What the cube looks like: faces, bevels, a soft shadow on the floor. The cells over it (ViewCube) take the pointer. */
export function CubeSolid() {
  const half = CUBE_SIZE / 2;
  const inner = CUBE_SIZE - 2 * CHAMFER;
  const floor: CubePart = { direction: [0, 0, 0], centre: [0, 0, -half - 1], normal: [0, 0, 1], right: [1, 0, 0], width: CUBE_SIZE * 1.7, height: CUBE_SIZE * 1.7 };
  return (
    <>
      <Part part={floor} kind="shadow" />
      {bevels(CUBE_SIZE, CHAMFER)
        .sort((a, b) => Number(a.direction.includes(0)) - Number(b.direction.includes(0)))
        .map((part) => {
          const corner = !part.direction.includes(0);
          const wide = corner ? part : { ...part, height: part.height + 2 * UNDER };
          return <Part key={part.direction.join()} part={wide} kind={corner ? 'corner' : 'edge'} colour="edge" clip={corner ? 'polygon(50% 0, 100% 100%, 0 100%)' : EDGE_CLIP} />;
        })}
      {FACE_ORDER.map((face) => {
        const { normal, right } = NORMALS[face];
        const part: CubePart = { direction: normal, centre: normal.map((value) => value * half) as Vec3, normal, right, width: inner, height: inner };
        return <Part key={face} part={part} kind="face" colour="face" />;
      })}
    </>
  );
}
