import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { initI18n } from '../i18n';
import { Menu, MenuItem, MenuSection } from './Menu';

describe('menus (UI 2027, A4)', () => {
  beforeAll(() => {
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });

  const render = () =>
    renderToStaticMarkup(
      <Menu aria-label="Projekt">
        <MenuSection heading="Bearbeiten">
          <MenuItem id="rename" label="Umbenennen" command="tree.rename" />
          <MenuItem id="stl" label="STL" description="Für jeden Slicer" hint="Mehrere Teile kommen so heraus, wie sie konstruiert sind." />
          <MenuItem id="join" label="Mit Nachbar verbinden" reason="Erst zwei Körper wählen" />
        </MenuSection>
        <MenuSection heading="Gefährlich">
          <MenuItem id="trash" label="In den Papierkorb …" danger />
        </MenuSection>
      </Menu>,
    );

  it('shows the keys of the register as caps, hidden from the name but given as aria-keyshortcuts', () => {
    const html = render();
    expect(html).toContain('aria-keyshortcuts="F2"');
    expect(html).toMatch(/<span aria-hidden="true"[^>]*><kbd[^>]*><kbd[^>]*>F2<\/kbd>/);
  });

  it('keeps a locked row focusable with aria-disabled and its reason in the text, and marks deleting red', () => {
    const html = render();
    expect(html).toContain('aria-disabled="true"');
    // The reason differs from the name by form (decision 08.12.2026): smaller, behind a lock only the eye gets.
    expect(html).toMatch(/data-testid="menu-reason"><svg[^>]*tabler-icon-lock[^>]*aria-hidden="true"[^>]*>.*?<\/svg><span[^>]*>Erst zwei Körper wählen</);
    expect(html).not.toMatch(/data-key="join"[^>]*data-disabled/);
    expect(html).toMatch(/text-danger[^"]*"[^>]*>.*In den Papierkorb/);
    // Lit, a deleting row keeps 4.5:1: red on its subtle red, not on the grey or blue steps (axe, usability run).
    const trash = /<div[^>]*data-key="trash"[^>]*>/.exec(html)?.[0] ?? '';
    expect(trash).toContain('focus:bg-danger-subtle');
    expect(trash).not.toMatch(/bg-surface-(hover|selected|pressed)/);
    expect(/<div[^>]*data-key="rename"[^>]*>/.exec(html)?.[0]).toContain('focus:bg-surface-hover');
    expect(html).toContain('>Gefährlich<');
    // The long explanation is a tooltip, read out with the row, not a third line.
    expect(html).toContain('sr-only">, Mehrere Teile');
  });
});
