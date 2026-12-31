import { useEffect, useState } from 'react';

import { lateOn, PENDING_SHOWN_MS } from './report';

/** `on` once it held for {@link PENDING_SHOWN_MS}; false at once when it ends. */
export function useLate(on: boolean): boolean {
  const [late, setLate] = useState(false);
  const [follow] = useState(() => lateOn(PENDING_SHOWN_MS, setLate));
  useEffect(() => {
    follow(on);
  }, [follow, on]);
  useEffect(
    () => () => {
      follow(false);
    },
    [follow],
  );
  return on && late;
}
