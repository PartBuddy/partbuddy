import { calculateScaleFactor, Html, PivotControls } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { IconCircleDot, IconCircleX } from '@tabler/icons-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DoubleSide, Mesh, Quaternion, Vector3, type Box3, type Group, type Intersection, type Raycaster } from 'three';

import { useStudio, type BodyModel, type Section } from '../state/store';
import { arrowSeen, bodiesBox, handlePoint, labelGap, leaveSection, sectionPlane, sectionSpan } from './section';
import type { ViewerColors } from './useTokenColors';

const Z = new Vector3(0, 0, 1);
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const noRaycast = () => null;
/** The foot's hits a hair nearer than they are: seen along the normal it lies where drei's arrow begins, and wins the press. */
function footRaycast(this: Mesh, raycaster: Raycaster, hits: Intersection[]) {
  const from = hits.length;
  Mesh.prototype.raycast.call(this, raycaster, hits);
  for (const hit of hits.slice(from)) hit.distance *= 0.9999;
}
const at = new Vector3();
const eye = new Vector3();
/** The arrow's length on screen (px), and how far its number steps aside when seen along the normal. */
const ARROW_PX = 70;
const LABEL_PX = ARROW_PX + 20;
/** The arrow's width (px; drei's 4 read thin before the blue plane in the dark, B10 review) and its foot's radius. */
const LINE_PX = 5;
const FOOT_PX = 9;
/** drei's hit cylinder round the arrow (radius, in arrow lengths), and ours a hair wider and longer, so a ray meets ours first. */
// Measured on the lit arrow (wider): else the lit arrow outgrows ours and the hover flickers.
const HIT = (((LINE_PX + 2) * 1.6 * 1.4) / ARROW_PX) * 1.15;

/**
 * One plane's handle (UI 2027 B10b): drei's PivotControls with its arrow along the plane's normal only, at `point` on
 * the plane; pulling it moves the cut there at once. While pulled the handle stays where the pull began (it
 * carries its own offset), and starts afresh when let go. The arrow points to the side the cut keeps, the way one looks
 * at the section (as a drawing's section arrows): away from the other planes' handles, which stand in its cut-away
 * side. With several planes `label` stands just past the arrow's tip: the number of its row in the section panel (W6b,
 * B10 rests). Its foot is a disc in the plane (B10 fidelity): it anchors the arrow on the plane, and seen along the
 * normal, where the arrow would shrink to a stub, it is a round grip of its own marked with a dot or a cross (B10 direction). Over the arrow or the foot, plane, handle and
 * panel row light up together (`sectionHover`).
 */
