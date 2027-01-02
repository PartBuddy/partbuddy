import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { join, relative, resolve } from 'node:path';

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

/**
 * Test double for SolidCraft's control channel (SolidCraft 0.30.1 docs/control-protocol.md). It
 * speaks the line protocol with token, `control.subscribe`, `design.changed`, `document.inspect`
 * and an `engine.batch` that exports the synthetic fixtures (packages/geometry/fixtures): the
 * cable clip as body and the curve sketch for `sketch.inspect`. CI has
 * no SolidCraft; the local contract test runs the same checks against the real app.
 */

const fixtureDir = resolve(__dirname, '../../../packages/geometry/fixtures');

interface FixtureFace {
  index: number;
  name: string;
  exact: boolean;
  area: number;
  centroid: number[];
  point: number[];
  planeNormal?: number[];
  cylinder?: { origin: number[]; axis: number[]; radius: number };
}

/** The fixture's face table in the snake_case shape `model.faces` returns. */
function modelFaces(moved: Set<string>): { body: string; faces: Record<string, unknown>[] } {
  const table = JSON.parse(readFileSync(join(fixtureDir, 'cable-clip.faces.json'), 'utf8')) as {
    body: string;
    faces: FixtureFace[];
  };
  return {
    body: table.body,
    faces: table.faces.map((face) => ({
      index: face.index,
      name: face.name,
      exact: face.exact,
      area: face.area,
      // A moved face keeps its name but its centroid shifts, as after a parameter change.
      centroid: moved.has(face.name) ? face.centroid.map((value, i) => (i === 0 ? value + 1 : value)) : face.centroid,
      point: face.point,
      plane_normal: face.planeNormal ?? null,
      cylinder: face.cylinder ?? null,
    })),
  };
}

/** The cable clip made `taller` times as high. */
function clip(taller: number): Uint8Array {
  const files = unzipSync(readFileSync(join(fixtureDir, 'cable-clip.3mf')));
  const name = '3D/3dmodel.model';
  const model = strFromU8(files[name] as Uint8Array).replace(/(<vertex [^>]*z=")([^"]+)/g, (_, start: string, z: string) => `${start}${String(Number(z) * taller)}`);
  return zipSync({ ...files, [name]: strToU8(model) });
}

export interface FakeOptions {
  controlDir: string;
  /** Write the discovery files (`current.port`, token, pid). Default true. */
  writeDiscovery?: boolean;
  /** Delay of every `engine.batch`, to observe the rebuilding state. */
  batchDelayMs?: number;
}

export interface FakeParameter {
  name: string;
  expression: string;
  value: number;
  unit: string;
  source: 'user';
  comment: string;
  favorite: boolean;
  error: string | null;
  used_by: string[];
}

