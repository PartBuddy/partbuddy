import { useTranslation } from 'react-i18next';

import { platform } from '../platform';
import { useStudio } from '../state/store';
import { failureNotice } from '../ui/failure';

type Visibility = { bodies: string[]; sketches: number[]; visible: boolean };

/**
 * Whether SolidCraft shows a body (`design.visibility`, a new revision): a body it hides is not mirrored, checked, exported
 * or printed. The structure tree offers it as "Don't print"; hiding in the view is `viewHidden` (UI 2027 B8).
 */
export function useBodyVisibility(): { set: (command: Visibility) => void } {
  const { t } = useTranslation();
  const setNotice = useStudio((s) => s.setNotice);
  const set = (command: Visibility) => {
    void platform()
      .design.visibility(command)
      .catch((error: unknown) => {
        setNotice(failureNotice(error, t));
      });
  };
  return { set };
}
