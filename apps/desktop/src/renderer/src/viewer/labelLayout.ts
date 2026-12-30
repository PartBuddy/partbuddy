/**
 * Screen layout of the dimension labels (UI upgrade step 10): each label sits centred on its
 * anchor unless an earlier one is there; then it moves by its own height or width to the first
 * free place nearby. A label that finds none, or whose anchor is off the view, is hidden instead
 * of covering another; no label covers the bars and panels on the view either. Pure, in CSS
 * pixels; the caller orders the labels by importance.
 */

export interface LabelBox {
  id: string;
  /** Projected anchor, the label's centre when nothing is in the way. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Where its leader starts (`stackLabels`): the leader runs from here to the nearest point of the label. */
  anchor?: { x: number; y: number };
  /** The side of the anchor the label belongs on (`stackLabels`, an angle's: into the angle); one behind it is a last resort. */
  toward?: { x: number; y: number };
  /**
   * Where on its measure the leader may start (`stackLabels`, B11): at the point of these pieces nearest the label's
   * middle, so a label pushed aside still hangs straight over its line or arc; without them at `anchor`.
   */
  along?: readonly Segment[];
  /** Lines of `stackLabels` this label may sit on: an angle's own arc, which its value breaks (B11). */
  own?: readonly Segment[];
  /** Room at the right end of `width` held free for the label's buttons; the leader aims at the label left of it. */
  buttons?: number;
}

export interface Placement {
  dx: number;
  dy: number;
  /** Stacked onto the label of a measure lying almost on its own (`stackLabels`): it shares that one's leader, draws none. */
  bundled?: boolean;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GAP = 3;

/** Shifts tried in order, in label heights (dy) and label widths (dx). */
const SHIFTS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [0, -2],
  [0, 2],
];

const overlaps = (a: Rect, b: Rect) => a.left < b.right + GAP && b.left < a.right + GAP && a.top < b.bottom + GAP && b.top < a.bottom + GAP;

/** `blocked`: areas the view's own bars and panels take, which no label may cover. */
export function layoutLabels(labels: readonly LabelBox[], view: { width: number; height: number }, blocked: readonly Rect[] = []): Map<string, Placement | null> {
  const placed: Rect[] = [...blocked];
  const result = new Map<string, Placement | null>();
  for (const label of labels) {
    if (label.x < 0 || label.y < 0 || label.x > view.width || label.y > view.height) {
      result.set(label.id, null);
      continue;
    }
    let found: Placement | null = null;
    for (const [sx, sy] of SHIFTS) {
      const dx = sx * (label.width + GAP);
      const dy = sy * (label.height + GAP);
      const rect = {
        left: label.x + dx - label.width / 2,
        right: label.x + dx + label.width / 2,
        top: label.y + dy - label.height / 2,
        bottom: label.y + dy + label.height / 2,
      };
      if (rect.left < 0 || rect.top < 0 || rect.right > view.width || rect.bottom > view.height) continue;
      if (placed.some((other) => overlaps(rect, other))) continue;
      placed.push(rect);
      found = { dx, dy };
      break;
    }
    result.set(label.id, found);
  }
  return result;
}

/** Room between stacked measure labels, so two read as two (review W5). */
const STACK_GAP = 6;
/** The rows of a callout stack lie close, as one card of rows rather than six separate chips (B11). */
const JOIN_GAP = 2;

interface Point {
  x: number;
  y: number;
}

/** A measure's line on screen, which no label should sit on (B11). */
export type Segment = readonly [Point, Point];

/**
 * Shifts that move a label at (x, y), w and h its half size, just off the line through `segment`: straight up and
 * down, and straight left and right, each `gap` clear of it.
 */
function clearOf([p, q]: Segment, x: number, y: number, w: number, h: number, gap: number): { xs: number[]; ys: number[] } {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const ys: number[] = [];
  const xs: number[] = [];
  if (Math.abs(dx) > 1e-6) {
    // Over the label's width the line climbs |slope| × w on either side of its centre.
    const slope = dy / dx;
    const at = p.y + slope * (x - p.x) - y;
    ys.push(at - Math.abs(slope) * w - h - gap, at + Math.abs(slope) * w + h + gap);
  }
  if (Math.abs(dy) > 1e-6) {
    const slope = dx / dy;
    const at = p.x + slope * (y - p.y) - x;
    xs.push(at - Math.abs(slope) * h - w - gap, at + Math.abs(slope) * h + w + gap);
  }
  return { xs, ys };
}

