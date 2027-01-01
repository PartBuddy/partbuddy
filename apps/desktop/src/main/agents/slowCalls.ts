import type { UpstreamTools } from './gateProxy';

const SLOW_MS = 20_000;
const BLEND = /\bsolid\.(fillet|chamfer)\b/;

/**
 * A round or chamfer that fits nowhere keeps SolidCraft busy for minutes: it tries up to some 20 sizes to say which one would
 * fit, and one edge where a face runs out to a point is enough (0.77.0, 2027-01-01: 69 s for that edge alone, 94 s with
 * 15 good ones beside it). The next try at the same edge costs the same again, so the answer says what to do instead.
 */
export const SLOW_BLEND =
  '[PartBuddy: working out this refusal took long, and another size on the same edges takes as long again. At most one more try: with the size named above if that is still worth printing, ' +
  'else without the edge at the place named, which stays sharp. Or change the form there first, so that no face runs out to a point.]';

/** Notes calls that took long in the log, and tells the assistant not to try a slow round that failed again and again. */
export function withSlowCalls(upstream: UpstreamTools, log: (line: string) => void): UpstreamTools {
  return {
    instructions: () => upstream.instructions(),
    listTools: () => upstream.listTools(),
    callTool: async (name, args, callId) => {
      const started = performance.now();
      const result = await upstream.callTool(name, args, callId);
      const took = performance.now() - started;
      if (took < SLOW_MS) return result;
      const text = JSON.stringify(args);
      const commands = [...new Set([...text.matchAll(/"command":"([a-z_.0-9]+)"/g)].map(([, command]) => command))].slice(0, 6);
      log(`${name}${commands.length > 0 ? ` (${commands.join(', ')})` : ''} took ${String(Math.round(took / 1000))} s${result.isError ? ' and failed' : ''}`);
      return result.isError && BLEND.test(text) ? { ...result, content: [...result.content, { type: 'text', text: SLOW_BLEND }] } : result;
    },
  };
}
