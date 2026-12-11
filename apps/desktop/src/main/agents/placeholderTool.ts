import { z } from 'zod';

import type { ToolResult, UpstreamTool, UpstreamTools } from './gateProxy';

/**
 * `partbuddy_placeholder`: marks bodies as placeholders for bought parts (castors, motors, power supplies) that the
 * assistant models only to show them. They stay in the view and the assembly but are not printed, checked or exported,
 * like a standard part. SolidCraft has no mark for it, so PartBuddy keeps it with the project (`placeholders.json`).
 */

export const PLACEHOLDER_TOOL = 'partbuddy_placeholder';

const input = z.object({ bodies: z.array(z.string().trim().min(1).max(200)).min(1).max(50), placeholder: z.boolean().optional() }).strict();

const placeholderTool: UpstreamTool = {
  name: PLACEHOLDER_TOOL,
  description:
    'Mark bodies as placeholders for bought parts (castors, motors, power supplies, anything the user buys instead of printing), or ' +
    'take the mark back with placeholder=false. A placeholder stays in the view and the assembly but is not printed, checked or exported. ' +
    'It changes no geometry.',
  inputSchema: {
    type: 'object',
    properties: {
      bodies: { type: 'array', minItems: 1, maxItems: 50, items: { type: 'string', maxLength: 200 }, description: 'Body names.' },
      placeholder: { type: 'boolean', description: 'true (default) marks, false takes the mark back.' },
    },
    required: ['bodies'],
    additionalProperties: false,
  },
};

const fail = (text: string): ToolResult => ({ content: [{ type: 'text', text: text.slice(0, 500) }], isError: true });

/** The upstream tools plus `partbuddy_placeholder`; `mark` keeps the mark and answers a line for the model. */
export function withPlaceholderTool(upstream: UpstreamTools, mark: (bodies: string[], on: boolean) => string): UpstreamTools {
  return {
    instructions: () => upstream.instructions(),
    listTools: async () => [...(await upstream.listTools()), placeholderTool],
    callTool: (name, args, callId): Promise<ToolResult> => {
      if (name !== PLACEHOLDER_TOOL) return upstream.callTool(name, args, callId);
      const parsed = input.safeParse(args);
      if (!parsed.success) return Promise.resolve(fail(`Invalid ${PLACEHOLDER_TOOL} input: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`));
      try {
        return Promise.resolve({ content: [{ type: 'text', text: mark(parsed.data.bodies, parsed.data.placeholder ?? true) }] });
      } catch (error) {
        return Promise.resolve(fail((error as Error).message));
      }
    },
  };
}

/** Added to the role prompt of every route. */
export const PLACEHOLDER_GUIDANCE =
  `Bought parts you model only to show them (castors, motors, power supplies) you mark as placeholders with ${PLACEHOLDER_TOOL}, ` +
  `so they stay in the view and the assembly but are not printed, checked or exported.`;
