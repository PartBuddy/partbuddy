import { describe, expect, it, vi } from 'vitest';

import { Assistant, type AgentBackend } from '../src/main/agents/assistant';
import type { UpstreamTools } from '../src/main/agents/gateProxy';
import type { ChatGptAccount } from '../src/main/chatgpt/account';
import { MAX_STEPS, ROUNDS_DETAIL, ROUNDS_NOTE } from '../src/main/agents/loop';
import { ChatGptAgent, endedSilently, usageFromHeaders } from '../src/main/chatgpt/chatgptAgent';
import type { TurnReview } from '../src/main/agents/review';
import type { AgentEvent, AgentKind, AgentStatus, ModelChoice, PhaseChoices } from '../src/shared/contract';

const sse = (events: Record<string, unknown>[]) =>
  new Response(events.map((event) => `event: ${String(event.type)}\ndata: ${JSON.stringify(event)}\n\n`).join(''), {
    headers: { 'Content-Type': 'text/event-stream' },
  });

const created = (id: string) => [
  { type: 'response.created', response: { id, created_at: 1, model: 'gpt-test', service_tier: null } },
  { type: 'response.in_progress', response: { id, created_at: 1, model: 'gpt-test', service_tier: null } },
];
const completed = (id: string) => ({
  type: 'response.completed',
  response: { id, created_at: 1, model: 'gpt-test', service_tier: null, incomplete_details: null, usage: { input_tokens: 10, output_tokens: 5 } },
});

/** The sticky-routing token the Codex backend sets on a turn's first answer. */
function withTurnState(response: Response): Response {
  response.headers.set('x-codex-turn-state', 'turn-1');
  return response;
}

/** OpenAI's Responses API as Sign in with ChatGPT serves it: a namespaced tool call, then the answer. */
function fakeOpenAI(firstTool: string) {
  const bodies: Record<string, unknown>[] = [];
  const auth: string[] = [];
  const routing: { session: string | null; turn: string | null }[] = [];
  const fetchFn = ((url: string | URL, init?: RequestInit): Promise<Response> => {
    auth.push(new Headers(init?.headers).get('Authorization') ?? '');
    if (!String(url).endsWith('/models')) routing.push({ session: new Headers(init?.headers).get('session-id'), turn: new Headers(init?.headers).get('x-codex-turn-state') });
    if (String(url).endsWith('/models')) {
      return Promise.resolve(
        Response.json({
          models: [
            { slug: 'gpt-5-test', display_name: 'GPT Test', visibility: 'list', context_window: 272000, default_reasoning_level: 'medium', supported_reasoning_levels: [{ effort: 'low' }, { effort: 'medium' }, { effort: 'high' }, { effort: 'ultra' }, { effort: 'persistent' }] },
            { slug: 'gpt-hidden', visibility: 'hide' },
            { slug: 'gpt-mini', display_name: 'GPT Mini', visibility: 'list', supported_reasoning_levels: [] },
          ],
        }),
      );
    }
    const body = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
    bodies.push(body);
    if (bodies.length === 1) {
      const item = { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: firstTool, namespace: 'solidcraft', arguments: '' };
      return Promise.resolve(withTurnState(sse([
        ...created('resp_1'),
        { type: 'response.output_item.added', output_index: 0, item },
        { type: 'response.function_call_arguments.delta', item_id: 'fc_1', output_index: 0, delta: '{}' },
        { type: 'response.function_call_arguments.done', item_id: 'fc_1', output_index: 0, arguments: '{}' },
        { type: 'response.output_item.done', output_index: 0, item: { ...item, arguments: '{}', status: 'completed' } },
        completed('resp_1'),
      ])));
    }
    const message = { type: 'message', id: 'msg_1', role: 'assistant', status: 'in_progress', content: [] };
    return Promise.resolve(sse([
      ...created('resp_2'),
      { type: 'response.output_item.added', output_index: 0, item: message },
      { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: 'Volume: ', logprobs: [] },
      { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: '4000 mm³', logprobs: [] },
      {
        type: 'response.output_item.done',
        output_index: 0,
        item: { ...message, status: 'completed', content: [{ type: 'output_text', text: 'Volume: 4000 mm³', annotations: [], logprobs: [] }] },
      },
      completed('resp_2'),
    ]));
  }) as typeof fetch;
  return { fetchFn, bodies, auth, routing };
}

