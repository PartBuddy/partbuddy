import type { TFunction } from 'i18next';

import { platform } from '../platform';
import { useStudio, type Notice } from '../state/store';

/** The failures PartBuddy can name; each has a text with the next step in `errors.kind`. */
export type FailureKind =
  | 'missing'
  | 'offline'
  | 'busy'
  | 'locked'
  | 'diskFull'
  | 'notFound'
  | 'tooLarge'
  | 'packageTooLarge'
  | 'unknownFile'
  | 'ownProject'
  | 'tooManyScans'
  | 'network'
  | 'refused'
  | 'unknown';

/**
 * Raw messages of the main process, Node and SolidCraft by what they mean, first match wins. They are English and
 * technical; the interface shows the kind's text and keeps the message under "Details" (UI 2027 concept, section 11).
 */
const KINDS: [FailureKind, RegExp][] = [
  ['missing', /not installed|without solidcraft-cli/i],
  ['offline', /not connected|control channel|ECONNREFUSED|gave no answer|answered with no JSON/i],
  ['busy', /assistant is (busy|working|starting)/i],
  ['locked', /EBUSY|EPERM|EACCES|read-only|locked|used by another/i],
  ['diskFull', /ENOSPC/],
  ['notFound', /ENOENT|does not exist|no such file/i],
  ['packageTooLarge', /project package is larger than/i],
  ['tooLarge', /larger than \d+ ?MB/i],
  ['unknownFile', /cannot import this kind of file|not a PartBuddy project package|holds no design|not a binary STL|3MF (model )?has no/i],
  ['ownProject', /opens as a project of its own/i],
  ['tooManyScans', /holds at most \d+ scans/i],
  ['network', /ENOTFOUND|ETIMEDOUT|ECONNRESET|fetch failed/i],
  ['refused', /SolidCraft|refused|failed:/i],
];

/** The raw message of whatever was thrown. */
export function rawMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function failureKind(message: string): FailureKind {
  return KINDS.find(([, pattern]) => pattern.test(message))?.[0] ?? 'unknown';
}

/**
 * What failed ("Export fehlgeschlagen:", or "Das hat nicht geklappt.") and what to do next, for a field or a line that
 * has no room for details.
 */
export function failureText(error: unknown, t: TFunction, title?: string): string {
  return `${title ?? t('errors.failed')} ${t(`errors.kind.${failureKind(rawMessage(error))}`)}`;
}

export interface FailureOptions {
  /** Names the action: "Export fehlgeschlagen:". */
  title?: string;
  /** Runs the action again; for a locked file it is "Choose another place" (the save dialog asks again). */
  retry?: () => void;
}

/** A failure as a notice: the explained text, a button for the next step where there is one, the raw message as details. */
export function failureNotice(error: unknown, t: TFunction, options: FailureOptions = {}): Notice {
  const detail = rawMessage(error).slice(0, 2000);
  const kind = failureKind(detail);
  const notice: Notice = { tone: 'danger', text: failureText(error, t, options.title), detail };
  const retry = options.retry;
  if (retry && kind !== 'missing' && kind !== 'offline' && kind !== 'busy')
    notice.action = { label: t(kind === 'locked' || kind === 'diskFull' ? 'errors.action.otherPlace' : 'errors.retry'), testId: 'notice-retry', run: retry };
  else if (kind === 'missing' || kind === 'offline')
    notice.action = { label: t('errors.action.settings'), testId: 'notice-settings', run: () => useStudio.getState().setSettingsSection('solidcraft') };
  else if (kind === 'unknown') notice.action = { label: t('errors.action.log'), testId: 'notice-log', run: () => void platform().settings.revealLog() };
  return notice;
}

/** Shows a failure as a notice; the raw message also goes to the console, for the log. */
export function showFailure(error: unknown, t: TFunction): void {
  console.warn('PartBuddy: an action failed', error);
  useStudio.getState().setNotice(failureNotice(error, t));
}

/** Shows how one of several files fared: a failure stays named, beside the next one, until the notice is closed. */
export function noticeOfSeveral(notice: Notice): void {
  const { notice: before, setNotice } = useStudio.getState();
  if (before?.tone !== 'danger') setNotice(notice);
  else if (notice.tone === 'danger') setNotice({ ...notice, text: `${before.text} ${notice.text}`, detail: [before.detail, notice.detail].filter(Boolean).join('\n').slice(0, 2000) });
}

/** The notice of an import that worked, with what SolidCraft left out or put right in the file under "Details". */
export function withWarnings(notice: Notice, warnings: readonly string[] | undefined, t: TFunction): Notice {
  return warnings && warnings.length > 0 ? { ...notice, tone: 'warning', text: `${notice.text} ${t('project.fileWarnings')}`, detail: warnings.join('\n') } : notice;
}
