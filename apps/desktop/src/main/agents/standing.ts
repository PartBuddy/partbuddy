import type { ToolResult } from './gateProxy';

/**
 * A holder is built round a scan where that lies, often tilted or under the table. The model says with the call that fits
 * the thing in how the holder stands in use, and PartBuddy stands it up itself once the turn ends (Manuel, 2027-01-01):
 * asked for in words alone, a model forgot it. Not at once, since the model goes on building in the places it knows.
 * The view shows how the part stands in use; how it lies on the printer is its print face, which stays.
 */

type Vec3 = [number, number, number];
interface Face {
  name: string;
  area: number;
  centroid: Vec3;
  planeNormal?: Vec3 | undefined;
}
interface Design {
  documentId: string;
  /** The bodies in view; `structure` names the hidden ones too. */
  structure: { bodies: readonly { name: string }[] };
  bodies: readonly { name: string; faces: { faces: readonly Face[] } }[];
}

export interface StandingOptions {
  /** The design as it is now, once it is read and the scans lie where it puts them. */
  design: () => Promise<Design | null>;
  /** How far the bodies reach each of these ways (unit directions), by their meshes: a round side lies nowhere in the faces. */
  reach: (bodies: string[], ways: Vec3[]) => Promise<number[]>;
  /** The design as last read, at once. */
  now: () => Design | null;
  /** Moves bodies in one step of the design, as the assistant's own. */
  move: (params: Record<string, unknown>) => Promise<ToolResult>;
  /** A question or a plan waits for the user: the turn ended, the work did not. */
  waiting: () => boolean;
  /** Tells the model with the next message. */
  tell: (text: string) => void;
  log: (line: string) => void;
}

/** How far the direction the model names may be off the face it means, and a face known by then off itself. */
const NAMED_DEG = 10;
const KNOWN_DEG = 1;
/** Nearer than this (mm) and this (degrees) it stands already. */
const STANDS_MM = 0.005;
const STANDS_DEG = 0.01;

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec3): Vec3 => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
/** By sine and cosine: the cosine alone tells no angle under 0.00001°. */
function turnOf(from: Vec3, to: Vec3): { axis: Vec3; angle: number } {
  const axis: Vec3 = [from[1] * to[2] - from[2] * to[1], from[2] * to[0] - from[0] * to[2], from[0] * to[1] - from[1] * to[0]];
  const sine = Math.hypot(...axis);
  return { axis: sine > 1e-9 ? unit(axis) : [1, 0, 0], angle: (Math.atan2(sine, dot(from, to)) * 180) / Math.PI };
}
const DOWN: Vec3 = [0, 0, -1];

interface Wish {
  documentId: string;
  /** The bodies that stand as one; the first one holds the thing. */
  bodies: string[];
  face: string;
  way: Vec3;
  /** All bodies there were, hidden ones too: one the model built since in the same place goes along. */
  known: string[];
  /** The turn ended with a question: from then to the next message only the user builds. */
  asked?: boolean;
}

export class Standing {
  private readonly wishes = new Map<string, Wish>();
  // shortcut: forgotten with the next start of the app; read it from the design's steps if a body the user placed is ever moved.
  private readonly placed = new Set<string>();

  constructor(private readonly options: StandingOptions) {}

  /** The user turned or moved this body: it stays so. */
  placedByUser(documentId: string, body: string): void {
    this.placed.add(`${documentId} ${body}`);
  }

  /** The user took a step back or forward: the design is as they want it. */
  drop(): void {
    this.wishes.clear();
  }

  /** The user writes again: what they put in while a question was open is theirs and stays. */
  newTurn(): void {
    if (this.wishes.size === 0) return;
    const design = this.options.now();
    for (const wish of this.wishes.values()) {
      if (wish.asked) wish.known = [...wish.known, ...(design?.structure.bodies ?? []).map(({ name }) => name)];
      wish.asked = false;
    }
  }

  /** The largest flat face that looks along `way` with nothing of the bodies beyond it: what they can stand on. */
  private async supportOf(bodies: readonly Design['bodies'][number][], way: Vec3, within: number): Promise<(Face & { planeNormal: Vec3 }) | null> {
    const flat = bodies
      .flatMap((entry) => entry.faces.faces)
      .filter((face): face is Face & { planeNormal: Vec3 } => face.area > 0 && face.planeNormal !== undefined && turnOf(unit(face.planeNormal), way).angle <= within)
      .sort((a, b) => b.area - a.area)
      .slice(0, 20);
    if (flat.length === 0) return null;
    const ways = flat.map(({ planeNormal }) => unit(planeNormal));
    const most = await this.options.reach(bodies.map(({ name }) => name), ways);
    return flat.find(({ centroid }, i) => (most[i] ?? Infinity) <= dot(ways[i] ?? way, centroid) + 0.05) ?? null;
  }

