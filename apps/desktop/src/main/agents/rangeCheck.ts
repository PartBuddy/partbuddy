import { rangeOf } from '../../shared/parameterGroup';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';

/**
 * `partbuddy_check_ranges` (2026-12-30): the range a parameter's comment promises ("[50..90]") drives the slider of the
 * parameter panel, but nothing showed that the design survives it. The tool builds both ends of every range on copies
 * (`inspect.parameter_variants`, SolidCraft leaves the design alone) and halves back from an end that breaks.
 */
export const RANGE_TOOL = 'partbuddy_check_ranges';

/** Rebuilding a heavy design takes seconds each: past this no further call starts. */
const BUDGET_MS = 60_000;
/** Few per call, so the budget is looked at often (SolidCraft takes up to 12). */
const PER_CALL = 4;

/** A plain number with or without a unit: a value set by hand, not a formula. */
const LITERAL = /^\s*-?\d+(?:[.,]\d+)?\s*([a-z°]*)\s*$/i;

const rangeTool: UpstreamTool = {
  name: RANGE_TOOL,
  description:
    'Check the ranges in the parameter comments ("[50..90]"): builds the design at both ends of every range on a copy, one ' +
    'parameter at a time, and tells which ends break, why, and up to which value the design holds. It takes up to a minute ' +
    'and changes nothing in the design.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
};

interface Ranged {
  name: string;
  comment: string;
  value: number;
  /** What follows the number in an expression: " mm", or nothing for a count. */
  suffix: string;
  min: number;
  max: number;
  step: number;
}

interface End {
  parameter: Ranged;
  limit: number;
  state: 'open' | 'holds' | 'breaks';
  why: string;
  /** The value nearest to the limit known to hold (at first the one the design has) and the nearest known to break. */
  good: number;
  bad: number;
}

type Reply = Record<string, unknown>;
const objectOf = (value: unknown): Reply => (typeof value === 'object' && value !== null ? (value as Reply) : {});
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The parameters with a range that are set by hand; a formula follows the others and has no end of its own to set. */
function rangedParameters(reply: Reply): Ranged[] {
  return listOf(reply.parameters).flatMap((entry) => {
    const { name, source, value, unit, expression, comment } = objectOf(entry);
    if (source !== 'user' || typeof name !== 'string' || typeof value !== 'number' || typeof unit !== 'string' || typeof expression !== 'string' || typeof comment !== 'string') return [];
    const range = rangeOf(comment);
    const literal = LITERAL.exec(expression);
    if (!range || !literal) return [];
    const bare = literal[1] === '';
    // A whole number without a unit is mostly a count; otherwise the step of the panel's slider.
    const whole = bare && [value, range.min, range.max].every(Number.isInteger);
    return [{ name, comment: comment.slice(0, 120), value, suffix: bare ? '' : ` ${unit}`, ...range, step: whole || range.max - range.min >= 20 ? 1 : 0.1 }];
  });
}

/** What is wrong with a built variant, against the design as it stands; empty when it holds. */
function problemsOf(result: Reply, bodies: unknown): string {
  const diagnostics = objectOf(result.diagnostics);
  const said = Object.entries(diagnostics).flatMap(([kind, entries]) =>
    listOf(entries).map((entry) => {
      const { name, feature, error, warning } = objectOf(entry);
      const what = typeof entry === 'string' ? entry : [name ?? feature, error ?? warning].filter((part) => typeof part === 'string').join(': ');
      return `${kind.replace('_', ' ')}: ${what || JSON.stringify(entry)}`;
    }),
  );
  const built = objectOf(result.metrics).bodies;
  if (result.ok === true && typeof built === 'number' && typeof bodies === 'number' && built !== bodies) said.push(`${String(built)} bodies instead of ${String(bodies)}`);
  if (result.ok !== true && said.length === 0) said.push(typeof result.error === 'string' ? result.error : 'it could not be built');
  return said.slice(0, 3).join('; ').slice(0, 400);
}

/** The value to build next: the limit itself first, then the middle between holds and breaks on the step's grid. */
function nextValue(end: End): number | null {
  if (end.state === 'open') return end.limit;
  if (end.state === 'holds') return null;
  const { step } = end.parameter;
  const middle = round(Math.round((end.good + end.bad) / 2 / step) * step);
  const inside = middle > Math.min(end.good, end.bad) && middle < Math.max(end.good, end.bad);
  return inside ? middle : null;
}