/** `answer` stands in for OpenAI's answers to the turn's requests; the model list stays the fake's. */
function setup(firstTool = 'measure', answer?: typeof fetch, review?: TurnReview, stored?: { choice: ModelChoice; phases: PhaseChoices }) {
  const openai = fakeOpenAI(firstTool);
  const calls: string[] = [];
  const events: AgentEvent[] = [];
  const upstream: UpstreamTools = {
    instructions: () => undefined,
    listTools: () =>
      Promise.resolve([
        { name: 'measure', description: 'Volume', inputSchema: { type: 'object', properties: {} } },
        { name: 'export', description: 'Export', inputSchema: { type: 'object', properties: {} } },
      ]),
    callTool: (name) => {
      calls.push(name);
      return Promise.resolve({ content: [{ type: 'text', text: 'volume_mm3: 4000' }] });
    },
  };
  const account = {
    status: () => ({ state: 'signedIn' as const, email: 'someone@example.com' }),
    accessToken: () => Promise.resolve('access-token-1'),
  } as unknown as ChatGptAccount;
  const agent = new ChatGptAgent({
    account,
    tools: () => Promise.resolve(upstream),
    event: (event) => events.push(event),
    changed: () => undefined,
    log: () => undefined,
    choices: { get: () => stored?.choice ?? null, set: () => undefined },
    ...(stored ? { phases: { phases: () => stored.phases, setPhase: () => undefined } } : {}),
    ...(review ? { review } : {}),
    fetch: answer ? (((url: string | URL, init?: RequestInit) => (String(url).endsWith('/models') ? openai.fetchFn(url, init) : answer(url, init))) as typeof fetch) : openai.fetchFn,
  });
  return { agent, openai, calls, events };
}

