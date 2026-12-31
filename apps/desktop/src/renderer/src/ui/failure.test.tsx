import i18next from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { noticeDuration, NoticeCard, NOTICE_ACTION_MS, NOTICE_MS } from './NoticeCard';
import { initI18n } from '../i18n';
import { failureKind, failureNotice, failureText } from './failure';
import { ErrorState, Skeleton } from './Feedback';

describe('failures, notices and states (UI 2027, A5/A7)', () => {
  beforeAll(() => {
    Object.assign(globalThis, { document: { documentElement: {} } });
    initI18n('de');
  });
  const t = i18next.t.bind(i18next);

  it('names the known raw messages of the main process, Node and SolidCraft', () => {
    expect(failureKind('SolidCraft is not connected')).toBe('offline');
    expect(failureKind('SolidCraft is not installed')).toBe('missing');
    expect(failureKind("EBUSY: resource busy or locked, open 'x.3mf'")).toBe('locked');
    expect(failureKind('ENOSPC: no space left on device')).toBe('diskFull');
    expect(failureKind('PartBuddy cannot import this kind of file')).toBe('unknownFile');
    expect(failureKind('a SolidCraft design or project package opens as a project of its own')).toBe('ownProject');
    expect(failureKind('SolidCraft refused it: fillet radius too large')).toBe('refused');
    expect(failureKind('a project holds at most 20 scans')).toBe('tooManyScans');
    expect(failureKind('something odd')).toBe('unknown');
  });

  it('says what happened and what to do, never the raw text; the raw text goes to the details', () => {
    const raw = 'SolidCraft refused feature.fillet: radius 4 exceeds edge length';
    const notice = failureNotice(new Error(raw), t);
    expect(notice.tone).toBe('danger');
    expect(notice.text).toMatch(/^Das hat nicht geklappt\. SolidCraft hat den Schritt abgelehnt/);
    expect(notice.text).not.toContain('radius');
    expect(notice.detail).toBe(raw);
    expect(failureText(new Error('SolidCraft is not connected'), t)).toContain('nicht verbunden');
    // Offline leads to the SolidCraft settings, an unknown failure to the log file.
    expect(failureNotice(new Error('SolidCraft is not connected'), t).action?.testId).toBe('notice-settings');
    expect(failureNotice(new Error('odd'), t).action?.testId).toBe('notice-log');
  });

  it('keeps a notice 7 s, with Undo 10 s, and failures, warnings and progress until closed', () => {
    expect(noticeDuration({ tone: 'success', text: 'x' })).toBe(NOTICE_MS);
    expect(NOTICE_MS).toBe(7000);
    expect(noticeDuration({ tone: 'success', text: 'x', action: { label: 'Rückgängig', run: () => undefined } })).toBe(NOTICE_ACTION_MS);
    expect(NOTICE_ACTION_MS).toBe(10_000);
    expect(noticeDuration({ tone: 'danger', text: 'x' })).toBeNull();
    expect(noticeDuration({ tone: 'warning', text: 'x' })).toBeNull();
    expect(noticeDuration({ tone: 'progress', text: 'x' })).toBeNull();
    expect(noticeDuration({ tone: 'info', text: 'x', sticky: true })).toBeNull();
  });

  it('folds the raw text of a failure away behind "Details" and offers its next step', () => {
    const html = renderToStaticMarkup(
      <NoticeCard notice={{ tone: 'danger', text: 'Das hat nicht geklappt.', detail: 'EBUSY: locked', action: { label: 'Anderen Ort wählen', run: () => undefined } }} onClose={() => undefined} />,
    );
    expect(html).toContain('Das hat nicht geklappt.');
    expect(html).toContain('Anderen Ort wählen');
    expect(html).toMatch(/aria-expanded="false"[^>]*>Details</);
    expect(html).not.toContain('EBUSY');
    expect(html).toContain('aria-label="Schließen"');
  });

  it('shows loading as placeholder lines and a failure with "Erneut versuchen"', () => {
    const loading = renderToStaticMarkup(<Skeleton label="Versionen werden geladen …" rows={2} />);
    expect(loading).toContain('aria-busy="true"');
    expect(loading).toContain('Versionen werden geladen …');
    const failed = renderToStaticMarkup(<ErrorState text="Die Versionen ließen sich nicht lesen." detail="ENOENT" onRetry={() => undefined} />);
    expect(failed).toContain('role="alert"');
    expect(failed).toContain('Erneut versuchen');
    expect(failed).not.toContain('ENOENT');
  });
});
