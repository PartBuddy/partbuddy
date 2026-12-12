/**
 * The description of a sharing package (plan step F5): a Markdown file to paste into Printables or
 * MakerWorld, with what the design says on its own (parts, sizes, parameters) and how it prints
 * (material, layer, supports from the ready-to-print check). What the part is for comes from what
 * the assistant kept of the user's answer (`partbuddy_facts`); without it the file marks the place. Beside it goes the
 * parts list (`partsListMarkdown`, `partsListCsv`): what to print, what to buy.
 */

import { insertName, insertSection, insertSteps, type PrintedPocket } from '../print/insertList';
import { gramsText } from '../../shared/mass';

export interface ShareFacts {
  name: string;
  language: 'en' | 'de';
  /** With copies and filament from the parts list (P6) where the user noted them; `down`: the side of the design that lies on the bed, none as designed. */
  bodies: { name: string; size: [number, number, number] | null; quantity?: number; filament?: string; down?: readonly [number, number, number] | undefined; grams?: readonly [number, number] | undefined }[];
  parameters: { name: string; value: number; unit: string; comment: string | null }[];
  /** Parts to buy: standard parts with their norm (`standard`), then placeholders for other bought parts (`placeholder`). */
  hardware: { count: number; name: string; standard: string; placeholder?: boolean }[];
  /** What the part is for; empty while nothing is kept. */
  use?: string;
  material: string;
  layer: number;
  nozzle: number;
  /** From the ready-to-print check: null when it has not run. */
  check: { status: 'ready' | 'warn' | 'block'; overhang: boolean } | null;
  /** The pockets for bought parts as the ready-to-print check saw them lie: what goes in, and before which layer. */
  inserts?: readonly PrintedPocket[] | undefined;
  files: { model: string; step: string; pictures: string[]; lists?: string[] };
}

export const TEXT = {
  en: {
    write: '<!-- What is it, what is it for, how is it put together? -->',
    writeRest: '<!-- What is it, how is it put together? -->',
    use: 'What it is for',
    print: 'Print settings',
    material: 'Material',
    layer: 'Layer height',
    nozzle: 'Nozzle',
    supports: 'Supports',
    noSupports: "the print check found no face that needs them; the slicer decides",
    blocked: "not settled: the print check found problems that keep the part from printing",
    maybeSupports: 'some faces lean more than the material prints without support; they need support in the slicer',
    unchecked: 'not checked',
    parts: 'Parts',
    part: (count: number) => (count === 1 ? '1 part' : `${String(count)} parts`),
    sizes: 'Size',
    hardware: 'Hardware',
    parameters: 'Parameters',
    parametersHint: 'The design is parametric: change these in PartBuddy or SolidCraft.',
    files: 'Files',
    model: 'each part on its print face where one is set, ready for the slicer',
    step: 'to change it in any CAD program',
    pictures: 'pictures',
    lists: 'what to print and what to buy',
    list: 'Parts list',
    printed: 'Printed parts',
    standardParts: 'Standard parts',
    bought: 'Other parts to buy',
    partColumn: 'Part',
    count: 'Count',
    filament: 'Filament',
    lay: 'On the bed',
    mass: 'Mass each, estimated (g)',
    massNote: 'Mass: an estimated span from two wall lines, 15 % infill and the density of the chosen material; the slicer decides the real figure',
    standard: 'Standard',
    length: 'Length (mm)',
    kind: 'Kind',
    kinds: { printed: 'printed', standard: 'standard part', bought: 'bought' },
    asDesigned: 'as designed',
    slanted: 'on a slanted face',
    sides: [['on its left side', 'on its right side'], ['on its front', 'on its back'], ['on its bottom', 'on its top']],
    made: 'Designed with [PartBuddy](https://github.com/PartBuddy/partbuddy) and SolidCraft.',
  },
  de: {
    write: '<!-- Was ist es, wofür ist es, wie wird es zusammengesetzt? -->',
    writeRest: '<!-- Was ist es, wie wird es zusammengesetzt? -->',
    use: 'Wofür',
    print: 'Druckeinstellungen',
    material: 'Material',
    layer: 'Schichthöhe',
    nozzle: 'Düse',
    supports: 'Stützen',
    noSupports: 'die Prüfung von PartBuddy fand keine Fläche, die welche braucht; der Slicer entscheidet',
    blocked: 'offen: die Prüfung von PartBuddy fand Probleme, die den Druck verhindern',
    maybeSupports: 'einige Flächen sind steiler, als das Material ohne Stützen druckt; sie brauchen im Slicer Stützen',
    unchecked: 'nicht geprüft',
    parts: 'Teile',
    part: (count: number) => (count === 1 ? '1 Teil' : `${String(count)} Teile`),
    sizes: 'Größe',
    hardware: 'Normteile',
    parameters: 'Parameter',
    parametersHint: 'Das Design ist parametrisch: diese Werte lassen sich in PartBuddy oder SolidCraft ändern.',
    files: 'Dateien',
    model: 'jedes Teil auf seiner Druckfläche, wo eine gesetzt ist, fertig für den Slicer',
    step: 'zum Ändern in jedem CAD-Programm',
    pictures: 'Bilder',
    lists: 'was zu drucken und was zu kaufen ist',
    list: 'Stückliste',
    printed: 'Druckteile',
    standardParts: 'Normteile',
    bought: 'Weitere Kaufteile',
    partColumn: 'Teil',
    count: 'Stück',
    filament: 'Filament',
    lay: 'Drucklage',
    mass: 'Masse je Stück, geschätzt (g)',
    massNote: 'Masse: eine geschätzte Spanne aus zwei Wandlinien, 15 % Füllung und der Dichte des gewählten Materials; den wahren Wert bestimmt der Slicer',
    standard: 'Norm',
    length: 'Länge (mm)',
    kind: 'Art',
    kinds: { printed: 'Druckteil', standard: 'Normteil', bought: 'Kaufteil' },
    asDesigned: 'wie konstruiert',
    slanted: 'auf einer schrägen Fläche',
    sides: [['auf der linken Seite', 'auf der rechten Seite'], ['auf der Vorderseite', 'auf der Rückseite'], ['auf der Unterseite', 'auf der Oberseite']],
    made: 'Konstruiert mit [PartBuddy](https://github.com/PartBuddy/partbuddy) und SolidCraft.',
  },
} as const;

