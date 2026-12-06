import type { AgentKind, AgentStatus, AssistantState, ModelChoice, Phase, Selection } from '../../shared/contract';
import type { SelectionSummary } from './viewContext';

/** What a picture that goes along with a message is: a rough sketch (F4), a photo (F6) or an SVG drawing. */
export type PictureKind = 'sketch' | 'photo' | 'drawing';

/** The user event of a message, with the selection and the kind of picture that went along. */
export function userEvent(text: string, label: string | undefined, summary?: SelectionSummary, picture?: PictureKind) {
  return {
    type: 'user' as const,
    text,
    ...(label ? { selection: label } : {}),
    ...(summary ? { selected: summary } : {}),
    ...(picture === 'sketch' ? { sketch: true as const } : {}),
    ...(picture === 'photo' ? { photo: true as const } : {}),
    ...(picture === 'drawing' ? { drawing: true as const } : {}),
  };
}

/** One assistant route (ADR 0015). */
export interface AgentBackend {
  status(): AgentStatus;
  refresh(): Promise<AgentStatus>;
  /**
   * `selections`: what the user selected in PartBuddy's view, sent along as a short note.
   * `note`: what the user changed or undid since the model's last turn (work log, M2a) and notes.
   * `images`: PNGs that go along as pictures, a rough sketch (F4), photos (F6) or a drawing as `kind` says.
   * `phase`: the step of the work this turn is, which picks its model (issue #446); building when not given.
   */
  send(text: string, selections?: Selection[], note?: string | null, images?: readonly Uint8Array[], kind?: PictureKind, phase?: Phase): Promise<void>;
  stop(): Promise<void>;
  /** Ends the conversation; the next message starts a new one (another project, B2). */
  newConversation(): Promise<void>;
  /** Model and effort from the next turn on, for every step of this chat; with `asDefault` also kept for new chats (B1). */
  chooseModel(choice: ModelChoice, asDefault: boolean): Promise<void>;
  /** The model of one step for new chats and this one, unless pinned; null: PartBuddy's standard (issue #446). */
  phaseModel(phase: Phase, choice: ModelChoice | null): Promise<void>;
  /** Ends the pin of this chat: each step takes its own model again. */
  automatic(): Promise<void>;
  /** True when the next message starts a new conversation, or one that kept only a summary of earlier messages (compacted). */
  freshConversation(): boolean;
  /** The id of a conversation the route keeps between starts (Claude Code), to save with the chat. */
  conversationId?(): string | null;
  /** Goes on with a kept conversation at the next message; false when the route no longer has it. */
  resumeConversation?(id: string | null): boolean;
  signIn(): void;
  signOut(): Promise<void>;
  dispose(): Promise<void>;
}

/** Holds the routes and which one the user picked; every call goes to the picked route. */
export class Assistant {
  private selected: AgentKind;

  constructor(
    private readonly backends: Record<AgentKind, AgentBackend>,
    private readonly onState: (state: AssistantState) => void,
    initial: AgentKind = 'claude-code',
  ) {
    this.selected = initial;
  }

  state(): AssistantState {
    return { selected: this.selected, agents: Object.values(this.backends).map((backend) => backend.status()) };
  }

  /** Called by a backend whenever its status changes. */
  changed(): void {
    this.onState(this.state());
  }

  async refresh(): Promise<AssistantState> {
    await Promise.all(Object.values(this.backends).map((backend) => backend.refresh()));
    return this.state();
  }

  async select(agent: AgentKind): Promise<AssistantState> {
    const switched = agent !== this.selected;
    if (switched) await this.current().stop();
    this.selected = agent;
    this.changed();
    // The picked route looks again: a server started after the last look is found without "Check again"
    // (Manuel, 2026-11-06: Strata with Qwen showed only after pressing it).
    if (switched) await this.current().refresh();
    return this.state();
  }

  send(text: string, selections: Selection[] = [], note: string | null = null, images: readonly Uint8Array[] = [], kind: PictureKind = 'sketch', phase: Phase = 'build'): Promise<void> {
    return this.current().send(text, selections, note, images, kind, phase);
  }

  stop(): Promise<void> {
    return this.current().stop();
  }

  /** Every route starts a new conversation with the next message (another project, B2). */
  async newConversation(): Promise<void> {
    await Promise.all(Object.values(this.backends).map((backend) => backend.newConversation()));
  }

  async chooseModel(choice: ModelChoice, asDefault: boolean): Promise<AssistantState> {
    await this.current().chooseModel(choice, asDefault);
    return this.state();
  }

  async phaseModel(phase: Phase, choice: ModelChoice | null): Promise<AssistantState> {
    await this.current().phaseModel(phase, choice);
    return this.state();
  }

  async automatic(): Promise<AssistantState> {
    await this.current().automatic();
    return this.state();
  }

  /** Which route the next message goes to, and whether it starts a new conversation there. */
  conversation(): { route: AgentKind; fresh: boolean } {
    return { route: this.selected, fresh: this.current().freshConversation() };
  }

  /** The Claude Code conversation of this chat, kept with it so it goes on after a restart (Manuel, 2026-12-06). */
  keptConversation(): string | null {
    return this.backends['claude-code'].conversationId?.() ?? null;
  }

  /** Goes on with the chat's kept Claude Code conversation; false when there is none to go on with. */
  resumeKept(id: string | null): boolean {
    return this.backends['claude-code'].resumeConversation?.(id) ?? false;
  }

  signIn(): void {
    this.current().signIn();
  }

  signOut(): Promise<void> {
    return this.current().signOut();
  }

  async dispose(): Promise<void> {
    await Promise.allSettled(Object.values(this.backends).map((backend) => backend.dispose()));
  }

  private current(): AgentBackend {
    return this.backends[this.selected];
  }
}