function PlaneHandle({ section, index, box, point, colors, label, onMove }: { section: Section; index: number; box: Box3; point: Vector3; colors: ViewerColors; label: number | null; onMove: (position: number) => void }) {
  const { axis, min, max } = sectionSpan(section, box);
  const position_ = min + clamp01(section.position) * (max - min);
  const start = useRef<{ at: number } | null>(null);
  const [held, setHeld] = useState<Vector3 | null>(null);
  const [serial, setSerial] = useState(0);
  // Seen (almost) along the normal the foot shows the arrow's direction instead of the stub (B10 direction).
  const [seen, setSeen] = useState<'toward' | 'away' | null>(null);
  const lit = useStudio((s) => s.sectionHover === index);
  // The camera controls, read when pressed: they rest while the foot is pulled, as drei's arrow does.
  const three = useThree((s) => s.get);
  const rest = (enabled: boolean) => {
    const controls = three().controls as { enabled: boolean } | null;
    if (controls) controls.enabled = enabled;
  };
  const size = useThree((s) => s.size);
  const pull = useRef<{ x: number; y: number; at: number; normal: Vector3; perPx: number } | null>(null);
  useEffect(() => () => leaveSection(index), [index]);
  const position = held ?? point;
  // The kept side, as the clipping plane's normal (sectionPlane): along the axis only when flipped.
  const sign = section.flip ? 1 : -1;
  const arrow = axis.clone().multiplyScalar(sign);
  const quaternion = new Quaternion().setFromUnitVectors(Z, arrow);
  const gizmo = useRef<Group>(null);
  const tag = useRef<Group>(null);
  // Aside means away from the middle of the bodies, where the other handles stand (in the plane's own frame).
  const away = point.clone().sub(box.getCenter(new Vector3())).applyQuaternion(quaternion.clone().invert()).setZ(0);
  if (away.lengthSq() < 1e-9) away.set(1, 0, 0);
  away.normalize();
  useFrame(({ camera, size: view, invalidate }) => {
    const own = gizmo.current;
    if (!own?.parent) return;
    // One unit of the foot, the hit cylinder and the number is the arrow's length, as PivotControls scales its arrow.
    const unit = calculateScaleFactor(own.parent.getWorldPosition(at), ARROW_PX, camera, view);
    if (Math.abs(own.scale.x - unit) > 1e-6 * Math.max(1, unit)) {
      own.scale.setScalar(unit);
      invalidate();
    }
    // Seen along the normal the tip lies on the foot: the number steps aside in the plane, so the foot stays in sight.
    eye.subVectors(camera.position, at).normalize();
    const facing = Math.abs(eye.dot(axis));
    const now = arrowSeen(arrow, eye);
    if (now !== seen) setSeen(now);
    const aside = (clamp01((facing - 0.85) / 0.15) * LABEL_PX) / ARROW_PX;
    // Past the tip, kept clear of it on screen however foreshortened the arrow is.
    const past = 1 + labelGap(facing) / ARROW_PX;
    const placed = tag.current?.position;
    if (placed && Math.abs(placed.x - away.x * aside) + Math.abs(placed.y - away.y * aside) + Math.abs(placed.z - past) > 1e-3) {
      placed.set(away.x * aside, away.y * aside, past);
      invalidate();
    }
  });
  if (max <= min) return null;
  const color = `#${colors.sectionPlane.getHexString()}`;
  // Larger as the only grip along the normal, so its symbol reads; larger again when lit.
  const footScale = (seen ? 1.3 : 1) * (lit ? 1.3 : 1);
  const endPull = (event: ThreeEvent<PointerEvent>) => {
    if (!pull.current) return;
    event.stopPropagation();
    pull.current = null;
    (event.target as unknown as Element).releasePointerCapture(event.pointerId);
    rest(true);
  };
  return (
    <group position={position} quaternion={quaternion}>
      <PivotControls
        key={serial}
        // The same size on screen at any zoom (pixels), as the move handle.
        scale={ARROW_PX}
        fixed
        // Lit (B10 fidelity) it grows rather than paling, as drei's hover colour did.
        lineWidth={lit ? LINE_PX + 2 : LINE_PX}
        depthTest={false}
        activeAxes={[false, false, true]}
        disableRotations
        disableSliders
        disableScaling
        disableAxes={seen !== null}
        axisColors={[color, color, color]}
        hoveredColor={color}
        onDragStart={() => {
          useStudio.setState({ handleDown: true });
          start.current = { at: position_ };
          setHeld(point.clone());
        }}
        onDrag={(local) => {
          // The arrow is the group's Z: its pull along Z is the distance along the plane's normal.
          const from = start.current;
          if (from) onMove(clamp01((from.at + sign * local.elements[14] - min) / (max - min)));
        }}
        onDragEnd={() => {
          start.current = null;
          setHeld(null);
          setSerial((n) => n + 1);
        }}
      >
        {/* A child of the controls: it goes along while the arrow is pulled. */}
        <group
          ref={gizmo}
          onPointerOver={() => {
            useStudio.setState({ sectionHover: index });
          }}
          onPointerOut={() => {
            leaveSection(index);
          }}
        >
          {seen === null ? (
            <mesh visible={false} position={[0, 0, 0.5]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[HIT, HIT, 1.1, 8]} />
            </mesh>
          ) : null}
          <mesh
            renderOrder={499}
            raycast={footRaycast}
            scale={footScale}
            onPointerDown={(event) => {
              event.stopPropagation();
              (event.target as unknown as Element).setPointerCapture(event.pointerId);
              rest(false);
              useStudio.setState({ handleDown: true });
              // The kept side's normal in the camera's frame: x right, y up, z toward the eye.
              const normal = axis.clone().multiplyScalar(sign).transformDirection(event.camera.matrixWorldInverse);
              pull.current = { x: event.clientX, y: event.clientY, at: position_, normal, perPx: calculateScaleFactor(event.point, 1, event.camera, size) };
            }}
            onPointerMove={(event) => {
              const from = pull.current;
              if (!from) return;
              event.stopPropagation();
              const [dx, dy] = [event.clientX - from.x, event.clientY - from.y];
              // Along the arrow on screen; seen (almost) along the normal, up on screen pulls the cut toward the eye.
              const flat = from.normal.x ** 2 + from.normal.y ** 2;
              const px = flat > 0.12 ? (dx * from.normal.x - dy * from.normal.y) / flat : -dy * (Math.sign(from.normal.z) || 1);
              onMove(clamp01((from.at + sign * px * from.perPx - min) / (max - min)));
            }}
            onPointerUp={endPull}
            onPointerCancel={endPull}
          >
            <circleGeometry args={[FOOT_PX / ARROW_PX, 24]} />
            {/* Opaque: a transparent one on top of everything kept the view drawing every frame. */}
            <meshBasicMaterial color={color} side={DoubleSide} depthTest={false} />
          </mesh>
          {/* Set off whatever lies behind in white, light or dark: a dark rim vanished on the dark background (B10). */}
          <mesh renderOrder={498} scale={footScale} raycast={noRaycast}>
            <circleGeometry args={[(FOOT_PX + 2) / ARROW_PX, 24]} />
            <meshBasicMaterial color={colors.onAccent} side={DoubleSide} depthTest={false} />
          </mesh>
          {/* And that rim off a light part in the dark, as the number's border does (white on white when light). */}
          <mesh renderOrder={497} scale={footScale} raycast={noRaycast}>
            <circleGeometry args={[(FOOT_PX + 3.5) / ARROW_PX, 24]} />
            <meshBasicMaterial color={colors.surface} side={DoubleSide} depthTest={false} />
          </mesh>
          <Html center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
            <span aria-hidden className="flex text-on-accent" data-testid="section-handle" data-direction={seen ?? undefined}>
              {/* The vector's end, as a drawing marks one seen head-on: a dot coming toward the eye, a cross going away. */}
              {seen === 'toward' ? <IconCircleDot className="size-control-sm" stroke={2} /> : seen === 'away' ? <IconCircleX className="size-control-sm" stroke={2} /> : null}
            </span>
          </Html>
          {label !== null ? (
            <group ref={tag} position={[0, 0, LABEL_PX / ARROW_PX]}>
              <Html center zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
                <span aria-hidden className="flex" data-testid="section-handle-label">
                  <PlaneNumber n={label} pin lit={lit} />
                </span>
              </Html>
            </group>
          ) : null}
        </group>
      </PivotControls>
    </group>
  );
}

