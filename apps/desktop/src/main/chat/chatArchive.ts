import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { storedChatSchema, type EarlierChat, type StoredChat, type StoredChatItem } from '../../shared/contract';
import { phrasesText } from '../agents/workLog';

/** The chat file of a design: `Grundplatte.sc` → `Grundplatte.chat.json`, next to it. */
export function chatFileOf(design: string): string {
  return `${design.replace(/\.sc$/i, '')}.chat.json`;
}

const shorten = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** What went along with a message, as the summary names it. */
const attached = (item: Extract<StoredChatItem, { kind: 'user' }>) =>
  item.photo ? ' (with photos)' : item.sketch ? ' (with a sketch)' : item.drawing ? ' (with a drawing)' : '';

/**
 * The note the model gets once after a restart (decided with Manuel on 2026-11-05): not the whole
 * conversation, which would fill its context with old tool output, but the first request (the brief), the
 * later ones, the last plan and how it was answered, the last answer and the steps built. Everything else
 * it reads from the design itself. Plans and photos went missing before (Manuel's test, 2026-12-06).
 */
export function chatDigest(items: readonly StoredChatItem[], kept: readonly string[] = [], maxChars = 6000, use = ''): string | null {
  // What the part is for is a key fact like the others, and stands first.
  const facts = use ? [`Use: ${use}`, ...kept] : kept;
  const requests = items.flatMap((item) => (item.kind === 'user' ? [`${shorten(item.text, 300)}${attached(item)}`] : []));
  const first = items.find((item) => item.kind === 'user');
  // A new conversation on the same part (A15a) still knows what the user settled.
  if (!first) return facts.length > 0 ? ['[PartBuddy: the key facts of this part you kept with partbuddy_facts in an earlier conversation:', ...facts.map((fact) => `- ${fact}`), 'Inspect the design before you change it.]'].join('\n') : null;
  const answers = items.flatMap((item) => (item.kind === 'assistant' ? [shorten(item.text, 600)] : []));
  const steps = items.filter((item) => item.kind === 'step' && item.state === 'applied');
  const lastSteps = steps.slice(-6).flatMap((item) => (item.kind === 'step' ? [shorten(phrasesText(item.step.phrases), 120)] : []));
  const plan = items.findLast((item) => item.kind === 'question' && item.question.kind === 'plan');
  const planLines =
    plan?.kind === 'question' && plan.question.kind === 'plan'
      ? [
          `- Your last plan (${plan.choice === 'go' ? 'the user pressed Go' : plan.choice === 'cancel' ? 'the user cancelled it' : 'not answered with Go or Cancel'}): ${shorten(plan.question.summary, 300)}`,
          ...plan.question.steps.map((step, i) => `  ${String(i + 1)}. ${shorten(step, 160)}`),
        ]
      : [];
  const later = requests.slice(1).slice(-8);
  const lines = [
    '[PartBuddy: the user worked on this design with you before this conversation. A summary of it:',
    // First: they hold exactly what the user settled, and the summary is cut from its end.
    ...(facts.length > 0 ? ['- The key facts you kept with partbuddy_facts:', ...facts.map((fact) => `  • ${fact}`)] : []),
    `- The user's first request: ${shorten(first.text, 600)}${attached(first)}`,
    ...(requests.length > 9 ? [`- (${String(requests.length - 9)} requests in between left out)`] : []),
    ...later.map((request) => `- Then the user asked: ${request}`),
    ...planLines,
    ...(answers.length > 0 ? [`- Your last answer: ${answers.at(-1) ?? ''}`] : []),
    ...(steps.length > 0 ? [`- ${String(steps.length)} steps were built, the last ones: ${lastSteps.join(' | ')}`] : []),
    ...(items.some((item) => item.kind === 'user' && item.photo === true)
      ? ["- Photos the user sent are not attached again; they lie in the project's photos folder. Ask the user if a detail of them matters."]
      : []),
    'Inspect the design before you change it; the summary may miss details.]',
  ];
  const text = lines.join('\n');
  return text.length > maxChars ? `${text.slice(0, maxChars - 2)}…]` : text;
}

/** Earlier conversations lie in the project's folder, so they travel with it (rename, copy, package). */
const EARLIER_FOLDER = 'chats';
const EARLIER_ID = /^chat-\d{13}$/;
const LISTED = 50;

export interface ChatArchiveOptions {
  /** The file of the open design, or null while it has none yet. */
  designFile(): string | null;
  /** The Claude Code conversation of the chat, saved with it; none without. */
  conversationId?(): string | null;
  log(message: string): void;
}

/**
 * Keeps the conversation next to the design file and reads it back after a restart. A save before
 * the design has a file is held and written once it has one (the first autosave).
 */
export class ChatArchive {
  private pending: StoredChatItem[] | null = null;
  private digest: string | null = null;
  /** The conversation as last loaded or saved, for the summary a fresh conversation starts with. */
  private items: StoredChatItem[] = [];
  /** The key facts the assistant kept (partbuddy_facts), saved with the chat. */
  private facts: string[] = [];
  /** What the part is for, as the assistant kept it with the facts. */
  private use = '';

  constructor(private readonly options: ChatArchiveOptions) {}

