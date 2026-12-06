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
