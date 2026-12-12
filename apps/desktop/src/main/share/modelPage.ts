/**
 * The publishing page of a sharing package (2026-12-12): the text for a model page on MakerWorld or Printables, in the
 * order good ones have (what it is, printed parts, bought parts, settings, assembly), with a licence suggestion and the
 * say that an assistant constructed it. Nothing is uploaded, and nothing is made up: what PartBuddy does not know stands
 * as a bold gap for the user to fill, the photos of the real print first of all.
 */

import { playbackOrder, type AssemblyPlan } from '../../shared/assembly';
import { gramsText } from '../../shared/mass';
import { insertLines, insertSteps } from '../print/insertList';
import { TEXT as SHARED, format, lay, otherBought, plain, supportsText, type ShareFacts } from './description';

const TEXT = {
  en: {
    gap: (what: string) => `**[Fill in: ${what}]**`,
    use: 'what the part is for, in one or two sentences',
    photos: 'Photos',
    photo: (n: number, what: string) => `**[Photo ${String(n)}: ${what}]**`,
    shots: ['the printed part, assembled', 'from another angle', 'in use'],
    printed: 'Printed parts',
    each: (grams: string) => `about ${grams} g each`,
    massNote: 'Masses are estimates from two wall lines, 15 % infill and the density of the chosen material, not from a slicer.',
    bought: 'Parts to buy',
    settings: 'Recommended print settings',
    walls: 'the wall lines and infill you printed with',
    assembly: 'Assembly',
    how: 'how the parts go together',
    licence: 'Licence',
    suggestion: [
      'Suggestion: **CC BY 4.0**. Others may print, change, pass on and sell it, and have to name you. It is short, widely known, and both sites offer it.',
      'If nobody is to sell it, take CC BY-NC 4.0 instead. If you built on someone else’s model, that model’s licence decides.',
    ],
    made: 'How it was made',
    ai: 'An AI assistant constructed this model with PartBuddy and SolidCraft. A person checked it:',
    checked: 'what you checked, e.g. printed, fitted, loaded',
    before: 'Before you publish (not part of the page, delete from here)',
    notes: (files: string) => [
      'Fill every bold gap. The pictures in this folder are renders, not photos.',
      'Photograph your own print. MakerWorld asks for at least three real print photos of a new model.',
      'Turn on the AI label when you upload: MakerWorld and Printables ask for it for models an AI made. As of December 2026, so check their current rules.',
      `Files to upload: ${files}.`,
    ],
  },
  de: {
    gap: (what: string) => `**[Ergänzen: ${what}]**`,
    use: 'wofür das Teil da ist, in ein, zwei Sätzen',
    photos: 'Fotos',
    photo: (n: number, what: string) => `**[Foto ${String(n)}: ${what}]**`,
    shots: ['das gedruckte Teil, zusammengebaut', 'aus einem anderen Winkel', 'im Einsatz'],
    printed: 'Druckteile',
    each: (grams: string) => `je etwa ${grams} g`,
    massNote: 'Die Massen sind Schätzungen aus zwei Wandlinien, 15 % Füllung und der Dichte des gewählten Materials, nicht aus einem Slicer.',
    bought: 'Kaufteile',
    settings: 'Empfohlene Druckeinstellungen',
    walls: 'Wandlinien und Füllung, mit denen du gedruckt hast',
    assembly: 'Montage',
    how: 'wie die Teile zusammengehen',
    licence: 'Lizenz',
    suggestion: [
      'Vorschlag: **CC BY 4.0**. Andere dürfen es drucken, ändern, weitergeben und verkaufen und müssen dich nennen. Die Lizenz ist kurz, bekannt und auf beiden Plattformen wählbar.',
      'Soll niemand es verkaufen, nimm CC BY-NC 4.0. Baut es auf dem Modell eines anderen auf, entscheidet dessen Lizenz.',
    ],
    made: 'So ist es entstanden',
    ai: 'Ein KI-Assistent hat dieses Modell mit PartBuddy und SolidCraft konstruiert. Ein Mensch hat es geprüft:',
    checked: 'was du geprüft hast, z. B. gedruckt, eingepasst, belastet',
    before: 'Vor dem Veröffentlichen (gehört nicht zur Seite, ab hier löschen)',
    notes: (files: string) => [
      'Fülle jede fette Lücke. Die Bilder in diesem Ordner sind Renderings, keine Fotos.',
      'Fotografiere deinen eigenen Druck. MakerWorld verlangt für ein neues Modell mindestens drei echte Druckfotos.',
      'Schalte beim Hochladen die KI-Kennzeichnung ein: MakerWorld und Printables verlangen sie für Modelle, die eine KI gemacht hat. Stand Dezember 2026, also die aktuellen Regeln prüfen.',
      `Dateien zum Hochladen: ${files}.`,
    ],
  },
} as const;