  /** The conversation saved with the open design; arms the summary for the model's next message. */
  load(): StoredChat | null {
    // Another design: the earlier project's conversation must not be handed over to this one.
    this.digest = null;
    this.items = [];
    this.facts = [];
    this.use = '';
    const design = this.options.designFile();
    if (!design) return null;
    const file = chatFileOf(design);
    if (!existsSync(file)) return null;
    const chat = this.read(file);
    if (!chat) return null;
    this.facts = chat.facts ?? [];
    this.use = chat.use ?? '';
    this.digest = chatDigest(chat.items, this.facts, undefined, this.use);
    this.items = chat.items;
    return chat;
  }

  save(items: StoredChatItem[]): void {
    this.pending = items;
    this.items = items;
    this.flush();
  }

  /** Keeps the assistant's key facts with the chat, written with it (held until the design has a file). */
  keepFacts(facts: string[], use?: string): void {
    this.facts = facts;
    this.use = use ?? this.use;
    this.pending ??= this.items;
    this.flush();
  }

  /** Writes the held conversation once the design has a file. */
  flush(): void {
    const design = this.options.designFile();
    if (!design || !this.pending) return;
    const file = chatFileOf(design);
    const claude = this.options.conversationId?.() ?? null;
    const chat: StoredChat = { version: 1, savedAt: new Date().toISOString(), items: this.pending, ...(claude ? { claude } : {}), ...(this.facts.length > 0 ? { facts: this.facts } : {}), ...(this.use ? { use: this.use } : {}) };
    try {
      // Written next to it first and then moved, so a crash never leaves half a file.
      writeFileSync(`${file}.tmp`, JSON.stringify(chat), 'utf8');
      renameSync(`${file}.tmp`, file);
      this.pending = null;
    } catch (error) {
      this.options.log(`the conversation could not be saved: ${(error as Error).message}`);
    }
  }

  /**
   * "New conversation" (A15a): the open one goes to the project's `chats` folder and the chat starts empty; the key facts
   * stay, they are the part's. Returns the id of the one put away, null when there was none. Throws when it cannot be
   * moved, so it is never overwritten by the next one.
   */
  startNew(): string | null {
    this.flush();
    const design = this.options.designFile();
    const id = design ? this.putAway(design) : null;
    this.pending = null;
    this.items = [];
    this.digest = null;
    return id;
  }

  /** The earlier conversations of the open design's project, newest first. */
  earlier(): EarlierChat[] {
    const design = this.options.designFile();
    if (!design) return [];
    const folder = join(dirname(design), EARLIER_FOLDER);
    let names: string[];
    try {
      names = readdirSync(folder);
    } catch {
      return [];
    }
    return names
      .map((name) => name.slice(0, -5))
      .filter((id) => EARLIER_ID.test(id))
      .sort()
      .reverse()
      .slice(0, LISTED)
      .flatMap((id) => {
        const chat = this.read(join(folder, `${id}.json`));
        const first = chat?.items.find((item) => item.kind === 'user');
        return chat ? [{ id, savedAt: chat.savedAt, title: first ? shorten(first.text, 120) : '' }] : [];
      });
  }

  /** Brings back earlier conversation `id` in place of the open one, which is put away first; null when it is gone. */
  reopen(id: string): StoredChat | null {
    this.flush();
    const design = this.options.designFile();
    if (!design || !EARLIER_ID.test(id)) return null;
    const earlier = join(dirname(design), EARLIER_FOLDER, `${id}.json`);
    if (!existsSync(earlier)) return null;
    this.putAway(design);
    renameSync(earlier, chatFileOf(design));
    return this.load();
  }

  /** Moves the design's conversation, if it holds one, to `chats`; its new id or null. */
  private putAway(design: string): string | null {
    const file = chatFileOf(design);
    if (this.items.length === 0 || !existsSync(file)) return null;
    const folder = join(dirname(design), EARLIER_FOLDER);
    mkdirSync(folder, { recursive: true });
    let stamp = Date.now();
    while (existsSync(join(folder, `chat-${String(stamp)}.json`))) stamp += 1;
    const id = `chat-${String(stamp)}`;
    renameSync(file, join(folder, `${id}.json`));
    this.options.log(`the conversation was put away as ${id}`);
    return id;
  }

  private read(file: string): StoredChat | null {
    try {
      const parsed = storedChatSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (parsed.success) return parsed.data;
      this.options.log(`the saved conversation does not match its format and is left out: ${file}`);
    } catch (error) {
      this.options.log(`the saved conversation could not be read: ${(error as Error).message}`);
    }
    return null;
  }

  /** What the open design's part is for, or '' while nothing is kept. */
  partUse(): string {
    return this.use;
  }

  /** The summary of the earlier session, once: for the first message after a restart. */
  takeDigest(): string | null {
    const digest = this.digest;
    this.digest = null;
    return digest;
  }

  /**
   * The summary for a message that starts a fresh conversation (issue #446): after a restart, but also after a switch to
   * another route or a conversation Claude Code compacted, so the model goes on from what was said and built instead of
   * asking and looking everything up again. Null without an earlier conversation.
   */
  handover(): string | null {
    this.digest = null;
    return chatDigest(this.items, this.facts, undefined, this.use);
  }
}
