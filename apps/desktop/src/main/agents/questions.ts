import { z } from 'zod';

import { placeWishSchema, type MeasurePlaceOn, type PlaceWishOf } from '../../shared/measurePlace';
import { parameterNameSchema, type AgentEvent, type AgentQuestion, type MessageAnswer, type StoredChatItem } from '../../shared/contract';
import { STANDARD_TOPICS } from '../../shared/standards';
import { ASSEMBLY_TOOL } from './assemblyTool';
import { DESIGN_TOOL } from './designTool';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';
import { STANDARD_TOOL } from './standardTool';
import { bodiesInView, VIEW_TOOL } from './viewContext';
import { changesDesign } from './workLog';

/**
 * Questions and plans as cards in the chat (M2a): the model calls `partbuddy_ask` or
 * `partbuddy_plan`, PartBuddy shows a card with buttons and the call returns at once. The answer
 * comes as the user's next message. Until then every tool that may change the design is refused,
 * so the model cannot build past an open question, whatever it decides. Nothing waits inside a
 * tool call: no time-outs, Stop keeps working, and all assistant routes behave alike.
 *
 * The flow is held in code, not only asked for (audit W41, R13, R14): a plan answered with Change or
 * Cancel keeps the design locked for the turn that answers it (the next message frees it, so the user
 * never depends on the model; review of BC-18, S2), and a new part (a design without bodies) is built
 * only after a plan got Go in this conversation.
 */

export const ASK_TOOL = 'partbuddy_ask';
export const PLAN_TOOL = 'partbuddy_plan';

const optionInput = z.object({ label: z.string().trim().min(1).max(60), detail: z.string().trim().max(200).optional(), recommended: z.boolean().optional() }).strict();
/** Refusal of a single-choice question with more than one answer marked (audit R44): the card preselects them all. */
export const ONE_RECOMMENDED = 'mark at most one answer as recommended, or set multiSelect when several can apply';
/** Refusal of a question with both kinds of answer or none. */
export const OPTIONS_OR_MEASURES = 'give each question either options (answers to pick) or measures (sizes the user measures)';
/** Refusal of a sheet that would set an angle, or one parameter twice. */
export const PARAMETER_IN_MM = 'parameter only for a size in mm, and each parameter for one size only';
const measureInput = z
  .object({ label: z.string().trim().min(1).max(60), how: z.string().trim().min(1).max(200), unit: z.string().trim().min(1).max(8).optional(), parameter: parameterNameSchema.optional(), place: placeWishSchema.optional() })
  .strict()
  .refine((measure) => measure.parameter === undefined || (measure.unit ?? 'mm') === 'mm', { error: PARAMETER_IN_MM });
const questionInput = z
  .object({
    header: z.string().trim().max(24).optional(),
    question: z.string().trim().min(1).max(500),
    options: z.array(optionInput).min(2).max(5).optional(),
    measures: z.array(measureInput).min(1).max(8).optional(),
    multiSelect: z.boolean().optional(),
  })
  .strict()
  .refine((entry) => (entry.options === undefined) !== (entry.measures === undefined), { error: OPTIONS_OR_MEASURES })
  .refine((entry) => entry.multiSelect === true || (entry.options ?? []).filter((option) => option.recommended === true).length <= 1, { error: ONE_RECOMMENDED });
const askInput = z
  .object({ questions: z.array(questionInput).min(1).max(4) })
  .strict()
  .refine(({ questions }) => {
    const names = questions.flatMap((entry) => (entry.measures ?? []).flatMap((measure) => measure.parameter ?? []));
    return new Set(names).size === names.length;
  }, { error: PARAMETER_IN_MM });

const planInput = z
  .object({
    summary: z.string().trim().min(1).max(300),
    name: z.string().trim().min(1).max(60).optional(),
    steps: z.array(z.string().trim().min(1).max(200)).min(1).max(12),
    standards: z.array(z.enum(STANDARD_TOPICS)).max(STANDARD_TOPICS.length).optional(),
  })
  .strict();