export class FakeSolidCraft {
  readonly token = randomBytes(32).toString('hex');
  readonly documentId = `fake-${randomBytes(4).toString('hex')}-1`;
  readonly methods: string[] = [];
  readonly exports: { path: string; format: string; bodies: unknown }[] = [];
  revision = 1;
  /** Times the cable clip is as high as the fixture. */
  taller = 1;
  bodies = ['CableClip'];
  /** Bodies and sketch ids `browser.visibility` hid. */
  hidden = new Set<string | number>();
  /** The colours `appearance.assign` gave bodies, and what they were before each of its steps, for Undo. */
  colours = new Map<string, string>();
  private coloursBefore: Map<string, string>[] = [];
  /** Sketches as `document.inspect` lists them; each inspects as the fixture sketch. */
  sketches: { id: number; name: string; visible: boolean }[] = [];
  activeSketch: number | null = null;
  /** Scales the fixture sketch through its plane axes: below 1 it stands for a small first sketch. */
  sketchScale = 1;
  /** Faces whose geometry changed in the latest revision. */
  moved = new Set<string>();
  quitRequested = false;
  /** Joints as `joint.list` reports them; `joint.drive` sets a value within its limits. */
  joints: { id: number; name: string; type: string; a?: number; b?: number; frame_a?: { origin: [number, number, number]; z: [number, number, number] }; values: { name: string; unit: 'deg' | 'mm'; value: number; limits: [number, number] | null }[] }[] = [];
  /** Motion links as `joint.list` reports them: joint `b` follows joint `a` (`offset + ratio ×` its value); `joint.drive` moves the follower along and holds a follower driven itself. */
  links: { a: number; b: number; ia: number; ib: number; ratio: number; offset: number; unit: 'deg' | 'mm' }[] = [];
  /** The body each occurrence places, by occurrence id: what a joint's `a` and `b` name, so the mirror knows which bodies it moves. */
  occurrences = new Map<number, string>();
  /** Where `joint.sweep` stops on its way to a value, by that value; a sweep to any other value runs through. */
  sweepStops = new Map<number, { stopped_at: number; stopped_by: { a: string; b: string; at: [number, number, number] } }>();
  /** User parameters as `parameters.list` reports them; `parameters.change` sets plain values. */
  parameters: FakeParameter[] = [];
  /** The design's steps as `document.inspect` lists them; none unless a test sets them. */
  timeline: { id: number; name: string; type: string; error?: string; warning?: string; suppressed?: boolean; ms?: number }[] = [];
  /** What `timeline.dependents` answers per feature id (W4); none by default. */
  dependents: Record<number, { deleted_with_it: string[]; would_fail: string[] }> = {};
  /** How many steps are active after `timeline.roll_to`; null at the end. */
  marker: number | null = null;
  /** Steps `edit.undo` and `edit.redo` can take, as `document.inspect` reports them. */
  undoDepth = 0;
  redoDepth = 0;
  private server: Server | null = null;
  private readonly sockets = new Set<Socket>();
  private readonly subscribers = new Set<Socket>();
  port = 0;

  constructor(private readonly options: FakeOptions) {}

  async start(): Promise<void> {
    const server = createServer((socket) => {
      this.serve(socket);
    });
    this.server = server;
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    this.port = (server.address() as AddressInfo).port;
    if (this.options.writeDiscovery !== false) this.writeDiscovery();
  }

  writeDiscovery(): void {
    mkdirSync(this.options.controlDir, { recursive: true });
    writeFileSync(join(this.options.controlDir, `${this.port}.token`), `${this.token}\n`);
    writeFileSync(join(this.options.controlDir, `${this.port}.pid`), `${process.pid}\n`);
    writeFileSync(join(this.options.controlDir, 'current.port'), `${this.port}\n`);
  }

  /** Simulates a design change: a new revision and a `design.changed` line to subscribers. */
  change(options: { moveFaces?: string[] } = {}): void {
    this.moved = new Set(options.moveFaces ?? []);
    this.revision += 1;
    const line = `${JSON.stringify({ event: 'design.changed', params: { document_id: this.documentId, revision: this.revision } })}\n`;
    for (const socket of this.subscribers) socket.write(line);
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    await new Promise<void>((done) => {
      if (this.server) this.server.close(() => done());
      else done();
    });
    this.server = null;
    for (const name of [`${this.port}.token`, `${this.port}.pid`, 'current.port']) {
      rmSync(join(this.options.controlDir, name), { force: true });
    }
  }

