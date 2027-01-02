import { randomUUID } from 'node:crypto';

import { createOpenAI } from '@ai-sdk/openai';
import { stepCountIs, streamText, type ModelMessage } from 'ai';

import type { AgentEvent, AgentStatus, ModelChoice, ModelOption, Phase, Selection } from '../../shared/contract';
import { userEvent, type AgentBackend, type PictureKind } from '../agents/assistant';
import { allowedChoice, choiceStatus, listedPhases, phaseChoices, phaseStatus, type ChoiceStore, type PhaseStore } from '../agents/modelChoice';
import type { UpstreamTools } from '../agents/gateProxy';
import { contextAfter, instructionsFor, roundsLine, tokensLine, turnTokens, withEarlierResultsCleared, LOOP_NOTICE, MAX_STEPS, policyToolSet, repeatsItself, ROUNDS_DETAIL, usedAllRounds, withRoundsNote } from '../agents/loop';
import { sourceOfUrl } from '../agents/research';
import type { TurnReview } from '../agents/review';
import { composeMessage } from '../agents/viewContext';
import type { ChatGptAccount } from './account';
import { RESOURCE } from './oauth';

/**
 * ChatGPT plan usage in PartBuddy's own agent loop (ADR 0005, ADR 0015): the Vercel AI SDK with
 * the OpenAI Responses provider, the user's OAuth access token per request, SolidCraft's tools in
 * one namespace, and the same tool policy as the gate proxy. Requests follow the preview rules of
 * Sign in with ChatGPT: `store: false`, streaming, instructions instead of system messages, full
 * history in every request, no temperature or output-token limit.
 */

export interface ChatGptAgentOptions {
  account: ChatGptAccount;
  tools(): Promise<UpstreamTools | null>;
  event(event: AgentEvent): void;
  changed(): void;
  log(message: string): void;
  /** The model and effort kept for new chats (B1). */
  choices: ChoiceStore;
  /** The models per step kept for new chats (issue #446). */
  phases?: PhaseStore;
  /** Whether ChatGPT may search the web (B7); read for every request. */
  research?: () => boolean;
  /** The review before "done" (review.ts), asked when the model ends a turn. */
  review?: TurnReview;
  fetch?: typeof fetch;
}

/**
 * Listed as efforts, but ways Codex itself works: it delegates to subagents, or keeps going on its own. PartBuddy does
 * neither, and Codex never sends these names to the API (codex-rs/protocol/src/openai_models/reasoning_effort.rs).
 */
const CODEX_MODES = ['ultra', 'persistent'];

/**
 * The models of the ChatGPT account from `/models` (B1): those listed for pickers, with their
 * names and reasoning levels as the Codex model list carries them (`display_name`,
 * `supported_reasoning_levels[].effort`, `default_reasoning_level`). Unknown fields are ignored.
 */
export function modelsFromList(body: unknown): ModelOption[] {
  const models = (body as { models?: unknown } | null)?.models;
  if (!Array.isArray(models)) return [];
  const word = (value: unknown) => (typeof value === 'string' && /^[a-z][a-z0-9_-]{0,19}$/.test(value) ? value : null);
  const options: ModelOption[] = [];
  for (const raw of models as Record<string, unknown>[]) {
    if (raw.visibility !== 'list' || typeof raw.slug !== 'string' || raw.slug.length === 0 || raw.slug.length > 80) continue;
    const levels = Array.isArray(raw.supported_reasoning_levels) ? (raw.supported_reasoning_levels as { effort?: unknown }[]) : [];
    const efforts = levels.map((level) => word(level.effort)).filter((effort): effort is string => effort !== null && !CODEX_MODES.includes(effort)).slice(0, 12);
    const option: ModelOption = { id: raw.slug, name: typeof raw.display_name === 'string' ? raw.display_name.slice(0, 80) : raw.slug, efforts };
    if (typeof raw.description === 'string') option.description = raw.description.slice(0, 200);
    const fallback = word(raw.default_reasoning_level);
    if (fallback && efforts.includes(fallback)) option.defaultEffort = fallback;
    if (typeof raw.context_window === 'number' && Number.isInteger(raw.context_window) && raw.context_window > 0) option.context = raw.context_window;
    options.push(option);
  }
  return options.slice(0, 30);
}

