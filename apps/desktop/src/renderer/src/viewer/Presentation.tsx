import type { CameraControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Vector3 } from 'three';

import { commandKeysText } from '../commands/registry';
import { platform } from '../platform';
import { useStudio } from '../state/store';

/** One turn of the turntable takes this long (seconds), whatever the frame rate. */
const TURN_SECONDS = 24;
/** A frame later than this after the one before (a busy machine) turns no further than this would (ms). */
const LONGEST_STEP = 100;
/** The hint at the bottom shows this long after the presentation starts (ms). */
const HINT_MS = 4000;

/** Starts the presentation view (UI 2027 B13); under reduced motion the turntable starts paused. */
export function startPresenting(): void {
  useStudio.getState().setPresenting({ paused: matchMedia('(prefers-reduced-motion: reduce)').matches });
}

/**
 * The presentation fills the screen (W5): the window goes full screen when it starts and back when it ends, whichever
 * way it ends. True while the window is full, so the title bar steps aside.
 */
export function usePresentationFullScreen(): boolean {
  const presenting = useStudio((s) => s.presenting !== null);
  const [full, setFull] = useState(false);
  const entered = useRef(false);
  useEffect(() => {
    // Nothing to give back before the first presentation.
    if (!presenting && !entered.current) return;
    entered.current = presenting;
    let live = true;
    platform()
      .window.setFullScreen(presenting)
      .then((on) => {
        if (live) setFull(presenting && on);
      })
      .catch((error: unknown) => {
        console.warn('PartBuddy: the presentation could not change full screen', error);
      });
    return () => {
      live = false;
    };
  }, [presenting]);
  // The title bar comes back at once when it ends, not only once the window answered.
  return presenting && full;
}

/** The camera turns around the model's upright axis (Z), evenly in time; a drag in the view pauses it. */
export function Turntable({ center }: { center: Vector3 }) {
  const controls = useThree((state) => state.controls) as CameraControls | null;
  const invalidate = useThree((state) => state.invalidate);
  const paused = useStudio((s) => s.presenting?.paused ?? true);
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (!controls) return;
    // Around the model, not around the point a drag last turned about.
    controls.setOrbitPoint(center.x, center.y, center.z);
    const hold = () => {
      if (useStudio.getState().presenting?.paused === false) useStudio.getState().setPresenting({ paused: true });
    };
    controls.addEventListener('controlstart', hold);
    return () => {
      controls.removeEventListener('controlstart', hold);
    };
  }, [controls, center]);
  useEffect(() => {
    last.current = null;
    if (!paused) invalidate();
  }, [paused, invalidate]);
  useFrame(() => {
    if (paused || !controls) return;
    const now = performance.now();
    const seconds = last.current === null ? 0 : Math.min(now - last.current, LONGEST_STEP) / 1000;
    last.current = now;
    void controls.rotate((seconds * 2 * Math.PI) / TURN_SECONDS, 0, false);
    // The view draws on demand: the turn asks for the next frame itself.
    invalidate();
  });
  return null;
}

/** A dialog, menu or popover is open: Esc belongs to it (as in commands/useCommand). */
function overlayOpen(): boolean {
  const root = document.getElementById('root');
  return root !== null && (root.inert || root.getAttribute('aria-hidden') === 'true');
}

/**
 * While presenting: Esc ends it, Space pauses and resumes the turntable, before the view's own keys (Esc would clear
 * the selection). A quiet hint at the bottom says so and fades after a few seconds.
 */
export function PresentationHint() {
  const { t } = useTranslation();
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShown(false);
    }, HINT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || overlayOpen()) return;
      const { presenting, setPresenting } = useStudio.getState();
      if (!presenting) return;
      if (event.key === 'Escape') setPresenting(null);
      else if (event.key === ' ') setPresenting({ paused: !presenting.paused });
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    // In the capture phase, before the one key handler and before a focused button takes Space.
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
    };
  }, []);
  // A notice from during the presentation (S: picture copied) shows here instead of the hidden toast; one from before
  // waits for the toast after it, as do those that need a click.
  const [before] = useState(() => useStudio.getState().notice);
  const notice = useStudio((s) => (s.notice !== before && !s.notice?.sticky && !s.notice?.action ? s.notice : null));
  useEffect(() => {
    if (notice?.tone !== 'success') return;
    const timer = window.setTimeout(() => {
      if (useStudio.getState().notice === notice) useStudio.getState().setNotice(null);
    }, HINT_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [notice]);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
      <p
        role="status"
        className={`rounded-md bg-surface-raised px-2 py-1 text-sm text-text-muted shadow-2 transition-opacity motion-reduce:transition-none ${shown || notice ? '' : 'opacity-0'}`}
        data-testid="present-hint"
      >
        {notice?.text ??
          t('present.hint', { end: commandKeysText('view.presentEnd', t), pause: commandKeysText('view.presentPause', t), shot: commandKeysText('view.screenshot', t) })}
      </p>
    </div>
  );
}