/**
 * The number of a section plane (W6b): at its handle in the view (`pin`, larger and set off the part like a finding's
 * mark) and before its row in the section panel, filled in the plane's blue, so handle and row are found together.
 */
export function PlaneNumber({ n, pin = false, lit = false }: { n: number; pin?: boolean; lit?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-xs font-semibold text-on-accent tabular-nums ${pin ? 'size-control-sm border-2 border-surface shadow-2 transition-transform' : 'size-icon'} ${lit ? 'scale-110 outline-2 outline-accent' : ''}`}
      style={{ background: 'var(--cs-viewer-section-plane)' }}
    >
      {n}
    </span>
  );
}

/** The handles of every open section plane, each in the corner the other planes cut away (W6). */
export function SectionHandle({ bodies, colors }: { bodies: BodyModel[]; colors: ViewerColors }) {
  const section = useStudio((s) => s.section);
  const extra = useStudio((s) => s.extraSections);
  const box = useMemo(() => bodiesBox(bodies), [bodies]);
  const points = useMemo(() => {
    const planes = [section, ...extra].flatMap((entry) => sectionPlane(entry, box) ?? []);
    return planes.map((_, i) => handlePoint(planes, i, box));
  }, [section, extra, box]);
  if (!section || box.isEmpty()) return null;
  return (
    <>
      <PlaneHandle
        section={section}
        index={0}
        box={box}
        point={points[0] ?? box.getCenter(new Vector3())}
        colors={colors}
        label={extra.length > 0 ? 1 : null}
        onMove={(position) => {
          const current = useStudio.getState().section;
          if (current) useStudio.getState().setSection({ ...current, position });
        }}
      />
      {extra.map((entry, i) => (
        <PlaneHandle
          key={String(i)}
          section={entry}
          index={i + 1}
          box={box}
          point={points[i + 1] ?? box.getCenter(new Vector3())}
          colors={colors}
          label={i + 2}
          onMove={(position) => {
            const list = useStudio.getState().extraSections;
            useStudio.getState().setExtraSections(list.map((other, j) => (j === i ? { ...other, position } : other)));
          }}
        />
      ))}
    </>
  );
}
