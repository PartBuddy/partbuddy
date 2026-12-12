import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconCaretDownFilled, IconCaretLeftFilled, IconCaretRightFilled, IconCaretUpFilled, IconFocus2, IconHome, IconRotate, IconRotateClockwise } from '@tabler/icons-react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Focusable } from 'react-aria-components';
import { Vector3 } from 'three';

import type { CommandId } from '../commands/registry';
import { useStudio } from '../state/store';
import { IconButton, IconToggle } from '../ui/Button';
import { SegmentedControl } from '../ui/Choice';
import { Tip } from '../ui/Tooltip';
import { cellDirection, FACE_ORDER, faceFacing, faceOn, faceTransform, neighbour, viewRotation, type CubeFace, type Vec3 } from './navCube';

/** Camera moves glide unless the system asks for reduced motion (audit M-01, WCAG 2.3.3). */
export function animateCamera(): boolean {
  return !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The view cube (2026-11-07, Manuel: "something professional and ready-made"): Bentley's iTwin.js
 * CubeNavigationAid (MIT), its geometry (navCube.ts) and 3 × 3 cells per face for corners, edges and
 * centre that light up under the pointer. HTML over the canvas, so text stays crisp; colours from the
 * design tokens. A click turns the view through camera-controls, animated. Its look since 12.12.2026
 * after the target picture "Karte" Manuel chose: flat faces, thin bevels, the names in sentence case, in
 * one card with the start view and the projection under it (UI 2027, B6). Every corner, edge and face cell is at least 24 px
 * (WCAG 2.5.8); the face's name lies over its cells and lets the pointer through to them. The arrow keys move from a
 * face's centre to its edges and corners (W5); dragging the cube turns the view as dragging the view does.
 * Looking straight at a face, the pointer on the cube shows four triangles to the neighbouring faces and two
 * arrows that turn the view a quarter round about the line of sight, as Fusion 360 does (B6, 08.12.2026).
 */

// Larger than iTwin's 64 px so the labels read at a glance (audit B-21), and room for 24 px cells (B6). In a view of
// 700 px and more 120 px (84 below; re-review): the names read at 1440 px. Below, the view tools need the room: the card
// is 130 px wide there, its row in two lines (wider than 135 px, "Present" and "Print plate" went under "More" at
// 1280 px with both panels). The box around the cube holds the triangles and turns.
const CUBE_SIZE = 'size-[84px] [perspective:300px] @min-[700px]:size-[120px] @min-[700px]:[perspective:430px]';
const BOX_SQUARE = 'size-[120px] @min-[700px]:size-[168px]';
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
  link.square?.toggleAttribute('data-aligned', faceOn(rotation));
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
  // Flat, in a tone of the card it sits on (target picture "Karte", 12.12.2026): no gradient, the light comes from SHADE.
  background: 'var(--cs-viewer-cube-face)',
  backfaceVisibility: 'hidden',
  pointerEvents: 'auto',
};

/** A fixed light from above (Fusion 360): the top brightest, the sides a little and the bottom more in shade, so it reads as a solid, not six stickers. */
const SHADE: Record<CubeFace, number> = { top: 0, front: 0.04, back: 0.04, right: 0.08, left: 0.08, bottom: 0.12 };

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

/** The bevel width along a face's rim, and how far a corner's chamfer reaches in along its diagonal, in px. */
const RIM = 7;
const CHAMFER = 9;
/**
 * The bevel of an edge or corner cell: a strip on each outer side in the colour `--rim`, and on a corner a chamfer across it
 * a shade apart (`--rim-corner`), so corners and edges are told apart at rest (review B6, as Fusion 360's cut corners).
 */
