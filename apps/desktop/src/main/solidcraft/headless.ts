import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

import type { ToolResult, UpstreamTool, UpstreamTools } from '../agents/gateProxy';
import { warningsOf } from '../projects/importFile';
import type { ControlRequester } from './mirror';

/**
 * SolidCraft without a window (ADR 0016): `solidcraft-cli mcp --headless` runs the engine as an
 * MCP server on stdio, and PartBuddy's own view is the only viewport. PartBuddy is the only client,
 * so every change passes through `tools.callTool`; after each call the engine's revision is read
 * and a change is reported, which takes the place of the window's `design.changed` event.
 */

/** Rebuilds of large parts take minutes; the SDK's default request timeout is one minute. */
const LONG_TIMEOUT_MS = 10 * 60 * 1000;
/** The longest reply line taken from the engine, as the CLI calls allow (`maxBuffer` 64 MiB). */
const MAX_REPLY_BYTES = 64 * 1024 * 1024;
const SHORT_TIMEOUT_MS = 30_000;
const CLOSE_WAIT_MS = 3000;

export interface Revision {
  documentId: string;
  revision: number;
}

export interface HeadlessOptions {
  /** Path of solidcraft-cli.exe. */
  cli: string;
  /** Folders SolidCraft may read and write: the user's projects, the mirror cache, the designs folder. */
  allowPaths: string[];
  /** Design file to open, or none for a new design. */
  design?: string | undefined;
  env: NodeJS.ProcessEnv;
  log?: (message: string) => void;
}

interface BatchBody {
  completed?: unknown;
  ok?: unknown;
  results?: unknown;
  failed?: { index: number; command: string; error: string };
}

function textOf(result: ToolResult): string {
  const part = result.content.find((entry) => entry.type === 'text');
  return typeof part?.text === 'string' ? part.text : '';
}

/** The JSON body of a tool answer; SolidCraft answers every tool with one JSON text part. */
function bodyOf(result: ToolResult): unknown {
  const text = textOf(result);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    if (result.isError) throw new Error(text.slice(0, 500) || 'SolidCraft refused the request');
    throw new Error('SolidCraft answered with no JSON');
  }
}

export class HeadlessEngine {
  private readonly changeListeners = new Set<(revision: Revision) => void>();
  private readonly closeListeners = new Set<(reason: string) => void>();
  private last: Revision | null = null;
  /** Tool calls of the assistant that have not been checked yet. */
  private calls = 0;
  /** A change the listeners have not been told of, although its revision is recorded already. */
  private untold = false;
  /** What SolidCraft said about the file it was started with. */
  openWarnings: string[] = [];
  /** Requests that may change the design (see `changes`). */
  private sent = 0;
  private closed = false;

  private constructor(
    private readonly client: Client,
    private readonly log: (message: string) => void = () => undefined,
    private readonly pid: () => number | null = () => null,
  ) {}

  /** Starts the engine and waits for the MCP handshake; rejects when the process exits first. */
  static async start(options: HeadlessOptions): Promise<HeadlessEngine> {
    const args = ['mcp', '--headless'];
    // SolidCraft leaves out allowed folders that do not exist yet, so they are made first.
    for (const path of options.allowPaths) {
      mkdirSync(path, { recursive: true });
      args.push('--allow-path', path);
    }
    if (options.design) args.push('--in', options.design);
    const transport = new StdioClientTransport({
      command: options.cli,
      args,
      // Since 0.52 tools/list gives only 8 core tools (find_commands, call_command, …); PartBuddy's assistant and policy use the full set.
      env: { ...Object.fromEntries(Object.entries(options.env).filter((entry): entry is [string, string] => typeof entry[1] === 'string')), SOLIDCRAFT_MCP_ALL_TOOLS: '1' },
      // With `--in` SolidCraft says what it does not read of the file here ("<file>: warning: …", 0.77.0).
      stderr: 'pipe',
      // The SDK closes the connection on a line over 10 MiB; a mirror of a converted mesh of 20 000 triangles is 11.4 MB.
      maxBufferSize: MAX_REPLY_BYTES,
    });
    let said = '';
    // Read to the end, or a full pipe would stop SolidCraft; only what comes while it opens the file is kept.
    transport.stderr?.on('data', (chunk: Buffer) => {
      if (said.length < 100_000) said += chunk.toString('utf8');
    });
    const client = new Client({ name: 'partbuddy', version: '0.1.0' });
    await client.connect(transport);
    const engine = new HeadlessEngine(client, options.log, () => transport.pid);
    client.onclose = () => {
      engine.shutdown('SolidCraft (headless) ended');
    };
    engine.last = await engine.revision();
    if (options.design) engine.openWarnings = warningsOf({ warnings: [...said.matchAll(/: warning: (.+)/g)].map((match) => match[1]?.trim()) });
    return engine;
  }

