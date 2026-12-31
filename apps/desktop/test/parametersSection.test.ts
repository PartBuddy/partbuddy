import { describe, expect, it } from 'vitest';

import { commentText, groupParameters, labelOf, sourceOf } from '../src/renderer/src/shell/parameterRange';
import { groupOf, rangeOf, withoutGroup } from '../src/shared/parameterGroup';

describe('parameter panel: the range in a comment', () => {
  it('reads [min..max] with points or commas and ignores anything else', () => {
    expect(rangeOf('Base plate length [50..90]')).toEqual({ min: 50, max: 90 });
    expect(rangeOf('Wand [1,2 .. 3,5] mm')).toEqual({ min: 1.2, max: 3.5 });
    expect(rangeOf('no range')).toBeNull();
    expect(rangeOf('[9..3]')).toBeNull();
    expect(commentText('Base plate length [50..90]')).toBe('Base plate length');
  });
});

describe('parameter panel: groups and labels (decided 2026-11-14)', () => {
  const entry = (name: string, comment: string, expression = '10 mm', favorite = false) => ({
    name,
    comment,
    expression,
    favorite,
    unit: expression === 'PartBuddy' ? 'text' : expression.endsWith('deg') ? 'deg' : 'mm',
    editable: /^\d+ mm$/.test(expression),
  });

  it('reads the group in brackets at the start of a comment, never a range or a fit mark', () => {
    expect(groupOf('[Monitor] Ultrawide-Höhe [300..400]')).toBe('Monitor');
    expect(groupOf('[50..90] Länge')).toBeNull();
    expect(groupOf('[auto 3×line] Wand')).toBeNull();
    expect(groupOf('Wand [auto 3×line]')).toBeNull();
    expect(withoutGroup('[Fuß] Fußbreite')).toBe('Fußbreite');
    // A bracket with a digit is a size or a range, not a group; the fit mark may come first.
    expect(groupOf('[M3] Schraubenloch')).toBeNull();
    expect(groupOf('[50-90] Länge')).toBeNull();
    expect(groupOf('[auto 5×layer] [Druck] Bodenstärke')).toBe('Druck');
    expect(commentText('[auto 5×layer] [Druck] Bodenstärke')).toBe('Bodenstärke');
    // The mark of an assumed size is no group, wherever it stands, and never shows as text.
    expect(groupOf('[assumed] Tiefe')).toBeNull();
    expect(groupOf('[assumed] [Halter] Tiefe')).toBe('Halter');
    expect(commentText('[assumed] [Halter] Tiefe')).toBe('Tiefe');
    expect(labelOf('[Halter] Tiefe; laut Foto [assumed]')).toBe('Tiefe');
    expect(groupOf('[ ] Leer')).toBeNull();
    expect(commentText('[Monitor] Ultrawide-Höhe [300..400] [auto 3×line]')).toBe('Ultrawide-Höhe');
    expect(labelOf('[Box] Outer length of box and lid; the hinge is 40 mm long [54..200]')).toBe('Outer length of box and lid');
    expect(labelOf('')).toBe('');
  });

  it('finds the web address a value comes from after the label, and nothing else (the comment comes from the file)', () => {
    expect(sourceOf('[Board] Length; data sheet https://www.maker.com/a.pdf?x=1;y=2 [54..200]')).toEqual({ url: 'https://www.maker.com/a.pdf?x=1;y=2', host: 'maker.com' });
    expect(sourceOf('Länge; Datenblatt (http://maker.com/a).')?.url).toBe('http://maker.com/a');
    expect(sourceOf('Länge; https://de.wikipedia.org/wiki/Foo_(bar), gemessen')?.url).toBe('https://de.wikipedia.org/wiki/Foo_(bar)');
    // A link that shows another name before the @ is named by the host it goes to.
    expect(sourceOf('Länge; https://maker.com@example.org/')?.host).toBe('example.org');
    for (const comment of ['', 'Länge', 'Länge; die Scheibe misst 40 mm', 'Länge; javascript:alert(1)', 'Länge; file:///etc/hosts', 'Länge; https://', 'https://maker.com ohne Label'])
      expect(sourceOf(comment)).toBeNull();
    // Cut off by the list's limit: the address may lack its end.
    expect(sourceOf(`Länge; https://maker.com/${'a'.repeat(600)}`.slice(0, 500))).toBeNull();
  });

  it('puts favourites first, the groups in their order, the ungrouped last, and folds formulas away', () => {
    const list = [
      entry('uw_h', '[Monitor] Ultrawide-Höhe'),
      entry('foot_w', '[Fuß] Fußbreite'),
      entry('uw_mid', '[Monitor] Mitte', 'uw_h / 2'),
      entry('tilt', '[Kopf] Neigung', '12 deg'),
      entry('wall', 'Wand', '3 mm', true),
      entry('slot_a', 'Schlitz', 'wall + 0.3 mm'),
      entry('label', 'Beschriftung', 'PartBuddy'),
      entry('uw_w', '[Monitor] Ultrawide-Breite'),
    ];
    const { favorites, groups } = groupParameters(list);
    expect(favorites.map((p) => p.name)).toEqual(['wall']);
    expect(groups.map((g) => [g.name, g.values.map((p) => p.name), g.computed.map((p) => p.name)])).toEqual([
      ['Monitor', ['uw_h', 'uw_w'], ['uw_mid']],
      ['Fuß', ['foot_w'], []],
      // An angle and a text are set by hand, not worked out.
      ['Kopf', ['tilt'], []],
      [null, ['label'], ['slot_a']],
    ]);
  });

  it('takes groups in any case, named as first written, and puts the printer\'s sizes last', () => {
    const { groups } = groupParameters([
      entry('floor', '[Druck] Bodenstärke [auto 5×layer]'),
      entry('uw_h', '[Monitor] Ultrawide-Höhe'),
      entry('free', 'Ohne Gruppe'),
      entry('uw_w', '[monitor] Ultrawide-Breite'),
      entry('gap', '[auto 1×nozzle] [druck] Spalt'),
    ]);
    expect(groups.map((g) => [g.name, g.values.map((p) => p.name)])).toEqual([
      ['Monitor', ['uw_h', 'uw_w']],
      [null, ['free']],
      ['Druck', ['floor', 'gap']],
    ]);
  });

  it('keeps an old design without groups in one list with its formulas folded', () => {
    const { groups } = groupParameters([entry('a', ''), entry('b', '', 'a * 2'), entry('c', 'Breite')]);
    expect(groups).toEqual([{ name: null, values: [expect.objectContaining({ name: 'a' }), expect.objectContaining({ name: 'c' })], computed: [expect.objectContaining({ name: 'b' })] }]);
  });
});
