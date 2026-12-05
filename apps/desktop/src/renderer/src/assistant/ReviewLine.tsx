import { IconEyeCheck, IconInfoCircle } from '@tabler/icons-react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { Chevron, Collapse, endSlot, rowButton, workBox, workRow } from './Fold';
import type { ConversationItem } from './store';
import { pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';

export type ReviewItem = Extract<ConversationItem, { kind: 'review' }>;

/**
 * The review before "done" in the chat (main/agents/review.ts), as a line of the work log: "checked: front, top, angled"
 * that opens to its three pictures, each shown large on a click; a route without pictures gets the line alone. Being
 * sent back for it and ending without it are quiet notes, not errors.
 */
export function ReviewLine({ item, show }: { item: ReviewItem; show?: ((src: string, label: string) => void) | undefined }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const body = useId();
  if (item.outcome !== 'reviewed') {
    // A plain note, not an arrow that reads like a link (A15a review).
    return (
      <p className="flex items-center gap-2 px-1 text-sm text-text-muted" data-testid="review-note" data-outcome={item.outcome}>
        <IconInfoCircle className="size-icon-sm shrink-0 text-text-subtle" aria-hidden />
        {t(`assistant.review.${item.outcome}`)}
      </p>
    );
  }
  const line = (
    <>
      <IconEyeCheck className="size-icon-sm shrink-0 text-success" aria-hidden />
      <span className="min-w-0 flex-1 truncate text-text">
        {item.pictures.length > 0
          ? t('assistant.review.views', { views: item.pictures.map((picture) => t(`assistant.review.view.${picture.view}`)).join(', ') })
          : t(item.picturesFailed ? 'assistant.review.noPictures' : 'assistant.review.text')}
      </span>
    </>
  );
  if (item.pictures.length === 0) {
    return (
      <div className={workBox} data-testid="review-line">
        <p className={workRow}>{line}</p>
      </div>
    );
  }
  return (
    <section className={workBox} data-testid="review-line" data-open={open}>
      <div className={`${workRow} hover:bg-surface-hover`}>
        <AriaButton
          aria-expanded={open}
          aria-controls={body}
          onPress={() => {
            setOpen(!open);
          }}
          className={rowButton}
        >
          {line}
          <Chevron open={open} />
        </AriaButton>
        <span aria-hidden className={endSlot} />
      </div>
      <Collapse id={body} open={open} lazy>
        <div className="grid grid-cols-3 gap-2 border-t border-border p-3">
          {item.pictures.map((picture) => {
            const label = t(`assistant.review.picture.${picture.view}`);
            return (
              <Tip key={picture.view} label={label}>
                <AriaButton
                  onPress={() => show?.(picture.src, label)}
                  aria-label={label}
                  className={`overflow-hidden rounded-md border border-border hover:border-border-strong pressed:border-accent ${pressable}`}
                  data-testid="review-picture"
                >
                  {/* 640 × 480 from SolidCraft, shown small by CSS; the button's label names it. */}
                  <img src={picture.src} alt="" className="block aspect-[4/3] w-full object-cover" draggable={false} />
                </AriaButton>
              </Tip>
            );
          })}
        </div>
      </Collapse>
    </section>
  );
}
