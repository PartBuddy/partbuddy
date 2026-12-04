import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { ariaKeys, commandKeys } from '../commands/registry';
import { initI18n } from '../i18n';
import { Button, IconButton } from './Button';
import { TipContent } from './Tooltip';

describe('buttons and tooltips (UI 2027, A3)', () => {
  beforeAll(() => {
    // initI18n sets the page language; the node test environment has no page.
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });

  it('keeps a button with a reason focusable: aria-disabled instead of disabled, and no submit', () => {
    const html = renderToStaticMarkup(
      <Button type="submit" isDisabled disabledReason="Erst etwas schreiben">
        Senden
      </Button>,
    );
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('type="button"');
    expect(html).not.toMatch(/\sdisabled=""/);
    expect(html).toContain('text-text-disabled');
  });

  it('disables a button without a reason as before', () => {
    const html = renderToStaticMarkup(<Button isDisabled>Senden</Button>);
    expect(html).toMatch(/\sdisabled=""/);
  });

  it('names an icon button after its command and gives its keys to assistive technology', () => {
    const html = renderToStaticMarkup(<IconButton command="design.redo" isDisabled disabledReason="Nichts zum Wiederholen" />);
    expect(html).toContain('aria-label="Wiederholen"');
    expect(html).toContain('aria-keyshortcuts="Control+Y"');
    expect(html).toContain('aria-disabled="true"');
  });

  it('shows name, reason and the keys as caps in the tooltip', () => {
    const html = renderToStaticMarkup(<TipContent label="Wiederholen" reason="Nichts zum Wiederholen" command="design.redo" />);
    expect(html).toContain('Nichts zum Wiederholen');
    expect(html.match(/<kbd/g)).toHaveLength(3);
    expect(html).toContain('>Strg</kbd>');
    expect(html).toContain('>Y</kbd>');
  });

  it('spells keys for aria-keyshortcuts and skips mouse gestures', () => {
    expect(ariaKeys(['ctrl', 'shift', 'z'])).toBe('Control+Shift+Z');
    expect(ariaKeys(['esc'])).toBe('Escape');
    expect(ariaKeys(['space'])).toBe('Space');
    expect(ariaKeys(['ctrl', ','])).toBe('Control+,');
    expect(commandKeys('view.rotate')).toBeUndefined();
    expect(commandKeys('design.undo')).toEqual(['ctrl', 'z']);
  });
});