  get isOpen(): boolean {
    return !this.closed;
  }

  onChange(listener: (revision: Revision) => void): () => void {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  }

  onClose(listener: (reason: string) => void): () => void {
    this.closeListeners.add(listener);
    return () => this.closeListeners.delete(listener);
  }

  /**
   * How many requests that may change the design there were so far: the assistant's tool calls and batches that hold a
   * command beyond reading, counted as they are sent; one with `rollback` once it is over, unless it was taken back. A
   * save that sees it move while it ran may not hold the change (review of BC-04, S1).
   */
  get changes(): number {
    return this.sent;
  }

  /** The revision PartBuddy knows; no request. */
  current(): Revision | null {
    return this.last;
  }

  async revision(): Promise<Revision> {
    const body = await this.batch([{ command: 'document.revision', params: {} }], SHORT_TIMEOUT_MS);
    const head = (Array.isArray(body.results) ? body.results[0] : null) as { document_id?: unknown; revision?: unknown } | null;
    if (typeof head?.document_id !== 'string' || typeof head.revision !== 'number') throw new Error('document.revision returned no revision');
    return { documentId: head.document_id, revision: head.revision };
  }

  /**
   * After a change PartBuddy made itself: the listeners are told, also when a quiet check that ran
   * beside the change recorded its revision first (a trial of the print check ending, an autosave).
   */
  async changed(): Promise<void> {
    this.untold = true;
    await this.check(false);
  }

  /**
   * After work that moves the revision and leaves the design as it was (a trial, PartBuddy's own
   * save): the revision is recorded and nobody is told, so the next read of the assistant mirrors
   * nothing.
   */
  async unchanged(): Promise<void> {
    await this.check(true);
  }

  /**
   * Reads the revision and tells the listeners when it moved or a change is still untold. A quiet
   * check tells nobody; what it records while a tool call of the assistant is under way may be
   * that call's change, so it leaves it for the call's own check to tell.
   */
  private async check(quiet: boolean, endsCall = false): Promise<void> {
    let next: Revision | null = null;
    try {
      if (!this.closed) next = await this.revision();
    } finally {
      // In one go with the check itself: a quiet check that comes right after it finds no call left.
      if (endsCall) this.calls -= 1;
    }
    if (!next) return;
    const moved = this.last?.documentId !== next.documentId || this.last.revision !== next.revision;
    this.last = next;
    if (quiet) {
      if (moved && this.calls > 0) this.untold = true;
      return;
    }
    if (!moved && !this.untold) return;
    // The race this guards against, or a change that left the revision where it was.
    if (!moved) this.log(`revision ${String(next.revision)} was recorded before its change was told; telling it now`);
    this.untold = false;
    for (const listener of this.changeListeners) listener(next);
  }

  /** The mirror's view of the engine: the same two requests the control channel answers. */
  readonly requester: ControlRequester = {
    request: async <T>(method: string, params: Record<string, unknown> = {}, timeoutMs = LONG_TIMEOUT_MS): Promise<T> => {
      if (method === 'document.inspect') {
        const body = await this.batch([{ command: 'document.inspect', params }], timeoutMs);
        if (body.failed) throw new Error(`document.inspect failed: ${body.failed.error}`);
        return (Array.isArray(body.results) ? body.results[0] : {}) as T;
      }
      if (method === 'engine.batch') {
        // Paths are limited by --allow-path when the engine starts, not per request.
        const commands = (params.commands ?? []) as { command: string; params: Record<string, unknown> }[];
        const rollback = params.rollback === true;
        const writes = commands.some((step) => !READS.has(step.command));
        if (writes && !rollback) this.sent += 1;
        let takenBack = false;
        try {
          const body = await this.batch(commands, timeoutMs, rollback);
          takenBack = body.failed !== undefined;
          return body as T;
        } finally {
          // Only its answer says whether it was taken back; it comes before the revision a save beside it reads. Without an
          // answer in time SolidCraft may still finish it.
          if (writes && rollback && !takenBack) this.sent += 1;
        }
      }
      throw new Error(`${method} is not available without the SolidCraft window`);
    },
  };