/** `assembly`: the kept order, only when it still fits the design (the caller sees to that). */
export function modelPage(facts: ShareFacts, assembly: AssemblyPlan | null): string {
  const text = TEXT[facts.language];
  const shared = SHARED[facts.language];
  const mm = (value: number) => `${format(value, facts.language)} mm`;
  const section = (title: string, lines: readonly string[]) => (lines.length === 0 ? [] : ['', `## ${title}`, '', ...lines]);

  const printed = facts.bodies.map((body) =>
    [
      `- ${String(body.quantity ?? 1)} × ${plain(body.name)}: ${body.size ? `${body.size.map((value) => format(value, facts.language)).join(' × ')} mm, ` : ''}${plain(body.filament || facts.material)}, ${lay(body.down, facts.language)}`,
      body.grams ? `, ${text.each(gramsText(body.grams, facts.language))}` : '',
    ].join(''),
  );
  if (facts.bodies.some((body) => body.grams)) printed.push('', text.massNote);
  const bought = [
    ...facts.hardware.filter((part) => !part.placeholder).map((part) => `- ${String(part.count)} × ${plain(part.name)}${part.standard ? ` (${plain(part.standard)})` : ''}`),
    ...otherBought(facts).map((part) => `- ${String(part.count)} × ${plain(part.name)}`),
  ];

  const pockets = insertLines(insertSteps(facts.inserts ?? [], facts), facts, facts.language)?.lines.map((line) => `- ${line}`) ?? [];
  const steps = (assembly ? playbackOrder(assembly) : []).map((step, i) => `${String(i + 1)}. ${plain(step.name)} – ${step.bodies.map(plain).join(', ')}${step.target ? ` → ${plain(step.target)}` : ''}`);
  // One printed piece with nothing to put in or on needs no assembly.
  const together = facts.bodies.length > 1 || bought.length > 0;
  const how = steps.length === 0 && together ? [text.gap(text.how)] : steps;

  return [
    `# ${plain(facts.name)}`,
    '',
    plain(facts.use ?? '') || text.gap(text.use),
    ...section(
      text.photos,
      text.shots.map((shot, i) => `- ${text.photo(i + 1, shot)}`),
    ),
    ...section(text.printed, printed),
    ...section(text.bought, bought),
    ...section(text.settings, [
      `- ${shared.material}: ${plain(facts.material)}`,
      `- ${shared.nozzle}: ${mm(facts.nozzle)}`,
      `- ${shared.layer}: ${mm(facts.layer)}`,
      `- ${shared.supports}: ${supportsText(facts)}`,
      `- ${text.gap(text.walls)}`,
    ]),
    ...section(text.assembly, [...pockets, ...(pockets.length > 0 && how.length > 0 ? [''] : []), ...how]),
    ...section(text.licence, [...text.suggestion]),
    ...section(text.made, [`${text.ai} ${text.gap(text.checked)}`]),
    '',
    '---',
    ...section(
      text.before,
      text.notes(`\`${facts.files.model}\`, \`${facts.files.step}\``).map((note) => `- ${note}`),
    ),
    '',
  ].join('\n');
}
