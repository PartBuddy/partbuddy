import { Html, Line, type CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box3, DoubleSide, Ray, Vector3, type BufferGeometry, type Color, type OrthographicCamera, type PerspectiveCamera, type Plane } from 'three';
import type { MeshBVH } from 'three-mesh-bvh';

import { useMeasureLines, useMeasureSheet, useOwnSize, type MeasureLine } from '../assistant/measureLines';
import { wrongSize } from '../assistant/round';
import { shownScans, useStudio, type BodyModel } from '../state/store';
import { passKey, TextField } from '../ui/Field';
import { MeasureNumber } from '../ui/MeasureNumber';
import { Arrow, STYLE } from './DimensionLines';
import { overlayRects } from './Dimensions';
import { leaderStart, stackLabels, type LabelBox, type Rect, type Segment } from './labelLayout';
import { bestLook, bestSide, lineBeside, sidesOf } from './measureDrawing';
import { fitBoxes, fitFlat, freeRegions } from './framing';
import { frameBoxes, reducedMotion } from './motion';
import { upright } from './ViewCube';
import { keeps } from './section';

const noRaycast = () => null;
const IN_SIGHT = [false, false] as const;
/** A rim in the view's background colour, as round the measure tool's lines: they run over light and dark alike. */
const HALO = 1;
/** From the line to a label beside it, in CSS pixels. */
const LIFT = 10;
/** Clear (mm) of the surface a place lies on, to look from it to the eye. */
const CLEAR = 0.3;
/** Another thing this near (mm) to the place lies against it, as a part built from the scan does: it hides nothing. */
const AGAINST = 1;

/** What stands in the view: the thing measured, everything else, and the section that takes some of it away. */
interface Around {
  geometry: BufferGeometry;
  others: readonly BufferGeometry[];
  planes: readonly Plane[];
  jaw: number;
}
const jawOf = (size: number) => Math.max(CLEAR, size * 0.015);
/** Whether nothing shown lies between a place on its surface and an eye in that direction. */
function seesFrom({ geometry, others, planes, jaw }: Around, along: Vector3, at: Vector3, eye: Vector3): boolean {
  const hidden = (thing: BufferGeometry, ray: Ray, near: number) => {
    const tree = thing.boundsTree as unknown as MeshBVH | undefined;
    if (!tree) return false;
    if (planes.length === 0 && near === 0) return tree.raycastFirst(ray, DoubleSide) !== null;
    return tree.raycast(ray, DoubleSide).some(({ point, distance }) => distance > near && keeps(planes, point));
  };
  // On either side of the wall: one of them is the air the caliper's jaw stands in. A jaw is thick, so one a little farther
  // out counts too: a near eye sees the widest place of a round thing just behind its edge.
  return [CLEAR, -CLEAR, jaw, -jaw].some((aside) => {
    const ray = new Ray(at.clone().addScaledVector(along, aside).addScaledVector(eye, CLEAR), eye);
    return !hidden(geometry, ray, 0) && !others.some((other) => other !== geometry && hidden(other, ray, AGAINST));
  });
}

