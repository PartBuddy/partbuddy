import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { failureNotice } from '../ui/failure';

type Visibility = { bodies: string[]; sketches: number[]; visible: boolean };

/**
 * Showing and hiding bodies through SolidCraft (`design.visibility`, a new revision), the same from the structure tree
 * and from the 3D view's menu (UI 2027 concept, section 7: the same commands in both).
 */
export function useBodyVisibility(): { set: (command: Visibility) => void; isolate: (bodies: readonly { name: string; visible: boolean }[], name: string) => void } {
  const { t } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const set = (command: Visibility) => {
    void platform()
      .design.visibility(command)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };
  return {
    set,
    // Only this body: the other visible ones go, and it comes back if it was hidden.
    isolate: (bodies, name) => {
      const others = bodies.filter((other) => other.name !== name && other.visible).map((other) => other.name);
      if (others.length > 0) set({ bodies: others, sketches: [], visible: false });
      if (bodies.some((body) => body.name === name && !body.visible)) set({ bodies: [name], sketches: [], visible: true });
    },
  };
}
