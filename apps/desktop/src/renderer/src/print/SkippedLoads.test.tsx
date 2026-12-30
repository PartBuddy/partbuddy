import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { initI18n } from '../i18n';
import { SkippedLoads } from './PrintCheckChip';

const render = (skipped: { kind: string; body: string }[]) => renderToStaticMarkup(<SkippedLoads skipped={skipped} />);

describe('the features the load check had to skip, in the print check', () => {
  beforeAll(() => {
    // initI18n sets the page language; the node test environment has no page.
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });

  it('names them by kind and body, the same ones counted', () => {
    const html = render([{ kind: 'boss', body: 'Deckel' }, { kind: 'hinge', body: 'Box' }, { kind: 'boss', body: 'Deckel' }]);
    expect(html).toContain('2 Schraubdome an Deckel und Scharnier an Box');
  });

  it('names a kind it does not know as a feature, and shows nothing when none was skipped', () => {
    expect(render([{ kind: 'constructor', body: 'Box' }])).toContain('Merkmal an Box');
    expect(render([])).toBe('');
  });
});
