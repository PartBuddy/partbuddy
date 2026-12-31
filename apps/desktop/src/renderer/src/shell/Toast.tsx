import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { NoticeCard, noticeDuration } from '../ui/NoticeCard';

/**
 * How far the 3D view ends from the right and the bottom of the area the notice sits in: the notice stands at the
 * bottom right of the view, clear of the chat beside it and of the timeline under it (axe target-size). A bar along the
 * view's bottom adds its height as `--view-bar-room` (ScanMarking.tsx).
 */
function useViewInset(region: RefObject<HTMLDivElement | null>, active: boolean): { right: number; bottom: number } {
  const [inset, setInset] = useState({ right: 0, bottom: 0 });
  useEffect(() => {
    const view = active ? document.querySelector<HTMLElement>('[data-testid="viewer"]') : null;
    const area = region.current?.parentElement;
    if (!view || !area) return;
    const measure = () => {
      const outer = area.getBoundingClientRect();
      const inner = view.getBoundingClientRect();
      setInset({ right: Math.max(0, outer.right - inner.right), bottom: Math.max(0, outer.bottom - inner.bottom) });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    observer.observe(area);
    return () => {
      observer.disconnect();
    };
  }, [active, region]);
  // Over the start page there is neither chat nor timeline beside it.
  return active ? inset : { right: 0, bottom: 0 };
}

/**
 * The feedback of the last action (saved, moved to the bin, failed) at the bottom right of the view (UI 2027 concept,
 * section 10). It rises in from below, pauses while the pointer or the focus is on it (WCAG 2.2.1), and is announced:
 * failures as an alert, the rest as a status.
 */
export function Toast() {
  const { t } = useTranslation();
  const notice = useStudio((s) => s.notice);
  const setNotice = useStudio((s) => s.setNotice);
  const homeOpen = useStudio((s) => s.homeOpen);
  // The presentation (B13) shows the model alone: an open notice waits hidden and comes back, with its full time, after it.
  const presenting = useStudio((s) => s.presenting !== null);
  const region = useRef<HTMLDivElement>(null);
  const inset = useViewInset(region, !homeOpen);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // A new version found by the look after the start stays until it is closed: the user decides in the settings.
  useEffect(
    () =>
      platform().updates.onState((state) => {
        if (state.state === 'available')
          setNotice({
            tone: 'info',
            sticky: true,
            text: t('updates.notice', { version: state.version }),
            // Download at once; the settings show its progress and the install (usability U-16).
            action: {
              label: t('updates.download'),
              testId: 'notice-update',
              run: () => {
                void platform().updates.download();
                useStudio.getState().setSettingsSection('about');
              },
            },
          });
        // Downloading or downloaded (also from the settings): a notice still offering the download would do nothing.
        else if (useStudio.getState().notice?.action?.testId === 'notice-update') setNotice(null);
      }),
    [setNotice, t],
  );
  // Back after SolidCraft ended on its own (it is started again, usability U-24): say so once.
  const connection = useStudio((s) => s.connection.state);
  const lost = useRef(false);
  useEffect(() => {
    if (connection === 'lost') lost.current = true;
    if (connection === 'connected' && lost.current) {
      lost.current = false;
      setNotice({ tone: 'info', text: t('connection.restarted') });
    }
  }, [connection, setNotice, t]);
  const paused = hovered || focused || presenting;
  useEffect(() => {
    const duration = notice ? noticeDuration(notice) : null;
    if (duration === null || paused) return;
    // Paused and let go, the notice gets its full time again (Sonner does the same).
    const timer = setTimeout(() => {
      setNotice(null);
    }, duration);
    return () => {
      clearTimeout(timer);
    };
  }, [notice, paused, setNotice]);
  const alert = notice?.tone === 'danger' || notice?.tone === 'warning';
  return (
    // The live region stays mounted so screen readers announce every new text. As React Aria's top layer it stays
    // readable, focusable and clickable while a dialog is open (an Undo in the settings must not close them).
    <div
      role={alert ? 'alert' : 'status'}
      data-react-aria-top-layer="true"
      ref={region}
      className="pointer-events-none absolute left-0 z-30 flex justify-end p-3"
      style={{ right: inset.right, bottom: `calc(${String(inset.bottom)}px + var(--view-bar-room, 0px))` }}
    >
      {notice && !presenting ? (
        <div
          className="pointer-events-auto w-full max-w-toast"
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
          }}
        >
          <NoticeCard
            key={`${notice.tone}:${notice.text}`}
            notice={notice}
            onClose={() => {
              setNotice(null);
              setHovered(false);
              setFocused(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