/** Two decimals at most, with the language's separator. */
export function format(value: number, language: 'en' | 'de'): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(Math.round(value * 100) / 100);
}

/** Text from the design (names, comments) on one line, without Markdown that would change the layout. */
export function plain(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').replace(/[<>]/g, '').trim();
}

/** Which side of the design lies on the bed, from the direction that goes down (front is -Y, as in Fusion). */
export function lay(down: readonly [number, number, number] | undefined, language: 'en' | 'de'): string {
  const text = TEXT[language];
  if (!down) return text.asDesigned;
  const axis = down.findIndex((value) => Math.abs(value) > 0.99);
  return text.sides[axis]?.[(down[axis] ?? 0) > 0 ? 1 : 0] ?? text.slanted;
}

/** The length in a standard part's name, "… M3x10" → "10"; none for a part without one. */
const lengthIn = (name: string, language: 'en' | 'de') => {
  const length = /x(\d+(?:\.\d+)?)$/.exec(name)?.[1];
  return length === undefined ? '' : format(Number(length), language);
};

/**
 * What is bought besides the standard parts: the placeholders, then what goes into pockets, added up by name. A nut that
 * is also in the design as a standard part is counted there only.
 */
export function otherBought(facts: ShareFacts): { name: string; count: number }[] {
  const pockets = new Map<string, { count: number; nut: string | null }>();
  for (const step of insertSteps(facts.inserts ?? [], { nozzle: facts.nozzle, layer: facts.layer })) {
    const name = insertName(step, facts.language);
    const nut = step.kind === 'nutTrap' && typeof step.sizes.size === 'string' ? step.sizes.size : null;
    pockets.set(name, { count: (pockets.get(name)?.count ?? 0) + step.count, nut });
  }
  const listed = (size: string) => facts.hardware.filter((part) => !part.placeholder && /\bnut\b/i.test(part.name) && part.name.endsWith(` ${size}`)).reduce((sum, part) => sum + part.count, 0);
  return [
    ...facts.hardware.filter((part) => part.placeholder).map((part) => ({ name: part.name, count: part.count })),
    ...[...pockets].map(([name, { count, nut }]) => ({ name, count: count - (nut ? listed(nut) : 0) })).filter((part) => part.count > 0),
  ];
}

/** Supports as the ready-to-print check saw them: it leaves small overhangs, bridges and the lay of the part to the slicer, so it promises nothing; a blocked part is no print at all. */
export function supportsText(facts: ShareFacts): string {
  const text = TEXT[facts.language];
  return !facts.check ? text.unchecked : facts.check.status === 'block' ? text.blocked : facts.check.overhang ? text.maybeSupports : text.noSupports;
}

/** The parts list as Markdown: a table each for what is printed, the standard parts and what else is bought. */
export function partsListMarkdown(facts: ShareFacts): string {
  const text = TEXT[facts.language];
  const weighed = facts.bodies.some((body) => body.grams);
  const mass = (body: ShareFacts['bodies'][number]) => (body.grams ? gramsText(body.grams, facts.language) : '');
  const table = (title: string, head: string[], rows: string[][]) =>
    rows.length === 0 ? [] : ['', `## ${title}`, '', `| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map((row) => `| ${row.map((cell) => plain(cell).replaceAll('|', '\\|')).join(' | ')} |`)];
  const standard = facts.hardware.filter((part) => !part.placeholder);
  return [
    `# ${text.list}: ${plain(facts.name)}`,
    ...table(
      text.printed,
      [text.partColumn, text.count, text.filament, text.lay, ...(weighed ? [text.mass] : [])],
      facts.bodies.map((body) => [body.name, String(body.quantity ?? 1), body.filament || facts.material, lay(body.down, facts.language), ...(weighed ? [mass(body)] : [])]),
    ),
    ...(weighed ? ['', `${text.massNote} (${plain(facts.material)}).`] : []),
    ...table(text.standardParts, [text.partColumn, text.count, text.standard, text.length], standard.map((part) => [part.name, String(part.count), part.standard, lengthIn(part.name, facts.language)])),
    ...table(text.bought, [text.partColumn, text.count], otherBought(facts).map((part) => [part.name, String(part.count)])),
    '',
  ].join('\n');
}