/**
 * The plan's limits from the headers of a Codex answer (issue #446), as Codex itself reads them
 * (codex-rs/codex-api/src/rate_limits.rs): `x-codex-primary-used-percent`, `-window-minutes` and `-reset-at`, the same
 * for `secondary`. Windows of 5 hours and 7 days get the names Claude Code uses, so the chat words them alike.
 */
export function usageFromHeaders(headers: Headers): NonNullable<AgentStatus['usage']> {
  const usage: NonNullable<AgentStatus['usage']> = [];
  for (const slot of ['primary', 'secondary']) {
    const number = (name: string) => {
      const value = Number(headers.get(`x-codex-${slot}-${name}`) ?? Number.NaN);
      return Number.isFinite(value) ? value : null;
    };
    const percent = number('used-percent');
    if (percent === null) continue;
    const minutes = number('window-minutes');
    const reset = number('reset-at');
    usage.push({
      window: minutes === 300 ? 'five_hour' : minutes === 10080 ? 'seven_day' : minutes === null ? slot : `${String(Math.round(minutes))} min`,
      used: Math.min(1, Math.max(0, percent / 100)),
      resetsAt: reset !== null && Number.isInteger(reset) && reset >= 0 ? reset : null,
    });
  }
  return usage;
}

export class ChatGptAgent implements AgentBackend {
  /** The models of the account, once listed. */
  private models: ModelOption[] | null = null;
  /** Model and effort from the next turn on: the plan's, from which the other steps follow. */
  private choice: ModelChoice | null = null;
  /** One model the user picked for every step of this chat (issue #446). */
  private pinned: ModelChoice | null = null;
  /** The step of the running or last turn. */
  private phase: Phase = 'plan';
  private history: ModelMessage[] = [];
  /**
   * Sent as `prompt_cache_key` with every request of the conversation, as Codex does with its session id (issue #446):
   * OpenAI routes requests with the same key to the same cache, so the role, tools and history already sent are read
   * from it instead of counted again in full.
   */
  private cacheKey = randomUUID();
  /**
   * The sticky-routing token of the running turn (`x-codex-turn-state`): the server sets it on the turn's first answer,
   * and Codex sends it back with every further request of that turn, never in another turn (codex-rs/core/src/client.rs).
   */
  private turnState: string | null = null;
  private abort: AbortController | null = null;
  private busy = false;
  private sequence = 0;
  /** Set when the plan's backend refused the web search tool; requests go on without it. */
  private webSearchRefused = false;
  /** How full the conversation is after the last turn. */
  private context: AgentStatus['context'] | null = null;
  /** The plan's limits from the last answer's headers. */
  private usage: AgentStatus['usage'] | null = null;
  /** The last turn used all its tool rounds; the next message tells the model (audit R57). */
  private cutShort = false;

  constructor(private readonly options: ChatGptAgentOptions) {}

  status(): AgentStatus {
    const account = this.options.account.status();
    const status: AgentStatus = { agent: 'chatgpt', state: 'signedOut' };
    if (account.state === 'signingIn') status.state = 'checking';
    if (account.state === 'signedIn') status.state = this.busy ? 'busy' : 'ready';
    if (account.state === 'planDisabled') {
      status.state = 'unavailable';
      status.detail = 'ChatGPT plan usage was not allowed for PartBuddy';
    }
    if (account.email) status.account = account.email;
    if (account.detail && !status.detail) status.detail = account.detail;
    if (this.context && account.state === 'signedIn') status.context = this.context;
    if (this.usage && account.state === 'signedIn') status.usage = this.usage;
    const steps = this.steps();
    return {
      ...status,
      ...choiceStatus(this.models, steps?.[this.phase] ?? this.choice, this.options.choices.get('chatgpt')),
      ...phaseStatus(steps, this.phase, this.pinned !== null, this.options.phases?.phases('chatgpt') ?? {}),
    };
  }