/**
 * A plan as a small model may send it, fitted instead of refused (review of BC-18, S3): a new part waits for a plan,
 * so a plan must not fail on its form. Steps as one text become lines, over-long texts are cut, unknown keys and
 * standards are dropped, a missing summary or step is taken from the other. Only a plan without any text is refused.
 * shortcut: a cut text may end mid-word on the card; the card is the user's to change.
 */
export function fitPlan(args: Record<string, unknown>): Record<string, unknown> {
  const cut = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max).trim() : '');
  const given: unknown[] = typeof args.steps === 'string' ? args.steps.split(/\r?\n/) : Array.isArray(args.steps) ? args.steps : [];
  let steps = given.map((step) => cut(step, 200)).filter((step) => step !== '').slice(0, 12);
  const summary = cut(args.summary, 300) || steps[0] || '';
  if (steps.length === 0 && summary) steps = [summary.slice(0, 200)];
  const name = cut(args.name, 60);
  const standards = Array.isArray(args.standards) ? [...new Set(args.standards.filter((topic): topic is string => (STANDARD_TOPICS as readonly unknown[]).includes(topic)))] : [];
  return { summary, steps, ...(name ? { name } : {}), ...(standards.length > 0 ? { standards } : {}) };
}

const askTool: UpstreamTool = {
  name: ASK_TOOL,
  description:
    'Ask the user a round of 1 to 4 questions at once, shown as one card in PartBuddy\'s chat; each question has either ' +
    'options, 2 to 5 answers to pick from and a field for a different answer, or measures. Mark the option you recommend with ' +
    'recommended (it is preselected) and say why in its detail; every option must work as it is, without anything typed. ' +
    'Use multiSelect when several options can apply. For sizes the user has to measure use measures: a sheet with an empty ' +
    'field for each size. Never offer guessed or typical values for them, neither as options nor in the words of the sheet: ' +
    'users confirm those unmeasured. Where the thing is a scan or body in the view, give each measure its place on it. ' +
    // audit R25: true on every route, whether research is on or not.
    'Ask what matters for the part and cannot be settled from the request, the picture, PartBuddy\'s tools or, where you ' +
    'may research, the web (what it attaches to and how, sizes of the objects involved, loads, cables and access, print ' +
    'limits); never ask what you can look up there. After calling it, end your turn ' +
    'without changing the design: the answers are the next message, one line per question.',
  inputSchema: {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        minItems: 1,
        maxItems: 4,
        items: {
          type: 'object',
          properties: {
            header: { type: 'string', maxLength: 24, description: 'A very short title for the question, e.g. "Mounting".' },
            question: { type: 'string', maxLength: 500, description: 'The question, in the language the user writes in.' },
            options: {
              type: 'array',
              minItems: 2,
              maxItems: 5,
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string', maxLength: 60, description: 'The answer as shown, e.g. "3 mm".' },
                  detail: { type: 'string', maxLength: 200, description: 'What this answer means for the part.' },
                  recommended: { type: 'boolean', description: 'True for the answer you recommend; at most one unless multiSelect.' },
                },
                required: ['label'],
                additionalProperties: false,
              },
            },
            measures: {
              type: 'array',
              minItems: 1,
              maxItems: 8,
              description: 'Instead of options: the sizes to measure, all of one object in one question.',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string', maxLength: 60, description: 'The size, e.g. "Outer diameter at the rim".' },
                  how: { type: 'string', maxLength: 200, description: 'Where and how to measure it, so that no other size can be meant, e.g. "Caliper across the outside, at the widest point". No expected value.' },
                  unit: { type: 'string', maxLength: 8, description: 'Default "mm".' },
                  parameter: {
                    type: 'string',
                    maxLength: 100,
                    description:
                      'Name of the length parameter in the design that is exactly this size, e.g. one marked [assumed]: PartBuddy sets it to the measured value. ' +
                      'Leave it out when the parameter adds a clearance or is a formula, and set it yourself after the answer.',
                  },
                  place: {
                    type: 'object',
                    description:
                      'Where the size is on a body or scan in the view: PartBuddy draws it there as a dimension line with its field, so the user measures at the right spot. ' +
                      'Give it whenever the thing to measure is shown there. Either axis, for the whole size along it, or from and to. Take the coordinates from what your tools told you, never guess them; leave place out when you do not know it.',
                    properties: {
                      of: { type: 'string', maxLength: 200, description: 'The body or scan by name.' },
                      axis: { type: 'string', enum: ['x', 'y', 'z'], description: 'The whole size of it along this axis as it lies in the view now, at its outermost points; for a part of it, such as a shaft up to its shoulder, give from and to.' },
                      from: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'Where one jaw of the caliper touches the surface, within 1 to 2 mm.' },
                      to: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'Where the other one touches. The line between both is the direction measured in, so keep the other coordinates alike for a size straight across.' },
                    },
                    required: ['of'],
                    additionalProperties: false,
                  },
                },
                required: ['label', 'how'],
                additionalProperties: false,
              },
            },
            multiSelect: { type: 'boolean', description: 'True when the user may pick several answers.' },
          },
          required: ['question'],
          additionalProperties: false,
        },
      },
    },
    required: ['questions'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};

