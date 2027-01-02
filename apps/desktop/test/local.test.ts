import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import type { UpstreamTools } from '../src/main/agents/gateProxy';
import { photoFile, photoNote } from '../src/main/agents/photoNote';
import type { AgentEvent } from '../src/shared/contract';
import { strataFromHealth, strataFromModels } from '../src/main/local/strata';

import { LocalAgent, UNSEEN_PICTURE, usableModels } from '../src/main/local/localAgent';
import { contextFor, findOllama, modelFromShow, modelNames } from '../src/main/local/ollama';

// Answers as Ollama 0.34.0 gives them (shortened), recorded on the home server on 2026-11-06.
const TAGS = { models: [{ name: 'qwen3.5:9b' }, { name: 'embeddinggemma:latest' }, { name: 'tiny:1b' }] };
const SHOW: Record<string, unknown> = {
  'qwen3.5:9b': { capabilities: ['completion', 'vision', 'tools', 'thinking'], model_info: { 'qwen35.context_length': 262144 } },
  'embeddinggemma:latest': { capabilities: ['embedding'], model_info: { 'gemma3.context_length': 2048 } },
  'tiny:1b': { capabilities: ['completion', 'tools'], model_info: { 'llama.context_length': 4096 } },
};

function fakeOllama(up = true): typeof fetch {
  return (input: string | URL | Request, init?: RequestInit) => {
    if (!up) return Promise.reject(new TypeError('fetch failed'));
    const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname;
    const json = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    if (path === '/api/version') return json({ version: '0.34.0' });
    if (path === '/api/tags') return json(TAGS);
    if (path === '/api/show') return json(SHOW[(JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as { model: string }).model]);
    return Promise.resolve(new Response('not found', { status: 404 }));
  };
}

const noChoices = { get: () => null, set: () => undefined };

function agent(up = true) {
  const events: unknown[] = [];
  const local = new LocalAgent({ tools: () => Promise.resolve(null), event: (event) => events.push(event), changed: () => undefined, log: () => undefined, choices: noChoices, fetch: fakeOllama(up) });
  return { local, events };
}

describe('local models through Ollama (F8)', () => {
  it('reads capabilities and context length from /api/show', () => {
    expect(modelFromShow('qwen3.5:9b', SHOW['qwen3.5:9b'])).toEqual({ id: 'qwen3.5:9b', tools: true, vision: true, context: 262144, loaded: false });
    expect(modelFromShow('x', null)).toEqual({ id: 'x', tools: false, vision: false, context: null, loaded: false });
    expect(modelNames(TAGS)).toEqual(['qwen3.5:9b', 'embeddinggemma:latest', 'tiny:1b']);
  });

  it('runs a model with 16K context at most and refuses one too small for the tools', () => {
    expect(contextFor({ id: 'a', tools: true, vision: false, context: 262144, loaded: false })).toBe(16384);
    expect(contextFor({ id: 'b', tools: true, vision: false, context: 4096, loaded: false })).toBeNull();
    expect(contextFor({ id: 'c', tools: true, vision: false, context: null, loaded: false })).toBe(16384);
  });

  it('offers only models that call tools and have room for them', async () => {
    const found = await findOllama(fakeOllama());
    expect(found?.version).toBe('0.34.0');
    expect(usableModels(found ?? { version: '', models: [] }).map((model) => model.option.id)).toEqual(['qwen3.5:9b']);
    expect(await findOllama(fakeOllama(false))).toBeNull();
  });

  it('is ready with the first usable model, or says what is missing', async () => {
    const { local } = agent();
    expect(local.status().state).toBe('checking');
    const status = await local.refresh();
    expect(status).toMatchObject({ agent: 'local', state: 'ready', version: '0.34.0', model: 'qwen3.5:9b' });
    const down = await agent(false).local.refresh();
    expect(down.state).toBe('unavailable');
    expect(down.detail).toContain('Start Ollama');
  });
});

