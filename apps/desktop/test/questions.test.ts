import { describe, expect, it, vi } from 'vitest';

import type { ToolResult, UpstreamTools } from '../src/main/agents/gateProxy';
import { decide } from '../src/main/agents/policy';
import { ASSEMBLY_TOOL } from '../src/main/agents/assemblyTool';
import { DESIGN_TOOL } from '../src/main/agents/designTool';
import { ASK_TOOL, CANCELLED, fitPlan, NOT_GO, ONE_RECOMMENDED, OPTIONS_OR_MEASURES, PARAMETER_IN_MM, PLAN_FIRST, PLAN_TOOL, Questions } from '../src/main/agents/questions';
import { STANDARD_TOOL } from '../src/main/agents/standardTool';
import { VIEW_TOOL } from '../src/main/agents/viewContext';
import { SCAN_TOOL } from '../src/main/agents/scanTool';
import { CHANGING_TOOLS } from '../src/main/agents/workLog';
import { STANDARD_TOPICS } from '../src/shared/standards';
import { agentEventSchema, agentMessageSchema, storedChatItemSchema, type AgentEvent, type AgentQuestion } from '../src/shared/contract';
import { measuredSizes, roundAnswers, roundMessage, type Round } from '../src/renderer/src/assistant/round';
import { fromStored, reduce, toStored, type ConversationItem } from '../src/renderer/src/assistant/store';

function setup(sentBack = () => false) {
  const events: AgentEvent[] = [];
  const questions = new Questions((event) => {
    agentEventSchema.parse(event);
    events.push(event);
  }, undefined, undefined, undefined, sentBack);
  const callTool = vi.fn((): Promise<ToolResult> => Promise.resolve({ content: [{ type: 'text', text: 'ok' }] }));
  const upstream: UpstreamTools = { instructions: () => undefined, listTools: () => Promise.resolve([]), callTool };
  return { events, questions, callTool, tools: questions.tools(upstream) };
}

