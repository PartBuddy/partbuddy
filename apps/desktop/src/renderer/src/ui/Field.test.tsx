import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { initI18n } from '../i18n';
import { Checkbox, SegmentedControl, Select, Slider, Switch } from './Choice';
import { NumberField, outsideRange, ownDecimal, ownDecimalKey, SearchField, snapToStep, TextField } from './Field';

/** The ids an element names in an attribute (aria-describedby, aria-labelledby). */
function idsOf(html: string, tag: string, attribute: string): string[] {
  const element = new RegExp(`<${tag}\\b[^>]*>`).exec(html)?.[0] ?? '';
  return (new RegExp(`${attribute}="([^"]*)"`).exec(element)?.[1] ?? '').split(' ').filter(Boolean);
}

/** The id of the element that holds the text. */
function idOfText(html: string, text: string): string | undefined {
  const at = html.indexOf(text);
  const open = html.lastIndexOf(' id="', at);
  return /id="([^"]+)"/.exec(html.slice(open))?.[1];
}

describe('form fields (UI 2027, A6)', () => {
  beforeAll(() => {
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });

  it('ties the error to the input and marks it invalid', () => {
    const html = renderToStaticMarkup(<TextField label="Name" value="" onChange={() => undefined} error="Name fehlt" hint="Name des Ordners" />);
    expect(html).toContain('aria-invalid="true"');
    expect(idsOf(html, 'input', 'aria-describedby')).toContain(idOfText(html, 'Name fehlt'));
    // The error replaces the hint: one message below the field.
    expect(html).not.toContain('Name des Ordners');
  });

  it('ties the hint to the input while there is no error', () => {
    const html = renderToStaticMarkup(<TextField label="Name" value="Gehäuse" onChange={() => undefined} hint="Name des Ordners" />);
    expect(html).not.toContain('aria-invalid');
    expect(idsOf(html, 'input', 'aria-describedby')).toContain(idOfText(html, 'Name des Ordners'));
  });

  it('puts the unit in the frame, reads it with the label and offers a stepper', () => {
    const html = renderToStaticMarkup(<NumberField label="Düse" value={0.4} minValue={0.1} maxValue={2} step={0.05} unit="mm" onChange={() => undefined} />);
    expect(html).toContain('tabular-nums');
    expect(html).toMatch(/<span aria-hidden="true"[^>]*>mm<\/span>/);
    expect(html).toContain('<span class="sr-only"> (mm)</span>');
    expect(html.match(/slot="(increment|decrement)"|aria-label="(Erhöhen|Verringern|Increase|Decrease)[^"]*"/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
  });

  it('drops the tabular figures while a value is negative, so the minus sits on the number', () => {
    const input = (html: string) => /<input[^>]*>/.exec(html)?.[0] ?? '';
    expect(input(renderToStaticMarkup(<NumberField label="Versatz" value={-12.5} unit="mm" onChange={() => undefined} />))).not.toContain('tabular-nums');
    expect(input(renderToStaticMarkup(<NumberField label="Versatz" value={12.5} unit="mm" onChange={() => undefined} />))).toContain('tabular-nums');
    expect(input(renderToStaticMarkup(<TextField label="Versatz" value=" -3" numeric onChange={() => undefined} />))).not.toContain('tabular-nums');
  });

  it('marks segment, switch and search invalid like a field, the error tied to them', () => {
    const segment = renderToStaticMarkup(<SegmentedControl aria-label="Lage" value="a" options={[{ id: 'a', label: 'Liegend' }, { id: 'b', label: 'Stehend' }]} onChange={() => undefined} error="Stehend kippt" />);
    expect(segment).toMatch(/<div[^>]*role="radiogroup"[^>]*aria-invalid="true"|<div[^>]*aria-invalid="true"[^>]*role="radiogroup"/);
    expect(segment).toContain('data-invalid:border-danger');
    expect(idsOf(segment, 'div(?=[^>]*role="radiogroup")', 'aria-describedby')).toContain(idOfText(segment, 'Stehend kippt'));
    expect(renderToStaticMarkup(<SegmentedControl aria-label="Lage" value="a" options={[{ id: 'a', label: 'Liegend' }]} onChange={() => undefined} />)).not.toContain('aria-invalid');

    const toggle = renderToStaticMarkup(<Switch isSelected onChange={() => undefined} error="Ohne Stützen kippt der Überhang">Stützen</Switch>);
    expect(toggle).toContain('data-invalid="true"');
    expect(idsOf(toggle, 'input', 'aria-describedby')).toContain(idOfText(toggle, 'Ohne Stützen kippt der Überhang'));

    const search = renderToStaticMarkup(<SearchField aria-label="Suchen" clearLabel="Leeren" defaultValue="x" error="Mindestens 2 Zeichen" />);
    expect(search).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(idsOf(search, 'input', 'aria-describedby')).toContain(idOfText(search, 'Mindestens 2 Zeichen'));
  });

  it('takes no value outside the range and snaps to the step', () => {
    expect(outsideRange(140, 40, 120)).toBe(true);
    expect(outsideRange(30, 40, undefined)).toBe(true);
    expect(outsideRange(80, 40, 120)).toBe(false);
    expect(outsideRange(Number.NaN, 40, 120)).toBe(false);
    expect(snapToStep(0.43, 0.05, 0.1)).toBe(0.45);
    expect(snapToStep(7.3, 1, 1)).toBe(7);
    expect(snapToStep(7.3, undefined)).toBe(7.3);
  });

  it('shows an error passed to a number field below it, tied to the input', () => {
    const html = renderToStaticMarkup(<NumberField label="Schichthöhe" value={0.6} unit="mm" error="Schichthöhe größer als die Düse" onChange={() => undefined} testId="layer" />);
    expect(html).toContain('data-testid="layer-error"');
    expect(idsOf(html, 'input', 'aria-describedby')).toContain(idOfText(html, 'Schichthöhe größer als die Düse'));
  });

  it('keeps a locked field reachable: a tab stop that carries the reason, the input itself disabled', () => {
    const html = renderToStaticMarkup(<TextField label="Name" value="Gehäuse" onChange={() => undefined} isDisabled disabledReason="Profil ist schreibgeschützt" />);
    expect(html).toMatch(/<div tabindex="0"[^>]*data-locked/);
    expect(html).toMatch(/<input[^>]*disabled=""/);
    expect(html).toContain('disabled:text-text-disabled');
    // Without a reason nothing wraps the field.
    expect(renderToStaticMarkup(<TextField label="Name" value="" onChange={() => undefined} isDisabled />)).not.toContain('data-locked');
  });

  it('marks a checkbox with a check icon and ties its hint to it', () => {
    const html = renderToStaticMarkup(
      <Checkbox isSelected onChange={() => undefined} hint="Druckbar etwa ab M5">
        Gewinde modellieren
      </Checkbox>,
    );
    expect(html).toContain('tabler-icon-check');
    expect(idsOf(html, 'input', 'aria-describedby')).toContain(idOfText(html, 'Druckbar etwa ab M5'));
  });

  it('lets a long select entry wrap instead of cutting it', () => {
    const html = renderToStaticMarkup(<Select label="Kopf" value="a" items={[{ id: 'a', label: 'Zylinderkopf mit Innensechskant' }]} onChange={() => undefined} />);
    expect(html).toContain('break-words');
    expect(html).not.toMatch(/<span[^>]*\btruncate\b/);
  });

  it('gives the slider a 20 px thumb and a field beside the track', () => {
    const html = renderToStaticMarkup(<Slider label="Plattenhöhe" defaultValue={80} minValue={40} maxValue={120} field={<NumberField aria-label="Plattenhöhe" defaultValue={80} unit="mm" />} />);
    expect(html).toContain('size-thumb');
    expect(html).toContain('>mm</span>');
  });
});

describe('the decimal sign of another language', () => {
  it('leaves shortcuts alone: Ctrl+, opens the settings from a field too', () => {
    const plain = { key: ',', ctrlKey: false, altKey: false, metaKey: false };
    expect(ownDecimalKey(plain, 'en')).toBe('.');
    expect(ownDecimalKey({ ...plain, ctrlKey: true }, 'en')).toBeNull();
  });

  it('becomes the one of the field, thousands stay', () => {
    expect(['.', '20.5', '-0.25', ' 2.4 ', '1.000', '1.234,5', '20,5', '5', ','].map((text) => ownDecimal(text, 'de'))).toEqual([',', '20,5', '-0,25', '2,4', null, null, null, null, null]);
    expect([',', '20,5', '20.5', '1,000'].map((text) => ownDecimal(text, 'en'))).toEqual(['.', '20.5', null, null]);
  });

  it('is one before three digits too where they cannot be thousands', () => {
    expect(['0.125', '-0.125', '.125', '1234.567', '12.345'].map((text) => ownDecimal(text, 'de'))).toEqual(['0,125', '-0,125', ',125', '1234,567', null]);
  });
});
