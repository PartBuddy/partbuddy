import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { partsListCsv, partsListMarkdown, shareDescription, type ShareFacts } from '../src/main/share/description';
import { freeFolder } from '../src/main/share/freeFolder';
import { modelPage } from '../src/main/share/modelPage';

const facts: ShareFacts = {
  name: 'Housing',
  language: 'en',
  bodies: [
    { name: 'Housing', size: [80, 60, 30] },
    { name: 'Lid', size: null },
  ],
  parameters: [
    { name: 'length', value: 80, unit: 'mm', comment: 'Outer length of housing and lid' },
    { name: 'count', value: 4, unit: '', comment: null },
  ],
  hardware: [],
  material: 'PLA',
  layer: 0.2,
  nozzle: 0.4,
  check: { status: 'ready', overhang: false },
  files: { model: 'Housing.3mf', step: 'Housing.step', pictures: ['Housing-iso.png', 'Housing-front.png'] },
};

describe('the sharing package (F5)', () => {
  it('describes parts, sizes, parameters and how it prints, and leaves the purpose to the user', () => {
    const text = shareDescription(facts);
    expect(text.startsWith('# Housing\n\n<!-- What is it')).toBe(true);
    expect(text).toContain('- Material: PLA\n- Layer height: 0.2 mm\n- Nozzle: 0.4 mm\n- Supports: the print check found no face that needs them; the slicer decides\n- Parts: 2 parts');
    expect(text).toContain('- Housing: 80 × 60 × 30 mm\n- Lid\n');
    expect(text).toContain('- `length` = 80 mm – Outer length of housing and lid\n- `count` = 4\n');
    expect(text).toContain('- `Housing.3mf` – each part on its print face where one is set, ready for the slicer');
    expect(text).toContain('`Housing-iso.png`, `Housing-front.png` – pictures');
  });

  it('says where supports may be needed, or that the check has not run, and speaks German', () => {
    expect(shareDescription({ ...facts, check: { status: 'warn', overhang: true } })).toContain('they need support in the slicer');
    expect(shareDescription({ ...facts, check: null })).toContain('Supports: not checked');
    // The parts to put in, with the layer to pause before where the print closes a pocket; none without pockets.
    const pockets = [
      { kind: 'nutTrap', body: 'Case', sizes: { size: 'M3' }, lies: 'covered' as const, height: 7.4 },
      { kind: 'insertSeat', body: 'Case', sizes: { size: 'M3' }, lies: 'open' as const },
    ];
    const listed = shareDescription({ ...facts, layer: 0.2, nozzle: 0.4, inserts: pockets });
    expect(listed).toContain('## Parts to put in\n\n- Pause before layer 38 (Z = 7.6 mm): put in 1 × nut M3 in Case; the pocket is open up to 7.4 mm\n- After printing: put in 1 × heat-set insert M3 in Case\n- Layers as the slicer counts them, with a first layer of 0.2 mm and 0.2 mm layers;');
    expect(shareDescription(facts)).not.toContain('Parts to put in');
    // A part the check blocks is never called printable without supports (audit D5).
    expect(shareDescription({ ...facts, check: { status: 'block', overhang: false } })).toContain("Supports: not settled: the print check found problems that keep the part from printing");
    expect(shareDescription({ ...facts, language: 'de', check: { status: 'block', overhang: false } })).toContain('Stützen: offen: die Prüfung von PartBuddy fand Probleme, die den Druck verhindern');
    expect(shareDescription(facts)).not.toContain('Hardware');
    expect(shareDescription({ ...facts, hardware: [{ count: 2, name: 'Socket head cap screw M3x12', standard: 'ISO 4762 M3x12' }] })).toContain(
      '## Hardware\n\n- 2 × Socket head cap screw M3x12 (ISO 4762 M3x12)',
    );
    const german = shareDescription({ ...facts, language: 'de', bodies: [{ name: 'Gehäuse', size: [80.5, 60, 30] }], parameters: [] });
    expect(german).toContain('- Schichthöhe: 0,2 mm');
    expect(german).toContain('- Gehäuse: 80,5 × 60 × 30 mm');
    expect(german).toContain('- Teile: 1 Teil');
    expect(german).not.toContain('## Parameter');
    // Copies and filament from the parts list (P6).
    expect(shareDescription({ ...facts, bodies: [{ name: 'Foot', size: [10, 10, 5], quantity: 4, filament: 'TPU black' }] })).toContain('- 4 × Foot: 10 × 10 × 5 mm (TPU black)');
  });

  it('says what the part is for once the assistant kept it', () => {
    const english = shareDescription({ ...facts, use: 'Holder for a car dashboard,\n<in the sun>.' });
    expect(english).toContain('<!-- What is it, how is it put together? -->\n\n## What it is for\n\nHolder for a car dashboard, in the sun.\n\n## Print settings');
    expect(shareDescription({ ...facts, language: 'de', use: 'Halter im Auto.' })).toContain('## Wofür\n\nHalter im Auto.\n');
  });

  it('keeps names from the design on one line and without markup', () => {
    const text = shareDescription({ ...facts, name: 'Box <script>\nalert(1)', bodies: [{ name: 'A\nB', size: null }] });
    expect(text).toContain('# Box script alert(1)');
    expect(text).toContain('- A B\n');
  });

  const build: ShareFacts = {
    ...facts,
    language: 'de',
    bodies: [
      { name: 'Gehäuse', size: null, quantity: 2, filament: 'PETG; schwarz', down: [0, 0, 1], grams: [11.7, 12.4] },
      { name: '=SUM(A1)', size: null, down: [0.7, 0, -0.7] },
      { name: 'Deckel', size: null },
    ],
    hardware: [
      { count: 4, name: 'Countersunk socket screw M3x10', standard: 'ISO 10642 M3x10' },
      { count: 4, name: 'Hex nut M3', standard: 'ISO 4032 M3' },
      { count: 2, name: 'Rolle | 30 mm', standard: '', placeholder: true },
      // A standard part SolidCraft gives no part number stays a standard part.
      { count: 2, name: 'Deep groove ball bearing 608', standard: '' },
    ],
  };

  it('lists what to print, on which side, and what to buy, as Markdown', () => {
    const text = partsListMarkdown(build);
    expect(text).toContain('## Druckteile\n\n| Teil | Stück | Filament | Drucklage | Masse je Stück, geschätzt (g) |\n| --- | --- | --- | --- | --- |\n| Gehäuse | 2 | PETG; schwarz | auf der Oberseite | 11–13 |');
    expect(text).toContain('| =SUM(A1) | 1 | PLA | auf einer schrägen Fläche |  |\n| Deckel | 1 | PLA | wie konstruiert |  |');
    expect(text).toContain('## Normteile\n\n| Teil | Stück | Norm | Länge (mm) |\n| --- | --- | --- | --- |\n| Countersunk socket screw M3x10 | 4 | ISO 10642 M3x10 | 10 |\n| Hex nut M3 | 4 | ISO 4032 M3 |  |\n| Deep groove ball bearing 608 | 2 |  |  |');
    expect(text).toContain('Masse: eine geschätzte Spanne aus zwei Wandlinien, 15 % Füllung');
    expect(text).toContain('## Weitere Kaufteile\n\n| Teil | Stück |\n| --- | --- |\n| Rolle \\| 30 mm | 2 |');
    expect(partsListMarkdown(facts)).not.toContain('Standard parts');
  });

  it('counts what goes into pockets as bought, a nut in the design only once', () => {
    const pocket = (kind: string, sizes: Record<string, number | string>, body = 'Deckel') => ({ kind, body, sizes, lies: 'open' as const });
    const csv = partsListCsv({ ...build, inserts: [...Array.from({ length: 5 }, () => pocket('nutTrap', { size: 'M3' })), pocket('magnet', { diameter: 6, height: 2 }), pocket('magnet', { diameter: 6, height: 2 }, 'Gehäuse')] });
    // Five pockets for nuts, four of them already standard parts.
    expect(csv).toContain('\r\nKaufteil;Mutter M3;1;;;;;\r\n');
    expect(csv).toContain('\r\nKaufteil;Magnet 6 × 2 mm;2;;;;;\r\n');
    expect(partsListMarkdown({ ...facts, inserts: [pocket('insertSeat', { size: 'M3' })] })).toContain('## Other parts to buy\n\n| Part | Count |\n| --- | --- |\n| heat-set insert M3 | 1 |');
  });

  it('writes the parts list as CSV a spreadsheet reads, with no name taken for a formula', () => {
    const csv = partsListCsv(build);
    expect(csv.startsWith('\uFEFFArt;Teil;Stück;Filament;Drucklage;Norm;Länge (mm);"Masse je Stück, geschätzt (g)"\r\n')).toBe(true);
    expect(csv).toContain('\r\nDruckteil;Gehäuse;2;"PETG; schwarz";auf der Oberseite;;;11–13\r\n');
    expect(csv).toContain("\r\nDruckteil;'=SUM(A1);1;");
    expect(csv).toContain('\r\nNormteil;Countersunk socket screw M3x10;4;;;ISO 10642 M3x10;10;\r\n');
    expect(csv).toContain('\r\nKaufteil;Rolle | 30 mm;2;;;;;\r\n');
    expect(csv).toContain('\r\nNormteil;Deep groove ball bearing 608;2;;;;;\r\n');
    // No mass anywhere: no column for it.
    expect(partsListCsv({ ...build, bodies: [{ name: 'Lehre <5 "eng", links', size: null }] })).toContain('\r\nDruckteil;"Lehre <5 ""eng"", links";1;PLA;wie konstruiert;;\r\n');
    expect(partsListCsv({ ...build, language: 'en' })).toContain('Kind,Part,Count,Filament,On the bed,Standard,Length (mm),"Mass each, estimated (g)"');
  });

  it('names bought parts without a norm in the description', () => {
    expect(shareDescription({ ...facts, hardware: [{ count: 2, name: 'Castor', standard: '' }] })).toContain('## Hardware\n\n- 2 × Castor\n');
  });

  it('writes a model page with what it knows, and gaps for what it does not', () => {
    const page = modelPage(
      { ...build, inserts: [{ kind: 'magnet', body: 'Deckel', sizes: { diameter: 6, height: 2 }, lies: 'open' }] },
      { version: 1, source: 'assistant', groups: [], steps: [{ name: 'Deckel auf das Gehäuse', part: 'Deckel', target: 'Gehäuse', direction: [0, 0, -1] }] },
    );
    expect(page).toContain('**[Ergänzen: wofür das Teil da ist');
    expect(page).toContain('- **[Foto 3: im Einsatz]**');
    expect(page).toContain('- 2 × Gehäuse: PETG; schwarz, auf der Oberseite, je etwa 11–13 g');
    expect(page).toContain('## Kaufteile\n\n- 4 × Countersunk socket screw M3x10 (ISO 10642 M3x10)');
    expect(page).toContain('- 2 × Deep groove ball bearing 608\n');
    expect(page).toContain('- 1 × Magnet 6 × 2 mm\n');
    expect(page).toContain('- **[Ergänzen: Wandlinien und Füllung');
    expect(page).toContain('- Nach dem Druck einsetzen: 1 × Magnet 6 × 2 mm in Deckel\n\n1. Deckel auf das Gehäuse – Deckel → Gehäuse');
    expect(page).toContain('CC BY 4.0');
    expect(page).toContain('Ein KI-Assistent hat dieses Modell');
    expect(page).toContain('KI-Kennzeichnung');
  });

  it('asks for the use and the assembly, and lists nothing to buy, when it knows none', () => {
    const page = modelPage({ ...facts, bodies: [...facts.bodies, { name: 'Lid', size: null }], hardware: [] }, null);
    expect(page).toContain('## Assembly\n\n**[Fill in: how the parts go together]**');
    expect(page).not.toContain('## Parts to buy');
    expect(modelPage({ ...facts, use: 'Holds the drill.', bodies: [{ name: 'Holder', size: null }], hardware: [] }, null)).toContain('# Housing\n\nHolds the drill.\n');
    expect(modelPage({ ...facts, bodies: [{ name: 'Holder', size: null }], hardware: [] }, null)).not.toContain('## Assembly');
  });

  it('never overwrites an earlier package', () => {
    const taken = new Set([join('E', 'Housing share'), join('E', 'Housing share (2)')]);
    expect(freeFolder('E', 'Housing share', (path) => taken.has(path))).toBe(join('E', 'Housing share (3)'));
    expect(freeFolder('E', 'Lid share', (path) => taken.has(path))).toBe(join('E', 'Lid share'));
  });
});