describe('questions and plans (M2a)', () => {
  it('lists both tools and lets the policy pass them', async () => {
    const { tools } = setup();
    expect((await tools.listTools()).map((tool) => tool.name)).toEqual([ASK_TOOL, PLAN_TOOL]);
    expect(decide(ASK_TOOL, {}).allow).toBe(true);
    expect(decide(PLAN_TOOL, {}).allow).toBe(true);
  });

  it('shows a plan, refuses changes until the answer and tells the model which button', async () => {
    const { events, questions, callTool, tools } = setup();
    const shown = await tools.callTool(PLAN_TOOL, { summary: 'A bracket', steps: ['Base plate 40 × 20 × 3 mm', 'Two holes ⌀ 4 mm'] });
    expect(shown.isError).toBeUndefined();
    const question = events.find((event) => event.type === 'question');
    expect(question).toMatchObject({ question: { kind: 'plan', summary: 'A bracket' } });

    const refused = await tools.callTool('execute', { command: 'solid.box', params: {} });
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused.content)).toContain('not answered your plan');
    // Reading still works while the plan waits.
    await tools.callTool('inspect_design', {});
    expect(callTool).toHaveBeenCalledTimes(1);

    const id = question?.type === 'question' ? question.question.id : '';
    expect(questions.answer({ question: id, choice: 'go' })).toContain('pressed Go');
    expect(events.at(-1)).toEqual({ type: 'answered', id, choice: 'go' });
    await tools.callTool('execute', { command: 'solid.box', params: {} });
    expect(callTool).toHaveBeenCalledTimes(2);
    expect(questions.answer()).toBeNull();
  });

  it('passes the name a plan gives a new part on, for its project', async () => {
    const named = vi.fn();
    const tools = new Questions(() => undefined, named).tools({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool: vi.fn() });
    await tools.callTool(PLAN_TOOL, { summary: 'A case for a Pi 4', name: ' Pi 4 case ', steps: ['Base 91 × 62 mm'] });
    expect(named).toHaveBeenCalledWith('Pi 4 case');
  });

  it('shows a round of questions with the recommendation, and tells the model how it was answered', async () => {
    const { events, questions, tools } = setup();
    await tools.callTool(ASK_TOOL, {
      questions: [
        { header: 'Mounting', question: 'How is it fixed?', options: [{ label: 'Clamp', detail: 'no drilling', recommended: true }, { label: 'Screws' }] },
        { question: 'Which openings?', options: [{ label: 'USB-C' }, { label: 'Buttons' }, { label: 'Camera' }], multiSelect: true },
      ],
    });
    expect(events.at(-1)).toEqual({
      type: 'question',
      question: {
        id: 'question-1',
        kind: 'ask',
        questions: [
          { header: 'Mounting', question: 'How is it fixed?', options: [{ label: 'Clamp', detail: 'no drilling', recommended: true }, { label: 'Screws' }] },
          { question: 'Which openings?', options: [{ label: 'USB-C' }, { label: 'Buttons' }, { label: 'Camera' }], multiSelect: true },
        ],
      },
    });
    expect(questions.answer({ question: 'question-1', choice: 'answered' })).toBe(
      '[PartBuddy: the user answered your questions "How is it fixed?", "Which openings?" on the card; the message has one line per question.]',
    );
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Colour?', options: [{ label: 'Red' }, { label: 'Blue' }] }] });
    expect(questions.answer()).toBe('[PartBuddy: this message answers your questions "Colour?".]');
  });

  it('takes a single question without its round, as older prompts send it', async () => {
    const { events, tools } = setup();
    expect((await tools.callTool(ASK_TOOL, { question: 'Which wall?', options: [{ label: '2 mm' }, { label: '3 mm' }] })).isError).toBeUndefined();
    expect(events.at(-1)).toMatchObject({ question: { questions: [{ question: 'Which wall?' }] } });
  });

  it('refuses a single-choice question with more than one recommended answer, not a multiSelect one (R44)', async () => {
    const options = (marked: number) => [0, 1, 2].map((i) => ({ label: `${String(i + 2)} mm`, ...(i < marked ? { recommended: true } : {}) }));
    const ask = async (marked: number, multiSelect?: boolean) => {
      const { tools } = setup();
      return tools.callTool(ASK_TOOL, { questions: [{ question: 'Which wall?', options: options(marked), ...(multiSelect === undefined ? {} : { multiSelect }) }] });
    };
    for (const marked of [0, 1]) expect((await ask(marked)).isError).toBeUndefined();
    const two = await ask(2);
    expect(two.isError).toBe(true);
    expect(two.content[0]?.text).toContain(ONE_RECOMMENDED);
    expect((await ask(2, false)).isError).toBe(true);
    for (const marked of [2, 3]) expect((await ask(marked, true)).isError).toBeUndefined();
  });

  it('shows a measuring sheet with empty fields and tells the model not to guess what was left empty', async () => {
    const { events, questions, tools } = setup();
    const measures = [{ label: 'Diameter', how: 'Across the rim' }, { label: 'Tilt', how: 'Against the table', unit: '°' }];
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Your mug?', measures }] });
    expect(events.at(-1)).toMatchObject({
      question: { questions: [{ question: 'Your mug?', measures: [{ label: 'Diameter', how: 'Across the rim', unit: 'mm' }, { unit: '°' }] }] },
    });
    const note = questions.answer({ question: 'question-1', choice: 'answered' });
    expect(note).toContain('never guess it');
    expect(note).toContain('never rounded on your own');
    const options = [{ label: 'a' }, { label: 'b' }];
    for (const question of [{ question: 'Both?', measures, options }, { question: 'None?' }]) {
      expect((await tools.callTool(ASK_TOOL, { questions: [question] })).content[0]?.text).toContain(OPTIONS_OR_MEASURES);
    }
    // A value slipped in beside the size is refused, not shown.
    expect((await tools.callTool(ASK_TOOL, { questions: [{ question: 'Q', measures: [{ ...measures[0], value: 80 }] }] })).isError).toBe(true);
  });

  it('hands out measured sizes only for the parameters the open sheet named, and tells the model what was set', async () => {
    const { questions, tools } = setup();
    const measures = [{ label: 'Depth', how: 'x', parameter: 'tiefe' }, { label: 'Width', how: 'x' }, { label: 'Height', how: 'x', parameter: 'höhe' }];
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Colour?', options: [{ label: 'a' }, { label: 'b' }] }, { question: 'Phone?', measures }] });
    const sizes = [{ question: 0, measure: 0, value: 1 }, { question: 1, measure: 0, value: 8.2 }, { question: 1, measure: 1, value: 70 }];
    expect(questions.measured({ question: 'question-0', choice: 'answered', sizes })).toEqual([]);
    expect(questions.measured({ question: 'question-1', choice: 'answered', sizes })).toEqual([{ parameter: 'tiefe', label: 'Depth', value: 8.2 }]);
    const note = questions.answer({ question: 'question-1', choice: 'answered', sizes }, [
      { parameter: 'tiefe', label: 'Depth', value: 8.2 },
      { parameter: 'höhe', label: 'Height', value: 150, error: 'höhe is not a plain length parameter' },
    ]);
    expect(note).toContain('already set tiefe = 8.2 mm: do not set it again');
    expect(note).toContain('could not set höhe = 150 mm (höhe is not a plain length parameter)');
    expect(questions.measured({ question: 'question-1', choice: 'answered', sizes })).toEqual([]);
  });

  it('knows in the pass for the check what the user answered, a size left empty too, and does not ask it again', async () => {
    let back = false;
    const { events, questions, tools } = setup(() => back);
    expect(questions.known()).toBe('');
    // As in the real run: the first sheet names no parameter, the second words the label anew.
    const shaft = { label: 'Shaft diameter', how: 'Caliper across the thin shaft, at half its length' };
    const again = { ...shaft, label: 'Diameter of the thin shaft', parameter: 'shaft_d' };
    const length = { label: 'Shaft length', how: 'From the tip to the shoulder', parameter: 'shaft_l' };
    const ask = (...measures: object[]) => tools.callTool(ASK_TOOL, { questions: [{ question: 'Your pin?', measures }] });
    await ask(shaft);
    questions.answer({ question: 'question-1', choice: 'answered' }, [], 'Shaft diameter not measured');
    expect(questions.known()).toContain('to "Your pin?" they said "Shaft diameter not measured"');
    back = true;
    const shown = events.length;
    const refused = await ask(again, length);
    expect(refused.isError).toBe(true);
    expect(refused.content[0]?.text).toContain('already answered "Diameter of the thin shaft" in');
    expect(questions.open).toBeNull();
    expect(events).toHaveLength(shown);
    // A size not asked yet may be asked, and after the user's next message any size again.
    expect((await ask(length)).isError).toBeUndefined();
    questions.answer({ question: 'question-3', choice: 'answered' }, [], 'Shaft length not measured');
    back = false;
    expect((await ask(again)).isError).toBeUndefined();
    questions.clear();
    expect(questions.known()).toBe('');
  });

  it('still knows after a restart what the user answered in the last eight rounds of the saved chat', async () => {
    const width = { label: 'Width', how: 'Caliper straight across' };
    const options = [{ label: 'Clamp' }, { label: 'Screws' }];
    const place = { on: 'scan-1', scan: true as const, from: [0, 0, 0] as [number, number, number], to: [1, 0, 0] as [number, number, number], along: [1, 0, 0] as [number, number, number] };
    const round = (question: string, entry: object) => ({ kind: 'question' as const, question: { id: 'question-1', kind: 'ask' as const, questions: [{ question, ...entry }] }, choice: 'answered' });
    const items = [
      ...Array.from({ length: 8 }, (_, i) => [round(`Old ${String(i)}?`, { options }), { kind: 'user' as const, text: `old ${String(i)}` }]).flat(),
      round('Your lid?', { measures: [{ ...width, unit: 'mm', place }] }),
      { kind: 'assistant' as const, text: 'Measure it.' },
      { kind: 'user' as const, text: 'Width: 70 mm' },
      { kind: 'question' as const, question: { id: 'question-2', kind: 'plan' as const, summary: 'A lid', steps: ['Plate'] }, choice: 'go' },
      { kind: 'user' as const, text: 'Go' },
      // Left open when the app closed: nobody answered it.
      round('How is it fixed?', { options }),
    ].map((item) => storedChatItemSchema.parse(item));
    const { questions, tools } = setup(() => true);
    questions.restore(items);
    expect(questions.known()).toContain('to "Your lid?" they said "Width: 70 mm"');
    expect(questions.known()).toContain('"Old 1?"');
    expect(questions.known()).not.toContain('"Old 0?"');
    expect(questions.known()).not.toContain('Go');
    const ask = async (question: string, entry: object) => (await tools.callTool(ASK_TOOL, { questions: [{ question, ...entry }] })).isError === true;
    expect(await ask('And the lid again?', { measures: [{ ...width, label: 'Lid width', place: { of: 'scan-1', axis: 'x' } }] })).toBe(true);
    expect(await ask('Old 7?', { options })).toBe(true);
    // The window loads the chat again while the app runs: what it knows by then is newer.
    questions.restore([]);
    expect(questions.known()).toContain('Your lid?');
    expect(await ask('How is it fixed?', { options })).toBe(false);
  });

  it('holds back in that pass only what was asked: the same size of another thing is a new question', async () => {
    let back = false;
    const { questions, tools } = setup(() => back);
    const width = { label: 'Width', how: 'Caliper straight across' };
    const options = [{ label: 'Clamp' }, { label: 'Screws' }];
    const ask = async (question: string, entry: object) => (await tools.callTool(ASK_TOOL, { questions: [{ question, ...entry }] })).isError === true;
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Your lid?', measures: [{ ...width, parameter: 'lid_w' }] }, { question: 'Your pin?', measures: [{ ...width, place: { of: 'Pin', axis: 'x' } }] }, { question: 'How is it fixed?', options }] });
    questions.answer({ question: 'question-1', choice: 'answered' });
    back = true;
    // As in the real run: another question, a parameter only now, but the same thing measured the same way.
    expect(await ask('Please measure again', { measures: [{ label: 'Pin width', how: width.how, parameter: 'pin_w', place: { of: 'Pin', axis: 'x' } }] })).toBe(true);
    expect(await ask('How is it fixed?', { options })).toBe(true);
    expect(await ask('Your lid?', { measures: [{ ...width, parameter: 'bolt_w' }] })).toBe(false);
    questions.answer();
    expect(await ask('Your box?', { measures: [width] })).toBe(false);
  });

  it('refuses a sheet that would set an angle or one parameter twice', async () => {
    const size = { label: 'Depth', how: 'x', parameter: 'tiefe' };
    for (const measures of [[{ ...size, unit: '°' }], [size, { ...size, label: 'Width' }]]) {
      const refused = await setup().tools.callTool(ASK_TOOL, { questions: [{ question: 'Phone?', measures }] });
      expect(refused.content[0]?.text).toContain(PARAMETER_IN_MM);
    }
  });

  it('sends the measured lengths of the sizes that belong to a parameter', () => {
    const sheet = { question: 'Phone?', measures: [{ label: 'Depth', how: 'x', unit: 'mm', parameter: 'tiefe' }, { label: 'Width', how: 'x', unit: 'mm' }, { label: 'Height', how: 'x', unit: 'mm', parameter: 'hoehe' }] };
    const round: Round = { id: 'q1', kind: 'ask', questions: [{ question: 'Colour?', options: [{ label: 'a' }, { label: 'b' }] }, sheet] };
    expect(measuredSizes(round, [[], ['8,2 mm', '70', '']])).toEqual([{ question: 1, measure: 0, value: 8.2 }]);
  });

  it('writes a measuring sheet as text unless a size is wrong, also with none measured', () => {
    const round: Round = { id: 'q1', kind: 'ask', questions: [{ question: 'Mug?', measures: [{ label: 'Diameter', how: 'x', unit: 'mm' }, { label: 'Height', how: 'x', unit: 'mm' }] }] };
    const said = (...sizes: string[]) => roundAnswers(round, [[]], [''], [sizes], 'not measured')[0];
    expect(said('82,5 mm', '')).toBe('Diameter 82,5 mm; Height not measured');
    expect(said('82.5', '95')).toBe('Diameter 82.5 mm; Height 95 mm');
    for (const sizes of [[], ['', ' ']]) expect(said(...sizes)).toBe('Diameter not measured; Height not measured');
    for (const sizes of [['82', 'about 90'], ['0', '95']]) expect(said(...sizes)).toBe('');
  });

  it('refuses invalid input and a second open question', async () => {
    const { tools } = setup();
    expect((await tools.callTool(ASK_TOOL, { questions: [{ question: 'Only one?', options: [{ label: 'yes' }] }] })).isError).toBe(true);
    const five = Array.from({ length: 5 }, (_, i) => ({ question: `Q${String(i)}`, options: [{ label: 'a' }, { label: 'b' }] }));
    expect((await tools.callTool(ASK_TOOL, { questions: five })).isError).toBe(true);
    await tools.callTool(PLAN_TOOL, { summary: 'x', steps: ['y'] });
    expect((await tools.callTool(PLAN_TOOL, { summary: 'x', steps: ['y'] })).isError).toBe(true);
  });

  it('accepts only known answers from the renderer', () => {
    expect(agentMessageSchema.safeParse({ text: 'Go', answer: { question: 'question-1', choice: 'go' } }).success).toBe(true);
    expect(agentMessageSchema.safeParse({ text: 'Clamp', answer: { question: 'question-1', choice: 'answered' } }).success).toBe(true);
    expect(agentMessageSchema.safeParse({ text: 'Go', answer: { question: 'question-1', choice: 'rm -rf' } }).success).toBe(false);
  });

  it('reads a chat saved before rounds as a round of one', () => {
    const old = { kind: 'question', question: { id: 'q1', kind: 'ask', question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }, choice: '0' };
    expect(storedChatItemSchema.parse(old)).toEqual({ ...old, question: { id: 'q1', kind: 'ask', questions: [{ question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }] } });
  });

  it('turns the picks and typed answers into the message', () => {
    const round: Round = {
      id: 'q1',
      kind: 'ask',
      questions: [
        { header: 'Mounting', question: 'How is it fixed?', options: [{ label: 'Clamp' }, { label: 'Screws' }] },
        { question: 'Which openings?', options: [{ label: 'USB-C' }, { label: 'Buttons' }], multiSelect: true },
      ],
    };
    const answers = roundAnswers(round, [[0], [0, 1]], ['', ' magnet ']);
    expect(answers).toEqual(['Clamp', 'USB-C, Buttons, magnet']);
    expect(roundMessage(round, answers)).toBe('Mounting: Clamp\nWhich openings?: USB-C, Buttons, magnet');
    expect(roundMessage({ ...round, questions: [round.questions[0] as Round['questions'][number]] }, ['Clamp'])).toBe('Clamp');
    expect(roundAnswers(round, [[], []], ['', ''])).toEqual(['', '']);
  });

  it('marks the card answered in the conversation', () => {
    let items: ConversationItem[] = [];
    const question: AgentQuestion = { id: 'q1', kind: 'ask', questions: [{ question: 'Which?', options: [{ label: 'A' }, { label: 'B' }] }] };
    items = reduce(items, { type: 'question', question });
    items = reduce(items, { type: 'answered', id: 'q1', choice: 'answered' });
    expect(items[0]).toMatchObject({ kind: 'question', answered: true, choice: 'answered' });
  });
});

