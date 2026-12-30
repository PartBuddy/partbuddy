import { tippingOf } from '@partbuddy/geometry';
import { z } from 'zod';

import { gramsOf, gramsText, shellVolume, type Span } from '../../shared/mass';
import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';
import type { ScanDesk } from './scanTool';

/**
 * `partbuddy_tipping` (Manuel, 2026-12-30): how far the ground may lean before a part that stands free in use falls over,
 * with what the user puts on it. A tool of the assistant and no finding of the print check: only the talk tells that a part
 * stands free, and how it stands in use is not how it lies on the bed. The view is asked, since only it has the whole mesh
 * in the design's place (`model.mesh` stops at 8192 vertices and answers in the component's own frame).
 */
export const TIPPING_TOOL = 'partbuddy_tipping';

/** Under this many degrees the answer calls it unsteady: PartBuddy's own line, no standard's. */
const STEADY = 10;

const point = z.tuple([z.number(), z.number(), z.number()]);
const input = z
  .object({
    bodies: z.array(z.string().min(1).max(200)).min(1).max(50),
    loads: z.array(z.object({ what: z.string().trim().min(1).max(100), grams: z.number().positive().max(1e6), at: point }).strict()).max(10).optional(),
  })
  .strict();

const tippingTool: UpstreamTool = {
  name: TIPPING_TOOL,
  description:
    'Work out how far the ground may lean before a part that stands free in use tips over, and which way it falls first. ' +
    'It takes the bodies as they stand in the design, Z up, as one rigid thing on the ground under their lowest point. ' +
    'loads: what the user puts on it, with the weight the user gave and where its centre of mass lies in the design. It changes nothing in the design.',
  inputSchema: {
    type: 'object',
    properties: {
      bodies: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'string', maxLength: 200 }, description: 'The printed bodies that stand together; no placeholders, they go into loads.' },
      loads: {
        type: 'array',
        maxItems: 10,
        items: {
          type: 'object',
          properties: {
            what: { type: 'string', maxLength: 100 },
            grams: { type: 'number', exclusiveMinimum: 0, description: 'From the user, never guessed.' },
            at: { type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description: 'Its centre of mass in the design, mm.' },
          },
          required: ['what', 'grams', 'at'],
          additionalProperties: false,
        },
      },
    },
    required: ['bodies'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};

export interface TippingToolOptions {
  desk: Pick<ScanDesk, 'ask'>;
  bodies: () => string[];
  revision: () => Promise<number>;
  /** The nozzle, and the density of the part's material where its profile has one. */
  print: () => { nozzle: number; density?: Span | undefined };
}

type Mass = { grams: number; at: readonly number[] };
const mm = (value: number) => String(Math.round(value * 10) / 10);
const centreOf = (masses: Mass[]): [number, number, number] => {
  const all = masses.reduce((sum, { grams }) => sum + grams, 0);
  const along = (axis: number) => masses.reduce((sum, { grams, at }) => sum + grams * (at[axis] ?? 0), 0) / all;
  return [along(0), along(1), along(2)];
};

/** The upstream tools plus `partbuddy_tipping`. */
export function withTippingTool(upstream: UpstreamTools, { desk, bodies, revision, print }: TippingToolOptions): UpstreamTools {
  const run = async ({ bodies: wanted, loads = [] }: z.infer<typeof input>): Promise<string> => {
    const known = bodies();
    const unknown = wanted.filter((body) => !known.includes(body));
    if (unknown.length > 0) throw new Error(`No such body: ${unknown.join(', ')}. Bodies of the design: ${known.join(', ') || 'none'}.`);
    const { nozzle, density } = print();
    if (loads.length > 0 && !density) throw new Error("The part's material has no density in its print profile, so the part cannot be weighed against a load. Call again without loads, or have the user pick a material of the catalogue.");
    const standing = await desk.ask({ ask: 'standing', bodies: [...new Set(wanted)], revision: await revision() });
    // shortcut: walls and infill are taken as spread evenly in each body; read the infill per body once a slicer project says it.
    const shells = standing.bodies.map(({ volume, surface }) => shellVolume(volume, surface, nozzle));
    const own = (end: 0 | 1): Mass[] => standing.bodies.map(({ centre }, i) => ({ grams: density ? gramsOf(shells[i] ?? 0, density)[end] : (shells[i] ?? 0), at: centre }));
    const said = (label: string, cases: Mass[][]) => {
      const falls = cases.map((masses) => { const centre = centreOf(masses); return { centre, ...tippingOf(standing, centre) }; });
      const { angle, room, way, centre } = falls.reduce((worst, fall) => (fall.angle < worst.angle ? fall : worst));
      const height = centre[2] - standing.bottom;
      const wider = height * Math.tan((STEADY * Math.PI) / 180) - room;
      const towards = `towards [${way.map((value) => String(Math.round(value * 100) / 100)).join(', ')}]`;
      const place = `centre of mass ${mm(height)} mm up, ${mm(Math.abs(room))} mm ${room < 0 ? 'OUTSIDE' : 'inside'} the edge it tips over`;
      if (angle <= 0.05) return `- ${label}: FALLS OVER on level ground, ${towards}; ${place}. The foot must reach at least ${mm(wider)} mm further that way.`;
      const verdict = angle < STEADY ? ` UNSTEADY (under ${String(STEADY)}°): the foot ${mm(wider)} mm further that way gives ${String(STEADY)}°, or a lower or heavier part.` : '';
      return `- ${label}: tips at ${mm(angle)}°, ${towards}; ${place}.${verdict}`;
    };
    const weight = density ? standing.bodies.reduce<[number, number]>((sum, _, i) => { const [low, high] = gramsOf(shells[i] ?? 0, density); return [sum[0] + low, sum[1] + high]; }, [0, 0]) : null;
    return [
      `Standing on the ground at z ${mm(standing.bottom)}${standing.base.length < 3 ? ' ON AN EDGE OR A TIP only, no face' : ''}${weight ? `, about ${gramsText(weight, 'en')} g printed (estimate)` : ''}:`,
      said('empty', [own(0)]),
      // The lightest and the heaviest estimate of the part: which one tips sooner depends on where the load sits.
      ...(loads.length > 0 ? [said(`with ${loads.map(({ what, grams }) => `${what} (${mm(grams)} g)`).join(', ')}`, [[...own(0), ...loads], [...own(1), ...loads]])] : []),
      'Still and rigid, on a floor it does not slide on; a knock, a pull on a cable or a soft base tips it sooner. Say that when you give the angle.',
    ].join('\n');
  };
  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), tippingTool],
    callTool: async (name, args, callId): Promise<ToolResult> => {
      if (name !== TIPPING_TOOL) return upstream.callTool(name, args, callId);
      const parsed = input.safeParse(args);
      if (!parsed.success) return { content: [{ type: 'text', text: `Invalid ${TIPPING_TOOL} input: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`.slice(0, 500) }], isError: true };
      try {
        return { content: [{ type: 'text', text: await run(parsed.data) }] };
      } catch (error) {
        return { content: [{ type: 'text', text: `The tipping angle could not be worked out: ${error instanceof Error ? error.message : String(error)}`.slice(0, 1000) }], isError: true };
      }
    },
  };
}

/** Added to the role prompt of every route. */
export const TIPPING_GUIDANCE = `When a part stands free in use (a stand, a holder on a desk, a lamp's foot), call ${TIPPING_TOOL} once its shape is done and after a change to its foot or height; if it holds something, ask the user what that weighs, and tell them the angle.`;