// /health as Strata's serve/server.py answers it (read 2026-11-06), with the PC's model.
const HEALTH = { status: 'ok', max_context: 131072, model: 'qwen3.8-flash-next-iq3_xxs', images: true, api_key: false, image_generation: false, loaded: true, service: 'strata' };

/** Strata at :8080 answering /health and a streamed chat completion; nothing on Ollama's port. */
function fakeStrata(health: Record<string, unknown> = HEALTH) {
  const bodies: Record<string, unknown>[] = [];
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.port !== '8080') return Promise.reject(new TypeError('fetch failed'));
    if (url.pathname === '/health') return Promise.resolve(Response.json(health));
    if (url.pathname === '/v1/chat/completions') {
      bodies.push(JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>);
      const chunk = (delta: object, finish: string | null) =>
        `data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: 'qwen3.8-flash-next-iq3_xxs', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
      const usage = `data: ${JSON.stringify({ id: 'c1', object: 'chat.completion.chunk', created: 1, model: 'qwen3.8-flash-next-iq3_xxs', choices: [], usage: { prompt_tokens: 9800, completion_tokens: 200 } })}\n\n`;
      const sse = chunk({ role: 'assistant', content: 'Hello from Strata' }, null) + chunk({}, 'stop') + usage + 'data: [DONE]\n\n';
      return Promise.resolve(new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } }));
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  }) as typeof fetch;
  return { fetchFn, bodies };
}

describe('local models through Strata (F8)', () => {
  it('tells Strata from other servers on its port by /health', () => {
    expect(strataFromHealth(HEALTH)).toEqual({ url: 'http://127.0.0.1:8080', model: 'qwen3.8-flash-next-iq3_xxs', context: 131072, vision: true, keyNeeded: false, loaded: true, busy: false });
    // llama.cpp answers /health on 8080 too, without "service".
    expect(strataFromHealth({ status: 'ok' })).toBeNull();
    expect(strataFromHealth({ ...HEALTH, max_context: 0, loaded: false })).toMatchObject({ context: null, loaded: false });
  });

  it('runs the Strata model through its OpenAI API with the chosen effort and the tools', async () => {
    const strata = fakeStrata();
    const events: AgentEvent[] = [];
    const upstream: UpstreamTools = {
      instructions: () => undefined,
      listTools: () => Promise.resolve([{ name: 'measure', description: 'Volume', inputSchema: { type: 'object', properties: {} } }]),
      callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'ok' }] }),
    };
    const local = new LocalAgent({ tools: () => Promise.resolve(upstream), event: (event) => events.push(event), changed: () => undefined, log: () => undefined, choices: noChoices, fetch: strata.fetchFn });
    const status = await local.refresh();
    expect(status).toMatchObject({ state: 'ready', account: 'Strata', model: 'strata:qwen3.8-flash-next-iq3_xxs', effort: 'medium' });
    expect(status.models).toEqual([{ id: 'strata:qwen3.8-flash-next-iq3_xxs', name: 'qwen3.8-flash-next-iq3_xxs · Strata', efforts: ['low', 'medium', 'high'], description: 'In memory · 128K context', context: 131072 }]);
    await local.chooseModel({ model: 'strata:qwen3.8-flash-next-iq3_xxs', effort: 'high' }, false);
    await local.send('Hello');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(strata.bodies[0]).toMatchObject({ model: 'qwen3.8-flash-next-iq3_xxs', reasoning_effort: 'high', stream: true });
    expect((strata.bodies[0]?.tools as unknown[] | undefined)?.length).toBe(1);
    expect(events.flatMap((e) => (e.type === 'textDelta' ? [e.text] : [])).join('')).toBe('Hello from Strata');
    // How full the 128K window is after the turn.
    expect(local.status().context).toEqual({ used: 10000, size: 131072 });
    expect(events.find((e) => e.type === 'done')).toMatchObject({ ok: true });
  });

  it('tells a model without vision that it got no picture, and one with vision the photo note (R58, R24)', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    const photo = photoNote([photoFile(join(tmpdir(), 'P'), new Date(2026, 10, 13, 9, 5, 7))]);
    const run = async (images: boolean) => {
      const strata = fakeStrata({ ...HEALTH, images });
      const events: AgentEvent[] = [];
      const upstream: UpstreamTools = {
        instructions: () => undefined,
        listTools: () => Promise.resolve(['measure', 'screenshot', 'compare_picture'].map((name) => ({ name, inputSchema: { type: 'object', properties: {} } }))),
        callTool: () => Promise.resolve({ content: [{ type: 'text', text: 'ok' }] }),
      };
      const local = new LocalAgent({ tools: () => Promise.resolve(upstream), event: (event) => events.push(event), changed: () => undefined, log: () => undefined, choices: noChoices, fetch: strata.fetchFn });
      await local.refresh();
      await local.send('Hold this', [], `[PartBuddy: printer note]\n${photo}`, [png], 'photo');
      await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
      const body = strata.bodies[0] ?? {};
      const user = (body.messages as { role: string }[] | undefined)?.filter((message) => message.role === 'user');
      return { messages: JSON.stringify(user), tools: JSON.stringify(body.tools), events };
    };
    const blind = await run(false);
    expect(blind.messages).toContain(UNSEEN_PICTURE);
    expect(blind.messages).toContain('printer note');
    expect(blind.messages).not.toContain('is a photo');
    expect(blind.messages).not.toContain('image_url');
    expect(blind.events).toContainEqual({ type: 'error', message: 'qwen3.8-flash-next-iq3_xxs · Strata cannot see pictures; it got your words only.' });
    const seeing = await run(true);
    expect(seeing.messages).toContain('is a photo');
    expect(seeing.messages).toContain('image_url');
    expect(seeing.messages).not.toContain(UNSEEN_PICTURE);
    // No screenshot on the own loop; compare_picture stays, as its measures come as text, and so does the photo note's step.
    expect(seeing.messages).toContain('check the outline with `compare_picture`');
    expect(seeing.tools).toContain('measure');
    expect(seeing.tools).toContain('compare_picture');
    expect(seeing.tools).not.toContain('screenshot');
  });

  it('says so when Strata wants an API key', async () => {
    const local = new LocalAgent({ tools: () => Promise.resolve(null), event: () => undefined, changed: () => undefined, log: () => undefined, choices: noChoices, fetch: fakeStrata({ ...HEALTH, api_key: true }).fetchFn });
    const status = await local.refresh();
    expect(status.state).toBe('unavailable');
    expect(status.detail).toContain('API key');
  });
});

// The Strata desktop app 0.2.49 on its own port, after app/host/server/index.mjs (/api/health, openai) and native-models.mjs (nativeModelEntries).
const APP_HEALTH = { ok: true, uptimeSec: 812, backend: null, engine: { state: 'idle' }, clients: 1, ownWindow: true };
const appRow = (id: string, status: object = { value: 'loaded' }, more: object = {}) => ({
  id,
  object: 'model',
  owned_by: 'strata',
  status,
  architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] },
  context_length: 65536,
  meta: { instanceId: 'a1', gpus: [0], label: 'Qwen4 35B', aliases: [id, 'qwen4'], n_ctx: 65536 },
  ...more,
});
const APP_MODELS = { object: 'list', data: [appRow('qwen4-35b-iq4_s'), appRow('qwen4', { value: 'loaded' }, { alias_of: 'qwen4-35b-iq4_s' })] };

/** The app on :47831 with `models` (a number: that refusal) and, with `terminal`, `strata serve` on :8080 too. */
function fakeStrataApp(models: object | number, terminal = false) {
  const asked: { url: string; body: Record<string, unknown> }[] = [];
  const serve = fakeStrata();
  const fetchFn = ((input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.port === '8080' && terminal) return serve.fetchFn(input, init);
    if (url.port !== '47831') return Promise.reject(new TypeError('fetch failed'));
    if (url.pathname === '/api/health') return Promise.resolve(Response.json(APP_HEALTH));
    if (url.pathname === '/v1/models') return Promise.resolve(typeof models === 'number' ? Response.json({ error: 'Invalid API key' }, { status: models }) : Response.json(models));
    if (url.pathname === '/v1/chat/completions') {
      asked.push({ url: url.href, body: JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown> });
      url.port = '8080';
      return serve.fetchFn(url, init);
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  }) as typeof fetch;
  return { fetchFn, asked };
}

describe('a model loaded in the Strata desktop app', () => {
  const agentWith = (fetchFn: typeof fetch, events: AgentEvent[] = []) =>
    new LocalAgent({ tools: () => Promise.resolve({ instructions: () => undefined, listTools: () => Promise.resolve([{ name: 'measure', inputSchema: { type: 'object', properties: {} } }]), callTool: () => Promise.resolve({ content: [] }) }), event: (event) => events.push(event), changed: () => undefined, log: () => undefined, choices: noChoices, fetch: fetchFn });

  it('is offered and answers through the app, with tools and effort', async () => {
    const app = fakeStrataApp(APP_MODELS);
    const events: AgentEvent[] = [];
    const local = agentWith(app.fetchFn, events);
    const status = await local.refresh();
    expect(status).toMatchObject({ state: 'ready', account: 'Strata', model: 'strata:qwen4-35b-iq4_s' });
    expect(status.models).toEqual([{ id: 'strata:qwen4-35b-iq4_s', name: 'qwen4-35b-iq4_s · Strata', efforts: ['low', 'medium', 'high'], description: 'In memory · 64K context', context: 65536 }]);
    await local.chooseModel({ model: 'strata:qwen4-35b-iq4_s', effort: 'high' }, false);
    await local.send('Hello');
    await vi.waitFor(() => expect(events.some((e) => e.type === 'done')).toBe(true));
    expect(events.find((e) => e.type === 'done')).toMatchObject({ ok: true });
    expect(app.asked[0]).toMatchObject({ url: 'http://127.0.0.1:47831/v1/chat/completions', body: { model: 'qwen4-35b-iq4_s', reasoning_effort: 'high' } });
    expect((app.asked[0]?.body.tools as unknown[] | undefined)?.length).toBe(1);
  });

  it('stands beside a Strata started in the terminal', async () => {
    const status = await agentWith(fakeStrataApp(APP_MODELS, true).fetchFn).refresh();
    expect(status.models?.map((model) => model.id)).toEqual(['strata:qwen3.8-flash-next-iq3_xxs', 'strata:qwen4-35b-iq4_s']);
  });

  it('says what to do in Strata when a key is set or no model is loaded', async () => {
    const locked = await agentWith(fakeStrataApp(401).fetchFn).refresh();
    expect(locked.state).toBe('unavailable');
    expect(locked.detail).toContain('Remove the API key in Strata');
    const empty = await agentWith(fakeStrataApp({ object: 'list', data: [] }).fetchFn).refresh();
    expect(empty.detail).toContain('no model is loaded');
  });

  it('reads context, pictures and state, and leaves aliases and the design demo out', () => {
    // A model the app loads on the first request (lazyModelEntries), and a row of its demo mode, which has no native engine.
    const rows = { data: [...APP_MODELS.data, appRow('ling-3', { value: 'unloaded', lazy_load: true }, { architecture: { input_modalities: ['text'] }, context_length: undefined }), { id: 'demo', object: 'model', owned_by: 'strata', meta: { mode: 'simulated' } }] };
    expect(strataFromModels(rows).map(({ model, context, vision, loaded }) => ({ model, context, vision, loaded }))).toEqual([
      { model: 'qwen4-35b-iq4_s', context: 65536, vision: true, loaded: true },
      { model: 'ling-3', context: null, vision: false, loaded: false },
    ]);
  });
});
