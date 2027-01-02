import { Html, Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { IconCircleDot, IconCirclePlus, IconCopy, IconLineDashed, IconPoint, IconSquareDot, IconX, type Icon } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Vector3, type Color, type Group, type OrthographicCamera, type PerspectiveCamera } from 'three';
import { useTranslation } from 'react-i18next';

import { useStudio, type BodyModel, type MeasureEnd, type Measurement, type Pick } from '../state/store';
import { IconButton } from '../ui/Button';
import { Arrow, STYLE, worldPerPixel } from './DimensionLines';
import { overlayRects } from './Dimensions';
import { crosses, leaderStart, stackLabels, type LabelBox, type Segment } from './labelLayout';
import { angleOf, arcInside, edgePoints, outOfCircle, outsideCircles, screenArc, snapOf, spanOf, type Point2, type SnapKind, type Vec3 } from './measure';

const noRaycast = () => null;

/** What each snap looks like at the pointer and at a measure's end (Tabler icons, B11). */
const SNAP_ICONS: Record<SnapKind, Icon> = { vertex: IconSquareDot, center: IconCirclePlus, middle: IconLineDashed, edge: IconCircleDot, face: IconPoint };

/** The measure point a pick gives: corners as they are, a round edge's centre, a straight edge's middle near it. */
export function snapOfPick(bodies: BodyModel[], pick: Pick): MeasureEnd {
  if (pick.kind === 'edge') {
    const model = bodies[pick.body]?.model;
    const points = model ? edgePoints(model.edgeSegments, model.edgeRanges, pick.edge) : [];
    return snapOf('edge', pick.point, points);
  }
  return snapOf(pick.kind === 'vertex' ? 'vertex' : 'face', pick.point);
}

/**
 * "42.0 mm · ΔX 40.0 · ΔZ 12.8": a distance, then the parts along the axes that are not nought; "90.0°": an angle at its
 * middle point; "Wall 2.45 mm", "≈" in front until SolidCraft measured it.
 */
export function useMeasureText(): (measurement: Measurement) => string {
  const { t, i18n } = useTranslation();
  const number = new Intl.NumberFormat(i18n.language, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const fine = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 });
  return ({ kind, points, wall }) => {
    if (wall) return `${wall.exact ? '' : '≈ '}${t('measure.wall', { value: fine.format(wall.value) })}`;
    const [a, b, c] = points.map((end) => end.point) as [Vec3, Vec3, Vec3 | undefined];
    if (kind === 'angle' && c) return t('measure.degrees', { value: number.format(angleOf(a, b, c)) });
    const span = spanOf(a, b);
    const parts = (['x', 'y', 'z'] as const).flatMap((axis) => {
      const value = span[`d${axis}`];
      return Math.abs(value) < 0.05 ? [] : [`Δ${axis.toUpperCase()} ${number.format(Math.abs(value))}`];
    });
    return [t('measure.distance', { value: number.format(span.distance) }), ...parts].join(' · ');
  };
}

const middleOf = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

/**
 * `hot`: the measure whose label is under the pointer (B11), filled in its colour and over the other marks. `dot`: a
 * finished measure's end at rest, a small point as in Fusion and Onshape; the snap's symbol only while placing or lit (B11
 * end marks: twelve badges in a stack read as a string of beads). Under the view's panels, as the finding marks.
 */
function SnapMark({ end, color, testId, hot, dot }: { end: MeasureEnd; color: Color; testId: string; hot?: Color | undefined; dot?: Color | undefined }) {
  const { t } = useTranslation();
  const Glyph = SNAP_ICONS[end.kind];
  if (dot)
    return (
      <Html position={end.point} center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
        <span
          className="block size-2 rounded-full"
          style={{ background: `#${color.getHexString()}`, boxShadow: `0 0 0 ${String(HALO)}px #${dot.getHexString()}` }}
          aria-label={t(`measure.snap.${end.kind}`)}
          data-testid={testId}
          data-kind={end.kind}
        />
      </Html>
    );
  return (
    <Html position={end.point} center zIndexRange={hot ? [16, 16] : [15, 11]} style={{ pointerEvents: 'none' }}>
      <span
        className="flex size-icon items-center justify-center rounded-full bg-surface-raised shadow-1"
        style={hot ? { color: `#${hot.getHexString()}`, background: `#${color.getHexString()}` } : { color: `#${color.getHexString()}` }}
        aria-label={t(`measure.snap.${end.kind}`)}
        data-testid={testId}
        data-kind={end.kind}
        data-hot={hot ? true : undefined}
      >
        <Glyph className="size-icon-sm" stroke={2} aria-hidden />
      </span>
    </Html>
  );
}

