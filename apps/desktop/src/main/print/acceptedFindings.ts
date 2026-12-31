import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import { ACCEPTED_FINDINGS_FILE, acceptedFindingsSchema, acceptedOf, findingId, type AcceptedFinding } from '../../shared/acceptedFindings';
import type { PrintCheckReport } from '../../shared/contract';
import type { ToolResult, UpstreamTool, UpstreamTools } from '../agents/gateProxy';

type Finding = PrintCheckReport['findings'][number];

const same = (a: Omit<AcceptedFinding, 'reason'>, b: Omit<AcceptedFinding, 'reason'>) =>
  a.kind === b.kind && a.severity === b.severity && a.subjects.length === b.subjects.length && a.subjects.every((subject, i) => b.subjects[i] === subject);

/**
 * The findings marked as not applicable for the open design (shared/acceptedFindings.ts): in `accepted-findings.json`
 * of its project folder, or here for that design while it has none, like the print faces (assembly.ts).
 */
export class AcceptedKeeper {
  private loose: { documentId: string | null; list: AcceptedFinding[] } = { documentId: null, list: [] };

  constructor(
    private readonly options: {
      folder: () => string | null;
      documentId: () => string | null;
      /** Every change, for the light and the check's popover. */
      changed: (list: AcceptedFinding[]) => void;
      log: (line: string) => void;
    },
  ) {}

  now(): AcceptedFinding[] {
    const folder = this.options.folder();
    const loose = this.loose.documentId === this.options.documentId() ? this.loose.list : [];
    if (!folder) return loose;
    const file = join(folder, ACCEPTED_FINDINGS_FILE);
    if (!existsSync(file)) {
      // A design that just got its folder takes along what was accepted before.
      if (loose.length > 0) this.write(folder, loose);
      return loose;
    }
    try {
      const parsed = acceptedFindingsSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (parsed.success) return parsed.data;
      this.options.log(`accepted findings not read: ${parsed.error.issues[0]?.message ?? 'does not match the schema'}`);
    } catch (error) {
      this.options.log(`accepted findings not read: ${(error as Error).message}`);
    }
    return [];
  }

  /** Adds entries; one for the same finding replaces the earlier, the oldest go past 100. */
  accept(entries: readonly AcceptedFinding[]): AcceptedFinding[] {
    const kept = this.now().filter((old) => !entries.some((entry) => same(old, entry)));
    return this.set([...kept, ...entries].slice(-100));
  }

  /** Takes one back (the user, in the check's popover): the finding counts again. */
  take(entry: Omit<AcceptedFinding, 'reason'>): AcceptedFinding[] {
    return this.set(this.now().filter((old) => !same(old, entry)));
  }

  private set(list: AcceptedFinding[]): AcceptedFinding[] {
    const folder = this.options.folder();
    if (folder) this.write(folder, list);
    else this.loose = { documentId: this.options.documentId(), list };
    this.options.changed(list);
    return list;
  }

  private write(folder: string, list: readonly AcceptedFinding[]): void {
    const file = join(folder, ACCEPTED_FINDINGS_FILE);
    writeFileSync(`${file}.tmp`, `${JSON.stringify(acceptedFindingsSchema.parse(list), null, 2)}\n`);
    renameSync(`${file}.tmp`, file);
  }
}

export const ACCEPT_TOOL = 'partbuddy_accept_findings';

const acceptInput = z.object({ findings: z.array(z.object({ id: z.string().min(1).max(600), reason: z.string().trim().min(1).max(300) }).strict()).max(40) }).strict();

