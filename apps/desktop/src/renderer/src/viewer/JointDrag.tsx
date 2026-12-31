import type { CameraControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import type { PrintFinding } from '@partbuddy/geometry';
import { useEffect, useRef, type RefObject } from 'react';
import { Raycaster, Vector2, Vector3, type Group, type Mesh } from 'three';

import { scanMeshes } from '../scan/ScanMeshes';
import { useStudio, type BodyModel } from '../state/store';
import { handlesOf, jointPoses, posed, pullStep, pullTo, type JointHandle, type JointPreview } from './jointPose';
import { keeps, useSectionPlanes } from './section';

type Vec3 = [number, number, number];
type Stop = Extract<PrintFinding, { kind: 'blocked' }>;

/** The way a joint value may be pulled, ended by its limits and by what the check found in its way (`low`, `high`), and where it stands. */
export interface JointWay {
  range: [number, number];
  low?: Stop;
  high?: Stop;
  step: number;
  value: number;
}

/** What the "Moving parts" panel lends the view while it is open; without it (SolidCraft is just moving a joint) a pull does nothing. */
export const jointLink: { current: { wayOf: (handle: JointHandle) => JointWay | null; pull: (to: JointPreview, stop: Stop | undefined) => void; letGo: (at: JointPreview) => void; cancel: () => void } | null } = { current: null };

/**
 * Pulling a moving part in the view (G4b), while the "Moving parts" panel is open: the grabbed point follows the pointer
 * as far as the joint lets it, within its limits and short of what the check found in its way. It is the slider's move
 * taken by the part: letting go drives SolidCraft, Escape puts the part back. A press that does not move stays a click,
 * and a drag at a part no joint moves, at empty space, with a key held or with another button turns or pans as ever.
 *
 * SolidCraft's `joint.reach` is not asked: the view already moves the bodies for the slider, frame by frame.
 */
export function JointDrag({ bodies, meshes, scanGroup, clickSlop }: { bodies: BodyModel[]; meshes: RefObject<(Mesh | null)[]>; scanGroup: RefObject<Group | null>; clickSlop: number }) {
  const camera = useThree((state) => state.camera);
  const gl = useThree((state) => state.gl);
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const planes = useSectionPlanes(bodies);
  const joints = useStudio((s) => (s.jointsOpen && s.model.status === 'ready' ? s.model.structure.joints : undefined));
  const hovered = useStudio((s) => (s.hover && !s.measuring ? bodies[s.hover.body]?.name : undefined));
  const dragging = useRef(false);

  // The hand over a part that can be pulled.
  const movable = joints !== undefined && hovered !== undefined && handlesOf(joints, hovered).length > 0;
  useEffect(() => {
    const { style } = gl.domElement;
    if (!movable) return;
    if (!dragging.current) style.setProperty('cursor', 'grab');
    return () => {
      if (!dragging.current) style.removeProperty('cursor');
    };
  }, [gl, movable]);

  useEffect(() => {
    if (!joints || !controls) return;
    const dom = gl.domElement;
    let grab: { x: number; y: number; body: string; point: Vec3; handles: JointHandle[]; pulled: JointPreview | null } | null = null;
    const raycaster = new Raycaster();
    // The part under the pointer as drawn, and the point as the mirror has it: read from where the part is drawn, which is
    // on its way back for a moment after Escape or a reset.
    const hitAt = (clientX: number, clientY: number): { body: number; point: Vec3 } | null => {
      const rect = dom.getBoundingClientRect();
      raycaster.setFromCamera(new Vector2(((clientX - rect.left) / rect.width) * 2 - 1, 1 - ((clientY - rect.top) / rect.height) * 2), camera);
      const hit = raycaster.intersectObjects([...meshes.current.filter((mesh): mesh is Mesh => mesh !== null), ...scanMeshes(scanGroup)], false).find((entry) => keeps(planes, entry.point));
      const { body } = (hit?.object.userData ?? {}) as { body?: number };
      return hit && body !== undefined ? { body, point: hit.object.worldToLocal(hit.point).toArray() } : null;
    };
    const poseOf = (body: string, preview: JointPreview[]) => jointPoses(joints, preview).get(body);
    const previews = () => useStudio.getState().jointPreview ?? [];
    const same = (a: JointHandle, b: JointHandle) => a.joint === b.joint && a.index === b.index;
    const end = () => {
      grab = null;
      dragging.current = false;
      controls.enabled = true;
      dom.style.cursor = '';
      useStudio.setState({ handleDown: false });
      window.removeEventListener('keydown', onKey, true);
    };
    const onDown = (event: PointerEvent) => {
      const { measuring, scanTool, scanMark } = useStudio.getState();
      if (event.target !== dom || grab || event.button !== 0 || event.ctrlKey || event.shiftKey || event.altKey || event.metaKey || measuring || scanTool || scanMark) return;
      const hit = hitAt(event.clientX, event.clientY);
      const body = hit ? bodies[hit.body]?.name : undefined;
      const handles = body ? handlesOf(joints, body) : [];
      if (!hit || !body || handles.length === 0) return;
      grab = { x: event.clientX, y: event.clientY, body, point: hit.point, handles, pulled: null };
      // Before the camera controls hear of the press: they leave it alone.
      controls.enabled = false;
      dom.setPointerCapture(event.pointerId);
    };
    const onMove = (event: PointerEvent) => {
      const link = jointLink.current;
      if (!grab || !link || (!grab.pulled && Math.hypot(event.clientX - grab.x, event.clientY - grab.y) <= clickSlop)) return;
      const { body, point } = grab;
      const rect = dom.getBoundingClientRect();
      const [x, y] = [event.clientX - rect.left, event.clientY - rect.top];
      const others = previews();
      // A joint with two values (a turn and a slide) moves by the one that follows the first pull closer.
      const [best] = (grab.pulled ? [grab.pulled] : grab.handles)
        .flatMap((handle) => {
          const way = link.wayOf(handle);
          if (!way) return [];
          const rest = others.filter((entry) => !same(entry, handle));
          const off = (value: number) => {
            const at = new Vector3(...posed(poseOf(body, [...rest, { ...handle, value }]), point)).project(camera);
            return Math.hypot(((at.x + 1) / 2) * rect.width - x, ((1 - at.y) / 2) * rect.height - y);
          };
          const found = pullTo(off, others.find((entry) => same(entry, handle))?.value ?? way.value, way.range);
          return [{ handle, way, ...found }];
        })
        .sort((a, b) => a.off - b.off);
      if (!best) return;
      if (!grab.pulled) {
        dragging.current = true;
        dom.style.cursor = 'grabbing';
        useStudio.getState().setHover(null);
        // The press is the part's: no selection frame, no pick when it is let go.
        useStudio.setState({ handleDown: true });
        window.addEventListener('keydown', onKey, true);
      }
      const value = pullStep(best.value, best.way.step, best.way.range);
      grab.pulled = { joint: best.handle.joint, index: best.handle.index, value };
      link.pull(grab.pulled, value === best.way.range[0] ? best.way.low : value === best.way.range[1] ? best.way.high : undefined);
    };
    const onUp = () => {
      const pulled = grab?.pulled;
      if (grab) end();
      if (pulled) jointLink.current?.letGo(pulled);
    };
    const drop = () => {
      const pulled = grab?.pulled;
      if (grab) end();
      if (pulled) jointLink.current?.cancel();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      drop();
    };
    // Capture: ahead of the camera controls and the Picker; the press on the window, ahead of the navigation too, which
    // would set the point the view turns about (CursorNavigation).
    window.addEventListener('pointerdown', onDown, true);
    dom.addEventListener('pointermove', onMove, true);
    dom.addEventListener('pointerup', onUp, true);
    dom.addEventListener('pointercancel', drop, true);
    return () => {
      drop();
      window.removeEventListener('pointerdown', onDown, true);
      dom.removeEventListener('pointermove', onMove, true);
      dom.removeEventListener('pointerup', onUp, true);
      dom.removeEventListener('pointercancel', drop, true);
    };
  }, [joints, bodies, camera, gl, controls, meshes, scanGroup, planes, clickSlop]);
  return null;
}