/** How far above a distance's middle, or beyond a narrow angle's arc, its label stands, in CSS pixels: its leader (W5). */
const LIFT = 12;

/** The angle's arc radius in CSS pixels, the same at any zoom (B11, target picture); shorter only where a leg is. */
const ARC_PX = 40;

/** Under this radius in CSS pixels (legs short on screen, zoomed far out) the arc and its arrows would be a blot: none. */
const ARC_MIN_PX = 18;

/** Room between the arc and another measure's line across the angle, in CSS pixels: both lines 2 px wide, 4 px clear. */
const ARC_GAP = 6;

/** An arc drawn smaller than `ARC_MIN_PX` to keep inside such a line stays down to this radius, without its arrows. */
const ARC_TIGHT_PX = 10;

/**
 * The angle's arc on screen as `screenArc` gives it, kept inside the other measures' lines (`others`, B11: a triangle's
 * distance cut it; `squeezed`), or null where it would be too small to read.
 */
const arcSeen = (vertex: Point2, a: Point2, c: Point2, others: readonly Segment[]) => {
  const arc = screenArc(vertex, a, c, ARC_PX);
  if (!arc || arc.radius < ARC_MIN_PX) return null;
  const radius = arcInside(vertex, arc, others, ARC_GAP);
  return radius >= ARC_TIGHT_PX ? { ...arc, radius, squeezed: radius < arc.radius } : null;
};

/** Points along the arc; its line keeps this many, only their places change each frame. */
const ARC_STEPS = 24;
const ARC_START: Vec3[] = Array.from({ length: ARC_STEPS + 1 }, (_, i) => [Math.cos(i / ARC_STEPS), Math.sin(i / ARC_STEPS), 0]);

/**
 * A finished measure as drawn: its straight lines (a distance, or the angle's legs) as pairs of points, where its label
 * hangs in the view (`origin`: a distance's middle, an angle's vertex) and, for an angle, its three points.
 */
function shapeOf({ kind, points }: Measurement): { origin: Vec3; lines: Vec3[]; angle: [Vec3, Vec3, Vec3] | null } {
  const [a, b, c] = points.map((end) => end.point) as [Vec3, Vec3, Vec3 | undefined];
  if (kind !== 'angle' || !c) return { origin: middleOf(a, b), lines: [a, b], angle: null };
  return { origin: b, lines: [b, a, b, c], angle: [a, b, c] };
}

/** Screen pixels (y down) of a point in the view, with the scratch vector it projects through. */
function toScreen(at: Vec3, scratch: Vector3, camera: OrthographicCamera | PerspectiveCamera, size: { width: number; height: number }): Point2 {
  scratch.set(...at).project(camera);
  return { x: ((scratch.x + 1) / 2) * size.width, y: ((1 - scratch.y) / 2) * size.height };
}

/** Lines given as pairs of points (`shapeOf`), on screen; a pair with an end behind the camera is left out. */
function screenSegments(lines: readonly Vec3[], scratch: Vector3, camera: OrthographicCamera | PerspectiveCamera, size: { width: number; height: number }): Segment[] {
  return lines.flatMap((p, i) => {
    const q = lines[i + 1];
    if (i % 2 === 1 || !q || scratch.set(...p).project(camera).z > 1 || scratch.set(...q).project(camera).z > 1) return [];
    return [[toScreen(p, scratch, camera, size), toScreen(q, scratch, camera, size)] as const];
  });
}

/** The arrowhead's own frame inside its holder: tip at the origin along +X, flat in XY (facing the camera). */
const TIP: Vec3 = [0, 0, 0];
const ALONG: Vec3 = [1, 0, 0];
const SIDE: Vec3 = [0, 1, 0];

/**
 * An angle's arc, round on screen between the legs as they are seen (B11; a 3D arc in the legs' plane turned into a flat
 * line whenever that plane was seen from the side), with the dimensions' arrowhead (`Arrow`) at each end. A holder at
 * the vertex faces the camera and is scaled to one pixel per unit, so the arc and arrows are laid out in pixels.
 */
