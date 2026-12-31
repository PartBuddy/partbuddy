import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconCaretDownFilled, IconCaretLeftFilled, IconCaretRightFilled, IconCaretUpFilled, IconRotate, IconRotateClockwise } from '@tabler/icons-react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Focusable } from 'react-aria-components';
import { Vector3 } from 'three';

import type { CommandId } from '../commands/registry';
import { Tip } from '../ui/Tooltip';
import { CUBE_MARGIN, CUBE_SIZE, CubeSolid, PERSPECTIVE, turnSolid } from './CubeSolid';
import { CubeTools } from './CubeTools';
import { cellDirection, FACE_ORDER, faceFacing, faceOn, faceTransform, neighbour, viewRotation, type CubeFace, type Vec3 } from './navCube';

/** Camera moves glide unless the system asks for reduced motion (audit M-01, WCAG 2.3.3). */
export function animateCamera(): boolean {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The view cube (2026-11-07, Manuel: "something professional and ready-made"): Bentley's iTwin.js
 * CubeNavigationAid (MIT), its geometry (navCube.ts) and 3 × 3 cells per face for corners, edges and
 * centre that light up under the pointer. HTML over the canvas, so text stays crisp; colours from the
 * design tokens. A click turns the view through camera-controls, animated. Its look since 31.12.2026 is the
 * "fine solid" Manuel chose in place of the card: a sharp-edged cube in the greys of the part, lit from above, with a soft
 * shadow under it (CubeSolid.tsx); its buttons come with the pointer or the keyboard (CubeTools.tsx). Every corner, edge and face cell is at least 24 px
 * (WCAG 2.5.8); the face's name lies over its cells and lets the pointer through to them. The arrow keys move from a
 * face's centre to its edges and corners (W5); dragging the cube turns the view as dragging the view does.
 * Looking straight at a face, the pointer on the cube shows four triangles to the neighbouring faces and two
 * arrows that turn the view a quarter round about the line of sight, as Fusion 360 does (B6, 08.12.2026).
 */

const CELL = 24;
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
  link.square?.toggleAttribute('data-aligned', faceOn(rotation));
  if (link.square) turnSolid(link.square, rotation, CUBE_SIZE / 2);
  for (const face of FACE_ORDER) {
    const element = faces[face];
    if (!element) continue;
    element.style.transform = `${PERSPECTIVE} ${faceTransform(rotation, face, CUBE_SIZE / 2)}`;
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
  backfaceVisibility: 'hidden',
  pointerEvents: 'auto',
};

/** The link between the cube (HTML beside the canvas) and the canvas, where the camera and its controls live. */
const link: { faces: FaceRefs; square: HTMLDivElement | null; last: { key: string }; controls: CameraControls | null; invalidate: () => void } = {
  faces: {},
  square: null,
  last: { key: '' },
  controls: null,
  invalidate: () => undefined,
};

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
  for (const cell of link.square?.querySelectorAll<HTMLElement>('[data-dir]') ?? []) cell.toggleAttribute('data-hot', direction !== null && cell.dataset.dir === direction);
}

/** A drag on the cube (W5): where it started and whether it moved past a click. */
const drag = { x: 0, y: 0, moved: false };
/** Movement under this many pixels is still a click on a cell. */
const DRAG_SLOP = 4;

/** Arrow keys between a face's cells: row and column steps. */
const STEPS: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
const clampCell = (value: number) => Math.max(-1, Math.min(1, value));

/** The sides an edge or corner touches, top/bottom first, then front/back, then right/left. */
function sidesOf(direction: Vec3): CubeFace[] {
  const [x, y, z] = direction;
  return [...(z > 0 ? (['top'] as const) : z < 0 ? (['bottom'] as const) : []), ...(y < 0 ? (['front'] as const) : y > 0 ? (['back'] as const) : []), ...(x > 0 ? (['right'] as const) : x < 0 ? (['left'] as const) : [])];
}

/** Turns the view to look from `direction` at what it looks at, keeping the distance. */
function look(direction: Vec3): void {
  const { controls } = link;
  if (!controls) return;
    upright(controls);
    const target = controls.getTarget(new Vector3());
    const distance = controls.getPosition(new Vector3()).distanceTo(target);
    // Straight up or down leans a hair to the front, so "up" stays defined.
    const d = new Vector3(direction[0], direction[1] === 0 && direction[0] === 0 ? -1e-4 : direction[1], direction[2]).normalize().multiplyScalar(distance);
    const animate = animateCamera();
    void controls.setFocalOffset(0, 0, 0, animate);
    void controls.setLookAt(target.x + d.x, target.y + d.y, target.z + d.z, target.x, target.y, target.z, animate);
}

/**
 * Stands the camera upright again (Z up, where the orbit turns about) after a quarter turn, where it is: the cube's faces,
 * the standard and the saved views start from there. Call it before moving the camera to a new place.
 */