  private serve(socket: Socket): void {
    this.sockets.add(socket);
    socket.setEncoding('utf8');
    let authenticated = false;
    let buffer = '';
    socket.on('close', () => {
      this.sockets.delete(socket);
      this.subscribers.delete(socket);
    });
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      let newline = buffer.indexOf('\n');
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf('\n');
        const request = JSON.parse(line) as { id: number; method: string; params?: Record<string, unknown>; token?: string };
        if (!authenticated) {
          if (request.token !== this.token) {
            socket.end(`${JSON.stringify({ ok: false, error: 'unauthorized: wrong token' })}\n`);
            return;
          }
          authenticated = true;
        }
        this.methods.push(request.method);
        void this.answer(socket, request.method, request.params ?? {}).then(
          (result) => socket.write(`${JSON.stringify({ id: request.id, ok: true, result })}\n`),
          (error: unknown) =>
            socket.write(`${JSON.stringify({ id: request.id, ok: false, error: (error as Error).message })}\n`),
        );
      }
    });
  }

  private async answer(socket: Socket, method: string, params: Record<string, unknown>): Promise<unknown> {
    const revision = { document_id: this.documentId, revision: this.revision };
    switch (method) {
      case 'control.subscribe':
        if (this.subscribers.has(socket)) throw new Error('already subscribed');
        this.subscribers.add(socket);
        return revision;
      case 'document.revision':
        return revision;
      case 'document.inspect':
        return this.inspect();
      case 'engine.batch': {
        if (this.options.batchDelayMs) await new Promise((done) => setTimeout(done, this.options.batchDelayMs));
        const commands = params.commands as { command: string; params: Record<string, unknown> }[];
        await Promise.all(commands.flatMap((step) => this.held[step.command] ?? []));
        const allowed = (params.allow_paths as string[] | undefined) ?? [];
        const before = this.parameters.map((entry) => ({ ...entry }));
        const joints = structuredClone(this.joints);
        const bodies = [...this.bodies];
        const results: unknown[] = [];
        for (const [index, step] of commands.entries()) {
          try {
            results.push(this.execute(step.command, step.params, allowed));
          } catch (error) {
            // SolidCraft answers a failed step inside the batch result, not as a protocol error; with
            // rollback it undoes the steps before it.
            if (params.rollback === true) {
              this.parameters = before;
              this.joints = joints;
              this.bodies = bodies;
            }
            return { completed: index, results, failed: { index, command: step.command, error: (error as Error).message } };
          }
        }
        if (commands.some((step) => ['parameters.change', 'parameters.comment', 'body.rename', 'appearance.assign', 'browser.visibility', 'joint.drive', 'timeline.roll_to', 'timeline.suppress', 'timeline.rename', 'timeline.delete', 'solid.remove'].includes(step.command))) {
          setTimeout(() => {
            this.change();
          }, 0);
        }
        return { completed: results.length, results, undone: 0 };
      }
      case 'app.quit':
        this.quitRequested = true;
        return 'quitting';
      default:
        throw new Error(`unknown method \`${method}\``);
    }
  }

  private inspect(): unknown {
    return {
      name: 'Cable clip',
      bodies: this.bodies.map((name) => ({ name, visible: !this.hidden.has(name) })),
      sketches: this.sketches.map((sketch) => ({ ...sketch, visible: sketch.visible && !this.hidden.has(sketch.id) })),
      active_sketch: this.activeSketch,
      undo: this.undoDepth,
      redo: this.redoDepth,
      revision: 99,
      timeline: this.timeline.map((step, i) => ({ ...step, rolled_back: this.marker !== null && i >= this.marker })),
      marker: this.marker,
    };
  }

  /** What a test has a command answer instead of the fake's own answer. */
  readonly answers: Record<string, (params: Record<string, unknown>) => unknown> = {};
  /** A batch with one of these commands waits for its promise: a measure SolidCraft takes its time over. */
  readonly held: Record<string, Promise<unknown>> = {};

  private execute(command: string, params: Record<string, unknown>, allowed: string[]): unknown {
    const given = this.answers[command];
    if (given) return given(params);
    switch (command) {
      case 'document.revision':
        return { document_id: this.documentId, revision: this.revision };
      case 'document.inspect':
        return this.inspect();
      case 'model.faces':
        return modelFaces(this.moved);
      case 'sketch.inspect': {
        const sketch = this.sketches.find((entry) => entry.id === params.sketch);
        if (!sketch) throw new Error(`no sketch ${String(params.sketch)}`);
        const inspect = JSON.parse(readFileSync(join(fixtureDir, 'sketch-curves.inspect.json'), 'utf8')) as Record<string, unknown>;
        const plane = inspect.plane as { origin: number[]; x_dir: number[]; y_dir: number[] };
        const scaled = { ...plane, x_dir: plane.x_dir.map((v) => v * this.sketchScale), y_dir: plane.y_dir.map((v) => v * this.sketchScale) };
        return { ...inspect, plane: scaled, id: sketch.id, name: sketch.name, visible: sketch.visible };
      }
      case 'file.export': {
        const path = resolve(String(params.path));
        const inside = allowed.some((dir) => !relative(resolve(dir), path).startsWith('..'));
        if (allowed.length > 0 && !inside) throw new Error(`${path}: outside the folders this agent may use`);
        if (params.format === '3mf-tagged') writeFileSync(path, clip(this.taller));
        else if (params.format === '3mf' || params.format === 'stl' || params.format === 'step') writeFileSync(path, `fake ${params.format}`);
        else throw new Error(`fake does not export ${String(params.format)}`);
        this.exports.push({ path, format: params.format, bodies: params.bodies });
        return { path };
      }
      case 'component.list':
        // Every body in the design itself, as a part made in SolidCraft: no inserted standard parts.
        return {
          active: 0,
          components: [
            { id: 0, name: 'Design', parent: null, bodies: [...this.bodies], children: [] },
            // Listed beside the design, not under it: they place bodies without counting as components that hold parts.
            ...[...this.occurrences].map(([id, body]) => ({ id: 1000 + id, name: body, parent: null, bodies: [body], occurrences: [{ id, name: `${body}:1` }] })),
          ],
        };
      case 'joint.list':
        return { joints: this.joints, conflicts: [], errors: [], floating: [], links: this.links };
      case 'joint.sweep':
        return this.sweepStops.get(Number(params.to)) ?? { stopped_at: null, stopped_by: null };
      case 'joint.drive': {
        const value = this.joints.find((joint) => joint.id === params.joint)?.values[Number(params.index ?? 0)];
        if (!value) throw new Error(`no joint ${String(params.joint)}`);
        if (this.links.some((link) => link.b === params.joint && link.ib === Number(params.index ?? 0))) return { moved: false, reason: 'follows through a motion link', values: [value] };
        const [min, max] = value.limits ?? [-Infinity, Infinity];
        value.value = Math.min(max, Math.max(min, Number(params.value)));
        for (const link of this.links.filter((entry) => entry.a === params.joint && entry.ia === Number(params.index ?? 0))) {
          const follower = this.joints.find((joint) => joint.id === link.b)?.values[link.ib];
          if (follower) follower.value = link.offset + link.ratio * value.value;
        }
        return { moved: true, values: [value] };
      }
      case 'appearance.list':
        return { bodies: Object.fromEntries([...this.colours].map(([name, color]) => [name, { color, name: 'Custom', opacity: 1 }])), components: [], faces: [], in_design: [] };
      // One undo step for all its bodies; without a colour it clears theirs (run with SolidCraft 0.79.0 on 2027-01-01).
      case 'appearance.assign': {
        const bodies = params.bodies as string[];
        if (bodies.some((name) => !this.bodies.includes(name))) throw new Error('invalid parameters for `appearance.assign`: `bodies` must list existing bodies');
        this.coloursBefore.push(new Map(this.colours));
        for (const name of bodies) {
          if (typeof params.color === 'string') this.colours.set(name, params.color);
          else this.colours.delete(name);
        }
        this.undoDepth++;
        return { appearance: null, bodies, components: [], faces: [] };
      }
      case 'parameters.list':
        return { count: this.parameters.length, cycles: [], parameters: this.parameters };
      case 'parameters.change': {
        const parameter = this.parameters.find((entry) => entry.name === params.name);
        if (!parameter) throw new Error(`no parameter ${String(params.name)}`);
        const value = Number.parseFloat(String(params.expression));
        if (!Number.isFinite(value) || value <= 0 || value > 1000) throw new Error('the part cannot be built with this value');
        parameter.expression = String(params.expression);
        parameter.value = value;
        if (typeof params.comment === 'string') parameter.comment = params.comment;
        return { name: parameter.name, value, recomputed: parameter.used_by.length };
      }
      case 'parameters.comment': {
        const parameter = this.parameters.find((entry) => entry.name === params.name);
        if (!parameter) throw new Error(`no parameter ${String(params.name)}`);
        parameter.comment = String(params.comment);
        return { name: parameter.name, comment: parameter.comment };
      }
      case 'body.rename': {
        const at = this.bodies.indexOf(String(params.body));
        if (at < 0) throw new Error(`no body ${String(params.body)}`);
        if (this.bodies.includes(String(params.name))) throw new Error(`a body named ${String(params.name)} exists already`);
        this.bodies[at] = String(params.name);
        return { name: params.name };
      }
      case 'timeline.roll_to': {
        const position = params.position === 'end' ? this.timeline.length : Number(params.position);
        this.marker = position >= this.timeline.length ? null : position;
        return { position: this.marker ?? 'end' };
      }
      case 'timeline.suppress': {
        const step = this.timeline.find((entry) => entry.id === params.feature);
        if (!step) throw new Error(`no step ${String(params.feature)}`);
        step.suppressed = params.suppressed === true;
        return { suppressed: step.suppressed };
      }
      // A sketch is a step of the timeline too (measured with SolidCraft 0.5x: the same ids, timeline.rename and timeline.delete take both).
      case 'timeline.rename': {
        const step = this.timeline.find((entry) => entry.id === params.feature);
        const sketch = this.sketches.find((entry) => entry.id === params.feature);
        if (!step && !sketch) throw new Error(`no feature ${String(params.feature)}`);
        if (step) step.name = String(params.name);
        if (sketch) sketch.name = String(params.name);
        return { feature: params.feature, name: params.name };
      }
      case 'timeline.dependents':
        return this.dependents[Number(params.feature)] ?? { deleted_with_it: [], would_fail: [] };
      case 'timeline.delete': {
        const known = this.timeline.some((entry) => entry.id === params.feature) || this.sketches.some((entry) => entry.id === params.feature);
        if (!known) throw new Error(`no feature ${String(params.feature)}`);
        this.timeline = this.timeline.filter((entry) => entry.id !== params.feature);
        this.sketches = this.sketches.filter((entry) => entry.id !== params.feature);
        this.undoDepth++;
        return { deleted: [params.feature] };
      }
      case 'solid.remove': {
        const bodies = (params.bodies as string[]).filter((name) => this.bodies.includes(name));
        if (bodies.length === 0) throw new Error(`no body ${String(params.bodies)}`);
        this.bodies = this.bodies.filter((name) => !bodies.includes(name));
        this.undoDepth++;
        return { removed: bodies };
      }
      case 'timeline.inspect':
        // No inputs: the step has no values to change here.
        return { inputs: [], definition: {} };
      case 'browser.visibility':
        for (const item of params.items as (string | number)[]) {
          if (params.visible === true) this.hidden.delete(item);
          else this.hidden.add(item);
        }
        return { changed: (params.items as unknown[]).length };
      case 'edit.undo':
      case 'edit.redo': {
        const undo = command === 'edit.undo';
        if ((undo ? this.undoDepth : this.redoDepth) === 0) throw new Error(`nothing to ${undo ? 'undo' : 'redo'}`);
        this.undoDepth += undo ? -1 : 1;
        this.redoDepth += undo ? 1 : -1;
        if (undo) this.colours = this.coloursBefore.pop() ?? this.colours;
        // The window reports the step as a change, after the answer.
        setTimeout(() => {
          this.change();
        }, 0);
        return undo ? { undone: 'Box' } : { redone: 'Box' };
      }
      default:
        throw new Error(`unknown command ${command}`);
    }
  }
}