function rimOf(row: number, column: number): string {
  const strip = (side: string) => `linear-gradient(to ${side}, var(--rim) ${String(RIM)}px, transparent ${String(RIM)}px)`;
  const corner = `to ${row < 0 ? 'bottom' : 'top'} ${column < 0 ? 'right' : 'left'}`;
  const chamfer = row !== 0 && column !== 0 ? `linear-gradient(${corner}, var(--rim-corner) ${String(CHAMFER)}px, transparent ${String(CHAMFER)}px)` : null;
  const sides = [row < 0 ? 'to bottom' : null, row > 0 ? 'to top' : null, column < 0 ? 'to right' : null, column > 0 ? 'to left' : null].filter((side) => side !== null);
  return [chamfer, ...sides.map((side) => strip(side.slice(3)))].filter(Boolean).join(', ');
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
  { id: 'turnUp', place: 'left-1/2 top-0 -translate-x-1/2 h-[18px] w-6 @min-[700px]:h-6', Icon: IconCaretUpFilled, icon: 'size-[24px] shrink-0', press: () => look(neighbour(currentRotation(), 'up')), keys: { ArrowLeft: 'rollLeft', ArrowRight: 'rollRight', ArrowDown: 'cube' } },
  { id: 'turnDown', place: 'bottom-0 left-1/2 -translate-x-1/2 h-[18px] w-6 @min-[700px]:h-6', Icon: IconCaretDownFilled, icon: 'size-[24px] shrink-0', press: () => look(neighbour(currentRotation(), 'down')), keys: { ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ArrowUp: 'cube' } },
  { id: 'turnLeft', place: 'left-0 top-1/2 -translate-y-1/2 h-6 w-[18px] @min-[700px]:w-6', Icon: IconCaretLeftFilled, icon: 'size-[24px] shrink-0', press: () => look(neighbour(currentRotation(), 'left')), keys: { ArrowUp: 'rollLeft', ArrowDown: 'turnDown', ArrowRight: 'cube' } },
  { id: 'turnRight', place: 'right-0 top-1/2 -translate-y-1/2 h-6 w-[18px] @min-[700px]:w-6', Icon: IconCaretRightFilled, icon: 'size-[24px] shrink-0', press: () => look(neighbour(currentRotation(), 'right')), keys: { ArrowUp: 'rollRight', ArrowDown: 'turnDown', ArrowLeft: 'cube' } },
  { id: 'rollLeft', place: 'left-0 top-0 size-[18px] @min-[700px]:size-6', Icon: IconRotate, icon: 'size-icon shrink-0', press: () => roll(-1), keys: { ArrowRight: 'turnUp', ArrowDown: 'turnLeft' } },
  { id: 'rollRight', place: 'right-0 top-0 size-[18px] @min-[700px]:size-6', Icon: IconRotateClockwise, icon: 'size-icon shrink-0', press: () => roll(1), keys: { ArrowLeft: 'turnUp', ArrowDown: 'turnRight' } },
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

/** The cube itself, an overlay in the view's top right corner, with the start view and the projection under it. */
export function ViewCube() {
  const { t } = useTranslation();
  const card = useRef<HTMLDivElement>(null);
  const projection = useStudio((s) => s.projection);
  const setProjection = useStudio((s) => s.setProjection);
  const requestView = useStudio((s) => s.requestView);
  const follow = useStudio((s) => s.followChanges);
  const setFollow = useStudio((s) => s.setFollowChanges);
  return (
    <div
      id="view-cube"
      role="group"
      aria-label={t('viewer.cube.title')}
      // One card with the start view and the projection, as the view tools' bar (target picture "Karte", Manuel 12.12.2026).
      className="pointer-events-auto absolute right-3 top-3 z-10 flex w-[130px] select-none flex-col items-center gap-3 rounded-lg border border-border bg-surface-raised p-1 shadow-2 @min-[700px]:w-auto"
      data-view-overlay
      ref={(element) => {
        card.current = element;
        if (!element) return;
        // The view tools keep clear of the card (the column's right padding in Viewer); its width follows the words.
        const root = element.closest<HTMLElement>('[data-testid="viewer"]');
        const observer = new ResizeObserver(() => root?.style.setProperty('--view-cube-room', `${String(element.offsetWidth)}px`));
        observer.observe(element);
        return () => {
          observer.disconnect();
        };
      }}
    >
      <div
        ref={(element) => {
          link.square = element;
          link.last.key = '';
        }}
        // Only the faces and the arrows take the pointer: the frames of the 3D context would cover faces turned away from z = 0.
        className={`group/cube pointer-events-none relative flex items-center justify-center ${BOX_SQUARE}`}
      >
        {/*
          The perspective grows with the cube, so it looks the same at either size. It hangs lower turned to a corner: up a
          little there and down looking straight at a face, so the space above and below it stays even.
        */}
        <div className={`relative -translate-y-[2px] transition-transform group-data-[aligned]/cube:translate-y-[3px] motion-reduce:transition-none ${CUBE_SIZE}`} style={{ transformStyle: 'preserve-3d' }}>
          {FACE_ORDER.map((face) => (
            <div
              key={face}
              ref={(element) => {
                link.faces[face] = element;
                link.last.key = '';
              }}
              className="group/face"
              style={{ ...faceStyle, boxShadow: `inset 0 0 0 1px var(--cs-viewer-cube-line), inset 0 0 0 999px rgb(0 0 0 / ${String(SHADE[face])})` }}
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
                        const size = link.faces.front?.offsetWidth || 84;
                        void link.controls?.rotate((-dx * Math.PI) / size, (-dy * Math.PI) / size, false);
                        link.invalidate();
                      }}
                      // Edges and corners show as a thin bevel along the face's rim at rest (target picture viewcube-griffe),
                      // not as a tinted ring around a "sticker"; under the pointer the bevel of that edge or corner lights up
                      // on every face it touches, the 24 px zone only faintly (re-review W5).
                      style={centre ? undefined : { backgroundImage: rimOf(row, column) }}
                      // The centre's light is the whole face inside the bevel (the span after the cells), as Fusion 360 lights a face.
                      className={`cursor-pointer border-0 bg-transparent p-0 outline-none [--rim:var(--cs-viewer-cube-rim)] [--rim-corner:var(--cs-viewer-cube-corner)] hover:[--rim:var(--color-accent)] data-[hot]:[--rim:var(--color-accent)] focus-visible:[--rim:var(--color-accent)] hover:[--rim-corner:var(--color-accent)] data-[hot]:[--rim-corner:var(--color-accent)] focus-visible:[--rim-corner:var(--color-accent)] focus-visible:focus-ring-inset forced-colors:hover:bg-[Highlight] ${centre ? '' : 'hover:bg-accent/15 data-[hot]:bg-accent/15 focus-visible:bg-accent/15'}`}
                    />
                  );
                  // The face's name and key on hover and focus, beside the card, not across its edge; corners and edges need no words.
                  return centre ? (
                    <Tip key="centre" label={t(`viewer.cube.${face}`)} command={FACE_COMMANDS[face]} placement="left" triggerRef={card}>
                      <Focusable>{cell}</Focusable>
                    </Tip>
                  ) : (
                    cell
                  );
                }),
              )}
              <span
                aria-hidden
                // A tint of the accent with an accent line, stronger in the dark (the full accent was louder than the app, review 30.12.2026).
                className="pointer-events-none absolute inset-[7px] bg-accent/15 opacity-0 ring-1 ring-inset ring-accent group-has-[[data-centre]:hover]/face:opacity-100 group-has-[[data-centre]:focus-visible]/face:opacity-100 group-has-[[data-centre][data-hot]]/face:opacity-100 dark:bg-accent/35"
              />
              {/*
                The name as written elsewhere in the app, semibold (target picture "Karte"; the letter-spaced capitals read as a
                foreign widget, review 12.12.2026). Over the cells, which take the pointer. Top and bottom lie
                flattest turned to a corner, so their names are drawn larger there.
              */}
              <span aria-hidden className={`pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] font-semibold text-text @min-[700px]:text-[16px] ${face === 'top' || face === 'bottom' ? 'scale-[1.35] transition-transform group-data-[aligned]/cube:scale-100 motion-reduce:transition-none' : ''}`}>
                {t(`viewer.cube.${face}`)}
              </span>
            </div>
          ))}
        </div>
        {/*
          In the margin around the cube, only while it looks straight at a face (data-aligned) and the pointer is on the cube
          or the keyboard focus on one of them (not on a face: it keeps the focus of a click, turned away); at rest they
          draw nothing. Tab stops after the face; the arrow keys reach them past a face's rim and go round them. shortcut: 18 px deep below a 700 px view (the margin there), not 24 (WCAG 2.5.8); the cube's faces
          and the keys reach the same views.
        */}
        {ARROWS.map(({ id, place, Icon, icon, press, keys }) => (
          <Tip key={id} label={t(`viewer.cube.${id}`)} placement="left" triggerRef={card}>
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
      {/* Under the cube in the same card; a hairline between the camera's buttons and the projection (target picture "Karte"). */}
      <div className="flex flex-wrap items-center justify-center gap-1 self-stretch @min-[700px]:flex-nowrap" data-testid="view-cube-tools">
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
        {/* A camera setting beside the start view (decision 09.12.): top left under the view tools their tooltips covered it. */}
        <IconToggle label={t('live.follow')} tooltipPlacement="left" isSelected={follow} onChange={setFollow} data-testid="follow-changes">
          <IconFocus2 className="size-icon-sm" aria-hidden />
        </IconToggle>
        <span aria-hidden className="mx-1 hidden h-5 w-px bg-border @min-[700px]:block" />
        <SegmentedControl
          aria-label={t('viewer.cube.projection')}
          value={projection}
          options={[
            // Short, as in the target picture: the full words made the card twice as wide as the cube and pushed the view
            // tools under "More". The accessible name and the tooltip say the word of the settings and the menu.
            { id: 'perspective', label: t('viewer.cube.perspective'), tooltip: t('viewer.views.perspective'), command: 'view.projection', testId: 'projection-perspective' },
            { id: 'orthographic', label: t('viewer.cube.ortho'), tooltip: t('viewer.views.ortho'), command: 'view.projection', testId: 'projection' },
          ]}
          onChange={setProjection}
        />
      </div>
    </div>
  );
}