/**
 * The flow held in code (audit W41, R13, R14, R16): `bodies` is what partbuddy_view shows, as describeView writes it;
 * `standard` whether partbuddy_standard answers.
 */
function flow(options: { bodies?: number | 'none' | 'unreadable'; planFirst?: boolean; standard?: 'ok' | 'error' } = {}) {
  const state = { bodies: options.bodies ?? 1 };
  const calls: string[] = [];
  const callTool = vi.fn((name: string): Promise<ToolResult> => {
    if (name === VIEW_TOOL) {
      if (state.bodies === 'unreadable') return Promise.reject(new Error('view gone'));
      const view = state.bodies === 'none' ? { view: 'PartBuddy shows no design yet' } : { selected: [], bodies: Array.from({ length: state.bodies }, (_, i) => ({ name: `B${String(i)}` })) };
      return Promise.resolve({ content: [{ type: 'text', text: JSON.stringify(view) }] });
    }
    calls.push(name);
    if (name === STANDARD_TOOL && options.standard === 'error') return Promise.resolve({ content: [{ type: 'text', text: 'topic must be one of …' }], isError: true });
    return Promise.resolve({ content: [{ type: 'text', text: 'ok' }] });
  });
  const events: AgentEvent[] = [];
  const questions = new Questions((event) => events.push(event), () => undefined, options.planFirst ?? true);
  const tools = questions.tools({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool });
  const lastId = () => {
    const shown = events.filter((event) => event.type === 'question').at(-1);
    return shown?.type === 'question' ? shown.question.id : '';
  };
  const plan = (args: Record<string, unknown> = {}) => tools.callTool(PLAN_TOOL, { summary: 'A bracket', steps: ['Plate 40 × 20 × 3 mm'], ...args });
  const build = async () => {
    const before = calls.length;
    const result = await tools.callTool('execute', { command: 'solid.box', params: {} });
    return { refused: calls.length === before, text: String(result.content[0]?.text) };
  };
  return { questions, tools, state, calls, lastId, plan, build };
}

