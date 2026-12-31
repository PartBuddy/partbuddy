import { faceTag, followDesign, type Intent, type IntentEntry, type IntentFace } from '../../../apps/desktop/src/shared/intent';
import { box, scene, type Audit, type Step } from '../mechanik-helpers';

// Do the faces of a built feature keep their names, sizes and distances when the feature is moved, turned or changed,
// and does the entry (followDesign) go along with them?

type Face = IntentFace & { body: string };
const facesOf = async (audit: Audit): Promise<Face[]> => (await audit.measure()).bodies.flatMap((body) => body.faces.faces.map((face) => ({ ...face, body: body.name })));
const follow = (intent: Intent, faces: Face[]) => followDesign(intent, [...new Set(faces.map((face) => face.body))].map((name) => ({ name, faces: faces.filter((face) => face.body === name) })));
/** How far the place lies from each of the feature's faces, and how the axis runs to them: the same as long as it goes along. */
const holds = (entry: IntentEntry) => [...(entry.marks ?? [])].sort((a, b) => (a.face < b.face ? -1 : 1)).flatMap((mark) => [Math.hypot(...mark.at.map((value, k) => value - (entry.at[k] ?? 0))), (mark.line ?? [0, 0, 0]).reduce((sum, value, k) => sum + value * (entry.axis[k] ?? 0), 0)]);
const apart = (a: Face, b: Face) => Math.hypot(...a.centroid.map((value, k) => value - (b.centroid[k] ?? 0)));

function compare(entry: IntentEntry, before: Face[], after: Face[]) {
  const own = (faces: Face[]) => faces.filter((face) => face.body === entry.body && entry.faces.includes(faceTag(face.name)));
  const [old, now] = [own(before), own(after)];
  const pairs = old.flatMap((face) => now.filter((other) => other.name === face.name).slice(0, 1).map((other) => [face, other] as const));
  const same = pairs.filter(([a, b]) => Math.abs(b.area / a.area - 1) < 1e-3);
  let bend = 0;
  for (const [a, b] of same) for (const [c, d] of same) bend = Math.max(bend, Math.abs(apart(a, c) - apart(b, d)));
  return {
    kind: entry.kind,
    body: entry.body,
    faces: `${String(old.length)} -> ${String(now.length)}`,
    twice: old.length - new Set(old.map((face) => face.name)).size,
    gone: old.filter((face) => !now.some((other) => other.name === face.name)).map((face) => face.name),
    added: now.filter((face) => !old.some((other) => other.name === face.name)).map((face) => face.name),
    resized: pairs.filter((pair) => !same.includes(pair)).map(([a, b]) => `${a.name} ${a.area.toFixed(3)} -> ${b.area.toFixed(3)}`),
    areaOff: Math.max(0, ...same.map(([a, b]) => Math.abs(b.area / a.area - 1))),
    moved: [...new Set(same.map(([a, b]) => apart(a, b).toFixed(3)))].slice(0, 6),
    bend,
  };
}

async function run(audit: Audit, steps: Record<string, Step[]>, built: unknown) {
  const out: Record<string, unknown> = { built, entries: audit.intent.length };
  let before = await facesOf(audit);
  let intent = follow({ entries: audit.intent, undone: [] }, before);
  for (const [name, commands] of Object.entries(steps)) {
    try {
      await audit.batch(commands);
    } catch (cause) {
      out[name] = (cause as Error).message;
      continue;
    }
    const after = await facesOf(audit);
    const next = follow(intent, after);
    out[name] = intent.entries.map((entry, i) => {
      const seen = compare(entry, before, after);
      const now = next.entries[i];
      const off = now ? Math.max(...holds(entry).map((value, k) => Math.abs(value - (holds(now)[k] ?? NaN)))) : NaN;
      if (seen.resized.length + seen.gone.length === 0 && seen.bend < 1e-3) expect.soft(off, `${name}: ${entry.kind} on ${entry.body}`).toBeLessThan(1e-4);
      return { ...seen, at: now?.at, axis: now?.axis, off };
    });
    intent = next;
    before = after;
  }
  return out;
}

const move = (body: string, params: Record<string, unknown>): Step => ({ command: 'solid.move', params: { bodies: [body], ...params } });
const turned = { translate: [12, -7, 3], axis: [1, 2, 3], angle: '37 deg', origin: [5, 5, 5] };
const slid = { translate: [13, 0, 4] };

test('blocks on a plate', async () => {
  await scene('place-blocks', 0.4, async (audit) => {
    await audit.batch([{ command: 'parameters.add', params: { name: 'high', expression: '12 mm' } }, { command: 'solid.box', params: { length: 100, width: 60, height: 'high', corner: [0, 0, 0], operation: 'new', body_name: 'Plate' } }]);
    const block = (args: Record<string, unknown>) => audit.tool('partbuddy_block', { body: 'Plate', normal: [0, 0, 1], ...args });
    const built = [
      await block({ block: 'boss', point: [15, 15, 'high'], size: 'M3', height: 10 }),
      await block({ block: 'insertSeat', point: [40, 15, 'high'], more: [[55, 15, 'high']], size: 'M3' }),
      await block({ block: 'nutTrap', point: [75, 15, 'high'], size: 'M3' }),
      await block({ block: 'snapFit', point: [20, 45, 'high'], hook: 'y+' }),
      await block({ block: 'screwHole', point: [50, 45, 'high'], size: 'M3', head: 'countersunk' }),
      await block({ block: 'tappedHole', point: [80, 45, 'high'], size: 'M5' }),
    ];
    return run(audit, {
      higher: [{ command: 'parameters.change', params: { name: 'high', expression: '16 mm' } }],
      slid: [move('Plate', slid)],
      turned: [move('Plate', turned)],
      half: [move('Plate', { axis: [1, 0, 0], angle: '180 deg', origin: [0, 0, 0] })],
      undo: [{ command: 'edit.undo', params: {} }],
    }, built);
  });
});

test('mechanisms', async () => {
  const pairs: [string, Step[], Record<string, unknown>][] = [
    ['hinge', [box('A', [0, 0, 0], [40, 30, 4]), box('B', [44, 0, 0], [40, 30, 4])], { kind: 'hinge', from: [42, 0, 3], to: [42, 30, 3] }],
    ['snap', [box('A', [0, 0, 0], [40, 40, 3]), box('B', [20, 0, 3.5], [2, 40, 20])], { kind: 'snap', from: [20, 20, 3], to: [22, 20, 3], wall: 2 }],
    ['peg', [box('A', [0, 0, 0], [30, 30, 10]), box('B', [0, 0, 10], [30, 30, 14])], { kind: 'plug', from: [15, 15, 10], to: [15, 15, 15] }],
    ['latch', [box('A', [0, 0, 0], [60, 40, 20]), box('B', [0, 0, 20], [60, 40, 10])], { kind: 'latch', from: [30, 0, 20], to: [30, -5, 20] }],
  ];
  for (const [name, steps, args] of pairs)
    await scene(`place-${name}`, 0.4, async (audit) => {
      await audit.batch(steps);
      const built = await audit.tool('partbuddy_mechanism', { fixed: 'A', moving: 'B', ...args });
      const [list] = (await audit.batch([{ command: 'joint.list', params: {} }])) as [{ joints?: { name: string }[] }];
      const joint = list.joints?.[0]?.name;
      return run(audit, {
        ...(joint ? { driven: [{ command: 'joint.drive', params: { joint, value: name === 'hinge' ? 50 : 5 } }] } : {}),
        slid: [move('A', slid), move('B', slid)],
        turned: [move('A', turned), move('B', turned)],
      }, built);
    });
});