const planTool: UpstreamTool = {
  name: PLAN_TOOL,
  description:
    'Show the user a short plan before a larger job (a new part, or several features at once), with the buttons Go, ' +
    'Change and Cancel in PartBuddy\'s chat. Small changes need no plan; in a design without bodies PartBuddy builds ' +
    'nothing before the user pressed Go on one. After calling it, end your turn without changing ' +
    'the design: the user\'s decision is the next message. The card names its buttons in the user\'s language, Go reads Build ' +
    '(German: Bauen): call it that in your words to the user, never Go.',
  inputSchema: {
    type: 'object',
    properties: {
      summary: { type: 'string', maxLength: 300, description: 'One sentence: what you will build.' },
      name: {
        type: 'string',
        maxLength: 60,
        description: 'For a new part: a short name for it in the language the user writes in, e.g. "Pi 4 case"; PartBuddy names the project after it.',
      },
      steps: {
        type: 'array',
        minItems: 1,
        maxItems: 12,
        items: { type: 'string', maxLength: 200 },
        description: 'The steps in order, each one line with its key dimensions.',
      },
      standards: {
        type: 'array',
        maxItems: STANDARD_TOPICS.length,
        items: { type: 'string', enum: [...STANDARD_TOPICS] },
        description: `The ${STANDARD_TOOL} topics the part follows; read each one before you name it here.`,
      },
    },
    required: ['summary', 'steps'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};

/**
 * How long answers are (UI upgrade, chat): PartBuddy shows every step, the parameters and the
 * dimensions itself, so the chat needs only what changed and what to decide. Added to the role
 * prompt of every route.
 */
export const ANSWER_GUIDANCE =
  'Keep answers short: two or three sentences on what you built, found or need from the user. PartBuddy already shows ' +
  'every step, the parameters with their values and the dimensions, so do not repeat them as tables, lists or headings; ' +
  'name a parameter when the user may want to change it. Write more only when the user asks for an explanation or a check. ' +
  // audit R26: brevity must not drop what the rule texts and tool answers ask to be said.
  'Never leave out, for the sake of brevity: what does not print or was not checked, a figure that is a range, an ' +
  'estimate or not printed yet, the fit you chose, and the source of a looked-up size. One short line each. ' +
  // Shown as a button above the input (Manuel, 2026-12-04), the line itself hidden.
  'When one next step would clearly help with this part, end with it alone on the last line: "Next: " and the request as ' +
  'the user would type it, in their language, at most ten words. Leave it out when none clearly helps; never slicer settings.';

/**
 * Added to the role prompt of every route; `research` says whether this conversation may search the web (audit R25).
 * Concept, use and function check first: decided 2026-11-06, after a practice phone holder that would not have held the phone.
 */
export const questionGuidance = (research: boolean): string => [
  'For a new part, work like a product designer before you build.',
  `1. Concept: think about how proven products and good printed designs solve this task${research ? ' (look them up)' : ''}.`,
  `Your first ${ASK_TOOL} round offers 2 or 3 such concepts with their trade-offs, your recommendation marked.`,
  '2. Use: ask what decides the design and you cannot know: how it is used (loads, shocks and vibration, how often it is put',
  'on and taken off, buttons, ports, cables, viewing angle), where, and the real sizes of the user\'s own items' +
    (research ? ' (as measures); look up product data instead of asking for it.' : ' and of the products it is for (as measures).'),
  'One round per turn, up to four questions, until nothing that matters is open.',
  // audit R41: the material need not be PLA; how far an arm may bend is FLEX_GUIDANCE's (loop.ts).
  '3. Function check: before the plan, go through the part in use. Is it held securely under those loads, can it be put in',
  'and taken out, does it flex where it must (a snap or a lip needs a thin, long arm; otherwise use a band,',
  'spring, screw or clamp), are levers short and walls strong enough, does it print without supports. Name the main load and',
  'its direction (what pulls, presses or bends the part, and where) and the side the part stands on, so that load runs along',
  'the layers. If the check fails,',
  'change the concept and tell the user why.',
  `Then call ${PLAN_TOOL}, with the function check as its last step, and build only after the user said Go. For several`,
  `features at once, the plan alone is enough. When a dimension or choice that matters is unclear later, ask with ${ASK_TOOL}`,
  'instead of guessing. Small, clear changes need neither.',
].join(' ');

const text = (value: string): ToolResult => ({ content: [{ type: 'text', text: value }] });
const refusal = (value: string): ToolResult => ({ content: [{ type: 'text', text: value }], isError: true });

/** What an open question holds back besides the design: the assembly order and the design rules are the user's to say too (audit W41). */
const HELD_TOOLS = new Set([ASSEMBLY_TOOL, DESIGN_TOOL]);

/** Refusals of a change while the flow says no (audit R13, R14). */
export const NOT_GO = `The user wants your plan changed and has not pressed Go on it. Show the changed plan with ${PLAN_TOOL}, or answer the user; do not change the design in this turn.`;
export const CANCELLED = 'The user cancelled your plan. Do not change the design in this turn; ask what they want instead.';
export const PLAN_FIRST = `This is a new part: show a plan with ${PLAN_TOOL} first and build after the user pressed Go.`;

const SHOWN = 'PartBuddy shows this to the user with buttons. End your turn now without changing the design; the answer is the next message.';
// audit R16: the plan's answer names the standards, so a part that needs one does not go ahead from memory.
const STANDARD_REMINDER = `If the part has one of the kinds ${STANDARD_TOOL} covers (${STANDARD_TOPICS.join(', ')}) and you have not read it, read it before you build.`;

/** A measured length for a parameter of the design; `error` says why PartBuddy could not set it. */
export interface MeasuredSize {
  parameter: string;
  label: string;
  value: number;
  error?: string;
}

/** What became of the measured sizes, told to the model: one not set stays its job, and its mark [assumed] stays. */
function measuredNote(sizes: readonly MeasuredSize[]): string {
  const list = (some: readonly MeasuredSize[]) => some.map((size) => `${size.parameter} = ${String(size.value)} mm${size.error ? ` (${size.error.slice(0, 200)})` : ''}`).join(', ');
  const set = sizes.filter((size) => size.error === undefined);
  const failed = sizes.filter((size) => size.error !== undefined);
  return [
    set.length > 0 ? ` PartBuddy has already set ${list(set)}: do not set ${set.length === 1 ? 'it' : 'them'} again, check that the part still builds with ${set.length === 1 ? 'it' : 'them'}.` : '',
    failed.length > 0 ? ` PartBuddy could not set ${list(failed)}: bring the design to the measured size yourself; a mark [assumed] stays until the user confirms it in the print check.` : '',
  ].join('');
}

type MeasureAsked = Pick<z.infer<typeof measureInput>, 'label' | 'how' | 'parameter'> & { question: string; of?: string | undefined };
const same = (a?: string, b?: string) => a !== undefined && a.toLowerCase() === b?.toLowerCase();
/** The same size again: the next sheet often words it anew or names a parameter only then, but about the same thing. */
const sameMeasure = (a: MeasureAsked, b: MeasureAsked): boolean =>
  a.parameter !== undefined && b.parameter !== undefined ? same(a.parameter, b.parameter) : (same(a.label, b.label) || same(a.how, b.how)) && (same(a.question, b.question) || same(a.of, b.of));
const measuresOf = (questions: z.infer<typeof askInput>['questions']): MeasureAsked[] =>
  questions.flatMap(({ question, measures }) => (measures ?? []).map(({ label, how, parameter, place }) => ({ label, how, parameter, question, of: place?.of })));

/** So many answered rounds of a saved chat are known again: all go along each time the model is sent back. */
const ROUNDS_KEPT = 8;

export class Questions {
  private pending: AgentQuestion | null = null;
  private sequence = 0;
  /** The turn that answers a plan without Go: `plan` after Change or typed text, `cancel` after Cancel. */
  private hold: 'plan' | 'cancel' | null = null;
  /** A plan got Go in this conversation, so a new part may be built. */
  private approved = false;
  /** The last sheet was refused for its places: the next one is shown, whatever becomes of them. */
  private misplaced = false;
  /** The places of that sheet the view did find: they hold for the next one when it leaves them out. */
  private sure: { label: string; how: string; place: PlaceWishOf }[] = [];
  /** A question whose places are still looked for: the user has not seen it yet. */
  private looking: AgentQuestion | null = null;
  /** The rounds the user answered in this conversation, a size left empty included: the check's pass takes them as given. */
  private answered: { asked: string[]; said: string; measures: MeasureAsked[] }[] = [];
  /** The sizes of the open round, with the thing each is on. */
  private asking: MeasureAsked[] = [];
  /** The `partbuddy_standard` topics read in this conversation. */
  private readonly read = new Set<string>();

  constructor(
    private readonly emit: (event: AgentEvent) => void,
    /** A plan named the part (a new design takes the name for its project). */
    private readonly named: (name: string) => void = () => undefined,
    /** A new part only after a plan with Go; the test doubles of the E2E tests build at once (PARTBUDDY_PLAN_FIRST=0). */
    private readonly planFirst: boolean = process.env.PARTBUDDY_PLAN_FIRST !== '0',
    /** Finds where on the model sizes are taken, in the order asked; `miss` says why there is no sure place. */
    private readonly find: (wishes: PlaceWishOf[]) => Promise<(MeasurePlaceOn | { miss: string })[]> = () => Promise.reject(new Error('no view')),
    /** PartBuddy sent the model back in this turn (review.ts): the user wrote nothing since the last answer. */
    private readonly sentBack: () => boolean = () => false,
  ) {}

  /** The open question or plan, if any. */
  get open(): AgentQuestion | null {
    return this.pending;
  }

  /** No plan got Go in this conversation yet: a turn on an empty design is still asking and planning (issue #446). */
  get planning(): boolean {
    return !this.approved;
  }

  tools(upstream: UpstreamTools): UpstreamTools {
    return {
      instructions: () => upstream.instructions(),
      listTools: async () => [...(await upstream.listTools()), askTool, planTool],
      callTool: async (name, args, callId) => {
        if (name === ASK_TOOL || name === PLAN_TOOL) return this.show(name, args);
        const refused = await this.refused(name, args, upstream);
        if (refused) return refusal(refused);
        const result = await upstream.callTool(name, args, callId);
        if (name === STANDARD_TOOL && result.isError !== true && typeof args.topic === 'string') this.read.add(args.topic);
        return result;
      },
    };
  }

  /** Why the flow refuses this call now, or null. */
  private async refused(name: string, args: Record<string, unknown>, upstream: UpstreamTools): Promise<string | null> {
    const changes = changesDesign(name, args);
    if (this.pending && (changes || HELD_TOOLS.has(name))) {
      return (
        `The user has not answered your ${this.pending.kind === 'plan' ? 'plan' : 'question'} yet. End your turn now; ` +
        'the answer comes as the next message. Do not change the design before that.'
      );
    }
    // Undo and redo bring back what was there: they build nothing new, so only an open question holds them.
    if (!changes || name === 'undo' || name === 'redo') return null;
    if (this.hold === 'plan') return NOT_GO;
    if (this.hold === 'cancel') return CANCELLED;
    if (this.planFirst && !this.approved && (await this.newPart(upstream))) return PLAN_FIRST;
    return null;
  }

  /** True when the design has no body yet, read through partbuddy_view as the model would see it. */
  private async newPart(upstream: UpstreamTools): Promise<boolean> {
    // shortcut: a view that throws or is not describeView's (bodiesInView null) lets the change through without a log
    // line, since Questions has no log; pass one in once index.ts (BC-04) may change.
    try {
      return bodiesInView(await upstream.callTool(VIEW_TOOL, {})) === 0;
    } catch {
      return false;
    }
  }

  /** The measured sizes of this answer that belong to a parameter: only those the open question itself asked for. */
  measured(answer?: MessageAnswer): MeasuredSize[] {
    const question = this.pending;
    if (question?.kind !== 'ask' || answer?.question !== question.id || answer.choice !== 'answered') return [];
    return question.questions.flatMap((entry, i) =>
      'measures' in entry
        ? entry.measures.flatMap((measure, n) => {
            const size = answer.sizes?.find((one) => one.question === i && one.measure === n);
            return measure.parameter && size ? [{ parameter: measure.parameter, label: measure.label, value: size.value }] : [];
          })
        : [],
    );
  }

  /**
   * The note for the user's next message, which answers the open question or plan; a button press
   * names the choice, typed text is the answer itself. Closes the question. `sizes`: what became of the `measured` ones,
   * `said`: the message itself.
   */
  answer(answer?: MessageAnswer, sizes: readonly MeasuredSize[] = [], said = ''): string | null {
    // The turn that answered the plan is over: this message frees the design again.
    this.hold = null;
    // A refused sheet that never came again is over with its turn.
    this.misplaced = false;
    this.sure = [];
    const question = this.pending;
    if (!question) return null;
    this.pending = null;
    const choice = answer?.question === question.id ? answer.choice : null;
    this.emit({ type: 'answered', id: question.id, choice });
    if (question.kind === 'plan') {
      this.hold = choice === 'go' ? null : choice === 'cancel' ? 'cancel' : 'plan';
      if (choice === 'go') {
        this.approved = true;
        return '[PartBuddy: the user pressed Go on your plan. Build it now, in small visible steps.]';
      }
      if (choice === 'cancel') return '[PartBuddy: the user cancelled your plan. Do not change the design in this turn; ask what they want instead.]';
      return `[PartBuddy: the user wants the plan changed, as this message says. Show the changed plan with ${PLAN_TOOL} before you build; PartBuddy refuses changes in this turn.]`;
    }
    const asked = question.questions.map((entry) => `"${entry.question}"`).join(', ');
    this.answered.push({ asked: question.questions.map((entry) => entry.question), said: said.slice(0, 1000), measures: this.asking });
    if (choice === 'answered') {
      const sheet = question.questions.some((entry) => 'measures' in entry) ? ' A size without a number was not measured, and the user cannot do it now: never guess it. Take it from a scan or the maker\'s data and say that it is not measured, or build what does not depend on it; ask again only when nothing can be built without it. One just off a usual size (7.94, so 8 mm?) is a question too before you build on it, never rounded on your own.' : '';
      return `[PartBuddy: the user answered your questions ${asked} on the card; the message has one line per question.${sheet}${measuredNote(sizes)}]`;
    }
    return `[PartBuddy: this message answers your questions ${asked}.]`;
  }

  /** What the user already said, for the message that sends the model back; empty before the first answer. */
  known(): string {
    if (this.answered.length === 0) return '';
    const rounds = this.answered.map(({ asked, said }) => `to ${asked.map((one) => `"${one}"`).join(', ')} they said ${JSON.stringify(said)}`).join('; ');
    return ` The user has answered already: ${rounds}. Take that as given, a size they did not measure too: never ask for it again now, ask only what was not asked yet, and tell the user in one line what stays assumed.`;
  }

  /**
   * The answered rounds of the saved chat that is shown again, after a restart or from the earlier ones: each with the
   * user's message after it. Only while none is known, as the window also loads the chat again while the app runs.
   * The Go on its last plan holds on; a later plan that was changed or not answered needs its own.
   */
  restore(items: readonly StoredChatItem[]): void {
    const plan = items.findLast((item) => item.kind === 'question' && item.question.kind === 'plan');
    if (plan?.kind === 'question' && plan.choice === 'go') this.approved = true;
    if (this.answered.length > 0) return;
    let open: Extract<AgentQuestion, { kind: 'ask' }> | null = null;
    for (const item of items) {
      if (item.kind === 'question') open = item.question.kind === 'ask' ? item.question : null;
      if (item.kind !== 'user' || !open) continue;
      const measures = open.questions.flatMap((entry) => ('measures' in entry ? entry.measures.map(({ label, how, parameter, place }) => ({ label, how, parameter, question: entry.question, of: place?.on })) : []));
      this.answered.push({ asked: open.questions.map((entry) => entry.question), said: item.text.slice(0, 1000), measures });
      open = null;
    }
    this.answered = this.answered.slice(-ROUNDS_KEPT);
  }

  /** The user stopped the turn: a question not shown yet does not come after it. */
  stopped(): void {
    if (this.looking && this.pending === this.looking) this.pending = null;
  }

  /** Drops an open question and the flow, for example when the conversation starts anew. */
  clear(): void {
    this.pending = null;
    this.hold = null;
    this.approved = false;
    this.misplaced = false;
    this.sure = [];
    this.answered = [];
    this.read.clear();
  }

  private async show(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    if (this.pending) return refusal('A question or plan is already waiting for the user. End your turn now.');
    this.sequence += 1;
    const id = `question-${this.sequence}`;
    let unplaced = '';
    if (name === ASK_TOOL) {
      // A model that still sends one question without the round around it gets a round of one.
      const parsed = askInput.safeParse(typeof args.question === 'string' && !('questions' in args) ? { questions: [args] } : args);
      if (!parsed.success) return refusal(`Invalid ${ASK_TOOL} input: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`.slice(0, 500));
      const measures = measuresOf(parsed.data.questions);
      const again = this.sentBack()
        ? [
            ...measures.filter((measure) => this.answered.some((round) => round.measures.some((one) => sameMeasure(one, measure)))).map(({ label }) => label),
            ...parsed.data.questions.filter(({ question, options }) => options && this.answered.some(({ asked }) => asked.some((one) => same(one, question)))).map(({ question }) => question),
          ]
        : [];
      if (again.length > 0) {
        return refusal(
          `Not shown: the user has already answered ${again.map((one) => `"${one}"`).join(', ')} in this conversation, and a size left empty is an answer too. ` +
            'Leave it out: ask only what was not asked yet, or end your turn and say in one line what stays assumed. If you mean another size, name it, what it is on and how to measure it so that it cannot be taken for that one.',
        );
      }
      const questions = parsed.data.questions.map((entry) => ({
        ...(entry.header ? { header: entry.header } : {}),
        question: entry.question,
        ...(entry.measures
          ? { measures: entry.measures.map((measure) => ({ label: measure.label, how: measure.how, unit: measure.unit ?? 'mm', ...(measure.parameter ? { parameter: measure.parameter } : {}) })) }
          : {
              options: (entry.options ?? []).map((option) => ({
                label: option.label,
                ...(option.detail ? { detail: option.detail } : {}),
                ...(option.recommended ? { recommended: true as const } : {}),
              })),
              ...(entry.multiSelect ? { multiSelect: true as const } : {}),
            }),
      }));
      const asked: AgentQuestion = { id, kind: 'ask', questions };
      // Open already while the places are looked for, so nothing sent along with the question builds past it.
      this.pending = asked;
      this.asking = measures;
      const wished = parsed.data.questions.flatMap((entry, i) => (entry.measures ?? []).flatMap((measure, n) => {
        // Worded alike twice, which of them is meant would be a guess.
        const alike = (one: { label: string; how: string }) => one.label === measure.label && one.how === measure.how;
        const wish = measure.place ?? (measures.filter(alike).length === 1 ? this.sure.find(alike)?.place : undefined);
        return wish ? [{ i, n, label: measure.label, how: measure.how, wish }] : [];
      }));
      if (wished.length > 0) {
        this.looking = asked;
        const found = await this.find(wished.map(({ wish }) => wish)).catch(() => null);
        if (this.pending !== asked) return refusal('The conversation went on before your question was shown.');
        const missed = wished.flatMap(({ label }, k) => {
          const place = found?.[k];
          return place && 'miss' in place ? [`"${label}": ${place.miss}`] : [];
        });
        if (missed.length > 0 && !this.misplaced) {
          this.misplaced = true;
          this.sure = wished.flatMap(({ label, how, wish }, k) => {
            const place = found?.[k];
            return place && !('miss' in place) && measures.filter((one) => one.label === label && one.how === how).length === 1 ? [{ label, how, place: wish }] : [];
          });
          this.pending = null;
          return refusal(`Not shown yet: no sure place on the model for ${missed.join('; ')}. Call ${ASK_TOOL} again with the place put right, or without place for a size you do not know it of.${this.sure.length > 0 ? ' The other places were found: keep them.' : ''}`);
        }
        const placed = new Map(wished.map(({ i, n }, k) => [`${String(i)}.${String(n)}`, found?.[k]]));
        this.pending = {
          ...asked,
          questions: questions.map((entry, i) =>
            'measures' in entry
              ? {
                  ...entry,
                  measures: entry.measures.map((measure, n) => {
                    const place = placed.get(`${String(i)}.${String(n)}`);
                    return place && !('miss' in place) ? { ...measure, place } : measure;
                  }),
                }
              : entry,
          ),
        };
        if (!found || missed.length > 0) unplaced = ` Without a dimension line on the model: ${found ? missed.join('; ') : 'the view did not answer'}. Leave that as it is.`;
      }
      this.misplaced = false;
      this.sure = [];
    } else {
      const parsed = planInput.safeParse(fitPlan(args));
      if (!parsed.success) return refusal(`Invalid ${PLAN_TOOL} input: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`.slice(0, 500));
      const unread = (parsed.data.standards ?? []).filter((topic) => !this.read.has(topic));
      const them = unread.length === 1 ? 'it' : 'them';
      if (unread.length > 0) return refusal(`Read ${STANDARD_TOOL} for ${unread.join(', ')} first: your plan names ${them}, and you have not read ${them} in this conversation.`);
      this.pending = { id, kind: 'plan', summary: parsed.data.summary, steps: parsed.data.steps };
      if (parsed.data.name) this.named(parsed.data.name);
    }
    this.emit({ type: 'question', question: this.pending });
    return text(name === PLAN_TOOL ? `${SHOWN} ${STANDARD_REMINDER}` : `${SHOWN}${unplaced}`);
  }
}