  /** The model of each step in this chat (modelChoice.ts `phaseChoices`). */
  private steps() {
    const models = this.models ?? [];
    return phaseChoices(models, this.choice, this.pinned, this.options.phases?.phases('chatgpt') ?? {}, listedPhases(models, this.choice));
  }

  async refresh(): Promise<AgentStatus> {
    if (this.options.account.status().state === 'signedIn' && !this.models) {
      try {
        await this.readModels();
      } catch (error) {
        this.options.log(`ChatGPT model list failed: ${(error as Error).message}`);
      }
    }
    this.options.changed();
    return this.status();
  }

  signIn(): void {
    void this.options.account.signIn().then(() => this.refresh());
  }

  async signOut(): Promise<void> {
    await this.stop();
    this.history = [];
    this.cacheKey = randomUUID();
    this.pinned = null;
    this.phase = 'plan';
    this.context = null;
    this.cutShort = false;
    this.models = null;
    this.choice = null;
    await this.options.account.signOut();
    this.options.changed();
  }

  async stop(): Promise<void> {
    this.abort?.abort();
    await Promise.resolve();
  }

  /** Forgets the conversation; PartBuddy sends the whole history with every request. */
  async newConversation(): Promise<void> {
    await this.stop();
    this.history = [];
    this.cacheKey = randomUUID();
    this.pinned = null;
    this.phase = 'plan';
    this.context = null;
    this.cutShort = false;
  }

  async dispose(): Promise<void> {
    await this.stop();
  }

  freshConversation(): boolean {
    return this.history.length === 0;
  }

  async send(text: string, selections: Selection[] = [], note: string | null = null, images: readonly Uint8Array[] = [], kind: PictureKind = 'sketch', phase: Phase = 'build'): Promise<void> {
    this.phase = phase;
    if (this.status().state !== 'ready') throw new Error(`assistant is ${this.status().state}`);
    const upstream = await this.options.tools();
    if (!upstream) {
      this.options.event({ type: 'error', message: 'SolidCraft is not connected' });
      return;
    }
    if (!this.choice) await this.readModels();
    const message = composeMessage(text, selections, withRoundsNote(this.cutShort, note));
    this.cutShort = false;
    this.options.event(userEvent(text, message.label, message.summary, images.length > 0 ? kind : undefined));
    this.history = withEarlierResultsCleared(this.history);
    this.history.push(
      images.length > 0
        ? { role: 'user', content: [{ type: 'text', text: message.prompt }, ...images.map((image) => ({ type: 'image' as const, image, mediaType: 'image/png' }))] }
        : { role: 'user', content: message.prompt },
    );
    this.busy = true;
    this.options.changed();
    const abort = new AbortController();
    this.abort = abort;
    void this.run(upstream, abort.signal).finally(() => {
      // The review belongs to the turn alone: however it ended, the next message builds, and the chip names that model.
      if (this.phase === 'review') this.phase = 'build';
      this.busy = false;
      this.abort = null;
      this.options.changed();
    });
  }