/** Where the leader of `label` standing at `rect` (its whole box) starts: on `along` nearest the label's middle, else at `anchor`. */
export function leaderStart(label: LabelBox, rect: Rect): Point | null {
  const middle = { x: (rect.left + rect.right - (label.buttons ?? 0)) / 2, y: (rect.top + rect.bottom) / 2 };
  let best: Point | null = null;
  for (const [p, q] of label.along ?? []) {
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const span = dx * dx + dy * dy;
    const s = span < 1e-9 ? 0 : Math.min(1, Math.max(0, ((middle.x - p.x) * dx + (middle.y - p.y) * dy) / span));
    const point = { x: p.x + s * dx, y: p.y + s * dy };
    if (!best || Math.hypot(point.x - middle.x, point.y - middle.y) < Math.hypot(best.x - middle.x, best.y - middle.y)) best = point;
  }
  return best ?? label.anchor ?? null;
}

/** Whether the segment from p to q runs through the inside of r (Liang–Barsky); touching its edge does not count. */
export function crosses(p: Point, q: Point, r: Rect): boolean {
  let enter = 0;
  let leave = 1;
  for (const [from, delta, low, high] of [
    [p.x, q.x - p.x, r.left, r.right],
    [p.y, q.y - p.y, r.top, r.bottom],
  ] as const) {
    if (delta === 0) {
      if (from <= low || from >= high) return false;
      continue;
    }
    const a = (low - from) / delta;
    const b = (high - from) / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter >= leave) return false;
  }
  return true;
}

/**
 * The ends of a label's measure on screen (its `along`): two labels whose ends lie this close share a leader. Not the anchor
 * alone: a triangle's angle and distance meet near one point and are two measures.
 */
function endsOf(label: LabelBox): Point[] {
  const first = label.along?.[0];
  const last = label.along?.[label.along.length - 1];
  return first && last ? [first[0], last[1]] : [];
}

const alike = (a: readonly Point[], b: readonly Point[], within: number) => {
  const close = (one: readonly Point[]) => one.every((p, i) => Math.hypot(p.x - (b[i]?.x ?? Infinity), p.y - (b[i]?.y ?? Infinity)) <= within);
  return a.length > 0 && a.length === b.length && (close(a) || close([...a].reverse()));
};

/**
 * Measure labels (W5): each wants its centre at (x, y); one that would cover a label placed before moves to the place
 * that clears all of them with the least way plus leader: beside, above or below one or its leader, or both (no physics,
 * none is hidden: each carries its ×).
 * A place where its leader would run under another label, or it would cover another's leader, is passed over (B11)
 * while a place without either exists; so is a place on one of the measures' `lines` (B11: the distance ran through the
 * angle's label). With a `view` a label whose anchor lies in it stays inside, clear of the `blocked` bars and panels;
 * where no such place is free it takes the one inside that covers the least (B11: a stack of measures at the top grew out
 * of the view). Labels
 * whose measures lie almost on one another (ends within a label height) are placed as one card of rows, in the order of
 * their measures on screen, with one leader from the row next to it, as a CAD callout stack (B11: six such measures ran
 * their leaders as double strokes behind the stack; placed row by row, the first was left alone on the other side of the
 * lines). Returns the shift from the wanted place. Pure, CSS pixels, earlier labels keep theirs.
 */
