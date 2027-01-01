import { IconAlertTriangle, IconChevronDown, IconCircleCheck, IconCircleX, IconInfoCircle, IconLoader2, IconX } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import type { Notice } from '../state/store';
import { IconButton, textActionClass } from './Button';

/** How long a notice stays (UI 2027 concept, section 10): 7 s, with an action such as Undo 10 s. */
export const NOTICE_MS = 7000;
export const NOTICE_ACTION_MS = 10_000;

/** How long a notice stays, or null when it stays until closed or replaced (failures, warnings, progress). */
export function noticeDuration(notice: Notice): number | null {
  if (notice.sticky || notice.tone === 'danger' || notice.tone === 'warning' || notice.tone === 'progress') return null;
  return notice.action ? NOTICE_ACTION_MS : NOTICE_MS;
}

const tones: Record<Notice['tone'], string> = {
  success: 'border-success-border bg-success-subtle',
  info: 'border-border bg-surface-raised',
  warning: 'border-warning-border bg-warning-subtle',
  danger: 'border-danger-border bg-danger-subtle',
  progress: 'border-border bg-surface-raised',
};

const icons: Record<Notice['tone'], ReactNode> = {
  success: <IconCircleCheck className="mt-px size-icon shrink-0 text-success" aria-hidden />,
  info: <IconInfoCircle className="mt-px size-icon shrink-0 text-accent-text" aria-hidden />,
  warning: <IconAlertTriangle className="mt-px size-icon shrink-0 text-warning" aria-hidden />,
  danger: <IconCircleX className="mt-px size-icon shrink-0 text-danger" aria-hidden />,
  progress: <IconLoader2 className="mt-px size-icon shrink-0 animate-spin text-accent-text motion-reduce:animate-none" aria-hidden />,
};

/** A text button inside a notice: in the text colour, the full row height as its target. */
const inlineClass = `${textActionClass} font-medium`;

/** Under the text, flush with it: an empty slot as wide as the icon, and room for the close button on the right. */
function Indented({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 pr-control-sm">
      <span aria-hidden className="w-icon shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** One notice: icon, text, its next step and "Details", the close button (Sonner, Fluent 2 toast). */
export function NoticeCard({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div
      className={`flex w-full flex-col rounded-lg border py-1 pr-1 pl-3 text-sm text-text shadow-2 motion-safe:animate-toast-in [--cs-pop-y:var(--cs-motion-offset)] ${tones[notice.tone]}`}
      data-tone={notice.tone}
      data-testid="notice-card"
    >
      <div className="flex items-start gap-2">
        <span className="py-1">{icons[notice.tone]}</span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 py-hairline">
          <span className="min-w-0 py-1" data-testid="notice">
            {notice.text}
          </span>
          {notice.action ? (
            <AriaButton
              className={inlineClass}
              onPress={() => {
                notice.action?.run();
                onClose();
              }}
              data-testid={notice.action.testId ?? 'notice-action'}
            >
              {notice.action.label}
            </AriaButton>
          ) : null}
          {notice.detail ? (
            <AriaButton className={`${inlineClass} gap-hairline`} aria-expanded={open} onPress={() => setOpen(!open)} data-testid="notice-details">
              {t('errors.details')}
              <IconChevronDown className={`size-icon-sm transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
            </AriaButton>
          ) : null}
        </div>
        <IconButton label={t('dialog.close')} onPress={onClose} data-testid="notice-close">
          <IconX className="size-icon-sm" aria-hidden />
        </IconButton>
      </div>
      {notice.slots ? (
        <ul className="mt-1 mr-2 mb-2 flex max-h-toast-slots flex-col overflow-y-auto border-t border-border" data-testid="notice-slots">
          {notice.slots.map(({ slot, colour, title, bodies }) => (
            <li key={`${colour ?? ''}|${title}`} className="flex items-center gap-3 border-b border-border py-2 last:border-b-0 last:pb-1">
              {slot === null ? null : <span className="shrink-0 text-text-muted tabular-nums">{t('actions.slot', { slot })}</span>}
              {/* Empty without a colour: the grey of the view would read as a grey filament. */}
              <span aria-hidden className={`size-control-sm shrink-0 rounded-full border border-border-strong ${colour ? '' : 'border-dashed'}`} style={{ background: colour ?? undefined }} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{title}</span>
                <span className="text-xs wrap-anywhere text-text-muted">{bodies}</span>
              </span>
              {colour ? <span className="shrink-0 select-text text-xs text-text-muted uppercase tabular-nums">{colour}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {notice.tone === 'progress' ? (
        // Indeterminate: the main process reports no share of the work (shortcut: a percentage needs progress events from the export).
        <Indented>
          <span aria-hidden className="mb-2 block h-1 overflow-hidden rounded-full bg-surface-sunken">
            <span className="block h-full w-1/3 animate-progress rounded-full bg-accent" />
          </span>
        </Indented>
      ) : null}
      {open && notice.detail ? (
        <Indented>
          <p className="mb-2 max-h-toast-detail select-text overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border bg-surface px-2 py-1 text-xs text-text" data-testid="notice-detail">
            {notice.detail}
          </p>
        </Indented>
      ) : null}
    </div>
  );
}