  private async run(upstream: UpstreamTools, signal: AbortSignal): Promise<void> {
    const started = Date.now();
    let research = false;
    this.turnState = null;
    try {
      const provider = createOpenAI({ apiKey: 'replaced-per-request', baseURL: RESOURCE, fetch: this.authorizedFetch() });
      research = (this.options.research?.() ?? false) && !this.webSearchRefused;
      const tools = {
        ...(await policyToolSet(upstream, {
          nextId: () => `chatgpt-${String((this.sequence += 1))}`,
          event: (event) => {
            this.options.event(event);
          },
          providerOptions: { openai: { namespace: { name: 'solidcraft', description: 'SolidCraft CAD: inspect and change the open design.' } } },
        })),
        ...(research ? { web_search: provider.tools.webSearch({}) } : {}) };
      // Both passes of a turn (the second only after a send-back for the review) share its MAX_STEPS rounds.
      const steps: Awaited<ReturnType<typeof streamText>['steps']>[number][] = [];
      // The turn's own step first; a send-back for the review runs as the review step (issue #446).
      let step = this.steps()?.[this.phase] ?? this.choice;
      let wentOn = false;
      for (;;) {
        this.options.log(`ChatGPT ${this.phase} with ${step?.model ?? '?'} ${step?.effort ?? ''}`.trimEnd());
        const result = streamText({
          model: provider.responses(step?.model ?? ''),
          messages: this.history,
          tools,
          stopWhen: [stepCountIs(MAX_STEPS - steps.length), repeatsItself],
          abortSignal: signal,
          providerOptions: {
            openai: {
              store: false,
              promptCacheKey: this.cacheKey,
              instructions: instructionsFor(upstream, research),
              systemMessageMode: 'remove',
              ...(step?.effort ? { reasoningEffort: step.effort } : {}),
            },
          },
        });
        for await (const part of result.stream) {
          if (part.type === 'text-delta') {
            this.options.event({ type: 'textDelta', text: part.text });
          }
          if (part.type === 'source' && part.sourceType === 'url') {
            const source = sourceOfUrl(part.url, part.title);
            if (source) this.options.event({ type: 'source', source });
          }
          if (part.type === 'error') throw part.error instanceof Error ? part.error : new Error(String(part.error));
        }
        this.history.push(...(await result.responseMessages));
        steps.push(...(await result.steps));
        // A turn that ended right after a web search, without a word to the user, goes on once (seen 2026-11-15, issue #446):
        // otherwise the user's message is spent and has to be sent again.
        if (!wentOn && !signal.aborted && endedSilently(steps)) {
          wentOn = true;
          this.options.log('ChatGPT ended a turn after a web search without an answer; it is sent on once');
          this.history.push({ role: 'user', content: GO_ON });
          continue;
        }
        // A changing turn that ended without the review goes back to the model once (review.ts), with rounds left for it.
        const roundsLeft = !repeatsItself({ steps }) && steps.length <= MAX_STEPS - 2;
        if (roundsLeft) await this.options.review?.settled(() => signal.aborted);
        const back = signal.aborted || !roundsLeft ? null : (this.options.review?.due() ?? null);
        if (!back) {
          if (!signal.aborted && !repeatsItself({ steps })) await this.options.review?.ended();
          break;
        }
        // The send-back line in the chat (review.ts) closes the first pass's words; the second pass gets its own bubble.
        this.history.push({ role: 'user', content: back });
        this.phase = 'review';
        step = this.steps()?.review ?? step;
        this.options.changed();
      }
      // Stopped while the check was waited for, perhaps by a new conversation, which has no context yet.
      if (!signal.aborted) this.context = contextAfter(steps, this.models?.find((model) => model.id === step?.model)?.context) ?? this.context;
      this.options.log(tokensLine('ChatGPT', turnTokens(steps)));
      this.options.log(roundsLine('ChatGPT', steps));
      if (repeatsItself({ steps })) {
        this.options.event({ type: 'error', message: LOOP_NOTICE });
        this.options.event({ type: 'done', ok: false, durationMs: Date.now() - started, detail: 'failed' });
        return;
      }
      if (usedAllRounds(steps)) {
        this.cutShort = true;
        this.options.log(`ChatGPT turn used all ${String(MAX_STEPS)} tool rounds and stopped`);
        this.options.event({ type: 'done', ok: false, durationMs: Date.now() - started, detail: ROUNDS_DETAIL });
        return;
      }
      this.options.event({ type: 'done', ok: true, durationMs: Date.now() - started, detail: null });
    } catch (error) {
      const stopped = signal.aborted;
      if (research && /web.?search/i.test(describeError(error))) {
        // The plan does not offer the web search: say so once and go on without it.
        this.webSearchRefused = true;
        this.options.log('ChatGPT refused the web search; requests go on without it');
      }
      if (!stopped) this.options.event({ type: 'error', message: describeError(error) });
      this.options.event({ type: 'done', ok: false, durationMs: Date.now() - started, detail: stopped ? 'stopped' : 'failed' });
    }
  }