describe('the flow is held, not asked for (audit BC-18)', () => {
  it('locks the design for the turn that answers Change, and frees it with the message after (R13, review S2)', async () => {
    const { questions, tools, plan, build } = flow();
    await plan();
    // Change on the card fills the composer: the typed message comes without a choice.
    expect(questions.answer()).toContain('Show the changed plan with partbuddy_plan before you build; PartBuddy refuses changes in this turn.');
    expect(await build()).toEqual({ refused: true, text: NOT_GO });
    // Reading, asking, a new plan, undo and redo stay possible in that turn.
    expect((await tools.callTool('inspect_design', {})).isError).toBeUndefined();
    expect((await tools.callTool('undo', {})).isError).toBeUndefined();
    expect((await tools.callTool('redo', {})).isError).toBeUndefined();
    expect((await plan({ steps: ['Plate 40 × 20 × 4 mm'] })).isError).toBeUndefined();
    // The user's next message frees the design whatever the model did: the user never depends on it.
    expect(questions.answer()).toContain('wants the plan changed');
    expect(await build()).toEqual({ refused: true, text: NOT_GO });
    expect(questions.answer()).toBeNull();
    expect((await build()).refused).toBe(false);
  });

  it('takes no other answer to a plan as Go (R13)', async () => {
    const { questions, lastId, plan, build } = flow();
    await plan();
    expect(questions.answer({ question: lastId(), choice: 'answered' })).toContain('wants the plan changed');
    expect(await build()).toEqual({ refused: true, text: NOT_GO });
    await plan();
    // An answer naming another card is no Go for this one.
    questions.answer({ question: 'question-0', choice: 'go' });
    expect(await build()).toEqual({ refused: true, text: NOT_GO });
    // A Go on the shown card frees it in the same turn.
    await plan();
    questions.answer({ question: lastId(), choice: 'go' });
    expect((await build()).refused).toBe(false);
  });

  it('locks the design for the turn that answers Cancel, and frees it with the message after (R13)', async () => {
    const { questions, lastId, plan, build } = flow();
    await plan();
    expect(questions.answer({ question: lastId(), choice: 'cancel' })).toContain('Do not change the design in this turn');
    expect(await build()).toEqual({ refused: true, text: CANCELLED });
    expect(questions.answer()).toBeNull();
    expect((await build()).refused).toBe(false);
  });

  it('holds the assembly order and the design rules behind an open question, but not after the answer (W41)', async () => {
    const { questions, tools, calls, lastId } = flow();
    await tools.callTool(ASK_TOOL, { questions: [{ question: 'Fillets?', options: [{ label: 'Yes' }, { label: 'No' }] }] });
    for (const name of [ASSEMBLY_TOOL, DESIGN_TOOL, ...CHANGING_TOOLS]) {
      const result = await tools.callTool(name, name === SCAN_TOOL ? { action: 'pocket' } : {});
      expect(result).toMatchObject({ isError: true, content: [{ text: expect.stringContaining('has not answered your question') as unknown }] });
    }
    expect(calls).toEqual([]);
    questions.answer({ question: lastId(), choice: 'answered' });
    await tools.callTool(DESIGN_TOOL, { rounding: false });
    await tools.callTool(ASSEMBLY_TOOL, {});
    expect(calls).toEqual([DESIGN_TOOL, ASSEMBLY_TOOL]);
  });

  it('builds a new part only after a plan got Go (R14)', async () => {
    const { questions, state, lastId, plan, build } = flow({ bodies: 0 });
    expect(await build()).toEqual({ refused: true, text: PLAN_FIRST });
    // One body is no longer a new part: small changes need no plan.
    state.bodies = 1;
    expect((await build()).refused).toBe(false);
    state.bodies = 0;
    await plan();
    questions.answer({ question: lastId(), choice: 'go' });
    expect((await build()).refused).toBe(false);
    // A new conversation starts over.
    questions.clear();
    expect(await build()).toEqual({ refused: true, text: PLAN_FIRST });
  });

  it('keeps the Go on the last plan of the saved chat after a restart, not on one changed or not answered', async () => {
    const plan = (summary: string, choice: string | null) => storedChatItemSchema.parse({ kind: 'question', question: { id: 'question-1', kind: 'plan', summary, steps: ['Plate'] }, choice });
    const user = storedChatItemSchema.parse({ kind: 'user', text: 'Go' });
    const afterRestart = async (...items: ReturnType<typeof plan>[]) => {
      const { questions, build } = flow({ bodies: 0 });
      questions.restore(items);
      expect(questions.planning).toBe((await build()).refused);
      return !questions.planning;
    };
    expect(await afterRestart(plan('A lid', 'go'), user)).toBe(true);
    expect(await afterRestart(plan('A lid', null), user, plan('A flat lid', 'go'), user)).toBe(true);
    expect(await afterRestart(plan('A lid', 'go'), user, plan('A flat lid', null))).toBe(false);
    expect(await afterRestart(plan('A lid', 'go'), user, plan('A flat lid', 'cancel'), user)).toBe(false);
    expect(await afterRestart(user)).toBe(false);
  });

  it('leaves the Go of an earlier run as it was when a new question has its number', () => {
    const plan: AgentQuestion = { id: 'question-1', kind: 'plan', summary: 'A lid', steps: ['Plate'] };
    const ask: AgentQuestion = { id: 'question-1', kind: 'ask', questions: [{ question: 'Fillets?', options: [{ label: 'Yes' }, { label: 'No' }] }] };
    let items = fromStored({ version: 1, savedAt: '2027-01-02T10:00:00Z', items: [{ kind: 'question', question: plan, choice: 'go' }] });
    items = reduce(items, { type: 'question', question: ask });
    items = reduce(items, { type: 'answered', id: 'question-1', choice: 'answered' });
    expect(toStored(items).map((item) => item.kind === 'question' && item.choice)).toEqual(['go', 'answered']);
  });

  it('counts a design PartBuddy does not show yet as new, lets an unreadable view through, and can be turned off (R14)', async () => {
    expect(await flow({ bodies: 'none' }).build()).toEqual({ refused: true, text: PLAN_FIRST });
    expect((await flow({ bodies: 'unreadable' }).build()).refused).toBe(false);
    expect((await flow({ bodies: 0, planFirst: false }).build()).refused).toBe(false);
    // Every other changing tool counts too; undo and redo bring back what was there and start no new part.
    const empty = flow({ bodies: 0 });
    for (const name of CHANGING_TOOLS) {
      const result = await empty.tools.callTool(name, name === SCAN_TOOL ? { action: 'pocket' } : {});
      if (name === 'undo' || name === 'redo') expect(result.isError).toBeUndefined();
      else expect(result).toMatchObject({ isError: true, content: [{ text: PLAN_FIRST }] });
    }
    expect(empty.calls).toEqual(['undo', 'redo']);
  });

  it('refuses a plan that names a standard not read in this conversation, and reminds of them (R16)', async () => {
    const { questions, tools, plan } = flow();
    expect(await plan({ standards: ['hook', 'feet'] })).toMatchObject({
      isError: true,
      content: [{ text: 'Read partbuddy_standard for hook, feet first: your plan names them, and you have not read them in this conversation.' }],
    });
    await tools.callTool(STANDARD_TOOL, { topic: 'hook' });
    expect(await plan({ standards: ['hook', 'feet'] })).toMatchObject({ content: [{ text: expect.stringContaining('for feet first: your plan names it') as unknown }] });
    await tools.callTool(STANDARD_TOOL, { topic: 'feet' });
    const shown = await plan({ standards: ['hook', 'feet'] });
    expect(shown.isError).toBeUndefined();
    expect(String(shown.content[0]?.text)).toContain(`If the part has one of the kinds partbuddy_standard covers (${STANDARD_TOPICS.join(', ')}) and you have not read it, read it before you build.`);
    // A new conversation forgets what was read; an unknown topic is no standard and is left out (review S3).
    questions.clear();
    expect((await plan({ standards: ['hook'] })).isError).toBe(true);
    expect((await plan({ standards: ['gear'] })).isError).toBeUndefined();
  });

  it('does not count a standard that could not be read (R16)', async () => {
    const { tools, plan } = flow({ standard: 'error' });
    await tools.callTool(STANDARD_TOOL, { topic: 'hook' });
    expect((await plan({ standards: ['hook'] })).isError).toBe(true);
  });
});