/**
 * The parts list as one CSV table for a spreadsheet: semicolons for German (its Excel reads the comma as the decimal
 * sign), a byte order mark so Excel reads the umlauts. A name that begins like a formula gets a leading apostrophe.
 */
export function partsListCsv(facts: ShareFacts): string {
  const text = TEXT[facts.language];
  const separator = facts.language === 'de' ? ';' : ',';
  const cell = (value: string) => {
    // Names stay as they are in the design; only a line break would end the row.
    const line = value.replace(/[\r\n\t]+/g, ' ').trim().replace(/^[=+\-@]/, "'$&");
    return /[",;]/.test(line) ? `"${line.replaceAll('"', '""')}"` : line;
  };
  // No density or no check: no column, rather than one with nothing in it.
  const weighed = facts.bodies.some((body) => body.grams);
  const mass = (body: ShareFacts['bodies'][number]) => (body.grams ? gramsText(body.grams, facts.language) : '');
  const rows = [
    [text.kind, text.partColumn, text.count, text.filament, text.lay, text.standard, text.length, ...(weighed ? [text.mass] : [])],
    ...facts.bodies.map((body) => [text.kinds.printed, body.name, String(body.quantity ?? 1), body.filament || facts.material, lay(body.down, facts.language), '', '', ...(weighed ? [mass(body)] : [])]),
    ...facts.hardware.filter((part) => !part.placeholder).map((part) => [text.kinds.standard, part.name, String(part.count), '', '', part.standard, lengthIn(part.name, facts.language), ...(weighed ? [''] : [])]),
    ...otherBought(facts).map((part) => [text.kinds.bought, part.name, String(part.count), '', '', '', '', ...(weighed ? [''] : [])]),
  ];
  return `\uFEFF${rows.map((row) => row.map(cell).join(separator)).join('\r\n')}\r\n`;
}

export function shareDescription(facts: ShareFacts): string {
  const text = TEXT[facts.language];
  const mm = (value: number) => `${format(value, facts.language)} mm`;
  const supports = supportsText(facts);
  const use = plain(facts.use ?? '');
  const lines = [
    `# ${plain(facts.name)}`,
    '',
    ...(use ? [text.writeRest, '', `## ${text.use}`, '', use] : [text.write]),
    '',
    `## ${text.print}`,
    '',
    `- ${text.material}: ${plain(facts.material)}`,
    `- ${text.layer}: ${mm(facts.layer)}`,
    `- ${text.nozzle}: ${mm(facts.nozzle)}`,
    `- ${text.supports}: ${supports}`,
    `- ${text.parts}: ${text.part(facts.bodies.length)}`,
    '',
    `## ${text.sizes}`,
    '',
    ...facts.bodies.map(
      (body) =>
        `- ${(body.quantity ?? 1) > 1 ? `${String(body.quantity)} × ` : ''}${plain(body.name)}${body.size ? `: ${body.size.map((value) => format(value, facts.language)).join(' × ')} mm` : ''}${body.filament ? ` (${plain(body.filament)})` : ''}`,
    ),
  ];
  if (facts.hardware.length > 0) {
    lines.push('', `## ${text.hardware}`, '');
    for (const part of facts.hardware) lines.push(`- ${String(part.count)} × ${plain(part.name)}${part.standard ? ` (${plain(part.standard)})` : ''}`);
  }
  lines.push(...insertSection(facts.inserts, { nozzle: facts.nozzle, layer: facts.layer }, facts.language));
  if (facts.parameters.length > 0) {
    lines.push('', `## ${text.parameters}`, '', text.parametersHint, '');
    for (const parameter of facts.parameters) {
      const value = `${format(parameter.value, facts.language)}${parameter.unit ? ` ${parameter.unit}` : ''}`;
      lines.push(`- \`${plain(parameter.name)}\` = ${value}${parameter.comment ? ` – ${plain(parameter.comment)}` : ''}`);
    }
  }
  lines.push(
    '',
    `## ${text.files}`,
    '',
    `- \`${facts.files.model}\` – ${text.model}`,
    `- \`${facts.files.step}\` – ${text.step}`,
    `- ${facts.files.pictures.map((picture) => `\`${picture}\``).join(', ')} – ${text.pictures}`,
    ...(facts.files.lists ? [`- ${facts.files.lists.map((list) => `\`${list}\``).join(', ')} – ${text.lists}`] : []),
    '',
    '---',
    '',
    text.made,
    '',
  );
  return lines.join('\n');
}
