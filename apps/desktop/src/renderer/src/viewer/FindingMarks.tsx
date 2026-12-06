import { Html, type CameraControls } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import { Vector3, type OrthographicCamera, type PerspectiveCamera } from 'three';

import { FindingNumber } from '../print/FindingNumber';
import { markNumbers } from '../print/findingPlaces';
import { useStudio, type BodyModel } from '../state/store';
import { clearShift, markPoint } from './markPoint';
import { animateCamera } from './ViewCube';

/**
 * The findings of the print check as numbered marks on the model (W6; target picture review of `druckpruefung.webp`:
 * finding and place found by one number). They stand while the check's popover is open or the printability colours
 * are on, in the finding's tone, and are only looked at: the popover's "Show on the model" moves the camera.
 * While the popover is open the view slides the marks out from under it (W6b): when it opens and whenever the camera
 * comes to rest (after "Show on the model" or a zoom).
 */
export function FindingMarks({ bodies }: { bodies: BodyModel[] }) {
  const shown = useStudio((s) => s.checkOpen || s.printability);
  const findings = useStudio((s) => s.printCheck?.result.findings);
  const marks = useMemo(() => {
    if (!shown || !findings) return [];
    const numbers = markNumbers(findings);
    return findings.flatMap((finding, i) => {
      const number = numbers[i];
      const at = number ? markPoint(finding, bodies) : null;
      return number && at ? [{ number, at, severity: finding.severity }] : [];
    });
  }, [shown, findings, bodies]);
  const open = useStudio((s) => s.checkOpen);
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const camera = useThree((state) => state.camera) as PerspectiveCamera | OrthographicCamera;
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!open || !controls || marks.length === 0) return;
    const clear = () => {
      // The popover hangs from the title bar's chip (print/PrintCheckChip.tsx), over the view.
      const cover = document.querySelector('[data-testid="print-check-panel"]')?.getBoundingClientRect();
      if (!cover) return;
      const view = canvas.getBoundingClientRect();
      const points = marks.map((mark) => {
        const p = new Vector3(...mark.at).project(camera);
        return { x: view.left + ((p.x + 1) / 2) * view.width, y: view.top + ((1 - p.y) / 2) * view.height };
      });
      // 36 px: the mark's disc (24 px and its rim) stands clear of the popover's edge, not against it (W6b review).
      const shift = clearShift(points, view, cover, 36);
      if (!shift || Math.hypot(shift.x, shift.y) < 2) return;
      // World units per CSS pixel at the marks' depth: a slide of the camera moves them by that much.
      const middle = marks.reduce((sum, mark) => sum.add(new Vector3(...mark.at)), new Vector3()).divideScalar(marks.length);
      const depth = -middle.applyMatrix4(camera.matrixWorldInverse).z;
      const perPixel = 'isPerspectiveCamera' in camera ? (2 * depth * Math.tan((camera.fov * Math.PI) / 360)) / camera.zoom / view.height : (camera.top - camera.bottom) / camera.zoom / view.height;
      void controls.truck(-shift.x * perPixel, -shift.y * perPixel, animateCamera());
    };
    // Two frames: the popover has its place and the marks theirs.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(clear);
    });
    controls.addEventListener('sleep', clear);
    return () => {
      cancelAnimationFrame(frame);
      controls.removeEventListener('sleep', clear);
    };
  }, [open, controls, camera, canvas, marks]);
  // As the note pins: drei's Html joins the canvas's parent one frame after the scene's first render.
  const [attached, setAttached] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setAttached(true);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);
  if (!attached) return null;
  return (
    <>
      {marks.map((mark) => (
        // Under the view's panels (legend, section, cube): a mark behind one stays hidden rather than covering its text (W6 review).
        <Html key={mark.number} position={mark.at} zIndexRange={[0, 0]} style={{ pointerEvents: 'none' }}>
          <span className="absolute -translate-x-1/2 -translate-y-1/2" data-testid="finding-mark" data-number={mark.number}>
            <FindingNumber number={mark.number} severity={mark.severity} pin />
          </span>
        </Html>
      ))}
    </>
  );
}