export function upright(controls: CameraControls): void {
  const { camera } = controls;
  if (camera.up.z > 0.999999) return;
  const position = controls.getPosition(new Vector3());
  camera.up.set(0, 0, 1);
  controls.updateCameraUp();
  void controls.setPosition(position.x, position.y, position.z, false);
}

/** How long a quarter turn about the line of sight takes, about as long as the other moves of the camera. */
const ROLL_MS = 300;

/** Turns the view a quarter round about the line of sight, the model clockwise on the screen for `1`, animated. */
function roll(sign: 1 | -1): void {
  const { controls } = link;
  if (!controls) return;
  const { camera } = controls;
  // Into the screen; a turn by a positive angle about it looks clockwise, and the model turns the other way.
  const axis = camera.getWorldDirection(new Vector3());
  const up = new Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const duration = animateCamera() ? ROLL_MS : 0;
  const start = performance.now();
  const step = () => {
    const t = duration > 0 ? Math.min(1, (performance.now() - start) / duration) : 1;
    camera.up.copy(up).applyAxisAngle(axis, (-sign * t * t * (3 - 2 * t) * Math.PI) / 2);
    controls.applyCameraUp();
    link.invalidate();
    if (t < 1) requestAnimationFrame(step);
  };
  step();
}

/**
 * The triangles to the neighbouring faces and the quarter turns: where they sit beside the cube, their name, symbol, move
 * and where the arrow keys go from them (`cube`: back to the face looked at). The triangles are drawn 24 px, past a shallow zone
 * (review: the 14 px carets were small), the turns 16 px.
 */
const ARROWS = [
  { id: 'turnUp', place: 'left-1/2 top-0 -translate-x-1/2 size-6', Icon: IconCaretUpFilled, icon: 'size-[18px] shrink-0', press: () => look(neighbour(currentRotation(), 'up')), keys: { ArrowLeft: 'rollLeft', ArrowRight: 'rollRight', ArrowDown: 'cube' } },
  { id: 'turnDown', place: 'bottom-0 left-1/2 -translate-x-1/2 size-6', Icon: IconCaretDownFilled, icon: 'size-[18px] shrink-0', press: () => look(neighbour(currentRotation(), 'down')), keys: { ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ArrowUp: 'cube' } },
  { id: 'turnLeft', place: 'left-0 top-1/2 -translate-y-1/2 size-6', Icon: IconCaretLeftFilled, icon: 'size-[18px] shrink-0', press: () => look(neighbour(currentRotation(), 'left')), keys: { ArrowUp: 'rollLeft', ArrowDown: 'turnDown', ArrowRight: 'cube' } },
  { id: 'turnRight', place: 'right-0 top-1/2 -translate-y-1/2 size-6', Icon: IconCaretRightFilled, icon: 'size-[18px] shrink-0', press: () => look(neighbour(currentRotation(), 'right')), keys: { ArrowUp: 'rollRight', ArrowDown: 'turnDown', ArrowLeft: 'cube' } },
  { id: 'rollLeft', place: 'left-0 top-0 size-6', Icon: IconRotate, icon: 'size-icon shrink-0', press: () => roll(-1), keys: { ArrowRight: 'turnUp', ArrowDown: 'turnLeft' } },
  { id: 'rollRight', place: 'right-0 top-0 size-6', Icon: IconRotateClockwise, icon: 'size-icon shrink-0', press: () => roll(1), keys: { ArrowLeft: 'turnUp', ArrowDown: 'turnRight' } },
] as const;

/** The triangle beside the cube on the side an arrow key leaves a face from (W5: the keys go on past the rim). */
const SIDE_ARROW: Record<string, string> = { ArrowUp: 'turnUp', ArrowDown: 'turnDown', ArrowLeft: 'turnLeft', ArrowRight: 'turnRight' };

/** Focuses a triangle or turn beside the cube, or with `cube` the centre of the face looked at; false when it is not shown. */
function focusArrow(id: string): boolean {
  const target = id === 'cube' ? link.square?.querySelector<HTMLElement>('[data-centre][tabindex="0"]') : link.square?.querySelector<HTMLElement>(`[data-testid="cube-${id}"]`);
  // Hidden (not looking straight at a face): offsetParent is null.
  if (!target?.offsetParent) return false;
  target.focus();
  return true;
}