describe('ChatGPT agent', () => {
  it('sends the selected face as a note and shows it as a label (#view context)', async () => {
    const { agent, openai, events } = setup();
    await agent.refresh();
    await agent.send('Round this face', [{ kind: 'face', body: 'Body1', face: 'F1:+z', surface: 'plane', area: 400, point: [10, 10, 20], normal: [0, 0, 1] }]);
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(events[0]).toEqual({ type: 'user', text: 'Round this face', selection: 'F1:+z · Body1', selected: { faces: 1, edges: 0, vertices: 0, bodies: ['Body1'] } });
    const input = JSON.stringify(openai.bodies[0]?.input);
    expect(input).toContain('[PartBuddy: the user selected face \\"F1:+z\\" of body \\"Body1\\"');
    expect(String(openai.bodies[0]?.instructions)).toContain('partbuddy_view');
    // SolidCraft's traps reach this route too, not only Claude Code through the gate proxy.
    expect(String(openai.bodies[0]?.instructions)).toContain('PartBuddy notes on these tools');
  });


  it('lists the account\'s models and sends the chosen model with its reasoning effort (B1)', async () => {
    const { agent, openai, events } = setup();
    const status = await agent.refresh();
    expect(status.models).toEqual([
      { id: 'gpt-5-test', name: 'GPT Test', efforts: ['low', 'medium', 'high'], defaultEffort: 'medium', context: 272000 },
      { id: 'gpt-mini', name: 'GPT Mini', efforts: [] },
    ]);
    expect(status.model).toBe('gpt-5-test');
    await agent.chooseModel({ model: 'gpt-5-test', effort: 'high' }, false);
    await agent.send('Hello');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(openai.bodies[0]).toMatchObject({ model: 'gpt-5-test', reasoning: { effort: 'high' } });
    await expect(agent.chooseModel({ model: 'gpt-hidden', effort: null }, false)).rejects.toThrow(/not offered/);
    // An effort the model does not take falls back to the model's own default.
    await agent.chooseModel({ model: 'gpt-mini', effort: 'high' }, false);
    expect(agent.status()).toMatchObject({ model: 'gpt-mini' });
    expect(agent.status().effort).toBeUndefined();
  });

  it.each(['ultra', 'persistent'])('neither offers nor sends Codex\'s own mode "%s", kept from before or asked for', async (effort) => {
    const kept = { model: 'gpt-5-test', effort };
    for (const phases of [{}, { plan: kept, build: kept, review: kept }]) {
      const { agent, openai, events } = setup('measure', undefined, undefined, { choice: kept, phases });
      const status = await agent.refresh();
      expect(status.models?.flatMap((model) => model.efforts)).toEqual(['low', 'medium', 'high']);
      expect(status.effort).toBe('medium');
      expect(Object.values(status.phases ?? {}).map((step) => step?.effort)).not.toContain(effort);
      await agent.send('Hello');
      await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
      await agent.chooseModel(kept, false);
      expect(agent.status().effort).toBe('medium');
      await agent.send('Again');
      await vi.waitFor(() => expect(events.filter((e) => e.type === 'done')).toHaveLength(2));
      expect(openai.bodies.length).toBeGreaterThan(1);
      for (const body of openai.bodies) expect(body).toMatchObject({ reasoning: { effort: 'medium' } });
    }
  });

  it('sends a picture as an image part along with the message (kept for the photo import)', async () => {
    const { agent, openai, events } = setup();
    await agent.refresh();
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    await agent.send('Hold this', [], '[PartBuddy: a photo of the object]', [png]);
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(events[0]).toEqual({ type: 'user', text: 'Hold this', sketch: true });
    const input = JSON.stringify(openai.bodies[0]?.input);
    expect(input).toContain('input_image');
    expect(input).toContain('a photo of the object');
  });

  it('follows the preview rules of Sign in with ChatGPT and runs the tool loop', async () => {
    const { agent, openai, calls, events } = setup();
    expect((await agent.refresh()).model).toBe('gpt-5-test');
    await agent.send('How big is it?');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));

    expect(calls).toEqual(['measure']);
    // The last request's input and answer of the model's window; a new chat starts empty.
    expect(agent.status().context).toEqual({ used: 15, size: 272000 });
    await agent.newConversation();
    expect(agent.status().context).toBeUndefined();
    expect(openai.auth.every((header) => header === 'Bearer access-token-1')).toBe(true);
    const first = openai.bodies[0] ?? {};
    expect(first).toMatchObject({ model: 'gpt-5-test', store: false, stream: true });
    expect(typeof first.instructions).toBe('string');
    // One cache key for all requests of a conversation (issue #446), so OpenAI reads the sent prefix from its cache.
    expect(first.prompt_cache_key).toMatch(/^[0-9a-f-]{36}$/);
    expect(openai.bodies[1]?.prompt_cache_key).toBe(first.prompt_cache_key);
    // The session-id header ChatGPT takes its cache affinity from, and the turn's routing token from its first answer on.
    expect(openai.routing).toEqual([{ session: first.prompt_cache_key, turn: null }, { session: first.prompt_cache_key, turn: 'turn-1' }]);
    for (const field of ['temperature', 'max_output_tokens', 'previous_response_id', 'top_p']) expect(first).not.toHaveProperty(field);
    expect(JSON.stringify(first.input)).not.toContain('"role":"system"');
    expect(first.tools).toEqual([expect.objectContaining({ type: 'namespace', name: 'solidcraft' })]);
    // The second request carries the whole history, including the tool result.
    expect(JSON.stringify(openai.bodies[1]?.input)).toContain('volume_mm3: 4000');

    expect(events.filter((e) => e.type === 'textDelta').map((e) => (e as { text: string }).text).join('')).toBe('Volume: 4000 mm³');
    expect(events.find((e) => e.type === 'tool')).toMatchObject({ name: 'measure', decision: 'allowed' });
    expect(events.find((e) => e.type === 'done')).toMatchObject({ ok: true });
    expect(agent.status()).toMatchObject({ agent: 'chatgpt', state: 'ready', account: 'someone@example.com', model: 'gpt-5-test' });
  });

  it('says when a turn used all its tool rounds, and tells the model with the next message (audit R57)', async () => {
    // Every request of the turn answers with a call of measure with new input, so nothing repeats.
    const bodies: string[] = [];
    const endless = ((_url: string | URL, init?: RequestInit): Promise<Response> => {
      bodies.push(typeof init?.body === 'string' ? init.body : '');
      const id = `fc_${String(bodies.length)}`;
      const item = { type: 'function_call', id, call_id: `call_${String(bodies.length)}`, name: 'measure', namespace: 'solidcraft', arguments: '' };
      const input = JSON.stringify({ round: bodies.length });
      return Promise.resolve(sse([
        ...created(`resp_${String(bodies.length)}`),
        { type: 'response.output_item.added', output_index: 0, item },
        { type: 'response.function_call_arguments.done', item_id: id, output_index: 0, arguments: input },
        { type: 'response.output_item.done', output_index: 0, item: { ...item, arguments: input, status: 'completed' } },
        completed(`resp_${String(bodies.length)}`),
      ]));
    }) as typeof fetch;
    const { agent, events } = setup('measure', endless);
    await agent.refresh();
    await agent.send('Build a big case');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true), { timeout: 10_000 });
    expect(bodies).toHaveLength(MAX_STEPS);
    expect(events.find((e) => e.type === 'done')).toMatchObject({ ok: false, detail: ROUNDS_DETAIL });
    expect(bodies[0]).toContain(`You have ${String(MAX_STEPS)} tool rounds per turn`);
    await agent.send('continue');
    await vi.waitFor(() => expect(events.filter((e) => e.type === 'done')).toHaveLength(2), { timeout: 10_000 });
    expect(bodies[MAX_STEPS]).toContain(ROUNDS_NOTE.slice(0, 60));
  });

  it('sends a turn that ended without the review back to the model once, and ends it once (review.ts)', async () => {
    const asked: string[] = [];
    const phases: unknown[] = [];
    const review: TurnReview = {
      settled: () => Promise.resolve(),
      ended: () => {
        asked.push('ended');
        return Promise.resolve();
      },
      due: () => {
        asked.push('due');
        phases.push(agent.status().phase);
        return asked.length === 1 ? '[PartBuddy: review now]' : null;
      },
    };
    const { agent, openai, events } = setup('measure', undefined, review);
    await agent.refresh();
    await agent.send('Make it taller');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    // Tool call and answer, then the send-back with the whole history and the model's second answer.
    expect(openai.bodies).toHaveLength(3);
    expect(JSON.stringify(openai.bodies[2]?.input)).toContain('[PartBuddy: review now]');
    // What PartBuddy does itself at the end comes once, after the last pass.
    expect(asked).toEqual(['due', 'due', 'ended']);
    // The review's step while it runs, the next message's once the turn is over.
    expect(phases).toEqual(['build', 'review']);
    await vi.waitFor(() => expect(agent.status()).toMatchObject({ state: 'ready', phase: 'build' }));
    expect(events.filter((e) => e.type === 'done')).toEqual([expect.objectContaining({ ok: true })]);
    expect(events.filter((e) => e.type === 'user')).toHaveLength(1);
    // No separator in the text: the send-back line of the review (store.ts) closes the first bubble.
    expect(events.filter((e) => e.type === 'textDelta').map((e) => (e as { text: string }).text).join('')).toBe('Volume: 4000 mm³Volume: 4000 mm³');
  });

  it('ends a turn only once the running check was waited for (review.ts)', async () => {
    let release: () => void = () => undefined;
    const review: TurnReview = { settled: () => new Promise((resolve) => (release = resolve)), due: () => null, ended: () => Promise.resolve() };
    const { agent, events } = setup('measure', undefined, review);
    await agent.refresh();
    await agent.send('Make it taller');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'textDelta')).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(events.some((e) => e.type === 'done')).toBe(false);
    release();
    await vi.waitFor(() => expect(events.filter((e) => e.type === 'done')).toEqual([expect.objectContaining({ ok: true })]));
  });

  it('does not offer gated tools, and a call of one never reaches SolidCraft (audit S-04)', async () => {
    const { agent, openai, calls, events } = setup('export');
    await agent.refresh();
    await agent.send('Export it');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(calls).toEqual([]);
    expect(events.some((e) => e.type === 'tool' && e.decision === 'allowed')).toBe(false);
    const offered = JSON.stringify(openai.bodies[0]?.tools);
    expect(offered).toContain('measure');
    expect(offered).not.toContain('"export"');
  });
});

