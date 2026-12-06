import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

import { storedChatSchema, type StoredChat, type StoredChatItem } from '../../shared/contract';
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
export function chatDigest(items: readonly StoredChatItem[], facts: readonly string[] = [], maxChars = 6000): string | null {
  const requests = items.flatMap((item) => (item.kind === 'user' ? [`${shorten(item.text, 300)}${attached(item)}`] : []));
  const first = items.find((item) => item.kind === 'user');
  if (!first) return null;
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

  constructor(private readonly options: ChatArchiveOptions) {}

  /** The conversation saved with the open design; arms the summary for the model's next message. */
  load(): StoredChat | null {
    // Another design: the earlier project's conversation must not be handed over to this one.
    this.digest = null;
    this.items = [];
    this.facts = [];
    const design = this.options.designFile();
    if (!design) return null;
    const file = chatFileOf(design);
    if (!existsSync(file)) return null;
    try {
      const parsed = storedChatSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        this.options.log(`the saved conversation does not match its format and is left out: ${file}`);
        return null;
      }
      this.facts = parsed.data.facts ?? [];
      this.digest = chatDigest(parsed.data.items, this.facts);
      this.items = parsed.data.items;
      return parsed.data;
    } catch (error) {
      this.options.log(`the saved conversation could not be read: ${(error as Error).message}`);
      return null;
    }
  }

  save(items: StoredChatItem[]): void {
    this.pending = items;
    this.items = items;
    this.flush();
  }

  /** Keeps the assistant's key facts with the chat, written with it (held until the design has a file). */
  keepFacts(facts: string[]): void {
    this.facts = facts;
    this.pending ??= this.items;
    this.flush();
  }

  /** Writes the held conversation once the design has a file. */
  flush(): void {
    const design = this.options.designFile();
    if (!design || !this.pending) return;
    const file = chatFileOf(design);
    const claude = this.options.conversationId?.() ?? null;
    const chat: StoredChat = { version: 1, savedAt: new Date().toISOString(), items: this.pending, ...(claude ? { claude } : {}), ...(this.facts.length > 0 ? { facts: this.facts } : {}) };
    try {
      // Written next to it first and then moved, so a crash never leaves half a file.
      writeFileSync(`${file}.tmp`, JSON.stringify(chat), 'utf8');
      renameSync(`${file}.tmp`, file);
      this.pending = null;
    } catch (error) {
      this.options.log(`the conversation could not be saved: ${(error as Error).message}`);
    }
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
    return chatDigest(this.items, this.facts);
  }
}