/** The view rotation of the camera now (identity before the canvas lends its controls). */
function currentRotation() {
  return viewRotation(link.controls?.camera.matrixWorld.elements ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

/** The cube itself, an overlay in the view's top right corner. */
export function ViewCube() {
  const { t } = useTranslation();
  // The tooltips open left of the buttons, not over them.
  const tools = useRef<HTMLDivElement>(null);
  return (
    <div
      id="view-cube"
      role="group"
      aria-label={t('viewer.cube.title')}
      className="cube pointer-events-none absolute right-3 top-3 z-10 flex select-none items-center"
      data-view-overlay
      ref={(element) => {
        if (!element) return;
        // The view tools keep clear of the cube (the column's right padding in Viewer); its buttons hang below their bar.
        const root = element.closest<HTMLElement>('[data-testid="viewer"]');
        const observer = new ResizeObserver(() => root?.style.setProperty('--view-cube-room', `${String(element.offsetWidth)}px`));
        observer.observe(element);
        return () => {
          observer.disconnect();
        };
      }}
    >
      <CubeTools ref={tools} />
      <div
        ref={(element) => {
          link.square = element;
          link.last.key = '';
        }}
        // Only the faces and the arrows take the pointer: the frames of the 3D context would cover faces turned away from z = 0.
        className="group/cube pointer-events-none relative flex items-center justify-center"
        style={{ width: CUBE_SIZE + 2 * CUBE_MARGIN, height: CUBE_SIZE + 2 * CUBE_MARGIN }}
      >
        <div className="relative isolate" style={{ width: CUBE_SIZE, height: CUBE_SIZE }}>
          <CubeSolid />
          {FACE_ORDER.map((face) => (
            <div
              key={face}
              ref={(element) => {
                link.faces[face] = element;
                link.last.key = '';
              }}
              className="group/face has-[[data-centre]:focus-visible]:focus-ring-inset"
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
                        const [nextRow, nextColumn] = [clampCell(row + step[0]), clampCell(column + step[1])];
                        // Past the rim, on to the triangle beside the cube there (only shown looking straight at a face).
                        if (nextRow === row && nextColumn === column && focusArrow(SIDE_ARROW[event.key] ?? '')) return;
                        event.currentTarget.closest('[data-face]')?.querySelector<HTMLElement>(`[data-cell="${String(nextRow)},${String(nextColumn)}"]`)?.focus();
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
                        void link.controls?.rotate((-dx * Math.PI) / CUBE_SIZE, (-dy * Math.PI) / CUBE_SIZE, false);
                        link.invalidate();
                      }}
                      className="cube-cell cursor-pointer border-0 bg-transparent p-0 outline-none not-data-centre:focus-visible:focus-ring-inset"
                    />
                  );
                  // The face's name and key on hover and focus, beside the cube, not across its edge; corners and edges need no words.
                  return centre ? (
                    <Tip key="centre" label={t(`viewer.cube.${face}`)} command={FACE_COMMANDS[face]} placement="left" triggerRef={tools}>
                      <Focusable>{cell}</Focusable>
                    </Tip>
                  ) : (
                    cell
                  );
                }),
              )}
              <span aria-hidden className={`cube-name pointer-events-none absolute inset-0 flex items-center justify-center text-md font-medium text-text ${face === 'top' || face === 'bottom' ? 'scale-125 transition-transform group-data-[aligned]/cube:scale-100 motion-reduce:transition-none' : ''}`}>
                {t(`viewer.cube.${face}`)}
              </span>
            </div>
          ))}
        </div>
        {/*
          In the margin around the cube, only while it looks straight at a face (data-aligned) and the pointer is on the cube
          or the keyboard focus on one of them (not on a face: it keeps the focus of a click, turned away); at rest they
          draw nothing. Tab stops after the face; the arrow keys reach them past a face's rim and go round them.
        */}
        {ARROWS.map(({ id, place, Icon, icon, press, keys }) => (
          <Tip key={id} label={t(`viewer.cube.${id}`)} placement="left" triggerRef={tools}>
            <Focusable>
              <button
                type="button"
                aria-label={t(`viewer.cube.${id}`)}
                data-testid={`cube-${id}`}
                data-cube-arrow
                onPointerDown={(event) => {
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  // A click lets go of the focus (detail 0: a key, which keeps it): a later key press would show them at rest.
                  if (event.detail > 0) event.currentTarget.blur();
                  press();
                }}
                onKeyDown={(event) => {
                  if (!(event.key in STEPS)) return;
                  // Between the triangles and turns and back to the face, as between a face's cells; the view's own keys keep off.
                  event.preventDefault();
                  event.stopPropagation();
                  focusArrow((keys as Record<string, string>)[event.key] ?? '');
                }}
                // focus-visible:flex: the turn the key started leaves the face for a moment; hidden, the button would drop the focus.
                className={`pointer-events-auto absolute hidden items-center justify-center rounded-sm p-0 text-text-muted opacity-0 outline-none transition-opacity hover:bg-surface-hover hover:text-accent-text focus-visible:flex focus-visible:opacity-100 focus-visible:focus-ring group-hover/cube:opacity-100 group-has-[[data-cube-arrow]:focus-visible]/cube:opacity-100 group-data-[aligned]/cube:flex motion-reduce:transition-none ${place}`}
              >
                <Icon className={icon} aria-hidden />
              </button>
            </Focusable>
          </Tip>
        ))}
      </div>
    </div>
  );
}
