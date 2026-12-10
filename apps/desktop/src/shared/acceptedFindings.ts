import { z } from 'zod';

/**
 * Findings of the print check the assistant marked as not applicable (Manuel, 2026-12-10): one it cannot fix, or that is
 * so on purpose, with its reason. They leave the count and the light, stay listed with the reason, the user can take each
 * back, and they are kept with the project (`accepted-findings.json`).
 *
 * A finding is matched by what it is about, not by its numbers: its kind, its severity and its subjects (the bodies it
 * names, or the feature or joint). A warning accepted for "Deckel" stays accepted when the wall there gets 0.1 mm thinner,
 * and a finding that also names a body nobody accepted it for comes back whole.
 */
export const acceptedFindingSchema = z
  .object({
    kind: z.string().min(1).max(40),
    severity: z.enum(['block', 'warn']),
    subjects: z.array(z.string().min(1).max(200)).min(1).max(40),
    reason: z.string().trim().min(1).max(300),
  })
  .strict();
export type AcceptedFinding = z.infer<typeof acceptedFindingSchema>;
export const acceptedFindingsSchema = z.array(acceptedFindingSchema).max(100);

export const ACCEPTED_FINDINGS_FILE = 'accepted-findings.json';

/** What every finding of the check has, in the geometry package's form and in the report's. */
interface AnyFinding {
  kind: string;
  severity: 'block' | 'warn';
}

/** The kind, with the variant that makes it another finding (a floor is no wall, a rolled back feature no suppressed one). */
function kindOf(finding: AnyFinding): string {
  const own = finding as AnyFinding & { floor?: boolean; rolledBack?: boolean; inPlace?: boolean };
  return `${finding.kind}${own.floor ? '.floor' : ''}${own.rolledBack ? '.rolledBack' : ''}${own.inPlace ? '.inPlace' : ''}`;
}

/** What the finding is about: the bodies it names, else its feature, joint or features. */
export function subjectsOf(finding: AnyFinding): string[] {
  const own = finding as AnyFinding & { body?: unknown; bodies?: unknown; places?: unknown; feature?: unknown; joint?: unknown; features?: unknown };
  const names = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value !== '') names.add(value);
    else if (value && typeof value === 'object' && 'body' in value) add(value.body);
  };
  add(own.body);
  if (Array.isArray(own.bodies)) own.bodies.forEach(add);
  if (Array.isArray(own.places)) own.places.forEach(add);
  add(own.joint);
  add(own.feature);
  if (Array.isArray(own.features)) own.features.forEach(add);
  return [...names].sort();
}

/** The id the assistant names a finding by: readable, and the same for the same finding in every check. */
export function findingId(finding: AnyFinding): string {
  return `${kindOf(finding)}/${finding.severity}: ${subjectsOf(finding).join(', ')}`;
}

/** The entry that accepts this finding as it is now. */
export function acceptedOf(finding: AnyFinding, reason: string): AcceptedFinding {
  return { kind: kindOf(finding), severity: finding.severity, subjects: subjectsOf(finding).slice(0, 40), reason };
}

/** The entries that together cover every subject of the finding; none when one subject is not covered. */
function covering(finding: AnyFinding, accepted: readonly AcceptedFinding[]): AcceptedFinding[] {
  const kind = kindOf(finding);
  const subjects = subjectsOf(finding);
  const same = accepted.filter((entry) => entry.kind === kind && entry.severity === finding.severity);
  const by = subjects.map((subject) => same.find((entry) => entry.subjects.includes(subject)));
  if (subjects.length === 0 || by.some((entry) => entry === undefined)) return [];
  return [...new Set(by as AcceptedFinding[])];
}

/** The check without the accepted findings, its status from those left; the accepted ones apart, with their reasons. */
export function apartAccepted<F extends AnyFinding>(findings: readonly F[], accepted: readonly AcceptedFinding[]): { open: F[]; status: 'ready' | 'warn' | 'block'; accepted: { finding: F; reasons: AcceptedFinding[] }[] } {
  const open: F[] = [];
  const apart: { finding: F; reasons: AcceptedFinding[] }[] = [];
  for (const finding of findings) {
    const reasons = covering(finding, accepted);
    if (reasons.length > 0) apart.push({ finding, reasons });
    else open.push(finding);
  }
  const status = open.some((finding) => finding.severity === 'block') ? 'block' : open.length > 0 ? 'warn' : 'ready';
  return { open, status, accepted: apart };
}
