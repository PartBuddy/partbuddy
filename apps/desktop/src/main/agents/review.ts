import type { AgentEvent } from '../../shared/contract';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';
import { ACCEPT_TOOL } from '../print/acceptedFindings';
import { ASK_TOOL, PLAN_TOOL } from './questions';
import { VIEW_TOOL } from './viewContext';

/**
 * The review before "done" (Manuel, 2026-11-14): a turn that changed the design does not end as done until the model
 * called `partbuddy_review` after its last change. The tool answers the view, the latest ready-to-print check, three
 * pictures where the route shows pictures (Claude Code) and a short checklist. A model that ends without it is sent
 * back once with {@link REVIEW_PROMPT} by its route (agentService.ts for Claude Code, chatgptAgent.ts and localAgent.ts
 * for the own loop); if it ends without it again, the turn ends and the log says so.
 */

export const REVIEW_TOOL = 'partbuddy_review';

/** The checklist, in the order that counts: function, strength, looks, print time. */
export const REVIEW_CHECKLIST = [
  'Review checklist, in this order:',
  '1. Function and fit: does the part do its job; do mating parts fit, with their clearances; can it be put together and used?',
  '2. Strength: does the load run along the layers, not across them; are inner corners rounded; no thin cantilevers or walls?',
  '3. Looks: the same edge treatment throughout; symmetric and aligned where it should be; no stray faces or tiny steps; visible faces clean.',
  '4. Print time and material: a shell instead of a solid block, no needless height or detail.',
  'Fix what you find now. What you leave as it is, tell the user in one line each.',
].join('\n');

/** Sent as the next message when the model ended a changing turn without the review. Free of the test double's scene words. */
export const REVIEW_PROMPT =
  `[PartBuddy: you changed the design in this turn and ended without ${REVIEW_TOOL}. Call ${REVIEW_TOOL} now, go through its checklist, ` +
  'fix what it finds or name it, then answer the user in one or two lines.]';

/** A finding of the check as the model reads it: its id for {@link ACCEPT_TOOL} and the line of the check's note. */
export interface OpenFinding {
  id: string;
  text: string;
  /** The sizes a finding of assumed ones names. */
  assumed?: string[];
}

/**
 * How often a changing turn goes back for the check's open findings (Manuel, 2026-12-10: the assistant works them off
 * without the user asking). Each is a whole further round, and a round that leaves the same findings ends them early.
 */
export const MAX_FINDING_ROUNDS = 2;

/**
 * How long the end of a changing turn waits for a check still running: sending the model back to fetch it costs a whole
 * round. The answer's words stand in the chat by then, so the wait only holds back the end of the turn.
 */
export const SETTLE_WAIT_MS = 5000;

/** The open findings, to be fixed or marked as not applicable in this turn; null while the check of the last change runs. */
export function findingsPrompt(open: readonly OpenFinding[] | null, known = ''): string {
  const how =
    'fix each one you can. One you cannot fix, or that is so on purpose (the user asked for it, it does not matter for this part), ' +
    `mark with ${ACCEPT_TOOL}: its id and one short line why, in the user's language; it leaves the count and the user can take it back. ` +
    'Only warnings can be marked, never one that blocks printing, and it counts again once it gets worse. ' +
    'Never mark one you could fix, nor one you have not solved yet ("cause not found", "still open"): leave that open and say so. ' +
    'Never take away a feature to clear a finding (a recess, hole, mount or anything the user asked for): ' +
    'reshape it so it prints, for example a cone or chamfer instead of a flat overhang, or mark the finding. ' +
    'Then answer the user in one or two lines.';
  if (open === null) return `[PartBuddy: the ready-to-print check of your last change is not finished. Call partbuddy_view for it; then, without waiting for the user, ${how}${known}]`;
  return [
    `[PartBuddy: the ready-to-print check still has ${String(open.length)} open ${open.length === 1 ? 'finding' : 'findings'}. Work through ${open.length === 1 ? 'it' : 'them'} now, the user does not have to ask: ${how}${known}`,
    ...open.map((finding) => `- id ${JSON.stringify(finding.id)}: ${finding.text.replace(/^- /, '')}`),
  ].join('\n') + ']';
}

/** The answer of a second review with nothing changed since the first. */
export const SAME_STATE = `Nothing changed since your last ${REVIEW_TOOL} in this turn; its findings still hold.`;

/** Added to the role prompt of every route. */
export const REVIEW_GUIDANCE =
  `When the ready-to-print check after your last change of a turn still has findings, call ${REVIEW_TOOL} once before you ` +
  'call the part done and go through its checklist; PartBuddy sends you back when you skip it. A clean check, a single ' +
  'parameter change, undo and redo need none (issue 446: each review is a whole further round).';

/** The views of the review's pictures: straight on, from above, and at an angle. */
const VIEWS = ['front', 'top', 'iso'] as const;

