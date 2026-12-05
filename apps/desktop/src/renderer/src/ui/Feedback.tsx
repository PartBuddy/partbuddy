import { IconAlertCircle, IconAlertTriangle, IconCircleCheckFilled, IconLoader2, IconRefresh } from '@tabler/icons-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton, ProgressBar } from 'react-aria-components';

import { Button, pressable } from './Button';

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

/** Designed empty state: what is missing, why, and the next action; a Tabler icon above where a picture helps. */
export function EmptyState({ title, body, action, icon, testId }: { title: string; body: string; action?: ReactNode; icon?: ReactNode; testId?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center" data-testid={testId}>
      {icon ? <span className="text-text-subtle">{icon}</span> : null}
      <p className="text-md font-semibold text-text">{title}</p>
      <p className="max-w-text-max text-sm text-text-muted">{body}</p>
      {action}
    </div>
  );
}

/**
 * Placeholder lines while content loads (UI 2027 concept, section 10): the shape of what comes, so nothing jumps
 * when it arrives; announced once as busy with its label.
 */
export function Skeleton({ label, rows = 3, tiles = false, testId }: { label: string; rows?: number; tiles?: boolean; testId?: string }) {
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-3 py-1" data-testid={testId}>
      <p className="text-xs text-text-muted">{label}</p>
      {/* As tiles where tiles will come (start page grid), so the grid does not jump when they arrive. */}
      {tiles ? (
        <div aria-hidden className="grid grid-cols-[repeat(auto-fill,minmax(var(--cs-size-tile),1fr))] gap-3 motion-safe:animate-skeleton">
          {Array.from({ length: rows }, (_, i) => (
            <span key={i} className="flex flex-col overflow-hidden rounded-lg border border-border">
              <span className="aspect-video bg-border" />
              <span className="flex flex-col gap-3 px-3 pt-3 pb-4">
                <span className="h-2 w-2/3 rounded-full bg-border" />
                <span className="h-2 w-1/3 rounded-full bg-border" />
                <span className="h-2 w-1/2 rounded-full bg-border" />
              </span>
            </span>
          ))}
        </div>
      ) : null}
      {tiles ? null : Array.from({ length: rows }, (_, i) => (
        // Placeholders in the border colour: visible on every surface, light and dark (3:1 is for controls, not these).
        <div key={i} aria-hidden className="flex items-center gap-3 motion-safe:animate-skeleton">
          <span className="h-control-sm w-control-sm shrink-0 rounded-md bg-border" />
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className={`h-2 rounded-full bg-border ${i % 2 === 0 ? 'w-2/3' : 'w-1/2'}`} />
            <span className="h-2 w-1/3 rounded-full bg-border" />
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Something could not load (UI 2027 concept, section 11): what happened, the way on ("Erneut versuchen"), and the
 * raw message folded under "Details".
 */
export function ErrorState({ text, detail, onRetry, action, compact = false, testId }: { text: string; detail?: string | undefined; onRetry?: () => void; action?: ReactNode; compact?: boolean; testId?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div role="alert" className={`flex flex-col items-start gap-2 ${compact ? '' : 'py-3'}`} data-testid={testId}>
      <p className="flex items-start gap-2 text-sm text-text">
        <IconAlertCircle className="mt-px size-icon-sm shrink-0 text-danger" aria-hidden />
        {text}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {onRetry ? (
          <Button size="sm" onPress={onRetry} data-testid={testId ? `${testId}-retry` : 'error-retry'}>
            <IconRefresh className="size-icon-sm" aria-hidden />
            {t('errors.retry')}
          </Button>
        ) : null}
        {action}
        {detail ? (
          <AriaButton className={`rounded-sm text-sm text-accent-text underline-offset-2 hover:underline ${pressable}`} aria-expanded={open} onPress={() => setOpen(!open)}>
            {t('errors.details')}
          </AriaButton>
        ) : null}
      </div>
      {open && detail ? <p className="max-h-toast-detail select-text overflow-y-auto whitespace-pre-wrap break-words rounded-md bg-surface-sunken px-2 py-1 text-xs text-text-muted">{detail}</p> : null}
    </div>
  );
}

const bannerTone = {
  success: { box: 'border-success-border bg-success-subtle', icon: <IconCircleCheckFilled className="size-icon shrink-0 text-success" aria-hidden /> },
  warning: { box: 'border-warning-border bg-warning-subtle', icon: <IconAlertTriangle className="size-icon shrink-0 text-warning" aria-hidden /> },
  danger: { box: 'border-danger-border bg-danger-subtle', icon: <IconAlertCircle className="size-icon shrink-0 text-danger" aria-hidden /> },
  neutral: { box: 'border-border bg-surface-sunken', icon: <IconLoader2 className="size-icon shrink-0 animate-spin text-text-muted motion-reduce:animate-none" aria-hidden /> },
} as const;

/**
 * A state inside a panel (target picture `toast-status.webp`, banner of variant C): framed and filled in its tone, the
 * text in the text colour; `neutral` is something still under way. An action on the right, as a quiet button.
 */
export function Banner({ tone, children, action, testId }: { tone: keyof typeof bannerTone; children: ReactNode; action?: ReactNode; testId?: string }) {
  return (
    <div className={`flex min-h-control-lg items-center gap-2 rounded-md border px-3 py-1 text-sm font-medium text-text ${bannerTone[tone].box}`} data-testid={testId} data-tone={tone}>
      {bannerTone[tone].icon}
      <span className="min-w-0 flex-1">{children}</span>
      {action}
    </div>
  );
}

/** Indeterminate progress with an accessible label. */
export function Busy({ label }: { label: string }) {
  return (
    <ProgressBar isIndeterminate aria-label={label} className="flex items-center gap-2 text-sm text-text-muted">
      <span aria-hidden className="relative h-1 w-progress overflow-hidden rounded-full bg-surface-sunken">
        <span className="absolute inset-y-0 left-0 w-1/3 animate-progress rounded-full bg-accent" />
      </span>
      {label}
    </ProgressBar>
  );
}

/** The colour of a status dot by tone; used wherever a dot stands beside its text. */
export const dotTone: Record<Tone, string> = {
  neutral: 'bg-text-subtle',
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
};

const badgeTone: Record<Tone, string> = {
  neutral: 'bg-surface-hover text-text-muted',
  accent: 'bg-accent-subtle text-accent-text',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
  info: 'bg-info-subtle text-info',
};

/** A small label for a state or a count (Linear, GitHub): quiet fill, text in the tone, 4.5:1 checked. */
export function badgeClass(tone: Tone = 'neutral', strong = false): string {
  const look = strong ? (tone === 'accent' ? 'bg-accent text-on-accent' : badgeTone[tone]) : badgeTone[tone];
  return `inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-medium tabular-nums ${look}`;
}

/** Status dot with a text label; colour is never the only signal. */
export function StatusDot({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-text-muted">
      <span aria-hidden className={`size-dot rounded-full ${dotTone[tone]}`} />
      {label}
    </span>
  );
}