describe('assistant routes', () => {
  function backend(agent: AgentKind) {
    const calls: string[] = [];
    const status: AgentStatus = { agent, state: 'ready' };
    const route: AgentBackend = {
      status: () => status,
      refresh: () => {
        calls.push('refresh');
        return Promise.resolve(status);
      },
      send: (text) => {
        calls.push(`send:${text}`);
        return Promise.resolve();
      },
      stop: () => {
        calls.push('stop');
        return Promise.resolve();
      },
      chooseModel: () => Promise.resolve(),
      phaseModel: () => Promise.resolve(),
      automatic: () => Promise.resolve(),
      newConversation: () => Promise.resolve(),
      freshConversation: () => false,
      signIn: () => calls.push('signIn'),
      signOut: () => {
        calls.push('signOut');
        return Promise.resolve();
      },
      dispose: () => Promise.resolve(),
    };
    return { route, calls };
  }

  it('sends to the picked route and stops the old one when switching', async () => {
    const claude = backend('claude-code');
    const chatgpt = backend('chatgpt');
    const local = backend('local');
    const opencode = backend('opencode');
    const states: unknown[] = [];
    const assistant = new Assistant({ 'claude-code': claude.route, chatgpt: chatgpt.route, local: local.route, opencode: opencode.route }, (state) => states.push(state));
    await assistant.send('a');
    const state = await assistant.select('chatgpt');
    await assistant.send('b');
    assistant.signIn();
    expect(claude.calls).toEqual(['send:a', 'stop']);
    // The picked route looks again before it is used.
    expect(chatgpt.calls).toEqual(['refresh', 'send:b', 'signIn']);
    await assistant.select('chatgpt');
    expect(chatgpt.calls.filter((call) => call === 'refresh')).toHaveLength(1);
    expect(state.selected).toBe('chatgpt');
    expect(state.agents.map((a) => a.agent)).toEqual(['claude-code', 'chatgpt', 'local', 'opencode']);
    expect(states.length).toBeGreaterThan(0);
  });
});