  /** What `body` will stand on; `way` points down in use. Throws, for the model, where no face is sure. The returned function keeps it. */
  async plan(body: string, way: Vec3, others: readonly string[] | undefined): Promise<{ said: string; keep: () => void }> {
    const design = await this.options.design();
    if (!design) throw new Error('The design is not read yet; call again in a moment.');
    const known = design.bodies.map(({ name }) => name);
    const rest = known.filter((name) => name !== body);
    if (rest.length > 0 && !others) throw new Error(`Say in \`with\` which of ${rest.map((name) => `"${name}"`).join(', ')} are part of the holder and stand up with "${body}"; an empty list for none.`);
    const unknown = (others ?? []).filter((name) => !known.includes(name));
    if (unknown.length > 0) throw new Error(`No such body: ${unknown.join(', ')}. Bodies of the design: ${known.join(', ')}.`);
    const bodies = [...new Set([body, ...(others ?? [])])];
    const standing = design.bodies.filter(({ name }) => bodies.includes(name));
    const face = await this.supportOf(standing, unit(way), NAMED_DEG);
    if (!face) {
      const faces = standing.flatMap((entry) => entry.faces.faces);
      const flat = faces.filter((entry) => entry.planeNormal).sort((a, b) => b.area - a.area).slice(0, 6);
      throw new Error(`"${body}" has no flat face on its outside within ${String(NAMED_DEG)}° of \`down\` to stand on. Its largest flat faces look to ${flat.map(({ planeNormal }) => `[${(planeNormal ?? DOWN).map((value) => String(Math.round(value * 1000) / 1000)).join(', ')}]`).join(', ') || 'nowhere, it has none'}. Name the one it stands on as the body lies now, or \`stands\` "elsewhere" when it does not stand on a table.`);
    }
    const normal = unit(face.planeNormal);
    const mine = this.placed.has(`${design.documentId} ${body}`);
    const { angle } = turnOf(normal, DOWN);
    const wish = { documentId: design.documentId, bodies, face: face.name, way: normal, known: design.structure.bodies.map(({ name }) => name) };
    return {
      said: mine
        ? `The user placed "${body}" by hand, so it stays as it lies.`
        : `When your turn ends, PartBuddy itself stands ${bodies.map((name) => `"${name}"`).join(', ')} on the table on the face "${face.name}"${angle > STANDS_DEG ? `, turned by ${String(Math.round(angle))}°` : ''}, and the scan goes along. Until then go on in the places as they are, do not turn it yourself, and do not tell the user that it lies tilted or in the air.`,
      keep: () => {
        if (!mine) this.wishes.set(body, wish);
      },
    };
  }

  /** The body is not to stand on a table, or no longer. */
  forget(body: string): void {
    this.wishes.delete(body);
  }

  /** The turn is over: stands up what was planned. Never fails the turn. */
  async finish(): Promise<void> {
    if (this.wishes.size === 0) return;
    if (this.options.waiting()) {
      // What the model built up to its question belongs to the holder, what comes before its next turn does not.
      for (const wish of this.wishes.values()) {
        wish.bodies = [...wish.bodies, ...this.since(wish, this.options.now())];
        wish.asked = true;
      }
      return;
    }
    const wishes = [...this.wishes.values()];
    const now = await this.options.design().catch(() => null);
    const along = wishes.map((wish) => [...wish.bodies, ...this.since(wish, now)]);
    this.wishes.clear();
    for (const [i, wish] of wishes.entries()) {
      try {
        await this.stand({ ...wish, bodies: along[i] ?? wish.bodies });
      } catch (error) {
        const reason = (error as Error).message.slice(0, 300);
        this.options.log(`"${wish.bodies[0] ?? ''}" was not stood up: ${reason}`);
        this.options.tell(`PartBuddy could not stand "${wish.bodies[0] ?? ''}" on the table (${reason}): it lies as you built it. Tell the user, and turn it yourself if they want it to stand`);
      }
    }
  }

  /** Bodies built after the wish that are not another holder's. */
  private since(wish: Wish, design: Design | null): string[] {
    const others = [...this.wishes.values()].filter((other) => other !== wish).flatMap(({ bodies }) => bodies);
    return (design?.structure.bodies ?? []).map(({ name }) => name).filter((name) => !wish.known.includes(name) && !wish.bodies.includes(name) && !others.includes(name));
  }

  private async stand({ documentId, bodies, face: name, way }: Wish): Promise<void> {
    const design = await this.options.design();
    const [body = ''] = bodies;
    if (design?.documentId !== documentId || !design.bodies.some((entry) => entry.name === body) || this.placed.has(`${documentId} ${body}`)) return;
    const going = design.bodies.filter((entry) => bodies.includes(entry.name));
    const faces = going.flatMap((entry) => entry.faces.faces);
    // Turned by the model meanwhile, the face known by its name tells how it lies now.
    const now = faces.find((face) => face.planeNormal && (face.name === name || face.name.startsWith(`${name}#`)))?.planeNormal;
    const face = await this.supportOf(going, now ? unit(now) : way, KNOWN_DEG);
    if (!face) throw new Error(`the face "${name}" it was to stand on is gone or no longer the lowest`);
    const { axis, angle } = turnOf(unit(face.planeNormal), DOWN);
    const turned = angle > STANDS_DEG;
    if (!turned && Math.abs(face.centroid[2]) <= STANDS_MM) return;
    const names = going.map((entry) => entry.name);
    // SolidCraft turns first, then moves.
    const result = await this.options.move({ bodies: names, translate: [0, 0, -face.centroid[2]], ...(turned ? { axis, angle: `${String(angle)} deg`, origin: face.centroid } : {}) });
    if (result.isError) throw new Error(result.content.map((part) => (typeof part.text === 'string' ? part.text : '')).join(' '));
    this.options.log(`stood ${String(names.length)} bodies on the table, turned by ${angle.toFixed(1)}°`);
    this.options.tell(`PartBuddy stood ${names.map((entry) => `"${entry}"`).join(', ')} on the table on the face "${face.name}"${turned ? `, turned by ${String(Math.round(angle))}°` : ''}, with the scan in it: places and directions from before no longer hold`);
  }
}