/** Nothing of the size shown comes nearer to the rim of the view (CSS pixels). */
const EDGE = 12;
/** Room kept round what lies over the view (CSS pixels). */
const GAP = 20;
/** What lies over the view: its bars and panels, and a notice in its corner. */
function coversOf(canvas: HTMLCanvasElement): Rect[] {
  const origin = canvas.getBoundingClientRect();
  const notices = [...document.querySelectorAll('[data-testid="notice-card"]')].map((card) => card.getBoundingClientRect());
  return [...overlayRects(canvas), ...notices.map((r) => ({ left: r.left - origin.left, top: r.top - origin.top, right: r.right - origin.left, bottom: r.bottom - origin.top }))];
}
/** Whether the camera still moves to where it was sent: `active` stays on after a jump without motion. */
function onTheWay(controls: CameraControls): boolean {
  const apart = (read: (out: Vector3, end: boolean) => Vector3) => read(new Vector3(), true).distanceTo(read(new Vector3(), false));
  const near = controls.distance * 0.002 + 0.02;
  return apart((out, end) => controls.getPosition(out, end)) > near || apart((out, end) => controls.getTarget(out, end)) > near || apart((out, end) => controls.getFocalOffset(out, end)) > near;
}
/** From the middle of its line to the middle of a label beyond it, in CSS pixels, when it goes that way on the screen. */
const beyondBy = (nx: number, ny: number, width: number, height: number) => LIFT + (Math.abs(nx) * width + Math.abs(ny) * height) / 2;
/** The label with its words open is at most this wide (CSS pixels). */
const OPEN_WIDTH = 280;
/** About how large it is then: its name, the field, how to measure and the scan's own size. */
function openSize({ label, how }: MeasureLine['asked']): { width: number; height: number } {
  const lines = (text: string) => Math.ceil(text.length / 38);
  return { width: OPEN_WIDTH, height: 56 + 17 * (lines(label) + lines(how) + 1) };
}

interface Seen {
  /** Which of the sides the line stands off to. */
  side: number;
  /** Which of both places lie behind something. */
  hidden: readonly [boolean, boolean];
}
interface Slot {
  label: HTMLElement | null;
  leader: HTMLElement | null;
}

/**
 * The sizes the assistant asks for as dimension lines on the model, each with its field (2027-01-01: from words alone
 * users measured at the wrong spot): the numbers of the card in the chat, the same values, sent there. The line stays on its
 * place while the view turns and changes to the side it is read best from; seen from behind it fades. Only places found on
 * the surface itself are drawn (measureLines.ts).
 */
