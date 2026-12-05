import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { NoticeCard, noticeDuration } from '../ui/NoticeCard';

/** The width of the chat beside the view, so the notice sits at the bottom right of the view, not over the chat. */
function useChatInset(active: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const panel = active ? document.querySelector<HTMLElement>('[data-testid="assistant-panel"]') : null;
    if (!panel) return;
    const observer = new ResizeObserver(() => {
      setInset(panel.getBoundingClientRect().width);
    });
    observer.observe(panel);
    return () => {
      observer.disconnect();
    };
  }, [active]);
  // Over the start page there is no chat beside it.
  return active ? inset : 0;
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
  const inset = useChatInset(!homeOpen);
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
  const paused = hovered || focused;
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
      className="pointer-events-none absolute bottom-7 left-0 z-30 flex justify-end px-3"
      style={{ right: inset }}
    >
      {notice ? (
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