/**
 * A rim in the view's background colour under the measure lines (B11): the dark theme's light blue on the light grey part
 * stood at about 1.1:1; no one blue holds 3:1 against both the dark ground and the grey part, a rim does, as in CAD tools.
 */
const HALO = 1.5;

function AngleArc({ points: [a, b, c], others, color, halo, width }: { points: [Vec3, Vec3, Vec3]; others: Vec3[]; color: Color; halo: Color; width: number }) {
  const holder = useRef<Group>(null);
  const line = useRef<ComponentRef<typeof Line>>(null);
  const rim = useRef<ComponentRef<typeof Line>>(null);
  const first = useRef<Group>(null);
  const last = useRef<Group>(null);
  const scratch = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const cam = camera as OrthographicCamera | PerspectiveCamera;
    const arc = arcSeen(toScreen(b, scratch, cam, size), toScreen(a, scratch, cam, size), toScreen(c, scratch, cam, size), screenSegments(others, scratch, cam, size));
    if (!holder.current || !line.current) return;
    holder.current.visible = arc !== null;
    if (!arc) return;
    holder.current.quaternion.copy(camera.quaternion);
    holder.current.scale.setScalar(worldPerPixel(cam, size.height, scratch.set(...b)));
    // On screen y runs down, in the holder up.
    const at = (angle: number): Vec3 => [arc.radius * Math.cos(angle), -arc.radius * Math.sin(angle), 0];
    const positions = Array.from({ length: ARC_STEPS + 1 }, (_, i) => at(arc.start + (arc.sweep * i) / ARC_STEPS)).flat();
    line.current.geometry.setPositions(positions);
    rim.current?.geometry.setPositions(positions);
    // Each tip points along the arc away from its middle; arrows shrink with an arc shortened by a short leg.
    const turn = Math.sign(arc.sweep) || 1;
    for (const [end, angle, out] of [
      [first.current, arc.start, -turn],
      [last.current, arc.start + arc.sweep, turn],
    ] as const) {
      if (!end) continue;
      // An arc squeezed under `ARC_MIN_PX` by a line across the angle goes without: its arrows would be a blot.
      end.visible = arc.radius >= ARC_MIN_PX;
      end.position.set(...at(angle));
      end.rotation.set(0, 0, Math.atan2(-Math.cos(angle) * out, -Math.sin(angle) * out));
      end.scale.setScalar(arc.radius / ARC_PX);
    }
  });
  return (
    <group ref={holder} position={b}>
      <Line ref={rim} points={ARC_START} color={halo} lineWidth={width + 2 * HALO} depthTest={false} renderOrder={3} raycast={noRaycast} />
      <Line ref={line} points={ARC_START} color={color} lineWidth={width} depthTest={false} renderOrder={4} raycast={noRaycast} />
      <group ref={first}>
        <Arrow tip={TIP} direction={ALONG} side={SIDE} color={color} size={STYLE.arrowLength} onTop />
      </group>
      <group ref={last}>
        <Arrow tip={TIP} direction={ALONG} side={SIDE} color={color} size={STYLE.arrowLength} onTop />
      </group>
    </group>
  );
}

/** A finished measure's React key and label slot: its place in the list and its points; a wall's first alone, the exact value moves the other. */
const keyOf = (measurement: Measurement, i: number) => `${String(i)}-${measurement.points.slice(0, measurement.wall ? 1 : undefined).map((end) => end.point.join()).join('|')}`;

interface LabelSlot {
  label: HTMLElement | null;
  leader: HTMLElement | null;
}

/**
 * Places the measure labels on screen each frame (W5): a label over its measure with a leader back to it, labels that
 * would cover each other moved the shortest way aside or up (`stackLabels`), inside the view and off its bars and panels;
 * measures lying almost on one another stacked as one callout with one leader.
 * Hidden until placed, so none flashes at the anchor.
 */