  /** Sends the current access token, renewed when it is about to expire. */
  private authorizedFetch(): typeof fetch {
    const base = this.options.fetch ?? fetch;
    return async (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${await this.options.account.accessToken()}`);
      // "ChatGPT derives cache affinity from the Responses session-id header" (codex-rs/core/src/client.rs, issue #446):
      // the same conversation reaches the same cache only with these, as Codex sends them.
      headers.set('session-id', this.cacheKey);
      headers.set('thread-id', this.cacheKey);
      if (this.turnState) headers.set('x-codex-turn-state', this.turnState);
      const response = await base(input, { ...init, headers });
      this.turnState ??= response.headers.get('x-codex-turn-state');
      const usage = usageFromHeaders(response.headers);
      if (usage.length > 0) {
        this.usage = usage;
        this.options.changed();
      }
      return response;
    };
  }

  /** Model and effort from the next turn on (B1); the conversation keeps its history. */
  async chooseModel(choice: ModelChoice, asDefault: boolean): Promise<void> {
    if (!this.models) await this.readModels();
    const allowed = allowedChoice(this.models ?? [], choice);
    if (!allowed) throw new Error(`model ${choice.model} is not offered for this ChatGPT account`);
    this.choice = allowed;
    this.pinned = allowed;
    if (asDefault) this.options.choices.set('chatgpt', allowed);
    this.options.changed();
  }

  async phaseModel(phase: Phase, choice: ModelChoice | null): Promise<void> {
    if (!this.models) await this.readModels();
    const allowed = choice ? allowedChoice(this.models ?? [], choice) : null;
    if (choice && !allowed) throw new Error(`model ${choice.model} is not offered for this ChatGPT account`);
    this.options.phases?.setPhase('chatgpt', phase, allowed);
    this.options.changed();
  }

  async automatic(): Promise<void> {
    this.pinned = null;
    this.options.changed();
    await Promise.resolve();
  }

  /** The models OpenAI lists for this ChatGPT account, and the choice: the kept one if offered, else the first. */
  private async readModels(): Promise<void> {
    const response = await (this.options.fetch ?? fetch)(`${RESOURCE}/models`, {
      headers: { Authorization: `Bearer ${await this.options.account.accessToken()}` },
    });
    if (!response.ok) throw new Error(`model list: HTTP ${response.status}`);
    const models = modelsFromList(await response.json());
    const first = models[0];
    if (!first) throw new Error('no model is available for this ChatGPT account');
    this.models = models;
    this.choice = allowedChoice(models, this.choice ?? this.options.choices.get('chatgpt')) ?? allowedChoice(models, { model: first.id, effort: null });
  }
}

/** Sent when a turn ended after a web search without an answer. */
export const GO_ON = '[PartBuddy: your turn ended after the web search without a word to the user. Go on with the request.]';

/** The last round only searched the web (the server ran it) and said nothing: the turn stopped half way. */
export function endedSilently(steps: readonly { text: string; toolCalls: readonly { providerExecuted?: boolean }[] }[]): boolean {
  const last = steps.at(-1);
  return last !== undefined && last.text.trim() === '' && last.toolCalls.length > 0 && last.toolCalls.every((call) => call.providerExecuted === true);
}

/** Maps Sign in with ChatGPT errors to a sentence the user can act on. */
function describeError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (text.includes('subscription_sharing_usage_limit_exceeded')) {
    return 'The ChatGPT usage limit is reached. See chatgpt.com/settings/usage; PartBuddy does not switch to another billing.';
  }
  if (text.includes('subscription_sharing_user_not_eligible')) return 'ChatGPT plan usage is not available for this account or workspace.';
  if (text.includes('subscription_sharing_unsupported_capability')) return `OpenAI rejected a request feature: ${text.slice(0, 300)}`;
  return text.slice(0, 500);
}