/** Changes that need no review: they bring back a state or move one value (the check comes with their answer anyway). */
const LIGHT = new Set(['undo', 'redo']);

const reviewTool: UpstreamTool = {
  name: REVIEW_TOOL,
  description:
    'Look at the finished part before you tell the user it is done: answers what the view shows, the latest ' +
    'ready-to-print check, pictures from three views where this route shows pictures, and the review checklist. ' +
    'Call it after your last change of a turn; it changes nothing.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
};

/** What a route asks at the end of a turn the model finished. */
export interface TurnReview {
  /** Waits a moment for the check of the turn's last change; asked before `due`. Ends at once when the turn is `stopped`. */
  settled(stopped: () => boolean): Promise<void>;
  /** The message to send the model back with, once per turn, or null: the turn may end. */
  due(): string | null;
  /** The turn ends well, still busy: PartBuddy finishes what it took over from the model. */
  ended(): Promise<void>;
}

export class Review implements TurnReview {
  /** Changes since the last review that need one. */
  private changes = 0;
  /** `set_parameter` calls since the last review: one alone is the cheap path. */
  private parameters = 0;
  /** A review ran and nothing changed since. */
  private reviewed = false;
  /** This turn already sent the model back once. */
  private sentBack = false;
  /** This turn changed the design: only then are its open findings worked off. */
  private touched = false;
  /** The check did not come in time once in this turn: it is not waited for again. */
  private waitedOut = false;
  /** Rounds this turn went back for open findings, and the ids it went back with last. */
  private findingRounds = 0;
  private lastOpen: string | null = null;
  /** Assumed sizes this conversation went back for: only the user settles one, so a further round for it brings nothing. */
  private readonly assumedTold = new Set<string>();

  constructor(
    private readonly log: (line: string) => void,
    /**
     * Whether to render pictures: the route shows them from a tool answer (Claude Code; the own loops drop them, loop.ts)
     * and SolidCraft runs headless, since `screenshot {view}` turns a connected window's camera (0.41.0 tool schema).
     */
    private readonly pictures: () => boolean = () => false,
    /** The test doubles of the E2E tests never review (PARTBUDDY_FINAL_REVIEW=0, e2e/launch.ts). */
    private readonly enabled: boolean = process.env.PARTBUDDY_FINAL_REVIEW !== '0',
    /** Shows the review in the chat: that it ran with its pictures, or the send-back and the end without it. */
    private readonly emit: (event: AgentEvent) => void = () => undefined,
    /**
     * Whether the check of the design as it is now has findings, or is not there yet (Manuel, 2026-11-15, issue #446):
     * a turn whose check is clean ends without the send-back, which costs a whole further round.
     */
    private readonly findings: () => boolean = () => true,
    /** The check's open findings of the design as it is now (accepted ones left out), null while it is not settled. */
    private readonly open: () => readonly OpenFinding[] | null = () => [],
    /** What PartBuddy does itself once the turn is over (standing.ts). */
    readonly ended: () => Promise<void> = () => Promise.resolve(),
    /** What the user has answered in this conversation (questions.ts), so the round does not ask it again. */
    private readonly known: () => string = () => '',
  ) {}

  /** A new message from the user: what earlier turns changed no longer asks for a review. */
  newTurn(): void {
    this.forget();
    this.sentBack = false;
    this.touched = false;
    this.waitedOut = false;
    this.findingRounds = 0;
    this.lastOpen = null;
  }

  /** Another conversation starts: it has not been told of any assumed size. */
  clear(): void {
    this.assumedTold.clear();
  }

  /** The model works on after a send-back, without a new word from the user. */
  get again(): boolean {
    return this.sentBack;
  }

  tools(upstream: UpstreamTools): UpstreamTools {
    return {
      instructions: () => upstream.instructions(),
      listTools: async () => [...(await upstream.listTools()), reviewTool],
      callTool: async (name, args, callId) => {
        if (name === REVIEW_TOOL) return this.answer(upstream);
        const result = await upstream.callTool(name, args, callId);
        // A question or plan ends the turn waiting for the user; the part is not called done.
        if ((name === ASK_TOOL || name === PLAN_TOOL) && result.isError !== true) {
          this.forget();
          this.touched = false;
        }
        return result;
      },
    };
  }

  /**
   * A call that left another design behind, as the work log tells it (workLog.ts `designChanged`): reads through
   * `execute` (view.*, inspect.*), refused calls and trials that were taken back never come here.
   */
  changed(name: string): void {
    this.reviewed = false;
    this.touched = true;
    if (LIGHT.has(name)) return;
    if (name === 'set_parameter') this.parameters += 1;
    else this.changes += 1;
  }

