import { Html } from '@react-three/drei';
import { useEffect, useMemo, useState } from 'react';

import { FindingNumber } from '../print/FindingNumber';
import { markNumbers } from '../print/findingPlaces';
import { useStudio, type BodyModel } from '../state/store';
import { markPoint } from './markPoint';

/**
 * The findings of the print check as numbered marks on the model (W6; target picture review of `druckpruefung.webp`:
 * finding and place found by one number). They stand while the check's popover is open or the printability colours
 * are on, in the finding's tone, and are only looked at: the popover's "Show on the model" moves the camera.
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
