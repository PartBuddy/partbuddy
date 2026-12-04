import { command, enabled, type Ctx } from './commands';

/** Where an offer shows up, with its limit (concept §6). */
export type Place = 'chat' | 'selection' | 'context' | 'empty' | 'status' | 'palette';
export const limits: Record<Place, number> = { chat: 3, selection: 4, context: 4, empty: 2, status: 1, palette: 6 };

export interface Offer {
  id: string;
  priority: number;
  /** The assistant's own `Next:` suggestion: always the last one in the chat bar. */
  suggestion?: boolean;
}

interface Rule {
  when: (c: Ctx) => boolean;
  ids: string[];
  weight: number;
  /** Selection offers belong to the selection bar, context menu and palette, not to the chat bar. */
  selection?: boolean;
}

const assistantBlocked = new Set<Ctx['assistant']>(['quota', 'signedOut', 'offline']);

const rules: Rule[] = [
  { when: (c) => !c.solidcraft, ids: ['solidcraft.start', 'solidcraft.search', 'help.open'], weight: 100 },
  { when: (c) => assistantBlocked.has(c.assistant), ids: ['assistant.signIn', 'assistant.switch', 'assistant.status'], weight: 90 },
  { when: (c) => c.assistant === 'working', ids: ['assistant.stop', 'assistant.redirect', 'assistant.progress'], weight: 85 },
  { when: (c) => c.project && c.bodies === 0, ids: ['assistant.focus', 'template.pick', 'project.import', 'sketch.new'], weight: 80 },
  { when: (c) => c.selection === 'face', ids: ['view.measure', 'check.faceHere', 'section.here', 'note.pin', 'edit.pushPull'], weight: 70, selection: true },
  { when: (c) => c.selection === 'edge', ids: ['view.measure', 'edit.fillet', 'edit.dimensions'], weight: 70, selection: true },
  {
    when: (c) => c.selection === 'body',
    ids: ['view.isolate', 'view.hide', 'edit.material', 'edit.rename', 'edit.move', 'edit.duplicate', 'edit.delete'],
    weight: 70,
    selection: true,
  },
  { when: (c) => c.selection === 'bodies', ids: ['measure.distance', 'assembly.align', 'assembly.group', 'view.explode'], weight: 70, selection: true },
  { when: (c) => c.section, ids: ['section.flip', 'section.cap', 'section.end'], weight: 65 },
  { when: (c) => c.check === 'warn' || c.check === 'block', ids: ['check.fix', 'check.show', 'check.face'], weight: 60 },
  { when: (c) => c.check === 'ok', ids: ['project.slicer', 'project.export3mf', 'assembly.plate'], weight: 50 },
  { when: (c) => c.changed, ids: ['change.show', 'edit.undo', 'change.revert'], weight: 45 },
  { when: (c) => c.bodies >= 2 && c.selection === 'none', ids: ['view.explode', 'assembly.animate', 'assembly.collision'], weight: 30 },
];

/**
 * All offers that work right now, best first. Pure: the same state gives the same list.
 * Never an offer that would not work now (disabled commands are dropped).
 */
export function offers(c: Ctx, place: Place): Offer[] {
  if (place === 'chat' && c.assistant === 'question') return []; // the question card carries the answers
  const best = new Map<string, number>();
  for (const rule of rules) {
    if (!rule.when(c)) continue;
    if (rule.selection && (place === 'chat' || place === 'status' || place === 'empty')) continue;
    rule.ids.forEach((id, i) => {
      if (enabled(command(id), c) !== true) return;
      const priority = rule.weight - i;
      if ((best.get(id) ?? -1) < priority) best.set(id, priority);
    });
  }
  const list: Offer[] = [...best].map(([id, priority]) => ({ id, priority })).sort((a, b) => b.priority - a.priority);
  const limit = limits[place];
  if (place === 'chat' && c.next && c.assistant === 'done') {
    return [...list.slice(0, limit - 1), { id: 'assistant.next', priority: 0, suggestion: true }];
  }
  return list.slice(0, limit);
}