describe('a plan in the form a small model sends it (review of BC-18, S3)', () => {
  it('fits the form instead of refusing it, and refuses only a plan without text', () => {
    expect(fitPlan({ summary: 'Box', steps: 'Base 40 × 20 mm\n\nLid 3 mm', extra: 1, standards: ['gear', 'hook', 'hook'] })).toEqual({ summary: 'Box', steps: ['Base 40 × 20 mm', 'Lid 3 mm'], standards: ['hook'] });
    expect(fitPlan({ steps: ['Base'] })).toEqual({ summary: 'Base', steps: ['Base'] });
    expect(fitPlan({ summary: 'Only a summary' })).toEqual({ summary: 'Only a summary', steps: ['Only a summary'] });
    const long = fitPlan({ summary: 'x'.repeat(301), name: ` ${'n'.repeat(61)} `, steps: Array.from({ length: 13 }, () => 'y'.repeat(201)) });
    expect(String(long.summary)).toHaveLength(300);
    expect(String(long.name)).toHaveLength(60);
    expect(long.steps).toHaveLength(12);
    expect((long.steps as string[])[0]).toHaveLength(200);
    expect(fitPlan({ summary: '  ', steps: [' ', 3] })).toEqual({ summary: '', steps: [] });
  });

  it('shows the fitted plan, so a new part can get Go', async () => {
    const { questions, tools, lastId, build } = flow({ bodies: 0 });
    expect((await tools.callTool(PLAN_TOOL, { summary: 'A bracket', steps: 'Plate 40 × 20 × 3 mm', standards: ['bracket'] })).isError).toBeUndefined();
    expect(questions.open).toMatchObject({ kind: 'plan', steps: ['Plate 40 × 20 × 3 mm'] });
    questions.answer({ question: lastId(), choice: 'go' });
    expect((await build()).refused).toBe(false);
    expect((await tools.callTool(PLAN_TOOL, {})).isError).toBe(true);
  });
});

