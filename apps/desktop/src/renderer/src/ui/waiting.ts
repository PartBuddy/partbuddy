import i18next from 'i18next';

import { useStudio, type Notice } from '../state/store';
import { noticeDuration } from './NoticeCard';

/** What the app waits for: the words of `waiting.<what>` in the language files. */
export type Wait = 'assistant' | 'chat' | 'change' | 'convert' | 'create' | 'delete' | 'dependents' | 'duplicate' | 'dimensions' | 'import' | 'insertPart' | 'note' | 'open' | 'redo' | 'repair' | 'scanWrite' | 'solidcraft' | 'stop' | 'template' | 'undo';

/** What runs is said after half a second, that it may take a while after five. */
export const SAY_MS = 500;
export const LONG_MS = 5000;

/** Changes to the design whose only sign is the model itself: said to be done where the wait was said. */
const SAYS_DONE: readonly Wait[] = ['change', 'undo', 'redo'];

/** The waits already said, the newest last. */
const said: { text: string }[] = [];
/** The notice of this module on screen, and the unread failure or warning it covers. */
let ours: Notice | null = null;
let covered: Notice | null = null;

function show(notice: Notice | null): void {
  ours = notice;
  useStudio.getState().setNotice(notice);
}

function say(wait: { text: string }): void {
  const { notice } = useStudio.getState();
  // A failure stays until it is read: back once the wait is over.
  if (notice !== ours) covered = notice && notice.tone !== 'progress' && noticeDuration(notice) === null ? notice : null;
  show({ tone: 'progress', text: wait.text });
}

/**
 * Says in the notice what runs while `work` takes longer than half a second; greying a button out says nothing (Manuel,
 * 31.12.2026). Whoever started the work reports how it went, and that notice takes the place of this one.
 * With `begin` the time runs only once that has come: while the user looks for a file, nothing runs.
 */
export function waiting<T>(work: Promise<T>, what: Wait, begin?: Promise<unknown>): Promise<T> {
  const wait = { text: i18next.t(`waiting.${what}`) };
  let [ended, start, long]: [boolean, ReturnType<typeof setTimeout> | undefined, ReturnType<typeof setTimeout> | undefined] = [false, undefined, undefined];
  const run = () => {
    if (ended) return;
    start = setTimeout(() => {
      said.push(wait);
      say(wait);
    }, SAY_MS);
    long = setTimeout(() => {
      wait.text = `${wait.text} ${i18next.t('waiting.long')}`;
      // Closed by the user, or another action has the notice by now: it stays as it is.
      if (said.at(-1) === wait && ours !== null && useStudio.getState().notice === ours) say(wait);
    }, LONG_MS);
  };
  if (begin) void begin.then(run);
  else run();
  const over = (done: boolean) => {
    ended = true;
    clearTimeout(start);
    clearTimeout(long);
    const at = said.indexOf(wait);
    if (at < 0) return;
    said.splice(at, 1);
    if (ours === null || useStudio.getState().notice !== ours) return;
    const next = said.at(-1);
    if (next) say(next);
    else {
      show(covered ?? (done && SAYS_DONE.includes(what) ? { tone: 'success', text: i18next.t('waiting.done') } : null));
      ours = covered = null;
    }
  };
  return work.then(
    (value) => {
      over(true);
      return value;
    },
    (error: unknown) => {
      over(false);
      throw error;
    },
  );
}
