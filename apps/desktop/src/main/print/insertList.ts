/**
 * The list of bought parts that go into pockets (2026-12-12): nuts, heat-set inserts and magnets PartBuddy built a
 * pocket for (`intent.json`, load `insert`), each with when it goes in. A pocket the print closes over gets the layer
 * to pause before; an open one is filled after the print. For the assembly sheet and the sharing package. Nothing is
 * written into the 3MF: whether a pause there holds on every printer is not tested.
 *
 * The layer is counted the way Bambu Studio, OrcaSlicer and PrusaSlicer do: a pause set on layer n stops before layer
 * n is printed. A slicer cuts each layer at its middle, so a layer is still open while its middle lies under the
 * pocket's rim. On the grid that is the usual rule (last open layer = 1 + (rim − first layer) / layer height, pause
 * before the next).
 */

/** A pocket as the print check saw it lie: open, closed over with its opening up (`height` of its rim over the bed, mm), or closed some other way. */
export interface PrintedPocket {
  kind: string;
  body: string;
  sizes: Record<string, number | string>;
  lies: 'open' | 'covered' | 'enclosed';
  height?: number | undefined;
}

export interface InsertStep {
  count: number;
  kind: string;
  sizes: Record<string, number | string>;
  body: string;
  lies: PrintedPocket['lies'];
  /** For a covered pocket: the layer to pause before, the Z the slicer shows for it, the rim, and how much shallower the pocket prints than drawn. */
  pause?: { before: number; z: number; rim: number; short: number };
}