function describe(parameter: Ranged, ends: End[]): string {
  const size = (value: number) => `${String(round(value))}${parameter.suffix}`;
  const said = ends.map((end) => {
    if (end.state === 'open') return `${size(end.limit)} was not built, the time was up`;
    if (end.state === 'holds') return `holds at ${size(end.limit)}`;
    const kept = end.good === parameter.value ? 'nothing built on the way there holds, only the present value' : `holds at ${size(end.good)}`;
    return `BREAKS at ${size(end.limit)} (${end.why}); ${kept}`;
  });
  if (parameter.value < parameter.min || parameter.value > parameter.max) said.unshift('its value lies OUTSIDE its range');
  return `- ${parameter.name} "${parameter.comment}", now ${size(parameter.value)}: ${said.join('; ') || 'the range has no other value'}`;
}

/** The upstream tools plus `partbuddy_check_ranges`. */
export function withRangeCheck(upstream: UpstreamTools, log: (line: string) => void = () => undefined, now: () => number = Date.now): UpstreamTools {
  const execute = async (command: string, params: Reply, callId: string | undefined): Promise<Reply> => {
    const result = await upstream.callTool('execute', { command, params }, callId);
    const text = result.content.find((part) => part.type === 'text')?.text;
    if (result.isError || typeof text !== 'string') throw new Error(typeof text === 'string' ? text.slice(0, 500) : `SolidCraft gave no answer to ${command}`);
    return objectOf(JSON.parse(text));
  };

  const check = async (callId: string | undefined): Promise<string> => {
    const started = now();
    const parameters = rangedParameters(await execute('parameters.list', {}, callId));
    if (parameters.length === 0) return 'No parameter set by hand has a range in its comment ("[50..90]" at its end), so there is nothing to check.';
    const ends = parameters.flatMap((parameter) =>
      [parameter.min, parameter.max]
        .filter((limit, index, both) => limit !== parameter.value && both.indexOf(limit) === index)
        .map((limit): End => ({ parameter, limit, state: 'open', why: '', good: parameter.value, bad: limit })),
    );
    const inTime = () => now() - started < BUDGET_MS;
    // shortcut: only the ends and the halving steps are built, one parameter at a time; a value in between or two sizes
    // changed together can still break. Build a grid once a design shows that to matter.
    for (;;) {
      const todo = ends.flatMap((end) => {
        const value = nextValue(end);
        return value === null ? [] : [{ end, value }];
      });
      if (todo.length === 0 || !inTime()) break;
      for (let at = 0; at < todo.length && inTime(); at += PER_CALL) {
        const part = todo.slice(at, at + PER_CALL);
        const reply = await execute(
          'inspect.parameter_variants',
          { variants: part.map(({ end, value }, index) => ({ name: String(index), set: { [end.parameter.name]: `${String(value)}${end.parameter.suffix}` } })) },
          callId,
        );
        const results = new Map(listOf(reply.results).map((entry) => [objectOf(entry).name, objectOf(entry)]));
        part.forEach(({ end, value }, index) => {
          const result = results.get(String(index));
          if (!result) throw new Error('SolidCraft left out a variant in its answer to inspect.parameter_variants');
          const why = problemsOf(result, objectOf(reply.baseline).bodies);
          if (value === end.limit) end.state = why ? 'breaks' : 'holds';
          if (why) [end.bad, end.why] = [value, value === end.limit ? why : end.why];
          else end.good = value;
        });
      }
    }
    const broken = ends.filter((end) => end.state === 'breaks').length;
    const open = ends.filter((end) => end.state === 'open').length;
    log(`ranges checked: ${String(parameters.length)} parameters, ${String(broken)} ends break, ${String(open)} not built, ${String(now() - started)} ms`);
    return [
      'Built on copies, the design is unchanged. Each parameter alone at the ends of its range; values in between and several changed together were not built.',
      ...parameters.map((parameter) => describe(parameter, ends.filter((end) => end.parameter === parameter))),
      ...(broken > 0 ? ['For every end that breaks: mend the construction so it follows the size, or narrow the range in the comment to what holds. Another number of bodies is fine only when it is meant.'] : []),
    ].join('\n');
  };

  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), rangeTool],
    callTool: async (name, args, callId): Promise<ToolResult> => {
      if (name !== RANGE_TOOL) return upstream.callTool(name, args, callId);
      try {
        return { content: [{ type: 'text', text: await check(callId) }] };
      } catch (error) {
        log(`ranges not checked: ${(error as Error).message}`);
        return { content: [{ type: 'text', text: `The ranges could not be checked: ${(error as Error).message}` }], isError: true };
      }
    },
  };
}

/** Added to the role prompt of every route. */
export const RANGE_GUIDANCE = `After you set or change a range in a parameter's comment, or the construction under one, call ${RANGE_TOOL} once before you call the part done.`;
