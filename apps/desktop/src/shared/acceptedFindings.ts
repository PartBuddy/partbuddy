import { z } from 'zod';

/**
 * Findings of the print check the assistant marked as not applicable (Manuel, 2026-12-10): one it cannot fix, or that is
 * so on purpose, with its reason. They leave the count and the light, stay listed with the reason, the user can take each
 * back, and they are kept with the project (`accepted-findings.json`).
 *
 * A finding is matched by what it is about, not by its numbers: its kind, its severity and its subjects (the bodies it
 * names, or the feature or joint). A finding that also names a body nobody accepted it for comes back whole.
 *
 * Only warnings (Manuel, 2026-12-12): a finding that blocks printing is never left out, and one that gets worse than it was
 * when accepted (`worst`) counts again. In a night run a wall accepted at 0.5 mm stayed accepted at 0.1 mm. Assumed sizes
 * are never left out either: only the user confirms them (2026-12-31).
 */
export const acceptedFindingSchema = z
  .object({
    kind: z.string().min(1).max(40),
    severity: z.enum(['block', 'warn']),
    subjects: z.array(z.string().min(1).max(200)).min(1).max(40),
    reason: z.string().trim().min(1).max(300),
    /** How bad it was when accepted, larger is worse ({@link badness}); for the kinds that have such a number. */
    worst: z.number().optional(),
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

/** The kind, with the variant that makes it another finding (a floor is no wall, a rolled back feature no suppressed one, a lying boss no standing arm). */
function kindOf(finding: AnyFinding): string {
  const own = finding as AnyFinding & { floor?: boolean; rolledBack?: boolean; inPlace?: boolean; load?: string };
  return `${finding.kind}${own.floor ? '.floor' : ''}${own.rolledBack ? '.rolledBack' : ''}${own.inPlace ? '.inPlace' : ''}${finding.kind === 'layerLoad' && own.load ? `.${own.load}` : ''}`;
}

/** What the finding is about: the bodies it names, else its feature, joint or features. */
export function subjectsOf(finding: AnyFinding): string[] {
  const own = finding as AnyFinding & { body?: unknown; bodies?: unknown; places?: unknown; feature?: unknown; joint?: unknown; features?: unknown; parameters?: unknown };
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
  if (Array.isArray(own.parameters)) own.parameters.forEach((parameter: { name?: unknown }) => {
    add(parameter.name);
  });
  return [...names].sort();
}

/** How bad the finding is, larger is worse: for the kinds with one number that grows or shrinks with the trouble. */
function badness(finding: AnyFinding): number | undefined {
  const own = finding as AnyFinding & Partial<Record<'thickness' | 'diameter' | 'gap' | 'area' | 'volume' | 'angle', number>>;
  const less = (value: number | undefined) => (value === undefined ? undefined : -value);
  switch (finding.kind) {
    case 'thinWall':
    case 'shellCorner':
      return less(own.thickness);
    case 'smallHole':
    case 'thinPin':
      return less(own.diameter);
    case 'narrowGap':
    case 'tight':
      return less(own.gap);
    case 'contact':
      return less(own.area);
    case 'overhang':
    case 'roundBedEdge':
    case 'shallowSlope':
      return own.area;
    case 'overlap':
      return own.volume;
    case 'layerLoad':
      return own.angle;
    default:
      return undefined;
  }
}

/** Whether the finding is no worse than when the entry accepted it; a little slack, so the check's rounding does not bring it back. */
function noWorse(finding: AnyFinding, entry: AcceptedFinding): boolean {
  const now = badness(finding);
  if (now === undefined) return true;
  // An entry from before `worst` (2026-12-10 to 12) does not hold a finding that has a number: marked again, it gets one.
  return entry.worst !== undefined && now <= entry.worst + Math.abs(entry.worst) * 0.02 + 0.005;
}

/** The id the assistant names a finding by: readable, and the same for the same finding in every check. */
export function findingId(finding: AnyFinding): string {
  return `${kindOf(finding)}/${finding.severity}: ${subjectsOf(finding).join(', ')}`;
}

/** The entry that accepts this finding as it is now. */
export function acceptedOf(finding: AnyFinding, reason: string): AcceptedFinding {
  const worst = badness(finding);
  return { kind: kindOf(finding), severity: finding.severity, subjects: subjectsOf(finding).slice(0, 40), reason, ...(worst === undefined ? {} : { worst }) };
}

/** Whether the finding may be left out at all: not one that blocks printing, nor assumed sizes, which only the user confirms. */
export const canAccept = (finding: AnyFinding): boolean => finding.severity !== 'block' && finding.kind !== 'assumed';

/** The entries that together cover every subject of the finding; none when one subject is not covered, or it cannot be accepted. */
function covering(finding: AnyFinding, accepted: readonly AcceptedFinding[]): AcceptedFinding[] {
  if (!canAccept(finding)) return [];
  const kind = kindOf(finding);
  const subjects = subjectsOf(finding);
  const same = accepted.filter((entry) => entry.kind === kind && entry.severity === finding.severity && noWorse(finding, entry));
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