  /** SolidCraft's tools for the assistant; after every call PartBuddy looks for a new revision. */
  readonly tools: UpstreamTools = {
    instructions: () => this.client.getInstructions(),
    listTools: async (): Promise<UpstreamTool[]> => (await this.client.listTools()).tools,
    callTool: async (name, args) => {
      this.calls += 1;
      this.sent += 1;
      try {
        return await this.client.callTool({ name, arguments: args }, { timeout: LONG_TIMEOUT_MS });
      } finally {
        await this.check(false, true).catch(() => undefined);
      }
    },
  };

  /**
   * Saves the design to `path` (PartBuddy's autosave; not offered to the assistant). SolidCraft refuses it when another
   * program changed the file since it was opened or saved here ({@link CHANGED_OUTSIDE}), unless `overwrite`.
   */
  async save(path: string, overwrite = false): Promise<void> {
    mkdirSync(dirname(path), { recursive: true });
    const result = (await this.client.callTool({ name: 'save', arguments: { path, ...(overwrite ? { overwrite } : {}) } }, { timeout: LONG_TIMEOUT_MS })) as ToolResult;
    if (result.isError) throw new Error(textOf(result).slice(0, 500) || 'save failed');
    // Saving moves the revision; nothing in the design changed, so nobody needs to mirror.
    await this.unchanged();
  }

  async close(): Promise<void> {
    if (this.closed) return;
    // A slicer started from SolidCraft (B8) inherits its pipes and keeps them open after the engine
    // ends, so closing does not wait for them longer than a moment.
    await Promise.race([this.client.close().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, CLOSE_WAIT_MS))]);
    this.shutdown('closed');
  }

  private shutdown(reason: string): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) listener(reason);
  }

  /** Ends the engine at once, whatever it is at: `solidcraft-cli` is a launcher, and the engine it started outlives it. */
  async kill(): Promise<void> {
    const pid = this.pid();
    if (pid !== null && process.platform === 'win32') await new Promise<void>((done) => execFile('taskkill', ['/F', '/T', '/PID', String(pid)], { windowsHide: true }, () => done()));
    // Closed by the kill itself, or here; either way a reason other than `closed`, so it is started again.
    this.shutdown('SolidCraft (headless) was stopped');
    await this.client.close().catch(() => undefined);
  }

  private async batch(
    commands: { command: string; params: Record<string, unknown> }[],
    timeoutMs: number,
    rollback = false,
  ): Promise<BatchBody> {
    const result = (await this.client.callTool({ name: 'batch', arguments: { commands, rollback } }, { timeout: timeoutMs })) as ToolResult;
    const body = bodyOf(result);
    if (typeof body !== 'object' || body === null) throw new Error('batch returned no result');
    return body;
  }
}

/** SolidCraft's refusal to save over a file another program wrote since (0.77.0). */
export const CHANGED_OUTSIDE = /changed by another program or computer/;

/**
 * Commands that only read the design (the mirror's, the print check's, an export's); any other may change it. The check's
 * measures run right after every change and so beside its save: counted as changes, they made the saved file pass for older
 * than the design, and a print face read from it never came (0.77.0: none of them moves the revision, 2026-12-30).
 */
const READS = new Set(['document.revision', 'document.inspect', 'model.faces', 'model.edges', 'file.export', 'file.slicers', 'file.locks', 'sketch.inspect', 'component.list', 'component.metadata', 'appearance.list', 'joint.list', 'inspect.measure', 'parts.library', 'parameters.list', 'inspect.clearance', 'inspect.interference', 'inspect.holes', 'inspect.hole_stacks', 'inspect.socket_reach', 'joint.sweep', 'assembly.intended_contact.list']);

const UNTITLED = 'Untitled';

/** A design name reduced to a safe file name: letters, digits, spaces, `_` and `-` (no separators, no traversal). */
export function safeDesignFileName(designName: string): string {
  const safe = designName
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _-]/gu, '')
    .trim()
    .slice(0, 80);
  return safe || UNTITLED;
}

/** True when `file` lies inside `folder` (after resolving `..` and separators). */
export function isInside(folder: string, file: string): boolean {
  const rel = relative(resolve(folder), resolve(file));
  // `....name.sc` is a file inside; only a `..` segment leaves the folder.
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}