function useMeasureLabels(measurements: Measurement[]): (key: string) => LabelSlot {
  // By key, not index: a removed measure's Html may let go of its elements after the next one took its place.
  const slots = useRef(new Map<string, LabelSlot>());
  const tries = useRef(0);
  const point = useMemo(() => new Vector3(), []);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const keys = new Set(measurements.map(keyOf));
    for (const key of slots.current.keys()) if (!keys.has(key)) slots.current.delete(key);
    tries.current = 0;
    invalidate();
  }, [measurements, invalidate]);
  useFrame(({ camera, size, gl }) => {
    const cam = camera as OrthographicCamera | PerspectiveCamera;
    const screen = (at: Vec3) => toScreen(at, point, cam, size);
    const origins = new Map<string, { x: number; y: number }>();
    const boxes: LabelBox[] = [];
    // Every measure's lines on screen. Behind the camera, none.
    const lines = measurements.map((measurement) => screenSegments(shapeOf(measurement).lines, point, cam, size));
    // Each angle's arc on screen as drawn (inside the other measures' lines), 12 pieces: only its own label sits on
    // it, and its leader starts at the point nearest the label.
    const arcs = new Map<string, { arc: NonNullable<ReturnType<typeof arcSeen>>; vertex: Point2; pieces: Segment[] }>();
    for (const [i, measurement] of measurements.entries()) {
      const { angle } = shapeOf(measurement);
      const vertex = angle ? screen(angle[1]) : null;
      const arc = angle && vertex ? arcSeen(vertex, screen(angle[0]), screen(angle[2]), lines.flatMap((own, j) => (j === i ? [] : own))) : null;
      if (!arc || !vertex) continue;
      const at = (k: number) => ({ x: vertex.x + arc.radius * Math.cos(arc.start + (arc.sweep * k) / 12), y: vertex.y + arc.radius * Math.sin(arc.start + (arc.sweep * k) / 12) });
      arcs.set(keyOf(measurement, i), { arc, vertex, pieces: Array.from({ length: 12 }, (_, k) => [at(k), at(k + 1)] as const) });
    }
    // Every measure's lines and arcs: a label stands clear of them where it can (B11).
    const segments: Segment[] = [...lines.flat(), ...[...arcs.values()].flatMap(({ pieces }) => pieces)];
    let missing = false;
    for (const [i, measurement] of measurements.entries()) {
      const id = keyOf(measurement, i);
      const label = slots.current.get(id)?.label;
      // Html mounts its content a frame later; until then there is nothing to measure.
      if (!label || label.offsetWidth === 0) {
        missing = true;
        continue;
      }
      const { origin, angle } = shapeOf(measurement);
      const width = label.offsetWidth;
      const height = label.offsetHeight;
      let from = screen(origin);
      const [p, q] = lines[i]?.[0] ?? [];
      // A distance's leader starts outside every arc, so it does not run through one and read as the angle's (B11); on
      // its line under the label, so one pushed aside hangs straight over it (an angle's: on its arc).
      const circles = [...arcs.values()].map((other) => ({ centre: other.vertex, radius: other.arc.radius + LIFT }));
      if (!angle && p && q) for (const { centre, radius } of circles) from = outOfCircle(from, p, q, centre, radius);
      const own = arcs.get(id)?.pieces ?? [];
      const along = !angle && p && q ? outsideCircles(p, q, circles) : own;
      let home = { x: from.x, y: from.y - LIFT - height / 2 };
      // A distance's label stands above its line, or beside (W5); under it, it covered a triangle's vertex (B11).
      let toward: Point2 = { x: 0, y: -1 };
      let onArc = false;
      const arc = arcs.get(id)?.arc;
      if (arc) {
        // An angle's label sits on its arc's middle and breaks it, as an angle dimension in CAD, with no leader (B11);
        // where it would reach a leg or its arrowhead (a narrow angle), or another line squeezes the arc (a triangle: the
        // full arc would cross its distance), `LIFT` beyond the arc.
        const middle = arc.start + arc.sweep / 2;
        const dx = Math.cos(middle);
        const dy = Math.sin(middle);
        const edge = Math.min(Math.abs(dx) < 1e-6 ? Infinity : width / 2 / Math.abs(dx), Math.abs(dy) < 1e-6 ? Infinity : height / 2 / Math.abs(dy));
        const on = { x: from.x + dx * arc.radius, y: from.y + dy * arc.radius };
        const clear = STYLE.arrowLength;
        const reach = { left: on.x - width / 2 - clear, right: on.x + width / 2 + clear, top: on.y - height / 2 - clear, bottom: on.y + height / 2 + clear };
        onArc = !arc.squeezed && !lines[i]?.some(([v, end]) => crosses(v, end, reach));
        // On the arc the side is judged from the vertex: from the arc itself the label's own place would be neither.
        if (!onArc) from = on;
        home = onArc ? on : { x: on.x + dx * (LIFT + edge), y: on.y + dy * (LIFT + edge) };
        // Into the angle: pushed aside, it stays on that side of its arc (B11, a triangle).
        toward = { x: dx, y: dy };
      }
      origins.set(id, screen(origin));
      // Copy and × show beside the value on hover: their room stays free, so they never cover a neighbour (B11).
      const tools = label.lastElementChild instanceof HTMLElement ? label.lastElementChild.offsetWidth : 0;
      boxes.push({ id, x: home.x + tools / 2, y: home.y, width: width + tools, height, anchor: from, toward, along, buttons: tools, ...(onArc ? { own } : {}) });
    }
    // Angles first: an angle's label belongs at its small arc, a distance's anywhere over its long line (B11, a triangle:
    // placed after the distance, the angle's label ended far from its vertex).
    const placed = stackLabels([...boxes.filter((box) => arcs.has(box.id)), ...boxes.filter((box) => !arcs.has(box.id))], segments, size, overlayRects(gl.domElement));
    for (const box of boxes) {
      const slot = slots.current.get(box.id);
      const origin = origins.get(box.id);
      if (!slot?.label || !slot.leader || !origin) continue;
      // The label's top left and the leader, on screen; the Html hangs at the origin.
      const shift = placed.get(box.id) ?? { dx: 0, dy: 0 };
      const left = box.x + shift.dx - box.width / 2;
      const top = box.y + shift.dy - box.height / 2;
      const right = left + slot.label.offsetWidth;
      const from = leaderStart(box, { left, top, right: left + box.width, bottom: top + box.height });
      if (!from) continue;
      slot.label.style.transform = `translate(${String(left - origin.x)}px, ${String(top - origin.y)}px)`;
      const x = Math.min(Math.max(from.x, left), right) - from.x;
      const y = Math.min(Math.max(from.y, top), top + box.height) - from.y;
      const length = Math.hypot(x, y);
      slot.leader.style.width = `${String(length)}px`;
      slot.leader.style.transform = `translate(${String(from.x - origin.x)}px, ${String(from.y - origin.y)}px) translateY(-50%) rotate(${String(Math.atan2(y, x))}rad)`;
      // A label stacked onto a measure lying almost on its own shares that one's leader (B11).
      slot.leader.style.visibility = shift.bundled || length < 4 ? 'hidden' : '';
      slot.label.style.visibility = '';
    }
    // A label behind the camera never gets a size; a few frames are enough for the others.
    if (missing && tries.current < 30) {
      tries.current += 1;
      invalidate();
    }
  });
  return (key) => {
    const found = slots.current.get(key) ?? { label: null, leader: null };
    slots.current.set(key, found);
    return found;
  };
}

