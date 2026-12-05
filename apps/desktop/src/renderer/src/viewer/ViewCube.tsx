import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconHome } from '@tabler/icons-react';
import { useEffect, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Focusable } from 'react-aria-components';
import { Vector3 } from 'three';

import type { CommandId } from '../commands/registry';
import { useStudio } from '../state/store';
import { IconButton } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { Tip } from '../ui/Tooltip';
import { cellDirection, FACE_ORDER, faceFacing, faceTransform, viewRotation, type CubeFace, type Vec3 } from './navCube';

/** Camera moves glide unless the system asks for reduced motion (audit M-01, WCAG 2.3.3). */
export function animateCamera(): boolean {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The view cube (2026-11-07, Manuel: "something professional and ready-made"): Bentley's iTwin.js
 * CubeNavigationAid (MIT), its geometry (navCube.ts) and look: flat faces with a soft gradient, a
 * hairline border, the label in the system font, 3 × 3 cells per face for corners, edges and centre
 * that light up under the pointer. HTML over the canvas, so text stays crisp; colours from the
 * design tokens. A click turns the view through camera-controls, animated.
 * Under it the start view and the projection (UI 2027, B6). Every corner, edge and face cell is at least 24 px
 * (WCAG 2.5.8); the face's name lies over its cells and lets the pointer through to them.
 * shortcut: no dragging the cube to orbit and no 90° turn arrows (iTwin has both); the view itself
 * orbits. Add them if users reach for them.
 */

// Larger than iTwin's 64 px so the labels read at a glance (audit B-21), and room for 24 px cells (B6).
const CUBE = 84;
const CELL = 24;
// The cube turned to a corner is about 1.4 times as wide as a face.
const BOX = 120;
const CELLS = [-1, 0, 1] as const;

/** The view a face's centre turns to, with its key (VW-026 … VW-031). */
const FACE_COMMANDS: Record<CubeFace, CommandId> = { front: 'view.front', back: 'view.back', right: 'view.right', left: 'view.left', top: 'view.top', bottom: 'view.bottom' };

/** Every face element, for the frame loop to turn without React. */
type FaceRefs = Partial<Record<CubeFace, HTMLDivElement | null>>;

/** Outside the component: turns the face elements to the camera (the compiler keeps hook values immutable). */
function turnFaces(faces: FaceRefs, world: ArrayLike<number>, last: { key: string }): void {
  const rotation = viewRotation(world);
  const key = rotation.map((value) => value.toFixed(4)).join(',');
  if (key === last.key) return;
  last.key = key;
  for (const face of FACE_ORDER) {
    const element = faces[face];
    if (!element) continue;
    element.style.transform = faceTransform(rotation, face, CUBE / 2);
    // Only the faces towards the viewer are tab stops; the hidden ones behind would take the focus out of sight (VW-114).
    const centre = element.querySelector<HTMLElement>('[data-centre]');
    if (centre) centre.tabIndex = faceFacing(rotation, face) ? 0 : -1;
  }
}

const faceStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  display: 'grid',
  gridTemplateColumns: `${String(CELL)}px 1fr ${String(CELL)}px`,
  gridTemplateRows: `${String(CELL)}px 1fr ${String(CELL)}px`,
  background: 'linear-gradient(var(--cs-color-surface-raised), var(--cs-color-surface-sunken))',
  boxShadow: 'inset 0 0 0 1px var(--cs-color-border-strong)',
  backfaceVisibility: 'hidden',
  pointerEvents: 'auto',
};

/** The link between the cube (HTML beside the canvas) and the canvas, where the camera and its controls live. */
const link: { faces: FaceRefs; last: { key: string }; controls: CameraControls | null } = { faces: {}, last: { key: '' }, controls: null };

function setControls(controls: CameraControls | null): void {
  link.controls = controls;
}

/** Inside the canvas: turns the cube with the camera every frame the view draws, and lends it the controls. */
export function ViewCubeSync() {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as CameraControls | null;
  useEffect(() => {
    setControls(controls);
    return () => {
      setControls(null);
    };
  }, [controls]);
  useFrame(() => {
    turnFaces(link.faces, camera.matrixWorld.elements, link.last);
  });
  return null;
}

/** Lights every cell of the edge or corner under the pointer, on each face it touches (`null`: none). */
function lightDirection(direction: string | null): void {
  for (const element of Object.values(link.faces)) {
    for (const cell of element?.querySelectorAll<HTMLElement>('[data-dir]') ?? []) cell.toggleAttribute('data-hot', direction !== null && cell.dataset.dir === direction);
  }
}

