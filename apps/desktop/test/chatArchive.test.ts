import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { ChatArchive, chatDigest, chatFileOf } from '../src/main/chat/chatArchive';
import type { StoredChatItem } from '../src/shared/contract';

const step = (id: string, length: number): StoredChatItem => ({
  kind: 'step',
  state: 'applied',
  step: { id, source: 'assistant', phrases: [{ key: 'box', values: { length, width: 20, height: 10 } }], documentId: 'd', revision: 1, depth: 1 },
});

const conversation: StoredChatItem[] = [
  { kind: 'user', text: 'Build a base plate 140 mm wide with a knurled edge', selected: { faces: 0, edges: 0, vertices: 0, bodies: [] } },
  step('s1', 140),
  { kind: 'assistant', text: 'The base plate is built; W sets its width.' },
  { kind: 'user', text: 'Bitte an den markierten Flächen noch eine Art Textur anbringen.', selection: 'F1:+x · Grundplatte' },
];

let folder: string | null = null;
afterEach(() => {
  if (folder) rmSync(folder, { recursive: true, force: true });
  folder = null;
});

describe('the conversation kept with the design (2026-11-05)', () => {
  it('lies next to the design file', () => {
    expect(chatFileOf(join('designs', 'Grundplatte.sc'))).toBe(join('designs', 'Grundplatte.chat.json'));
  });

  it('is held until the design has a file, then written, and read back once with a summary for the model', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-chat-'));
    let design: string | null = null;
    const archive = new ChatArchive({ designFile: () => design, log: () => undefined });
    archive.save(conversation);
    design = join(folder, 'Grundplatte.sc');
    archive.flush();
    const saved = JSON.parse(readFileSync(chatFileOf(design), 'utf8')) as { version: number; items: unknown[] };
    expect(saved.version).toBe(1);
    expect(saved.items).toHaveLength(4);

    const next = new ChatArchive({ designFile: () => design, log: () => undefined });
    expect(next.load()?.items).toEqual(conversation);
    const digest = next.takeDigest();
    expect(digest).toContain('Then the user asked: Bitte an den markierten Flächen');
    expect(digest).toContain('Your last answer: The base plate is built');
    expect(digest).toContain('1 steps were built');
    // Only once: the summary goes with the first message after the restart.
    expect(next.takeDigest()).toBeNull();
  });

  it('hands the conversation over to a fresh one, after another route or a compacted one too (issue 446)', () => {
    const archive = new ChatArchive({ designFile: () => null, log: () => undefined });
    expect(archive.handover()).toBeNull();
    archive.save(conversation);
    const summary = archive.handover();
    expect(summary).toContain('Then the user asked: Bitte an den markierten Flächen');
    // Every fresh conversation gets it, not only the first after a restart.
    expect(archive.handover()).toBe(summary);
    expect(archive.takeDigest()).toBeNull();
  });

  it('hands nothing of the earlier project to a new one without a saved conversation (issue 446)', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-chat-'));
    let design: string | null = join(folder, 'Grundplatte.sc');
    const archive = new ChatArchive({ designFile: () => design, log: () => undefined });
    archive.save(conversation);
    design = join(folder, 'New part.sc');
    expect(archive.load()).toBeNull();
    expect(archive.handover()).toBeNull();
  });

  it("keeps the Claude Code conversation's id with the chat (2026-12-06)", () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-chat-'));
    const design = join(folder, 'Grundplatte.sc');
    const id = '6f1c2a9e-3b4d-4e5f-8a7b-9c0d1e2f3a4b';
    new ChatArchive({ designFile: () => design, conversationId: () => id, log: () => undefined }).save(conversation);
    expect(new ChatArchive({ designFile: () => design, log: () => undefined }).load()?.claude).toBe(id);
  });

  it('puts the conversation away for a new one, keeps the key facts and brings it back (A15a)', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-chat-'));
    const design = join(folder, 'Grundplatte.sc');
    const archive = new ChatArchive({ designFile: () => design, log: () => undefined });
    archive.save(conversation);
    archive.keepFacts(['Plate 140 mm wide']);
    const id = archive.startNew();
    expect(id).toMatch(/^chat-\d{13}$/);
    expect(existsSync(chatFileOf(design))).toBe(false);
    // An empty chat is not put away again.
    expect(archive.startNew()).toBeNull();
    // The new conversation knows the facts, nothing of the one put away.
    const note = archive.handover() ?? '';
    expect(note).toContain('- Plate 140 mm wide');
    expect(note).not.toContain('base plate');
    expect(archive.earlier()).toEqual([{ id, savedAt: expect.any(String) as string, title: conversation[0]?.kind === 'user' ? conversation[0].text : '' }]);

    archive.save([{ kind: 'user', text: 'A hook' }]);
    expect(archive.reopen(id ?? '')?.items).toEqual(conversation);
    expect(archive.earlier().map((chat) => chat.title)).toEqual(['A hook']);
    expect(archive.reopen('../Grundplatte')).toBeNull();
  });

  it('leaves out a file that does not match its format', () => {
    folder = mkdtempSync(join(tmpdir(), 'partbuddy-chat-'));
    const design = join(folder, 'Grundplatte.sc');
    writeFileSync(chatFileOf(design), JSON.stringify({ version: 1, savedAt: 'x', items: [{ kind: 'tool', name: 'execute' }] }));
    const logged: string[] = [];
    const archive = new ChatArchive({ designFile: () => design, log: (line) => logged.push(line) });
    expect(archive.load()).toBeNull();
    expect(logged[0]).toMatch(/does not match/);
  });

  it('keeps the summary short however long the conversation was, with the first request (the brief) kept', () => {
    const long = Array.from({ length: 50 }, (_, i): StoredChatItem => ({ kind: 'user', text: `Request ${String(i)} ${'x'.repeat(500)}` }));
    const digest = chatDigest(long) ?? '';
    expect(digest.length).toBeLessThanOrEqual(4000);
    expect(digest).toContain("The user's first request: Request 0 ");
    expect(digest).toContain('(41 requests in between left out)');
    expect(digest).toContain('Request 49');
    expect(digest).not.toContain('Request 10 ');
  });

  it('names the last plan with how it was answered, and the photos sent (Manuel, 2026-12-06)', () => {
    const items: StoredChatItem[] = [
      { kind: 'user', text: 'A holder for this speaker on a 40 mm tube', photo: true },
      { kind: 'question', question: { id: 'q1', kind: 'plan', summary: 'Clamp ring with a cradle', steps: ['Ring for 40 mm with 0.3 mm play', 'Cradle 92 mm wide'] }, choice: null },
      { kind: 'user', text: 'Make the cradle a bit deeper' },
    ];
    const digest = chatDigest(items) ?? '';
    expect(digest).toContain("The user's first request: A holder for this speaker on a 40 mm tube (with photos)");
    expect(digest).toContain('Your last plan (not answered with Go or Cancel): Clamp ring with a cradle');
    expect(digest).toContain('  2. Cradle 92 mm wide');
    expect(digest).toContain('Then the user asked: Make the cradle a bit deeper');
    expect(digest).toContain("Photos the user sent are not attached again; they lie in the project's photos folder");
    const went = chatDigest([...items.slice(0, 1), { ...(items[1] as Extract<StoredChatItem, { kind: 'question' }>), choice: 'go' }]) ?? '';
    expect(went).toContain('Your last plan (the user pressed Go)');
  });
});
