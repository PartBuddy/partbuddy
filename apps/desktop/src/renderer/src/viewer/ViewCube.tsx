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
 * (WCAG 2.5.8); the face's name lies over its cells and lets the pointer through to them. The arrow keys move from a
 * face's centre to its edges and corners (W5); dragging the cube turns the view as dragging the view does.
 * shortcut: no 90° turn arrows (iTwin has them); a neighbouring face is one click or key away. Add them if users reach for them.
 */

// Larger than iTwin's 64 px so the labels read at a glance (audit B-21), and room for 24 px cells (B6). In a view of
// 700 px and more 120 px (84 below; re-review): the names read at 1440 px, and the start view and projection under it
// stand out about as much as in the target picture. Below, the view tools need the room (1280 px with both panels:
// "Present" and "Print plate" went under "More"). The box around it, 1.4 times as wide as a face (the cube turned to a
// corner), and the view tools' room beside it (Viewer) follow the same container query.
const CUBE_SIZE = 'size-[84px] [perspective:300px] @min-[700px]:size-[120px] @min-[700px]:[perspective:430px]';
const BOX_SIZE = 'w-[120px] @min-[700px]:w-[170px]';
const BOX_SQUARE = 'size-[120px] @min-[700px]:size-[170px]';
const CELL = 24;
const CELLS = [-1, 0, 1] as const;

/** The view a face's centre turns to, with its key (VW-026 … VW-031). */
const FACE_COMMANDS: Record<CubeFace, CommandId> = { front: 'view.front', back: 'view.back', right: 'view.right', left: 'view.left', top: 'view.top', bottom: 'view.bottom' };

/** Every face element, for the frame loop to turn without React. */
type FaceRefs = Partial<Record<CubeFace, HTMLDivElement | null>>;