/** Turns the view to look from `direction` at what it looks at, keeping the distance. */
function look(direction: Vec3): void {
  const { controls } = link;
  if (!controls) return;
    const target = controls.getTarget(new Vector3());
    const distance = controls.getPosition(new Vector3()).distanceTo(target);
    // Straight up or down leans a hair to the front, so "up" stays defined.
    const d = new Vector3(direction[0], direction[1] === 0 && direction[0] === 0 ? -1e-4 : direction[1], direction[2]).normalize().multiplyScalar(distance);
    const animate = animateCamera();
    void controls.setFocalOffset(0, 0, 0, animate);
    void controls.setLookAt(target.x + d.x, target.y + d.y, target.z + d.z, target.x, target.y, target.z, animate);
}

/** The cube itself, an overlay in the view's top right corner, with the start view and the projection under it. */
export function ViewCube() {
  const { t } = useTranslation();
  const projection = useStudio((s) => s.projection);
  const setProjection = useStudio((s) => s.setProjection);
  const requestView = useStudio((s) => s.requestView);
  return (
    <div
      id="view-cube"
      role="group"
      aria-label={t('viewer.cube.title')}
      className="pointer-events-none absolute right-3 top-3 z-10 flex select-none flex-col items-center gap-1"
      style={{ width: BOX }}
      data-view-overlay
    >
      <div className="flex items-center justify-center" style={{ width: BOX, height: BOX }}>
        <div style={{ position: 'relative', width: CUBE, height: CUBE, perspective: 300, transformStyle: 'preserve-3d' }}>
          {FACE_ORDER.map((face) => (
            <div
              key={face}
              ref={(element) => {
                link.faces[face] = element;
                link.last.key = '';
              }}
              style={faceStyle}
              data-face={face}
            >
              {CELLS.map((row) =>
                CELLS.map((column) => {
                  const centre = row === 0 && column === 0;
                  const direction = cellDirection(face, column, row);
                  const cell = (
                    <button
                      key={`${String(row)}${String(column)}`}
                      type="button"
                      tabIndex={-1}
                      aria-label={centre ? t(`viewer.cube.${face}`) : undefined}
                      aria-hidden={centre ? undefined : true}
                      data-centre={centre ? '' : undefined}
                      data-dir={direction.join(',')}
                      onPointerEnter={() => {
                        lightDirection(direction.join(','));
                      }}
                      onPointerLeave={() => {
                        lightDirection(null);
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        look(direction);
                      }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                      }}
                      // Edges and corners show as quiet strips at rest (target picture viewcube-griffe); under the pointer the
                      // whole edge or corner lights up, on every face it touches.
                      className={`cursor-pointer border-0 p-0 outline-none hover:bg-accent/50 data-[hot]:bg-accent/50 focus-visible:bg-accent/35 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent forced-colors:hover:bg-[Highlight] ${centre ? 'bg-transparent' : 'bg-border/40'}`}
                    />
                  );
                  // The face's name and key on hover and focus; corners and edges need no words.
                  return centre ? (
                    <Tip key="centre" label={t(`viewer.cube.${face}`)} command={FACE_COMMANDS[face]} placement="left">
                      <Focusable>{cell}</Focusable>
                    </Tip>
                  ) : (
                    cell
                  );
                }),
              )}
              {/* A size larger, to read at a glance (usability U-21); over the cells, which take the pointer. */}
              <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-md font-semibold text-text">
                {t(`viewer.cube.${face}`)}
              </span>
            </div>
          ))}
        </div>
      </div>
      {/* Under the cube, flush with its right edge: the words of the projection need more room than the cube. */}
      <div className="pointer-events-auto flex items-center gap-1 self-end" data-testid="view-cube-tools">
        <IconButton
          command="view.iso"
          size="md"
          tooltipPlacement="left"
          onPress={() => {
            requestView('iso');
          }}
          data-testid="view-home"
        >
          <IconHome className="size-icon-sm" aria-hidden />
        </IconButton>
        <SegmentedControl
          aria-label={t('viewer.cube.projection')}
          size="md"
          value={projection}
          options={[
            // The same words as in the settings and the menu (zielbilder-bewertung: one word, "Ortho" written out); the tooltip adds the key.
            { id: 'perspective', label: t('viewer.views.perspective'), tooltip: t('viewer.views.perspective'), command: 'view.projection', testId: 'projection-perspective' },
            { id: 'orthographic', label: t('viewer.views.ortho'), tooltip: t('viewer.views.ortho'), command: 'view.projection', testId: 'projection' },
          ]}
          onChange={setProjection}
        />
      </div>
    </div>
  );
}