  async settled(stopped: () => boolean): Promise<void> {
    if (!this.enabled || !this.touched || this.waitedOut || this.findingRounds >= MAX_FINDING_ROUNDS) return;
    const until = Date.now() + SETTLE_WAIT_MS;
    while (this.open() === null && !stopped()) {
      if (Date.now() >= until) {
        this.waitedOut = true;
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  due(): string | null {
    if (!this.enabled) return null;
    if (this.owed() && !this.sentBack) {
      this.sentBack = true;
      this.log(`the assistant ended a changing turn without ${REVIEW_TOOL}; it is sent back once`);
      this.emit({ type: 'review', outcome: 'sentBack', pictures: [] });
      // The open findings go along, so the review and working them off take one round.
      const findings = this.findingsDue();
      return findings ? `${REVIEW_PROMPT}\n${findings}` : REVIEW_PROMPT;
    }
    if (this.owed()) {
      // Changes of a round for the findings need no review of their own: the check of each came with its answer.
      if (this.findingRounds === 0) {
        this.log(`the assistant ended a changing turn without ${REVIEW_TOOL} although it was sent back once; the turn ends without it`);
        this.emit({ type: 'review', outcome: 'skipped', pictures: [] });
      }
      this.forget();
    }
    const findings = this.findingsDue();
    if (findings) this.emit({ type: 'review', outcome: 'findings', pictures: [] });
    return findings;
  }

  /** The prompt for the open findings of a turn that changed the design, or null: none open, rounds used up, no progress. */
  private findingsDue(): string | null {
    if (!this.touched) return null;
    const open = this.toWorkOff();
    if (open?.length === 0) return null;
    const ids = open ? open.map((finding) => finding.id).join('\n') : null;
    if (this.findingRounds >= MAX_FINDING_ROUNDS) {
      this.log(`the check still has open findings after ${String(MAX_FINDING_ROUNDS)} rounds for them; the turn ends with them`);
      return null;
    }
    if (ids !== null && ids === this.lastOpen) {
      this.log('a round for the open findings left the same ones; the turn ends with them');
      return null;
    }
    this.findingRounds += 1;
    this.lastOpen = ids;
    for (const name of open?.flatMap((finding) => finding.assumed ?? []) ?? []) this.assumedTold.add(name);
    this.sentBack = true;
    this.log(`the assistant is sent back for ${open ? String(open.length) : 'the'} open findings of the check (round ${String(this.findingRounds)})`);
    return findingsPrompt(open, this.known());
  }

  /** The open findings without the assumed sizes the model was told of in this conversation. */
  private toWorkOff(): readonly OpenFinding[] | null {
    return this.open()?.filter(({ assumed }) => !assumed?.every((name) => this.assumedTold.has(name))) ?? null;
  }

  private owed(): boolean {
    if (!(this.changes > 0 || this.parameters > 1) || !this.findings()) return false;
    // With nothing open but sizes it was told of, the check counts as clean.
    return !this.open()?.length || this.toWorkOff()?.length !== 0;
  }

  private forget(): void {
    this.changes = 0;
    this.parameters = 0;
    this.reviewed = false;
  }

  private async answer(upstream: UpstreamTools): Promise<ToolResult> {
    if (this.reviewed) return { content: [{ type: 'text', text: SAME_STATE }] };
    this.forget();
    this.reviewed = true;
    const content: ToolResult['content'] = [];
    const pictures: Extract<AgentEvent, { type: 'review' }>['pictures'] = [];
    try {
      content.push(...(await upstream.callTool(VIEW_TOOL, {})).content);
    } catch (error) {
      this.log(`${REVIEW_TOOL}: the view could not be read: ${(error as Error).message}`);
      content.push({ type: 'text', text: '[PartBuddy: the view could not be read; inspect the design yourself.]' });
    }
    if (this.pictures()) {
      for (const view of VIEWS) {
        try {
          const shot = await upstream.callTool('screenshot', { view, width: 640, height: 480 });
          const images = shot.isError === true ? [] : shot.content.filter((part) => part.type === 'image');
          if (images.length === 0) throw new Error(shot.content.map((part) => (typeof part.text === 'string' ? part.text : part.type)).join(' ').slice(0, 200));
          content.push({ type: 'text', text: `The part from ${view}:` }, ...images);
          const [image] = images;
          const mime = typeof image?.mimeType === 'string' && /^image\/[a-z0-9.+-]+$/.test(image.mimeType) ? image.mimeType : 'image/png';
          if (image && typeof image.data === 'string') pictures.push({ view, src: `data:${mime};base64,${image.data}` });
        } catch (error) {
          this.log(`${REVIEW_TOOL}: no ${view} picture: ${(error as Error).message}`);
          content.push({ type: 'text', text: `[PartBuddy: the ${view} picture could not be rendered.]` });
        }
      }
    }
    content.push({ type: 'text', text: REVIEW_CHECKLIST });
    // Pictures were due and none came: the chat says so instead of the words of a route without pictures.
    this.emit({ type: 'review', outcome: 'reviewed', pictures, ...(this.pictures() && pictures.length === 0 ? { picturesFailed: true as const } : {}) });
    return { content };
  }
}