const round = (value: number, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * The first layer a slicer lays by default: half the nozzle, whatever the layer height (Bambu Studio's
 * `initial_layer_print_height`, read 2026-12-12 from resources/profiles/BBL/process: 0.2 mm in fdm_process_common, also
 * with the 0.08 and 0.28 mm layers; 0.1 mm for the 0.2 mm nozzle, 0.3 for 0.6, 0.4 for 0.8, also with its 0.56 mm
 * layer). PartBuddy's printer profile has no first layer of its own, so the list says which it counted with.
 */
export function firstLayerOf(printer: { nozzle: number }): number {
  return round(printer.nozzle / 2, 2);
}

/**
 * The layer to pause before for a pocket whose rim lies `rim` mm over the bed: the first layer whose middle is not
 * under the rim. `z` is the top of that layer, as the slicer's layer slider names it; `short` is how far the last open
 * layer ends under the rim, which the pocket then prints shallower than drawn (0 on the layer grid).
 */
export function pauseBefore(rim: number, layer: number, first: number): { before: number; z: number; short: number } {
  const top = (n: number) => (n <= 0 ? 0 : first + (n - 1) * layer);
  // Layer 1 is cut at half the first layer, layer n at half a layer under its top.
  const before = rim <= first / 2 + 1e-6 ? 1 : Math.max(2, Math.ceil((rim - first) / layer + 1.5 - 1e-6));
  return { before, z: round(top(before)), short: round(Math.max(0, rim - top(before - 1))) };
}

/** The pockets as steps: like parts of one body that go in at the same time are one line; pauses first, lowest first, then the rest. */
export function insertSteps(pockets: readonly PrintedPocket[], printer: { nozzle: number; layer: number }): InsertStep[] {
  const first = firstLayerOf(printer);
  const steps = new Map<string, InsertStep>();
  for (const pocket of pockets) {
    // A pocket closed over without a height is not known well enough for a layer.
    const lies = pocket.lies === 'covered' && pocket.height === undefined ? 'enclosed' : pocket.lies;
    const pause = lies === 'covered' ? { ...pauseBefore(pocket.height ?? 0, printer.layer, first), rim: round(pocket.height ?? 0) } : undefined;
    const key = JSON.stringify([lies, pause?.before ?? 0, pause?.short ?? 0, pocket.body, pocket.kind, pocket.sizes]);
    const step = steps.get(key);
    if (step) step.count += 1;
    else steps.set(key, { count: 1, kind: pocket.kind, sizes: pocket.sizes, body: pocket.body, lies, ...(pause ? { pause } : {}) });
  }
  const rank = { covered: 0, enclosed: 1, open: 2 };
  return [...steps.values()].sort((a, b) => rank[a.lies] - rank[b.lies] || (a.pause?.before ?? 0) - (b.pause?.before ?? 0));
}

const TEXT = {
  en: {
    heading: 'Parts to put in',
    names: { nut: 'nut', insert: 'heat-set insert', magnet: 'magnet', other: 'insert' },
    pause: (n: number, z: string, parts: string, rim: string) => `Pause before layer ${String(n)} (Z = ${z} mm): put in ${parts}; the pocket is open up to ${rim} mm`,
    short: (by: string) => ` and prints ${by} mm shallower than drawn, so the part must not stand proud`,
    enclosed: (parts: string) => `${parts}: the print closes the pocket, and it does not open upwards; find the layer to pause before in the slicer`,
    open: (parts: string) => `After printing: put in ${parts}`,
    into: 'in',
    counted: (first: string, layer: string) => `Layers as the slicer counts them, with a first layer of ${first} mm and ${layer} mm layers; with variable layer height or a raft only the height Z holds.`,
  },
  de: {
    heading: 'Einlegeteile',
    names: { nut: 'Mutter', insert: 'Einschmelzmutter', magnet: 'Magnet', other: 'Einlegeteil' },
    pause: (n: number, z: string, parts: string, rim: string) => `Pause vor Lage ${String(n)} (Z = ${z} mm): ${parts} einlegen; die Tasche ist bis ${rim} mm offen`,
    short: (by: string) => ` und wird ${by} mm flacher gedruckt als gezeichnet, das Teil darf also nicht überstehen`,
    enclosed: (parts: string) => `${parts}: Der Druck verschließt die Tasche, und sie öffnet nicht nach oben; die Pausenlage im Slicer bestimmen`,
    open: (parts: string) => `Nach dem Druck einsetzen: ${parts}`,
    into: 'in',
    counted: (first: string, layer: string) => `Lagen gezählt wie im Slicer, mit ${first} mm Erstlage und ${layer} mm Lagenhöhe; bei variabler Lagenhöhe oder Raft gilt nur die Höhe Z.`,
  },
};

/** No line breaks or markup from a body's name. */
const plain = (text: string) => text.replace(/[\r\n]+/g, ' ').replace(/[<>]/g, '').trim();

/** What a step puts in, as it is bought: "nut M3", "magnet 6 × 2 mm". */
export function insertName(step: Pick<InsertStep, 'kind' | 'sizes'>, language: 'en' | 'de'): string {
  const text = TEXT[language];
  const number = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
  const size = typeof step.sizes.size === 'string' ? ` ${step.sizes.size}` : '';
  if (step.kind === 'nutTrap') return `${text.names.nut}${size}`;
  if (step.kind === 'insertSeat' || step.kind === 'screw') return `${text.names.insert}${size}`;
  if (step.kind === 'magnet') return `${text.names.magnet}${typeof step.sizes.diameter === 'number' && typeof step.sizes.height === 'number' ? ` ${number(step.sizes.diameter)} × ${number(step.sizes.height)} mm` : ''}`;
  return text.names.other;
}

/** The steps as lines, the heading first and how the layers were counted last; none without steps. */
export function insertLines(steps: readonly InsertStep[], printer: { nozzle: number; layer: number }, language: 'en' | 'de'): { heading: string; lines: string[] } | null {
  if (steps.length === 0) return null;
  const text = TEXT[language];
  const number = (value: number) => new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
  const parts = (step: InsertStep) => `${String(step.count)} × ${insertName(step, language)} ${text.into} ${plain(step.body)}`;
  const lines = steps.map((step) => {
    if (step.pause) return `${text.pause(step.pause.before, number(step.pause.z), parts(step), number(step.pause.rim))}${step.pause.short > 0.005 ? text.short(number(step.pause.short)) : ''}`;
    return step.lies === 'enclosed' ? text.enclosed(parts(step)) : text.open(parts(step));
  });
  if (steps.some((step) => step.pause)) lines.push(text.counted(number(firstLayerOf(printer)), number(printer.layer)));
  return { heading: text.heading, lines };
}

/** The list as a section of the sharing package's description (Markdown); nothing without pockets. */
export function insertSection(pockets: readonly PrintedPocket[] | undefined, printer: { nozzle: number; layer: number }, language: 'en' | 'de'): string[] {
  const list = insertLines(insertSteps(pockets ?? [], printer), printer, language);
  return list ? ['', `## ${list.heading}`, '', ...list.lines.map((line) => `- ${line}`)] : [];
}
