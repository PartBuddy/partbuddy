import type { VersionComparison } from '../../shared/contract';
import { gramsOf, shellVolume, type Span } from '../../shared/mass';

/** What the version is inserted as for a comparison. */
export const VERSION_COMPONENT = 'PartBuddy version';
/** A further copy of a part in the inserted version: "<body> (PartBuddy version:1/<occurrence>/<occurrence>)" (SolidCraft 0.77.0). */
const VERSION_COPY = new RegExp(`^(.+) \\(${VERSION_COMPONENT}:\\d+/(.+)\\)$`);
export const isVersionCopy = (name: string) => VERSION_COPY.test(name);

/**
 * The name a body of the inserted version has in the design itself: without the " (2)" SolidCraft adds to a body or an
 * occurrence whose name exists already, and a further copy of a part without the inserted component in its place.
 */
export function nameInDesign(name: string): string {
  const own = (text: string) => text.replace(/ \(\d+\)$/, '');
  const [, body, place] = VERSION_COPY.exec(name) ?? [];
  return body && place ? `${own(body)} (${place.split('/').map(own).join('/')})` : own(name);
}

/** At most this many differing regions per body; the rest are counted in the total volume only. */
const MAX_REGIONS = 20;
/**
 * A body whose volume stays within this share and whose centre and box both move by the same vector, longer than
 * MOVED_MM, was moved. A hole moved inside the body moves the centre but not the box (5 mm moved the centre of a
 * 40 × 20 plate 0.18 mm, SolidCraft 0.40.1): that body changed (audit D31).
 */
const SAME_VOLUME_PERCENT = 0.01;
const MOVED_MM = 0.05;
/** How far the moves of centre and box corners may differ and still be one move: SolidCraft's tolerance of `inspect.compare`. */
const SAME_MOVE_MM = 0.01;

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function point(value: unknown): [number, number, number] | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [x, y, z] = value.map(num);
  return x === null || x === undefined || y === null || y === undefined || z === null || z === undefined ? null : [x, y, z];
}

interface RawCompare {
  identical?: unknown;
  a?: { volume_mm3?: unknown };
  b?: { volume_mm3?: unknown };
  difference?: { volume_percent?: unknown; center_of_mass_distance_mm?: unknown; center_of_mass?: unknown; bbox_min?: unknown; bbox_max?: unknown };
  only_in_a?: { volume_mm3?: unknown };
  only_in_b?: { volume_mm3?: unknown };
  regions?: unknown;
}

/**
 * What changed between a version and the open design (B5), from SolidCraft's `inspect.compare`
 * per pair of bodies (a: the version, b: now). Material only in the version was removed since,
 * material only now was added; a body that keeps its volume and moved as a whole, its box with its centre, was moved.
 */
export function summarizeComparison(
  raw: { pairs: { body: string; version?: string; result: unknown }[]; onlyInVersion: string[]; onlyNow: string[]; measured?: unknown; bought?: string[] },
  print?: { density: Span; nozzle: number },
): VersionComparison {
  const bodies: VersionComparison['bodies'] = [];
  const listed = (raw.measured as { bodies?: unknown } | null | undefined)?.bodies;
  const shells = new Map<string, number>();
  const bought = new Set(raw.bought);
  for (const entry of Array.isArray(listed) ? (listed as { name?: unknown; volume_mm3?: unknown; area_mm2?: unknown }[]) : []) {
    const [solid, area] = [num(entry.volume_mm3), num(entry.area_mm2)];
    if (print && typeof entry.name === 'string' && !bought.has(entry.name) && !bought.has(nameInDesign(entry.name)) && solid !== null && area !== null) shells.set(entry.name, shellVolume(Math.abs(solid), area, print.nozzle));
  }
  /** The change of the printed mass from the body `before` to the body `after`; a side that is none weighs nothing. */
  const grams = (before: string | null, after: string | null): [number, number] | null => {
    const [was, is] = [before === null ? 0 : shells.get(before), after === null ? 0 : shells.get(after)];
    return print && was !== undefined && is !== undefined ? gramsOf(is - was, print.density) : null;
  };
  for (const { body, version, result } of raw.pairs) {
    const compare = (typeof result === 'object' && result !== null ? result : {}) as RawCompare;
    const removed = num(compare.only_in_a?.volume_mm3) ?? 0;
    const added = num(compare.only_in_b?.volume_mm3) ?? 0;
    const moved = num(compare.difference?.center_of_mass_distance_mm) ?? 0;
    const percent = Math.abs(num(compare.difference?.volume_percent) ?? 0);
    const regions = (Array.isArray(compare.regions) ? (compare.regions as Record<string, unknown>[]) : [])
      .filter((region) => region.side === 'only_in_a' || region.side === 'only_in_b')
      .slice(0, MAX_REGIONS)
      .map((region) => ({ side: region.side === 'only_in_a' ? ('removed' as const) : ('added' as const), volume: num(region.volume_mm3), center: point(region.center) }));
    const shift = point(compare.difference?.center_of_mass);
    const whole = shift !== null && [point(compare.difference?.bbox_min), point(compare.difference?.bbox_max)].every((corner) => corner !== null && corner.every((value, i) => Math.abs(value - (shift[i] ?? 0)) <= SAME_MOVE_MM));
    const status = compare.identical === true ? 'same' : percent < SAME_VOLUME_PERCENT && moved > MOVED_MM && whole ? 'moved' : 'changed';
    bodies.push({
      body: body.slice(0, 200),
      status,
      volumeBefore: num(compare.a?.volume_mm3),
      volumeAfter: num(compare.b?.volume_mm3),
      addedMm3: added,
      removedMm3: removed,
      movedMm: status === 'moved' ? moved : 0,
      grams: status === 'changed' && version !== undefined ? grams(version, body) : null,
      regions: status === 'changed' ? regions : [],
    });
  }
  const without = { volumeBefore: null, volumeAfter: null, addedMm3: 0, removedMm3: 0, movedMm: 0, regions: [] };
  for (const name of raw.onlyInVersion) bodies.push({ body: nameInDesign(name).slice(0, 200), status: 'removed', ...without, grams: grams(name, null) });
  for (const name of raw.onlyNow) bodies.push({ body: name.slice(0, 200), status: 'added', ...without, grams: grams(null, name) });
  return { bodies: bodies.slice(0, 500) };
}