export function stackLabels(labels: readonly LabelBox[], lines: readonly Segment[] = [], view?: { width: number; height: number }, blocked: readonly Rect[] = []): Map<string, Placement> {
  const placed: { rect: Rect; leader: readonly [Point, Point] | null }[] = blocked.map((rect) => ({ rect, leader: null }));
  const result = new Map<string, Placement>();
  // A hair under the gap: the shifts' rounding must not reject a place exactly one gap away (B11, the callout stack).
  const gap = STACK_GAP - 1e-6;
  const clear = (a: Rect, b: Rect) => a.right + gap <= b.left || b.right + gap <= a.left || a.bottom + gap <= b.top || b.bottom + gap <= a.top;
  const groups: LabelBox[][] = [];
  for (const label of labels) {
    const group = groups.find((rows) => rows.some((row) => alike(endsOf(label), endsOf(row), label.height)));
    if (group) group.push(label);
    else groups.push([label]);
  }
  for (const rows of groups) {
    const [lead] = rows as [LabelBox];
    // The card of a group stands where its first label wants to, grown upwards.
    const tall = rows.reduce((sum, row) => sum + row.height, 0) + JOIN_GAP * (rows.length - 1);
    const label = { ...lead, width: Math.max(...rows.map((row) => row.width)), height: tall, y: lead.y - (tall - lead.height) / 2 };
    const w = label.width / 2;
    const h = label.height / 2;
    const at = ({ dx, dy }: Placement): Rect => ({ left: label.x + dx - w, right: label.x + dx + w, top: label.y + dy - h, bottom: label.y + dy + h });
    const { anchor } = label;
    // The leader ends at the label's nearest point to where it starts.
    const leaderOf = (rect: Rect) => {
      const start = leaderStart(label, rect);
      return start ? ([start, { x: Math.min(Math.max(start.x, rect.left), rect.right - (label.buttons ?? 0)), y: Math.min(Math.max(start.y, rect.top), rect.bottom) }] as const) : null;
    };
    // The way moved plus the leader's length: of two places equally near, the one with the shorter leader (B11, the
    // angle's label beside a long distance label pulled its leader across the whole measure). Where nothing is in the
    // way the wanted place stays cheapest: a shift never shortens the leader by more than its own length.
    const cost = (shift: Placement) => {
      const leader = leaderOf(at(shift));
      return Math.hypot(shift.dx, shift.dy) + (leader ? Math.hypot(leader[1].x - leader[0].x, leader[1].y - leader[0].y) : 0);
    };
    const cheapest = (shifts: Placement[]) => shifts.reduce<Placement | null>((a, b) => (a && cost(a) <= cost(b) ? a : b), null);
    // Shifts that put the label right beside, above or below a placed one or its leader (so it can stand at its own
    // anchor next to another's leader); without a view, above the highest label is always free.
    // A leader keeps twice the room: in a gap as narrow as between two labels it is lost (review W9).
    // Not beside the bars: a place lined up with a bar's edge moved the triangle's distance label over the angle's.
    const labelsPlaced = placed.slice(blocked.length);
    const edges = [
      ...labelsPlaced.map(({ rect }) => rect),
      ...labelsPlaced.flatMap(({ leader }) =>
        leader
          ? [
              {
                left: Math.min(leader[0].x, leader[1].x) - STACK_GAP,
                right: Math.max(leader[0].x, leader[1].x) + STACK_GAP,
                top: Math.min(leader[0].y, leader[1].y) - STACK_GAP,
                bottom: Math.max(leader[0].y, leader[1].y) + STACK_GAP,
              },
            ]
          : [],
      ),
    ];
    // Shifts off the lines near the wanted place only: every arc brings 12 pieces, and the shifts multiply (xs × ys).
    const near = { left: label.x - 3 * w, right: label.x + 3 * w, top: label.y - 3 * h, bottom: label.y + 3 * h };
    const others = lines.filter((line) => !label.own?.includes(line));
    const off = others.filter(([p, q]) => crosses(p, q, near)).map((segment) => clearOf(segment, label.x, label.y, w, h, STACK_GAP));
    // A label whose measure is off the view goes with it; one whose measure is in it stays inside (B11), also at its edges.
    const home = anchor ?? label;
    const room = view && home.x >= 0 && home.y >= 0 && home.x <= view.width && home.y <= view.height ? view : null;
    const sides = room ? { xs: [w - label.x, room.width - w - label.x], ys: [h - label.y, room.height - h - label.y] } : { xs: [], ys: [] };
    const xs = [0, ...edges.flatMap((r) => [r.left - STACK_GAP - w - label.x, r.right + STACK_GAP + w - label.x]), ...off.flatMap((o) => o.xs), ...sides.xs];
    const ys = [0, ...edges.map((r) => r.top - STACK_GAP - h - label.y), ...edges.map((r) => r.bottom + STACK_GAP + h - label.y), ...off.flatMap((o) => o.ys), ...sides.ys];
    const inside = (shift: Placement) => {
      const r = at(shift);
      return !room || (r.left >= 0 && r.top >= 0 && r.right <= room.width && r.bottom <= room.height);
    };
    const all = xs.flatMap((dx) => ys.map((dy) => ({ dx, dy }))).filter(inside);
    const free = all.filter((shift) => placed.every((other) => clear(at(shift), other.rect)));
    const unhidden = free.filter((shift) => {
      const rect = at(shift);
      const leader = leaderOf(rect);
      return placed.every((other) => !(leader && crosses(leader[0], leader[1], other.rect)) && !(other.leader && crosses(other.leader[0], other.leader[1], rect)));
    });
    // A line may touch the label's edge, not run under it (half the gap left as slack for the rounding of the shifts).
    const unlined = unhidden.filter((shift) => {
      const r = at(shift);
      const room = { left: r.left - STACK_GAP / 2, right: r.right + STACK_GAP / 2, top: r.top - STACK_GAP / 2, bottom: r.bottom + STACK_GAP / 2 };
      return others.every(([p, q]) => !crosses(p, q, room));
    });
    // Of each kind, a place on the label's own side first (B11, a triangle: the angle's label went behind its vertex, where
    // it reads as the outer angle's).
    const { toward } = label;
    const ahead = (shift: Placement) => !anchor || !toward || (label.x + shift.dx - anchor.x) * toward.x + (label.y + shift.dy - anchor.y) * toward.y > 0;
    const pick = (shifts: Placement[]) => cheapest(shifts.filter(ahead)) ?? cheapest(shifts);
    // No free place inside: rather cover others (least area, the bars and panels counted too) than leave the view (B11).
    const covered = (shift: Placement) => {
      const r = at(shift);
      return placed.reduce((sum, { rect: o }) => sum + Math.max(0, Math.min(r.right, o.right) - Math.max(r.left, o.left)) * Math.max(0, Math.min(r.bottom, o.bottom) - Math.max(r.top, o.top)), 0);
    };
    const least = all.reduce<Placement | null>((a, b) => (a && (covered(a) < covered(b) || (covered(a) === covered(b) && cost(a) <= cost(b))) ? a : b), null);
    // A clear leader or line is worth a few steps aside or up, not a jump across the view (B11: in a full stack at the top the
    // last label hung at the bottom edge on a leader through the whole view).
    const nearest = pick(free);
    const limit = nearest ? cost(nearest) + 2 * (label.width + label.height) : Infinity;
    const close = (shifts: Placement[]) => shifts.filter((shift) => cost(shift) <= limit);
    const best = pick(close(unlined)) ?? pick(close(unhidden)) ?? pick(free) ?? least ?? { dx: 0, dy: 0 };
    const card = at(best);
    const leader = leaderOf(card);
    placed.push({ rect: card, leader });
    // The rows top to bottom as their measures lie on screen (level with each other: left to right); the one next to the
    // measure carries the leader.
    const sorted = [...rows].sort((a, b) => Math.round((a.anchor ?? a).y) - Math.round((b.anchor ?? b).y) || (a.anchor ?? a).x - (b.anchor ?? b).x);
    const next = leader && leader[0].y > (card.top + card.bottom) / 2 ? sorted[sorted.length - 1] : sorted[0];
    let top = card.top;
    for (const row of sorted) {
      result.set(row.id, { dx: card.left + row.width / 2 - row.x, dy: top + row.height / 2 - row.y, ...(row === next ? {} : { bundled: true }) });
      top += row.height + JOIN_GAP;
    }
  }
  return result;
}