const acceptTool: UpstreamTool = {
  name: ACCEPT_TOOL,
  description:
    'Mark findings of the ready-to-print check as not applicable: one you cannot fix with the tools, or that is so on purpose ' +
    '(the user asked for it, it does not matter for this part, a bought part takes its place). Each leaves the count and the ' +
    'light, the user sees it with your reason and can take it back; it stays with the project, and counts again once it gets worse. ' +
    'Only warnings: a finding that blocks printing cannot be marked, nor one of assumed sizes, which only the user confirms. Never mark one you could fix, nor one you have not solved yet ' +
    '("cause not found", "still open", "check later"): leave that open and tell the user. ' +
    'Ids come with the open findings PartBuddy lists; with an empty list it answers the open findings and their ids. Changes nothing in the design.',
  inputSchema: {
    type: 'object',
    properties: {
      findings: {
        type: 'array',
        maxItems: 40,
        items: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'The finding\'s id exactly as PartBuddy lists it, e.g. "overhang/warn: Deckel".' },
            reason: { type: 'string', maxLength: 300, description: 'One short line for the user in their language, why it stays.' },
          },
          required: ['id', 'reason'],
          additionalProperties: false,
        },
      },
    },
    required: ['findings'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};

const listOf = (findings: readonly Finding[]) => (findings.length === 0 ? 'The check has no open findings.' : `Open findings: ${findings.map((finding) => JSON.stringify(findingId(finding))).join(', ')}.`);

/**
 * The upstream tools plus `partbuddy_accept_findings`. `open` gives the open findings of the settled check of the design
 * as it is now (null while there is none), so only a finding the check really has is marked.
 */
export function withAcceptTool(upstream: UpstreamTools, open: () => Promise<readonly Finding[] | null>, keeper: Pick<AcceptedKeeper, 'accept'>, log: (line: string) => void): UpstreamTools {
  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), acceptTool],
    callTool: async (name, args, callId): Promise<ToolResult> => {
      if (name !== ACCEPT_TOOL) return upstream.callTool(name, args, callId);
      const parsed = acceptInput.safeParse(args);
      if (!parsed.success) return { content: [{ type: 'text', text: `Invalid ${ACCEPT_TOOL} input: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`.slice(0, 500) }], isError: true };
      const findings = await open();
      if (!findings) return { content: [{ type: 'text', text: 'The ready-to-print check of the design as it is now is not there yet; call partbuddy_view, then mark again.' }], isError: true };
      const byId = new Map(findings.map((finding) => [findingId(finding), finding]));
      const unknown = parsed.data.findings.filter((item) => !byId.has(item.id)).map((item) => item.id);
      if (unknown.length > 0) return { content: [{ type: 'text', text: `No open finding ${unknown.map((id) => JSON.stringify(id)).join(', ')}; nothing marked. ${listOf(findings)}`.slice(0, 4000) }], isError: true };
      const blocking = parsed.data.findings.filter((item) => byId.get(item.id)?.severity === 'block').map((item) => item.id);
      const assumed = parsed.data.findings.filter((item) => byId.get(item.id)?.kind === 'assumed').map((item) => item.id);
      if (blocking.length > 0) return { content: [{ type: 'text', text: `${blocking.map((id) => JSON.stringify(id)).join(', ')} ${blocking.length === 1 ? 'blocks' : 'block'} printing and cannot be marked; nothing marked. Fix it, or tell the user why it stays.`.slice(0, 4000) }], isError: true };
      if (assumed.length > 0) return { content: [{ type: 'text', text: 'Assumed sizes cannot be marked as not applicable; nothing marked. Only the user confirms them in the print check, or measures them.' }], isError: true };
      if (parsed.data.findings.length === 0) return { content: [{ type: 'text', text: listOf(findings).slice(0, 4000) }] };
      const entries = parsed.data.findings.flatMap((item) => {
        const finding = byId.get(item.id);
        return finding ? [acceptedOf(finding, item.reason)] : [];
      });
      keeper.accept(entries);
      log(`the assistant marked findings as not applicable: ${parsed.data.findings.map((item) => `${item.id} (${item.reason})`).join('; ')}`.slice(0, 1000));
      return { content: [{ type: 'text', text: `Marked ${String(entries.length)} as not applicable; they leave the count, and the user sees them with your reason.` }] };
    },
  };
}
