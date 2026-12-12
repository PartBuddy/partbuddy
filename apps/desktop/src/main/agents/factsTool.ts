import { z } from 'zod';

import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';

/**
 * `partbuddy_facts` (Manuel, 2026-12-06): the key facts of the part the user settled (measured sizes, material, how it
 * mounts, choices from questions and the plan), kept with the project's chat. They go along whenever a conversation starts
 * fresh (another route, a restart without a kept conversation, a compacted one), so these never depend on a summary.
 */

export const FACTS_TOOL = 'partbuddy_facts';
export const MAX_FACTS = 20;

const factsInput = z.object({ facts: z.array(z.string().trim().min(1).max(200)).max(MAX_FACTS), use: z.string().trim().max(200).optional() }).strict();

const factsTool: UpstreamTool = {
  name: FACTS_TOOL,
  description:
    'Keep the key facts of this part with the project: what the user settled that decides it (a size they measured, the ' +
    'material, where and how it mounts, an answer to your questions, the plan they pressed Go on). The list replaces the ' +
    'earlier one, so send all facts that still hold. It changes nothing in the design.',
  inputSchema: {
    type: 'object',
    properties: {
      facts: {
        type: 'array',
        maxItems: MAX_FACTS,
        items: { type: 'string', maxLength: 200 },
        description: 'One short line each, the user\'s numbers exactly, e.g. "Tube outer diameter 40.2 mm, measured".',
      },
      use: {
        type: 'string',
        maxLength: 200,
        description: 'What the part is for and where it is used, one sentence in the user\'s language; it goes into the description of the sharing package. Left out, the earlier one stays.',
      },
    },
    required: ['facts'],
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
};

/** The upstream tools plus `partbuddy_facts`; `keep` stores the list with the project's chat. */
export function withFactsTool(upstream: UpstreamTools, keep: (facts: string[], use?: string) => void): UpstreamTools {
  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), factsTool],
    callTool: (name, args, callId): Promise<ToolResult> => {
      if (name !== FACTS_TOOL) return upstream.callTool(name, args, callId);
      const parsed = factsInput.safeParse(args);
      if (!parsed.success) {
        return Promise.resolve({ content: [{ type: 'text', text: `Invalid ${FACTS_TOOL} input: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`.slice(0, 500) }], isError: true });
      }
      keep(parsed.data.facts, parsed.data.use);
      return Promise.resolve({ content: [{ type: 'text', text: `Kept ${String(parsed.data.facts.length)} key facts with the project.` }] });
    },
  };
}

/** Added to the role prompt of every route. */
export const FACTS_GUIDANCE =
  `When the user settles something that decides the part (a measured size, the material, how it mounts, an answer to your questions, Go on a plan), ` +
  `keep the full list with ${FACTS_TOOL} in the same turn; it goes along when a conversation starts fresh. Small changes need no update.`;