/**
 * The measure tool in the 3D view (UI 2027 B11, angles W5): where the pointer would snap and the lines from the points
 * already set to it while the tool is on; every finished measure as lines in space with its label (distance with the
 * axes' parts, or the angle; copy, remove), also after the tool is closed. Lines are drawn over the part, so a measure
 * through it stays visible.
 */
export function MeasureLayer({ bodies, color, halo }: { bodies: BodyModel[]; color: Color; halo: Color }) {
  const { t } = useTranslation();
  const measuring = useStudio((s) => s.measuring);
  const hover = useStudio((s) => s.hover);
  const scanHover = useStudio((s) => s.scanHover);
  const started = useStudio((s) => s.measurePoints);
  const measurements = useStudio((s) => s.measurements);
  const drop = useStudio((s) => s.dropMeasure);
  // A scan has no wall to measure.
  const walls = useStudio((s) => s.measureMode === 'wall');
  const text = useMeasureText();
  const slot = useMeasureLabels(measurements);
  // The measure whose label is under the pointer or holds the focus: its lines drawn bolder over the others and its end marks
  // filled, so a row of a callout stack shows which of the measures lying almost on one another it belongs to (B11).
  const [hot, setHot] = useState<string | null>(null);
  if (!measuring && measurements.length === 0) return null;
  const snap = !measuring ? null : hover ? snapOfPick(bodies, hover) : scanHover && !walls ? snapOf('face', scanHover.point) : null;
  const last = started[started.length - 1];
  return (
    <group name="measurements">
      {snap ? <SnapMark end={snap} color={color} testId="measure-snap" /> : null}
      {measuring
        ? started.map((end, i) => <SnapMark key={`${String(i)}-${end.point.join()}`} end={end} color={color} testId="measure-start" />)
        : null}
      {measuring && started.length === 2 ? <Line points={started.map((end) => end.point)} color={color} lineWidth={1.5} depthTest={false} renderOrder={4} raycast={noRaycast} /> : null}
      {measuring && last && snap ? <Line points={[last.point, snap.point]} color={color} lineWidth={1.5} dashed dashSize={1} gapSize={0.6} depthTest={false} renderOrder={4} raycast={noRaycast} /> : null}
      {measurements.map((measurement, i) => {
        const { origin, lines, angle } = shapeOf(measurement);
        const key = keyOf(measurement, i);
        const lit = hot === key;
        const width = lit ? 3.5 : 2;
        return (
          <group key={key}>
            <Line points={lines} segments color={halo} lineWidth={width + 2 * HALO} depthTest={false} renderOrder={lit ? 5 : 3} raycast={noRaycast} />
            <Line points={lines} segments color={color} lineWidth={width} depthTest={false} renderOrder={lit ? 6 : 4} raycast={noRaycast} />
            {angle ? <AngleArc points={angle} others={measurements.flatMap((other, j) => (j === i ? [] : shapeOf(other).lines))} color={color} halo={halo} width={width} /> : null}
            {measurement.points.map((end, j) => (
              // Remounted when lit: Html sets its stacking order only when it moves.
              <SnapMark key={`${String(j)}-${String(lit)}`} end={end} color={color} testId="measure-end" hot={lit ? halo : undefined} dot={lit ? undefined : halo} />
            ))}
            {/* The leader from the measure to its label, in the measure's colour and under every label (W5). */}
            <Html position={origin} zIndexRange={[11, 10]} style={{ pointerEvents: 'none' }}>
              <span
                className="absolute left-0 top-0 block"
                style={{
                  height: 1.5,
                  background: `#${color.getHexString()}`,
                  // The rim along its sides only: round its end it covered the measure line and the leader read as thickened there (B11).
                  boxShadow: `0 ${String(HALO)}px #${halo.getHexString()}, 0 -${String(HALO)}px #${halo.getHexString()}`,
                  transformOrigin: '0 50%',
                  visibility: 'hidden',
                }}
                data-testid="measure-leader"
                ref={(leader) => {
                  slot(key).leader = leader;
                }}
              />
            </Html>
            <Html position={origin} zIndexRange={[16, 12]} style={{ pointerEvents: 'none' }}>
              <div className="relative">
                <span
                  style={{ visibility: 'hidden' }}
                  className="group pointer-events-auto absolute left-0 top-0 flex w-max items-center whitespace-nowrap rounded-md border border-border bg-surface-raised px-2 py-hairline text-sm tabular-nums text-text shadow-1 hover:border-accent focus-within:border-accent"
                  data-testid="measure-label"
                  data-kind={measurement.kind}
                  data-exact={measurement.wall?.exact}
                  onPointerEnter={() => {
                    setHot(key);
                  }}
                  onPointerLeave={() => {
                    setHot(null);
                  }}
                  onFocus={() => {
                    setHot(key);
                  }}
                  onBlur={() => {
                    setHot(null);
                  }}
                  ref={(label) => {
                    slot(key).label = label;
                  }}
                >
                  {/* The value in the accent's text colour, as the target picture has it (review W5). */}
                  <span className="text-accent-text">{text(measurement)}</span>
                  {/*
                    Copy and × only on hover or focus (B11: the target picture shows the value alone), beside the label so
                    it keeps its size and place; still in the tab order, the focus shows them. The symbols in the text
                    colour: muted, their thin strokes read faint on the dark label.
                  */}
                  <span className="pointer-events-none absolute left-full top-1/2 flex -translate-y-1/2 pl-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100">
                    <span className="flex items-center rounded-md border border-border bg-surface-raised p-hairline shadow-1">
                      <IconButton
                        label={t('measure.copy')}
                        onPress={() => {
                          void navigator.clipboard.writeText(text(measurement)).catch(() => undefined);
                        }}
                        data-testid="measure-copy"
                      >
                        <IconCopy className="size-icon-sm text-text" aria-hidden />
                      </IconButton>
                      <IconButton
                        label={t('measure.remove')}
                        onPress={() => {
                          drop(i);
                        }}
                        data-testid="measure-remove"
                      >
                        <IconX className="size-icon-sm text-text" aria-hidden />
                      </IconButton>
                    </span>
                  </span>
                </span>
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
}