export function MeasureAsk({ bodies, planes, color, halo, active: lit }: { bodies: readonly BodyModel[]; planes: readonly Plane[]; color: Color; halo: Color; active: Color }) {
  const all = useMeasureLines();
  // Cut away by the section, a place has nothing to stand on.
  const lines = useMemo(() => all.filter(({ place }) => keeps(planes, place.from) && keeps(planes, place.to)), [all, planes]);
  const scans = useStudio((s) => s.scans);
  const scanHidden = useStudio((s) => s.scanHidden);
  const others = useMemo(
    () => [...bodies.map(({ model }) => model.geometry), ...shownScans({ scans, scanHidden }).flatMap((scan) => (scan.placed || scan.aside ? [] : [scan.geometry]))],
    [bodies, scans, scanHidden],
  );
  const sizes = useMeasureSheet((s) => s.sizes);
  const active = useMeasureSheet((s) => s.active);
  const shown = useMeasureSheet((s) => s.shown);
  const [seen, setSeen] = useState<Record<string, Seen>>({});
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as CameraControls | null;
  const get = useThree((s) => s.get);
  const canvas = useThree((s) => s.gl.domElement);
  const slots = useRef(new Map<string, Slot>());
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const last = useRef('');
  const tries = useRef(0);
  // Like the note pins: Html attaches one frame after the scene first mounts.
  const [attached, setAttached] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setAttached(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  useEffect(() => {
    last.current = '';
    tries.current = 0;
    invalidate();
    // With a size filled in its label grows, so that counts too.
  }, [lines, others, active, sizes, seen, attached, invalidate]);
  // The browser scrolls a field it gives the focus into sight, and the whole view with it; the camera turns there instead.
  useEffect(() => {
    const back = ({ target }: Event) => {
      if (target instanceof HTMLElement && target.contains(canvas)) target.scrollTo(0, 0);
    };
    document.addEventListener('scroll', back, true);
    return () => {
      document.removeEventListener('scroll', back, true);
    };
  }, [canvas]);

  // A notice that comes or goes moves the labels, though nothing else calls for a frame (as Dimensions.tsx does).
  const some = lines.length > 0;
  useEffect(() => {
    if (!some) return;
    let before = '';
    let frame = 0;
    const watch = () => {
      const now = JSON.stringify(coversOf(canvas));
      if (now !== before) {
        before = now;
        invalidate();
      }
      frame = requestAnimationFrame(watch);
    };
    watch();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [some, canvas, invalidate]);

  const drawn = useMemo(
    () =>
      lines.map((line) => {
        const way = new Vector3(...line.place.along);
        const extent = line.geometry.boundingBox ?? new Box3().setFromBufferAttribute(line.geometry.getAttribute('position') as never);
        const { side = 0, hidden = IN_SIGHT } = seen[line.key] ?? {};
        const behind = hidden[0] && hidden[1];
        const out = sidesOf(way)[side] as Vector3;
        const { a, b } = lineBeside(line.place, extent, out);
        return { line, way, extent, side, hidden, behind, out, a, b, middle: a.clone().add(b).multiplyScalar(0.5) };
      }),
    [lines, seen],
  );

  // The card was asked to show a place: turn to it, unless it is in full sight already.
  const turned = useRef(shown?.serial ?? 0);
  /** The side the view was framed for: the line stands there while the camera comes, and then keeps it like any other. */
  const planned = useRef<{ key: string; side: number } | null>(null);
  useEffect(() => {
    if (!shown || !controls || shown.serial === turned.current) return;
    turned.current = shown.serial;
    const entry = drawn.find(({ line }) => line.key === shown.key);
    if (!entry) return;
    const { line, way, extent, a, b, middle: now } = entry;
    const { camera, size } = get();
    const flat = (camera as OrthographicCamera).isOrthographicCamera;
    const ends = [new Vector3(...line.place.from), new Vector3(...line.place.to)] as const;
    const eye = camera.getWorldDirection(new Vector3()).negate();
    const around = { geometry: line.geometry, others, planes, jaw: jawOf(line.own) };
    const open = openSize(line.asked);
    const covers = coversOf(canvas);
    const regionOf = (r: Rect) => ({ minX: ((r.left - GAP) / size.width) * 2 - 1, maxX: ((r.right + GAP) / size.width) * 2 - 1, minY: 1 - ((r.bottom + GAP) / size.height) * 2, maxY: 1 - ((r.top - GAP) / size.height) * 2 });
    const clear = ({ left, top, right, bottom }: Rect) =>
      left >= EDGE && top >= EDGE && right <= size.width - EDGE && bottom <= size.height - EDGE && covers.every((r) => right < r.left || left > r.right || bottom < r.top || top > r.bottom);
    const onScreen = (at: Vector3) => {
      const p = at.clone().project(camera);
      return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height, before: p.z < 1 };
    };
    const spots = [...ends, a, b].map(onScreen);
    // Where its label will stand once open.
    const [from, to] = [onScreen(ends[0].clone().add(ends[1]).multiplyScalar(0.5)), onScreen(now)];
    const far = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const [nx, ny] = [(to.x - from.x) / far, (to.y - from.y) / far];
    const off = beyondBy(nx, ny, open.width, open.height);
    const label = { left: to.x + nx * off - open.width / 2, right: to.x + nx * off + open.width / 2, top: to.y + ny * off - open.height / 2, bottom: to.y + ny * off + open.height / 2 };
    const inSight = !onTheWay(controls) && spots.every(({ x, y, before }) => before && clear({ left: x, right: x, top: y, bottom: y })) && clear(label);
    if (inSight && Math.abs(way.dot(eye)) < 0.35 && ends.every((at) => seesFrom(around, way, at, flat ? eye : camera.position.clone().sub(at).normalize()))) return;
    const wide = 2 * Math.tan((((camera as PerspectiveCamera).fov || 30) * Math.PI) / 360);
    const regions = freeRegions(covers.map(regionOf));
    /** How the view stands, looked at from there: with the line where it will stand then, its label open beyond it, and a little round it to tell which part of the thing it is. */
    const frame = (look: Vector3) => {
      const side = bestSide(line.place, extent, look.clone().negate(), null);
      const out = sidesOf(way)[side] as Vector3;
      const then = lineBeside(line.place, extent, out);
      const middle = then.a.clone().add(then.b).multiplyScalar(0.5);
      const thing = new Box3().setFromPoints([...ends, then.a, then.b]).expandByScalar(Math.max(5, line.own * 0.12));
      const right = new Vector3(0, 0, 1).cross(look).normalize();
      const up = look.clone().cross(right);
      const reach = beyondBy(out.dot(right), out.dot(up), open.width, open.height);
      let boxes = [thing];
      // The label is as large on screen from near and far, so how much of the thing's space it takes follows from the distance.
      for (let i = 0; i < 6; i += 1) {
        const pixel = flat ? fitFlat(size, boxes, look, regions).pixel : (fitBoxes(camera as PerspectiveCamera, boxes, look, regions).distance * wide) / size.height;
        const centred = middle.clone().addScaledVector(out, reach * pixel);
        const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => centred.clone().addScaledVector(right, (x * open.width * pixel) / 2).addScaledVector(up, (y * open.height * pixel) / 2)));
        // Each corner on its own: a box round all of them would be larger wherever they do not lie along the axes.
        boxes = [thing, ...corners.map((corner) => new Box3(corner, corner))];
      }
      return { side, thing, boxes, right, up };
    };
    /** Where the eye will really stand: it is near and often beside the size, and there an edge may hide what is seen from afar. */
    const eyes = new Map<Vector3, Vector3>();
    const eyeOf = (look: Vector3) => {
      const known = eyes.get(look);
      if (known) return known;
      const { boxes, right, up } = frame(look);
      const { target, distance, aside } = fitBoxes(camera as PerspectiveCamera, boxes, look, regions);
      const at = target.clone().addScaledVector(look, distance).addScaledVector(right, aside[0]).addScaledVector(up, aside[1]);
      eyes.set(look, at);
      return at;
    };
    const look = bestLook(line.place, eye, (at, from) => seesFrom(around, way, at, flat ? from : eyeOf(from).clone().sub(at).normalize()));
    const { side, thing, boxes } = frame(look);
    planned.current = { key: line.key, side };
    if (flat) {
      const { target, pixel } = fitFlat(size, boxes, look, regions);
      const eyeAt = target.clone().addScaledVector(look, thing.getSize(new Vector3()).length() * 2 + extent.max.distanceTo(extent.min) * 2);
      const { top, bottom } = camera as OrthographicCamera;
      upright(controls);
      void controls.setFocalOffset(0, 0, 0, !reducedMotion());
      void controls.setLookAt(...eyeAt.toArray(), ...target.toArray(), !reducedMotion());
      void controls.zoomTo((top - bottom) / (pixel * size.height), !reducedMotion());
    } else frameBoxes(controls, boxes, look, covers.map(regionOf));
    // The short way round, also after the user turned more than half round.
    controls.normalizeRotations();
    // A jump without motion calls for no frame of its own.
    invalidate();
  }, [shown, controls, drawn, others, planes, canvas, get, invalidate]);

  useFrame(({ camera: any, size, gl }) => {
    if (drawn.length === 0) return;
    const camera = any as OrthographicCamera | PerspectiveCamera;
    const blocked = coversOf(gl.domElement);
    const key = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements, size.width, size.height, ...blocked.flatMap((r) => [r.left, r.top, r.right, r.bottom])].join();
    if (key === last.current) return;
    last.current = key;
    const view = camera.getWorldDirection(new Vector3());
    const plan = planned.current;
    if (plan && controls && !onTheWay(controls)) planned.current = null;
    const next: Record<string, Seen> = {};
    let changed = false;
    const point = new Vector3();
    const screen = (at: Vector3) => {
      point.copy(at).project(camera);
      return { x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height };
    };
    const boxes: LabelBox[] = [];
    const segments: Segment[] = [];
    for (const { line, way, extent, side, hidden, a, b, middle } of drawn) {
      const flat = (camera as OrthographicCamera).isOrthographicCamera;
      const eyeFrom = (at: Vector3) => (flat ? view.clone().negate() : camera.position.clone().sub(at).normalize());
      const covered = (place: readonly [number, number, number]) => {
        const at = new Vector3(...place);
        return !seesFrom({ geometry: line.geometry, others, planes, jaw: jawOf(line.own) }, way, at, eyeFrom(at));
      };
      const now = {
        side: plan?.key === line.key ? plan.side : bestSide(line.place, extent, eyeFrom(middle).negate(), seen[line.key] ? side : null),
        hidden: [covered(line.place.from), covered(line.place.to)] as const,
      };
      next[line.key] = now;
      if (!seen[line.key] || now.side !== side || now.hidden.some((one, i) => one !== hidden[i])) changed = true;
      const own: Segment = [screen(a), screen(b)];
      const ends = [screen(new Vector3(...line.place.from)), screen(new Vector3(...line.place.to))] as const;
      segments.push(own, [ends[0], own[0]], [ends[1], own[1]]);
      const label = slots.current.get(line.key)?.label;
      if (!label || label.offsetWidth === 0) {
        if (tries.current < 30) {
          tries.current += 1;
          last.current = '';
          invalidate();
        }
        continue;
      }
      const at = screen(middle);
      const [width, height] = [label.offsetWidth, label.offsetHeight];
      // On its line, which it breaks as in a drawing; with its words open, or on a short line, beyond it: away from what is measured.
      const beyond = active === line.key || Math.hypot(own[0].x - own[1].x, own[0].y - own[1].y) < width + 4 * STYLE.arrowLength;
      const [ox, oy] = [at.x - (ends[0].x + ends[1].x) / 2, at.y - (ends[0].y + ends[1].y) / 2];
      const far = Math.hypot(ox, oy) || 1;
      const [nx, ny] = [ox / far, oy / far];
      const away = beyondBy(nx, ny, width, height);
      boxes.push({ id: line.key, x: beyond ? at.x + nx * away : at.x, y: beyond ? at.y + ny * away : at.y, width, height, anchor: at, along: [own], ...(beyond ? {} : { own: [own] }) });
    }
    if (changed) setSeen(next);
    // The one being filled in keeps its place, the others make room.
    boxes.sort((p, q) => Number(q.id === active) - Number(p.id === active));
    const placed = stackLabels(boxes, segments, size, blocked);
    for (const box of boxes) {
      const slot = slots.current.get(box.id);
      const shift = placed.get(box.id) ?? { dx: 0, dy: 0 };
      if (!slot?.label || !slot.leader || !box.anchor) continue;
      const rect = { left: box.x + shift.dx - box.width / 2, top: box.y + shift.dy - box.height / 2, right: box.x + shift.dx + box.width / 2, bottom: box.y + shift.dy + box.height / 2 };
      slot.label.style.transform = `translate(${String(rect.left - box.anchor.x)}px, ${String(rect.top - box.anchor.y)}px)`;
      slot.label.style.visibility = '';
      const from = leaderStart(box, rect) ?? box.anchor;
      const x = Math.min(Math.max(from.x, rect.left), rect.right) - from.x;
      const y = Math.min(Math.max(from.y, rect.top), rect.bottom) - from.y;
      const length = Math.hypot(x, y);
      slot.leader.style.width = `${String(length)}px`;
      slot.leader.style.transform = `translate(${String(from.x - box.anchor.x)}px, ${String(from.y - box.anchor.y)}px) translateY(-50%) rotate(${String(Math.atan2(y, x))}rad)`;
      slot.leader.style.visibility = length < 4 ? 'hidden' : '';
    }
  });

  const slot = (key: string): Slot => {
    const found = slots.current.get(key) ?? { label: null, leader: null };
    slots.current.set(key, found);
    return found;
  };
  /** The next field still empty, as a sheet is filled in; after the last one the focus leaves the view's fields. */
  const onward = useCallback(
    (key: string) => {
      const { sizes } = useMeasureSheet.getState();
      const at = lines.findIndex((line) => line.key === key);
      const empty = [...lines.slice(at + 1), ...lines.slice(0, at)].find(({ round, question, measure }) => !sizes.get(round)?.[question]?.[measure]?.trim());
      const input = empty ? inputs.current.get(empty.key) : undefined;
      if (empty && input) {
        useMeasureSheet.getState().show(empty.key);
        input.focus({ preventScroll: true });
      } else inputs.current.get(key)?.blur();
    },
    [lines],
  );

  if (!attached) return null;
  return (
    <group name="measure-ask">
      {drawn.map(({ line, way, out, a, b, middle, hidden, behind }) => {
        const on = active === line.key;
        const shade = on ? lit : color;
        // While one is filled in, the others step back.
        const opacity = behind || (active !== null && !on) ? 0.35 : 1;
        const width = on ? 2 : 1.5;
        const order = on ? 5 : 3;
        const over = out.clone().multiplyScalar(a.distanceTo(new Vector3(...line.place.from)) * 0.08);
        const ends = [
          [new Vector3(...line.place.from), a.clone().add(over)],
          [new Vector3(...line.place.to), b.clone().add(over)],
        ] as const;
        const style = { depthTest: false, depthWrite: false, transparent: true, raycast: noRaycast } as const;
        const [tipA, tipB, outward] = [a.toArray(), b.toArray(), out.toArray()];
        return (
          <group key={line.key} name={`measure-line-${line.key}`}>
            <Line points={[a, b]} color={halo} lineWidth={width + 2 * HALO} opacity={opacity} renderOrder={order} {...style} />
            {/* Behind the thing they go on faintly, so a place on its far side does not look as if it were on this one. */}
            <Line points={ends.flat()} segments color={shade} lineWidth={STYLE.extensionWidth} opacity={0.3} renderOrder={order + 1} {...style} />
            <Line points={ends.flat()} segments color={halo} lineWidth={STYLE.extensionWidth + 2 * HALO} opacity={opacity} renderOrder={order} {...style} depthTest />
            <Line points={ends.flat()} segments color={shade} lineWidth={on ? 1.5 : STYLE.extensionWidth} opacity={opacity} renderOrder={order + 1} {...style} depthTest />
            <Line points={[a, b]} color={shade} lineWidth={width} opacity={opacity} renderOrder={order + 1} {...style} />
            <group visible={!behind}>
              <Arrow tip={tipA} direction={way.clone().negate().toArray()} side={outward} color={shade} onTop order={order + 2} />
              <Arrow tip={tipB} direction={way.toArray()} side={outward} color={shade} onTop order={order + 2} />
            </group>
            {[line.place.from, line.place.to].map((at, i) => (
              <Html key={`${String(i)}-${String(on)}`} position={at} center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
                <span
                  className="block rounded-full"
                  style={{ width: on ? 10 : 7, height: on ? 10 : 7, background: `#${shade.getHexString()}`, boxShadow: `0 0 0 ${String(HALO)}px #${halo.getHexString()}`, opacity: hidden[i] ? 0.35 : 1 }}
                  data-testid="measure-ask-end"
                  data-measure={line.key}
                  aria-hidden
                />
              </Html>
            ))}
            <Html position={middle} zIndexRange={on ? [19, 19] : [18, 13]} style={{ pointerEvents: 'none' }}>
              <div className="relative">
                <span
                  className="absolute left-0 top-0 block"
                  style={{ height: 1.5, background: `#${shade.getHexString()}`, transformOrigin: '0 50%', visibility: 'hidden', opacity }}
                  ref={(leader) => {
                    slot(line.key).leader = leader;
                  }}
                  aria-hidden
                />
                <AskLabel
                  line={line}
                  on={on}
                  hidden={hidden}
                  onward={onward}
                  label={(element) => {
                    slot(line.key).label = element;
                  }}
                  input={(element) => {
                    if (element) inputs.current.set(line.key, element);
                    else inputs.current.delete(line.key);
                  }}
                />
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}

function AskLabel({ line, on, hidden, onward, label, input }: { line: MeasureLine; on: boolean; hidden: readonly [boolean, boolean]; onward: (key: string) => void; label: (element: HTMLElement | null) => void; input: (element: HTMLInputElement | null) => void }) {
  const { t } = useTranslation();
  const { key, round, question, measure, number, asked } = line;
  const text = useMeasureSheet((s) => s.sizes.get(round)?.[question]?.[measure] ?? '');
  const setSize = useMeasureSheet((s) => s.setSize);
  const setActive = useMeasureSheet((s) => s.setActive);
  const own = useOwnSize()(line, text);
  const wrong = wrongSize(text);
  const hint = useId();
  const show = useMeasureSheet((s) => s.show);
  /** A field clicked is in sight already; one come to with the keyboard may not be. */
  const pressed = useRef(false);
  return (
    <div
      ref={label}
      style={{ visibility: 'hidden', maxWidth: on ? OPEN_WIDTH : undefined, padding: on ? 8 : '1px 4px 1px 1px' }}
      className={`pointer-events-auto absolute left-0 top-0 flex w-max flex-col border bg-surface-raised ${on ? 'gap-1 rounded-lg border-accent shadow-2' : 'rounded-full border-dimension/50 shadow-1 hover:border-dimension'}`}
      data-testid="measure-ask-label"
      data-measure={key}
      data-active={on || undefined}
      data-hidden={hidden.some(Boolean) || undefined}
      onPointerDown={(event) => {
        event.stopPropagation();
        pressed.current = true;
      }}
    >
      {on ? <span className="px-1 text-xs font-semibold text-text">{asked.label}</span> : null}
      <div className="flex items-center gap-1">
        <MeasureNumber number={number} active={on} />
        <TextField
          aria-label={t('assistant.question.atLine', { number, label: asked.label, unit: asked.unit })}
          value={text}
          onChange={(next) => {
            setSize(round, question, measure, next);
          }}
          aria-describedby={hint}
          onFocus={() => {
            if (pressed.current) setActive(key);
            else show(key);
            pressed.current = false;
          }}
          onBlur={() => {
            pressed.current = false;
            if (useMeasureSheet.getState().active === key) setActive(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              onward(key);
            } else if (event.key === 'Escape') {
              event.preventDefault();
              (event.target as HTMLInputElement).blur();
            } else passKey(event);
          }}
          isInvalid={wrong}
          inputMode="decimal"
          unit={asked.unit}
          size="sm"
          // At rest only its number and value, as the figure on a drawing; the frame of a field comes with the focus.
          style={{ width: on ? 128 : 30 + 8 * Math.max(text.length, 3) + 7 * asked.unit.length }}
          bare={!on && !wrong}
          inputRef={input}
          inputTestId="measure-ask-input"
        />
      </div>
      <span id={hint} hidden={!on} className={on ? 'flex flex-col gap-1 px-1 text-xs' : undefined}>
        {/* The card in the chat speaks the error aloud; twice is once too often. */}
        <span className={wrong ? 'text-danger' : 'text-text-muted'}>{wrong ? t('assistant.question.wrongSize') : asked.how}</span>
        {on && own ? (
          <span className="tabular-nums text-text" data-testid="measure-ask-own">
            {own}
          </span>
        ) : null}
      </span>
    </div>
  );
}
