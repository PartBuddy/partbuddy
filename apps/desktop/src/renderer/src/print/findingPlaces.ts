import type { PrintFinding } from '@partbuddy/geometry';

/** A finding with a place on the model: its faces, or at least the box around it. */
export function placeOf(finding: PrintFinding): Extract<PrintFinding, { places: unknown }> | null {
  if (!('places' in finding)) return null;
  return finding.box || finding.places.some((place) => place.faces.length > 0) ? finding : null;
}

/** The mark number of each finding: counted over the findings with a place, null for the others (W6). */
export function markNumbers(findings: readonly PrintFinding[]): (number | null)[] {
  let count = 0;
  return findings.map((finding) => (placeOf(finding) ? (count += 1) : null));
}

/**
 * The bodies a finding names, for "Show on the part" without a place (Manuel 2026-12-07): the size of a body, bodies apart
 * or fused, and the like. None for bodies without faces: there is nothing in the view to frame.
 */
export function bodiesOf(finding: PrintFinding): string[] {
  if (finding.kind === 'size') return [finding.body];
  if (finding.kind === 'noFaces') return [];
  if (finding.kind === 'sharpEdge') return finding.bodies.map((body) => body.body);
  if ('bodies' in finding && Array.isArray(finding.bodies)) return finding.bodies;
  return 'places' in finding ? [...new Set(finding.places.map((place) => place.body))] : [];
}