describe('ChatGPT plan limits (issue 446)', () => {
  it('reads the windows from the Codex headers, as Codex does', () => {
    const headers = new Headers({
      'x-codex-primary-used-percent': '42.5',
      'x-codex-primary-window-minutes': '300',
      'x-codex-primary-reset-at': '1794117600',
      'x-codex-secondary-used-percent': '130',
      'x-codex-secondary-window-minutes': '10080',
    });
    expect(usageFromHeaders(headers)).toEqual([
      { window: 'five_hour', used: 0.425, resetsAt: 1794117600 },
      { window: 'seven_day', used: 1, resetsAt: null },
    ]);
    expect(usageFromHeaders(new Headers({ 'x-codex-primary-used-percent': 'x' }))).toEqual([]);
  });
});

describe('a ChatGPT turn that stopped after its web search (issue 446)', () => {
  it('counts only a last round of server-run searches without words as stopped half way', () => {
    const search = { providerExecuted: true };
    expect(endedSilently([{ text: '', toolCalls: [search] }])).toBe(true);
    expect(endedSilently([{ text: 'Found it.', toolCalls: [search] }])).toBe(false);
    expect(endedSilently([{ text: '', toolCalls: [search, {}] }])).toBe(false);
    expect(endedSilently([{ text: '', toolCalls: [] }])).toBe(false);
    expect(endedSilently([])).toBe(false);
  });
});