/** Outside the component: turns the face elements to the camera (the compiler keeps hook values immutable). */
function turnFaces(faces: FaceRefs, world: ArrayLike<number>, last: { key: string }): void {
  const rotation = viewRotation(world);
  // The cube's size comes from the view's width (CUBE_SIZE): a face is as wide as the cube.
  const size = faces.front?.offsetWidth ?? 0;
  const key = `${rotation.map((value) => value.toFixed(4)).join(',')}|${String(size)}`;
  if (key === last.key) return;
  last.key = key;
  for (const face of FACE_ORDER) {
    const element = faces[face];
    if (!element) continue;
    element.style.transform = faceTransform(rotation, face, size / 2);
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
const link: { faces: FaceRefs; last: { key: string }; controls: CameraControls | null; invalidate: () => void } = { faces: {}, last: { key: '' }, controls: null, invalidate: () => undefined };

function setControls(controls: CameraControls | null, invalidate: () => void): void {
  link.controls = controls;
  link.invalidate = invalidate;
}

/** Inside the canvas: turns the cube with the camera every frame the view draws, and lends it the controls. */
export function ViewCubeSync() {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    setControls(controls, invalidate);
    return () => {
      setControls(null, () => undefined);
    };
  }, [controls, invalidate]);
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

/** A drag on the cube (W5): where it started and whether it moved past a click. */
const drag = { x: 0, y: 0, moved: false };
/** Movement under this many pixels is still a click on a cell. */
const DRAG_SLOP = 4;

/** Arrow keys between a face's cells: row and column steps. */
const STEPS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const clampCell = (value: number) => Math.max(-1, Math.min(1, value));

/** The bevel width along a face's rim, in px. */
const RIM = 5;
/** The bevel of an edge or corner cell: a strip on each of its outer sides, in the colour `--rim`. */
function rimOf(row: number, column: number): string {
  const strip = (side: string) => `linear-gradient(to ${side}, var(--rim) ${String(RIM)}px, transparent ${String(RIM)}px)`;
  return [row < 0 ? strip('bottom') : null, row > 0 ? strip('top') : null, column < 0 ? strip('right') : null, column > 0 ? strip('left') : null].filter(Boolean).join(', ');
}

/** The sides an edge or corner touches, top/bottom first, then front/back, then right/left. */
function sidesOf(direction: Vec3): CubeFace[] {
  const [x, y, z] = direction;
  return [...(z > 0 ? (['top'] as const) : z < 0 ? (['bottom'] as const) : []), ...(y < 0 ? (['front'] as const) : y > 0 ? (['back'] as const) : []), ...(x > 0 ? (['right'] as const) : x < 0 ? (['left'] as const) : [])];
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
      className={`pointer-events-none absolute right-3 top-3 z-10 flex select-none flex-col items-center gap-1 ${BOX_SIZE}`}
      data-view-overlay
    >
      <div className={`flex items-center justify-center ${BOX_SQUARE}`}>
        {/* The perspective grows with the cube, so it looks the same at either size. */}
        <div className={`relative ${CUBE_SIZE}`} style={{ transformStyle: 'preserve-3d' }}>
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
                  const sides = sidesOf(direction);
                  const cell = (
                    <button
                      key={`${String(row)}${String(column)}`}
                      type="button"
                      tabIndex={-1}
                      aria-label={centre ? t(`viewer.cube.${face}`) : t(sides.length === 3 ? 'viewer.cube.corner' : 'viewer.cube.edge', { sides: sides.map((side) => t(`viewer.cube.${side}`)).join(', ') })}
                      data-centre={centre ? '' : undefined}
                      data-cell={`${String(row)},${String(column)}`}
                      data-dir={direction.join(',')}
                      onPointerEnter={() => {
                        lightDirection(direction.join(','));
                      }}
                      onPointerLeave={() => {
                        lightDirection(null);
                      }}
                      onFocus={() => {
                        lightDirection(direction.join(','));
                      }}
                      onBlur={() => {
                        lightDirection(null);
                      }}
                      onKeyDown={(event) => {
                        const step = STEPS[event.key];
                        if (!step) return;
                        // The view's own keys must not take the arrows while a cell has the focus.
                        event.preventDefault();
                        event.stopPropagation();
                        const cell = `${String(clampCell(row + step[0]))},${String(clampCell(column + step[1]))}`;
                        event.currentTarget.closest('[data-face]')?.querySelector<HTMLElement>(`[data-cell="${cell}"]`)?.focus();
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        // The end of a drag is no click.
                        if (drag.moved) {
                          drag.moved = false;
                          return;
                        }
                        look(direction);
                      }}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        drag.x = event.clientX;
                        drag.y = event.clientY;
                        drag.moved = false;
                        event.currentTarget.setPointerCapture(event.pointerId);
                      }}
                      onPointerMove={(event) => {
                        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                        const dx = event.clientX - drag.x;
                        const dy = event.clientY - drag.y;
                        if (!drag.moved && Math.hypot(dx, dy) < DRAG_SLOP) return;
                        drag.moved = true;
                        drag.x = event.clientX;
                        drag.y = event.clientY;
                        // Across the cube's width turns the view half round, the way dragging the view turns it.
                        const size = link.faces.front?.offsetWidth || 84;
                        void link.controls?.rotate((-dx * Math.PI) / size, (-dy * Math.PI) / size, false);
                        link.invalidate();
                      }}
                      // Edges and corners show as a thin bevel along the face's rim at rest (target picture viewcube-griffe),
                      // not as a tinted ring around a "sticker"; under the pointer the bevel of that edge or corner lights up
                      // on every face it touches, the 24 px zone only faintly (re-review W5).
                      style={centre ? undefined : { backgroundImage: rimOf(row, column) }}
                      className={`cursor-pointer border-0 bg-transparent p-0 outline-none [--rim:var(--color-border)] hover:[--rim:var(--color-accent)] data-[hot]:[--rim:var(--color-accent)] focus-visible:[--rim:var(--color-accent)] focus-visible:focus-ring-inset forced-colors:hover:bg-[Highlight] ${centre ? 'hover:bg-accent/30 data-[hot]:bg-accent/30 focus-visible:bg-accent/30' : 'hover:bg-accent/15 data-[hot]:bg-accent/15 focus-visible:bg-accent/15'}`}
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
              {/*
                Large, to read at a glance at 1440 px too (usability U-21, re-review), about as large on the face as in the
                target picture; over the cells, which take the pointer.
              */}
              <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center text-lg font-semibold text-text @min-[700px]:text-xl">
                {t(`viewer.cube.${face}`)}
              </span>
            </div>
          ))}
        </div>
      </div>
      {/*
        Under the cube, flush with its right edge: the words of the projection need more room than the cube. The small size,
        so the row is not much wider than the cube (re-review: it looked wider than the cube, the target picture has it about
        1.4 times as wide).
      */}
      <div className="pointer-events-auto flex items-center gap-1 self-end" data-testid="view-cube-tools">
        <IconButton
          command="view.iso"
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
