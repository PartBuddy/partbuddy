import { randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { AgentEvent, AgentStatus, ModelChoice, ModelOption, Phase, Selection } from '../../shared/contract';
import { ClaudeSession, findClaudeCode, keepsConversation, listModels, readAuth, readVersion, startSignIn, type ClaudeAuth, type ClaudeCommand, type ClaudeEvent } from './claudeCode';
import { userEvent, type AgentBackend, type PictureKind } from './assistant';
import { GateProxy, type UpstreamTools } from './gateProxy';
import { allowedChoice, choiceStatus, CLAUDE_PHASES, CLAUDE_STANDARD, phaseChoices, phaseStatus, withoutChoice, type ChoiceStore, type PhaseStore } from './modelChoice';
import { tokensLine } from './loop';
import { withToolNotes } from './toolNotes';
import type { TurnReview } from './review';
import { composeMessage } from './viewContext';

/**
 * PartBuddy uses Claude Code with a Claude subscription (Pro, Max) by default and runs it with
 * API billing only after the user allowed that (decided 2026-11-04). Claude Code itself is not
 * changed and keeps all its sign-in methods, as Anthropic's terms require.
 */
export function stateFor(auth: ClaudeAuth, apiBillingAllowed: boolean): AgentStatus['state'] {
  if (!auth.loggedIn) return 'signedOut';
  return auth.method === 'claude.ai' || apiBillingAllowed ? 'ready' : 'needsSubscription';
}

export interface AgentServiceOptions {
  env: NodeJS.ProcessEnv;
  home: string;
  /** Private folder for the agent's working directory and its MCP configuration. */
  workDir: string;
  /** Whether the user allowed API billing for Claude Code, and storing that choice. */
  apiBilling: { get(): boolean; set(allow: boolean): void };
  /** SolidCraft's tools for the connected app, or null while SolidCraft is not connected. */
  tools(): Promise<UpstreamTools | null>;
  /** The model and effort kept for new chats (B1). */
  choices: ChoiceStore;
  /** The models per step kept for new chats (issue #446). */
  phases?: PhaseStore;
  /** Whether the assistant may research on the web (B7); read when a conversation starts. */
  research?: () => boolean;
  /** Lists the models of the plan; Claude Code's own `initialize` answer by default (tests replace it). */
  listModels?: (claude: ClaudeCommand) => Promise<ModelOption[]>;
  /** The review before "done" (review.ts), asked when Claude Code ends a turn. */
  review?: TurnReview;
  log(message: string): void;
}

export interface AgentListeners {
  status(status: AgentStatus): void;
  event(event: AgentEvent): void;
}

/**
 * Runs the user's Claude Code against SolidCraft through the gate proxy (ADR 0015): finds the
 * program, shows whether the user is signed in, starts one headless session per conversation
 * and reports text and every tool decision to the renderer.
 */
export class AgentService implements AgentBackend {
  private current: AgentStatus = { agent: 'claude-code', state: 'checking' };
  private claude: ClaudeCommand | null = null;
  private session: ClaudeSession | null = null;
  private proxy: GateProxy | null = null;
  private usage: AgentStatus['usage'] | null = null;
  /** The session's size after its last request and its model's window; 0 while unknown. */
  private context = { used: 0, size: 0 };
  private configPath: string | null = null;
  /** The models of the user's plan, once Claude Code listed them. */
  private models: ModelOption[] | null = null;
  /** The running `claude auth login`; a new sign-in replaces it instead of piling up processes (issue #445). */
  private login: ReturnType<typeof startSignIn> | null = null;
  /** Model and effort from the next turn on; null: Claude Code's own default. */
  private choice: ModelChoice | null = null;
  /** One model the user picked for every step of this chat (issue #446). */
  private pinned: ModelChoice | null = null;
  /** The step of the running or last turn. */
  private phase: Phase = 'plan';
  /** The model the running session works with now. */
  private sessionChoice: ModelChoice | null = null;
  /** Claude Code compacted the session since the last message: the next one counts as fresh (audit H-11). */
  private compacted = false;
  /** The user pressed Stop or started a new conversation in this turn: no send-back for the review. */
  private stopping = false;
  /** Claude Code answered and only the check is waited for: nothing to interrupt. */
  private settling = false;
  /** How long the turn took before it was sent back for the review. */
  private reviewMs = 0;
  /** The id of the running or last conversation, kept with the chat (Manuel, 2026-12-06). */
  private sessionId: string | null = null;
  /** A kept conversation the next message goes on with instead of starting a new one. */
  private resumeId: string | null = null;

  constructor(
    private readonly options: AgentServiceOptions,
    private readonly listeners: AgentListeners,
  ) {}

  status(): AgentStatus {
    return this.current;
  }

  /** One look at a time: a second call while one runs gets the same answer instead of more Claude Code processes. */
  private looking: Promise<AgentStatus> | null = null;

  refresh(): Promise<AgentStatus> {
    this.looking ??= this.look().finally(() => {
      this.looking = null;
    });
    return this.looking;
  }

  private async look(): Promise<AgentStatus> {
    const claude = findClaudeCode(this.options.env, this.options.home);
    this.claude = claude;
    if (!claude) {
      this.setStatus({ agent: 'claude-code', state: 'notInstalled' });
      return this.current;
    }
    try {
      const [version, auth] = await Promise.all([readVersion(claude, this.options.env), readAuth(claude, this.options.env)]);
      const allowed = this.options.apiBilling.get();
      const status: AgentStatus = { agent: 'claude-code', state: stateFor(auth, allowed), version, apiBillingAllowed: allowed };
      if (auth.method) status.method = auth.method;
      if (auth.plan) status.plan = auth.plan;
      if (this.session?.running && auth.loggedIn) status.state = this.current.state === 'busy' ? 'busy' : 'ready';
      this.setStatus(status);
      if (auth.loggedIn) await this.readModels(claude);
    } catch (error) {
      this.setStatus({ agent: 'claude-code', state: 'unavailable', detail: (error as Error).message.slice(0, 500) });
    }
    return this.current;
  }

  signIn(): void {
    if (!this.claude) return;
    if (this.login?.exitCode === null) {
      this.options.log('Claude Code sign-in replaced by a new attempt');
      this.login.kill();
    }
    this.options.log('Claude Code sign-in started');
    const child = startSignIn(this.claude, this.options.env);
    this.login = child;
    child.once('error', (error) => {
      this.options.log(`Warning: Claude Code sign-in could not start: ${error.message}`);
    });
    child.once('exit', (code) => {
      if (this.login === child) this.login = null;
      this.options.log(`Claude Code sign-in ended (${code === null ? 'stopped' : `exit ${String(code)}`})`);
      // Another account may have another plan: its models are read again.
      this.models = null;
      void this.refresh();
    });
  }

  async send(text: string, selections: Selection[] = [], note: string | null = null, images: readonly Uint8Array[] = [], kind: PictureKind = 'sketch', phase: Phase = 'build'): Promise<void> {
    if (this.current.state !== 'ready') throw new Error(`assistant is ${this.current.state}`);
    this.phase = phase;
    const tools = await this.options.tools();
    if (!tools) {
      this.listeners.event({ type: 'error', message: 'SolidCraft is not connected' });
      return;
    }
    await this.ensureSession(tools);
    this.use(this.steps()?.[phase] ?? null);
    this.stopping = false;
    this.reviewMs = 0;
    // The notes for a fresh conversation (print profile, check) were read before this call and go with this message.
    this.compacted = false;
    const message = composeMessage(text, selections, note);
    this.listeners.event(userEvent(text, message.label, message.summary, images.length > 0 ? kind : undefined));
    this.setStatus({ ...this.current, state: 'busy' });
    this.proxy?.newTurn();
    this.session?.send(message.prompt, images);
  }

  /** Model and effort from the next turn on, in a running session too (B1). */
  async chooseModel(choice: ModelChoice, asDefault: boolean): Promise<void> {
    if (!this.models) throw new Error('Claude Code has not listed its models yet');
    const allowed = allowedChoice(this.models, choice);
    if (!allowed) throw new Error(`model ${choice.model} is not offered by this plan`);
    this.choice = allowed;
    this.pinned = allowed;
    if (asDefault) this.options.choices.set('claude-code', allowed);
    this.use(allowed);
    this.setStatus(this.current);
    await Promise.resolve();
  }

  async phaseModel(phase: Phase, choice: ModelChoice | null): Promise<void> {
    if (!this.models) throw new Error('Claude Code has not listed its models yet');
    const allowed = choice ? allowedChoice(this.models, choice) : null;
    if (choice && !allowed) throw new Error(`model ${choice.model} is not offered by this plan`);
    this.options.phases?.setPhase('claude-code', phase, allowed);
    this.setStatus(this.current);
    await Promise.resolve();
  }

  async automatic(): Promise<void> {
    this.pinned = null;
    this.setStatus(this.current);
    await Promise.resolve();
  }

  /** The model of each step in this chat (modelChoice.ts `phaseChoices`). */
  private steps() {
    return phaseChoices(this.models ?? [], this.choice, this.pinned, this.options.phases?.phases('claude-code') ?? {}, CLAUDE_PHASES);
  }

  /** Switches the running session to a step's model when it works with another (`set_model`, B1). */
  private use(choice: ModelChoice | null): void {
    if (!choice || !this.session?.running) return;
    if (this.sessionChoice?.model === choice.model && this.sessionChoice.effort === choice.effort) return;
    this.session.choose(choice);
    this.sessionChoice = choice;
    this.options.log(`Claude Code ${this.phase} with ${choice.model} ${choice.effort ?? ''}`.trimEnd());
  }

  async allowApiBilling(allow: boolean): Promise<void> {
    this.options.apiBilling.set(allow);
    if (!allow) {
      // The session ends: the next message starts one under the new billing.
      this.stopping = true;
      await this.session?.stop();
    }
    await this.refresh();
  }

  /** Claude Code keeps its own sign-in; signing out happens there. */
  async signOut(): Promise<void> {
    await Promise.resolve();
  }

  /**
   * Stops the turn, not the session: ending the process lost the whole conversation (plan, photos) for the next message,
   * which then started fresh with only a short summary (Manuel's test, 2026-12-06).
   */
  async stop(): Promise<void> {
    // A turn ending after Stop is not sent back for the review.
    this.stopping = true;
    if (!this.settling) this.session?.interrupt();
    await Promise.resolve();
  }

  /** Ends the session; Claude Code keeps it, so `resumeConversation` can take it up again. */
  async newConversation(): Promise<void> {
    this.stopping = true;
    await this.session?.stop();
    this.session = null;
    this.sessionId = null;
    this.resumeId = null;
    this.pinned = null;
    this.phase = 'plan';
    this.context = { used: 0, size: 0 };
    this.setStatus(this.current);
  }

  /**
   * A stopped or ended Claude Code session is not resumed (`--no-session-persistence`). A compacted one kept only a
   * summary of earlier messages, so the notes they carried (print profile, check) go again with the next one.
   */
  freshConversation(): boolean {
    return (!this.session?.running && this.resumeId === null) || this.compacted;
  }

  conversationId(): string | null {
    return this.sessionId ?? this.resumeId;
  }

  /** Goes on with the kept conversation `id` at the next message, if Claude Code still has it; false otherwise. */
  resumeConversation(id: string | null): boolean {
    if (this.session?.running) return id !== null && id === this.sessionId;
    this.resumeId = id !== null && keepsConversation(this.options.env, this.options.workDir, id) ? id : null;
    if (id && !this.resumeId) this.options.log('the kept Claude Code conversation is gone; the next message starts a new one with a summary');
    return this.resumeId !== null;
  }

  async dispose(): Promise<void> {
    this.stopping = true;
    await this.session?.stop();
    this.session = null;
    await this.proxy?.stop();
    this.proxy = null;
    if (this.configPath) rmSync(this.configPath, { force: true });
    this.configPath = null;
  }

  private async ensureSession(tools: UpstreamTools): Promise<void> {
    if (this.session?.running) return;
    if (!this.claude) throw new Error('Claude Code is not installed');
    // The sign-in may have changed since the last check (an API key set in the meantime).
    const auth = await readAuth(this.claude, this.options.env);
    const state = stateFor(auth, this.options.apiBilling.get());
    if (state !== 'ready') {
      this.setStatus({ ...this.current, state });
      throw new Error('Claude Code is not signed in with a Claude subscription');
    }
    await this.proxy?.stop();
    const proxy = new GateProxy(tools, (record) => {
      const event: AgentEvent = { type: 'tool', id: record.id, name: record.name, summary: record.summary, decision: record.decision };
      if (record.reason) event.reason = record.reason.slice(0, 500);
      if (record.ok !== undefined) event.ok = record.ok;
      this.listeners.event(event);
    });
    await proxy.start();
    this.proxy = proxy;

    // The bearer token lives in a file only this user can read, never on a command line.
    mkdirSync(this.options.workDir, { recursive: true });
    const configPath = join(this.options.workDir, `mcp-${randomBytes(6).toString('hex')}.json`);
    const config = { mcpServers: { partbuddy: { type: 'http', url: proxy.url, headers: { Authorization: `Bearer ${proxy.token}` } } } };
    writeFileSync(configPath, JSON.stringify(config), { mode: 0o600 });
    if (this.configPath) rmSync(this.configPath, { force: true });
    this.configPath = configPath;

    let announced = false;
    this.context = { used: 0, size: 0 };
    this.compacted = false;
    // The session starts with the model of the step at hand; `use` switches it for later steps.
    this.sessionChoice = this.steps()?.[this.phase] ?? this.choice;
    const resume = this.resumeId !== null;
    this.sessionId = this.resumeId ?? randomUUID();
    this.resumeId = null;
    if (resume) this.options.log('Claude Code goes on with the kept conversation');
    const session = new ClaudeSession({ claude: this.claude, env: this.options.env, cwd: this.options.workDir, mcpConfigPath: configPath, choice: this.sessionChoice, research: this.options.research?.() ?? false, instructions: withToolNotes(tools.instructions()), sessionId: this.sessionId, resume });
    session.onEvent((event) => {
      switch (event.type) {
        case 'textDelta':
        case 'text':
        case 'source':
          this.listeners.event(event);
          break;
        case 'done':
          void this.ended(event, session);
          break;
        case 'exited':
          if (this.current.state === 'busy') {
            this.listeners.event({ type: 'done', ok: false, durationMs: null, detail: 'stopped' });
            this.setStatus({ ...this.current, state: 'ready' });
          }
          this.options.log(`Claude Code session ended (${event.code ?? 'killed'})`);
          // A session that left on its own (a crash, an expired sign-in) goes on at the next message.
          if (this.session === session && this.sessionId) this.resumeConversation(this.sessionId);
          break;
        case 'usage':
          this.usage = event.windows;
          this.setStatus(this.current);
          break;
        case 'context':
          // Tokens come with each request, the window with the turn's result.
          this.context = { used: event.used ?? this.context.used, size: event.size ?? this.context.size };
          if (event.size) this.setStatus(this.current);
          break;
        case 'compacted':
          this.compacted = true;
          this.options.log(`Claude Code compacted its context (${event.tokens === null ? 'size unknown' : `${String(event.tokens)} tokens before`}); the next message carries the print profile and the check again`);
          break;
        case 'started':
          // Claude Code reports `init` at the start of every turn of the same session (checked
          // with 2.1.302: same session id, earlier messages remembered), so only the first counts.
          if (!announced) this.options.log(`Claude Code session started (${event.model ?? 'default model'})`);
          announced = true;
          // The id Claude Code itself names is the one it keeps the conversation under.
          if (event.sessionId && this.session === session) this.sessionId = event.sessionId;
          break;
      }
    });
    session.start();
    this.session = session;
  }

  /** Claude Code ended a pass of the turn: back to it once more (review.ts), or the turn is done. */
  private async ended(event: Extract<ClaudeEvent, { type: 'done' }>, session: ClaudeSession): Promise<void> {
    // Each pass of the turn (the review's send-back too) is logged with what it cost (issue #446).
    if (event.tokens) this.options.log(tokensLine('Claude Code', event.tokens));
    // A changing turn that ended without the review goes back to the model once (review.ts); the user sees no end yet.
    // The gate proxy's repeat count is not reset: the send-back is the same user turn, and the review call differs
    // from any call before it, so it never counts as a repeat.
    if (event.ok) {
      const gone = () => this.session !== session || !session.running;
      this.settling = true;
      await this.options.review?.settled(() => this.stopping || gone());
      this.settling = false;
      // The session ended meanwhile, and its exit ends the turn.
      if (gone()) return;
    }
    const back = event.ok && !this.stopping && session.running ? (this.options.review?.due() ?? null) : null;
    if (back) {
      this.reviewMs += event.durationMs ?? 0;
      // The review runs as its own step, with its model (issue #446).
      this.phase = 'review';
      this.use(this.steps()?.review ?? null);
      this.setStatus(this.current);
      session.send(back);
      return;
    }
    if (event.ok && !this.stopping) {
      this.settling = true;
      await this.options.review?.ended();
      this.settling = false;
      if (this.session !== session || !session.running) return;
    }
    // An interrupted turn ends as `error_during_execution`; after Stop the chat says stopped, not failed.
    const { reason, ...done } = this.stopping && event.detail === 'error_during_execution' ? { ...event, detail: 'stopped', reason: undefined } : event;
    delete done.tokens;
    // The whole turn, the review pass included.
    if (done.durationMs !== null) done.durationMs += this.reviewMs;
    this.reviewMs = 0;
    if (reason) this.options.log(`Claude Code ended the turn with: ${reason}`);
    // The reason goes along: the chat's card names it and copies it for a bug report (usability U-13).
    this.listeners.event(reason ? { ...done, reason } : done);
    // The chat says to sign in again; the chip and the panel show it as well.
    this.setStatus({ ...this.current, state: done.detail === 'signedOut' ? 'signedOut' : 'ready' });
    // The answer's words are not the last say: `auth status` decides, so a sign-in that still holds
    // does not lock the chat until the next start.
    if (done.detail === 'signedOut') void this.refresh();
  }

  /**
   * Reads the plan's models once per start of the app; the kept choice applies once it proves offered.
   * Not at every refresh: each reading is a Claude Code process of its own, and the fewer of them start,
   * the less often two renew the sign-in at the same moment.
   */
  private async readModels(claude: ClaudeCommand): Promise<void> {
    if (this.models && this.models.length > 0) return;
    try {
      mkdirSync(this.options.workDir, { recursive: true });
      const models = await (this.options.listModels ?? ((command) => listModels(command, this.options.env, this.options.workDir)))(claude);
      this.models = models;
      // Without a kept choice PartBuddy's own standard, and where the plan has no such model its first one with its fallback effort.
      this.choice =
        allowedChoice(models, this.choice ?? this.options.choices.get('claude-code')) ?? allowedChoice(models, CLAUDE_STANDARD) ?? allowedChoice(models, models[0] ? { model: models[0].id, effort: null } : null);
      this.setStatus(this.current);
    } catch (error) {
      this.options.log(`Claude Code models could not be listed: ${(error as Error).message}`);
    }
  }

  private setStatus(status: AgentStatus): void {
    // The review belongs to the turn alone: however it ended, the next message builds, and the chip names that model.
    if (status.state !== 'busy' && this.phase === 'review') this.phase = 'build';
    this.current = {
      ...withoutChoice(status),
      ...choiceStatus(this.models, this.steps()?.[this.phase] ?? this.choice, this.options.choices.get('claude-code')),
      ...(this.models ? phaseStatus(this.steps(), this.phase, this.pinned !== null, this.options.phases?.phases('claude-code') ?? {}) : {}),
      // The last limits Claude Code reported stay through refreshes until the next answer brings new ones.
      ...(this.usage && status.state !== 'signedOut' && status.state !== 'notInstalled' ? { usage: this.usage } : {}),
    };
    delete this.current.context;
    if (this.session?.running && this.context.size > 0 && this.context.used > 0) this.current.context = { ...this.context };
    this.listeners.status(this.current);
  }
}