describe('sizes with their place on the model', () => {
  const place = { of: 'Scan 1', axis: 'x' } as const;
  const found = { on: 'scan-1', scan: true as const, from: [-10, 0, 0] as [number, number, number], to: [10, 0, 0] as [number, number, number], along: [1, 0, 0] as [number, number, number], axis: 'x' as const };
  const sheet = (...places: unknown[]) => ({ questions: [{ question: 'Which sizes?', measures: places.map((one, i) => ({ label: `Size ${String(i)}`, how: 'Across', ...(one ? { place: one } : {}) })) }] });
  const withView = (find: ConstructorParameters<typeof Questions>[3]) => {
    const events: AgentEvent[] = [];
    const callTool = vi.fn((): Promise<ToolResult> => Promise.resolve({ content: [{ type: 'text', text: 'ok' }] }));
    const questions = new Questions((event) => events.push(agentEventSchema.parse(event)), undefined, false, find);
    const shown = () => events.flatMap((event) => (event.type === 'question' && event.question.kind === 'ask' ? [event.question] : []));
    return { questions, callTool, shown, tools: questions.tools({ instructions: () => undefined, listTools: () => Promise.resolve([]), callTool }) };
  };

  it('go to the card where the view found them, a size without one as before', async () => {
    const { tools, shown } = withView(() => Promise.resolve([found]));
    expect((await tools.callTool(ASK_TOOL, sheet(null, place))).isError).toBeUndefined();
    expect(shown()[0]?.questions[0]).toMatchObject({ measures: [{ label: 'Size 0' }, { label: 'Size 1', place: found }] });
    expect(JSON.stringify(shown()[0]?.questions[0])).not.toContain('"Size 0","how":"Across","unit":"mm","place"');
  });

  it('a wrong one is sent back once, then the sheet is shown without its line', async () => {
    const { questions, tools, shown } = withView((wishes) => Promise.resolve(wishes.map((_, i) => (i === 0 ? found : { miss: '"to" is 12.0 mm off its surface' }))));
    const refused = await tools.callTool(ASK_TOOL, sheet(place, place));
    expect(refused.isError).toBe(true);
    expect(JSON.stringify(refused.content)).toContain('12.0 mm off');
    expect(questions.open).toBeNull();
    const again = await tools.callTool(ASK_TOOL, sheet(place, place));
    expect(again.isError).toBeUndefined();
    expect(JSON.stringify(again.content)).toContain('Without a dimension line');
    const [entry] = shown()[0]?.questions ?? [];
    expect(entry && 'measures' in entry ? entry.measures.map((measure) => measure.place !== undefined) : []).toEqual([true, false]);
    expect(shown()).toHaveLength(1);
  });

  it('a place the view found stays with its size when the sheet comes again without places', async () => {
    const { tools, shown } = withView((wishes) => Promise.resolve(wishes.map((wish) => ('axis' in wish ? found : { miss: '"from" is 20.3 mm off its surface' }))));
    const refused = await tools.callTool(ASK_TOOL, sheet({ of: 'Scan 1', from: [-4, 0, 40], to: [4, 0, 40] }, place));
    expect(JSON.stringify(refused.content)).toContain('The other places were found: keep them.');
    expect((await tools.callTool(ASK_TOOL, sheet(null, null))).isError).toBeUndefined();
    const [entry] = shown()[0]?.questions ?? [];
    expect(entry && 'measures' in entry ? entry.measures.map((measure) => measure.place) : []).toEqual([undefined, found]);
  });

  it('a place found is not given to another size worded alike, nor kept past the turn', async () => {
    const { questions, tools, shown } = withView((wishes) => Promise.resolve(wishes.map((wish) => ('axis' in wish ? found : { miss: 'off' }))));
    const miss = { of: 'Scan 1', from: [0, 0, 0], to: [9, 0, 0] };
    const twice = (...places: unknown[]) => ({ questions: places.map((one, i) => ({ question: `Thing ${String(i)}?`, measures: [{ label: 'Width', how: 'Across', ...(one ? { place: one } : {}) }] })) });
    expect((await tools.callTool(ASK_TOOL, twice(place, miss))).isError).toBe(true);
    await tools.callTool(ASK_TOOL, twice(null, null));
    expect(JSON.stringify(shown()[0])).not.toContain('"place"');
    questions.answer();
    expect((await tools.callTool(ASK_TOOL, sheet(place, miss))).isError).toBe(true);
    questions.answer();
    await tools.callTool(ASK_TOOL, sheet(null, null));
    expect(JSON.stringify(shown()[1])).not.toContain('"place"');
  });

  it('a view that does not answer holds no question back', async () => {
    const { tools, shown } = withView(() => Promise.reject(new Error('the view did not answer in time')));
    expect((await tools.callTool(ASK_TOOL, sheet(place))).isError).toBeUndefined();
    expect(shown()).toHaveLength(1);
  });

  it('nothing is built while the places are still looked for', async () => {
    let done: (places: [typeof found]) => void = () => undefined;
    const { tools, callTool } = withView(() => new Promise((resolve) => (done = resolve)));
    const asked = tools.callTool(ASK_TOOL, sheet(place));
    expect((await tools.callTool('execute', { command: 'solid.box', params: {} })).isError).toBe(true);
    expect(callTool).not.toHaveBeenCalled();
    done([found]);
    expect((await asked).isError).toBeUndefined();
  });

  it('a turn stopped while the places are looked for shows no question after it', async () => {
    let done: (places: [typeof found]) => void = () => undefined;
    const { questions, tools, shown } = withView(() => new Promise((resolve) => (done = resolve)));
    const asked = tools.callTool(ASK_TOOL, sheet(place));
    questions.stopped();
    done([found]);
    expect((await asked).isError).toBe(true);
    expect(shown()).toHaveLength(0);
    // One already shown stays open for its answer.
    const again = tools.callTool(ASK_TOOL, sheet(place));
    done([found]);
    await again;
    questions.stopped();
    expect(questions.open).not.toBeNull();
  });
});
