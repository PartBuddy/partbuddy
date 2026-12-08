import { IconPlus } from '@tabler/icons-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Autocomplete,
  Dialog,
  DialogTrigger,
  Header,
  ListBox,
  ListBoxItem,
  ListBoxSection,
  Popover,
  useFilter,
} from 'react-aria-components';

import { Button } from '../ui/Button';
import { listItemClass } from '../ui/Choice';
import { SearchField } from '../ui/Field';
import { POPOVER_OFFSET, popoverPanelClass } from '../ui/Overlay';

/** One entry of a catalog: its id, the line shown and an optional value on the right. */
export interface CatalogItem {
  id: string;
  label: string;
  detail?: string;
}
/** A group of entries under an optional heading (the brand of a printer). */
export interface CatalogSection {
  id: string;
  header?: string;
  items: CatalogItem[];
}

/**
 * Focuses the search as the popover comes in. Any earlier (autoFocus) and React Aria left the popover
 * invisible: it restored the styles it had hidden it with while placing it.
 */
function FocusOnEntry({ entering, target }: { entering: boolean; target: RefObject<HTMLInputElement | null> }) {
  const done = useRef(false);
  useEffect(() => {
    if (!entering || done.current) return;
    done.current = true;
    target.current?.focus();
  }, [entering, target]);
  return null;
}

/**
 * "Printer from the list …" and "Material from the list …": a searchable list of known entries; the pick becomes an ordinary
 * profile. The texts are the i18n keys `${texts}.add`, `.catalog`, `.catalogSearch`, `.catalogEmpty` and `.catalogHint`.
 */
export function CatalogPicker({
  sections,
  onPick,
  isDisabled,
  texts,
  addTestId,
  testId,
}: {
  sections: CatalogSection[];
  onPick: (id: string) => void;
  isDisabled: boolean;
  texts: string;
  addTestId: string;
  testId: string;
}) {
  const { t } = useTranslation();
  const { contains } = useFilter({ sensitivity: 'base' });
  const [open, setOpen] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      {/* Secondary, as Copy and Delete beside it: the row's actions weigh alike (calm design, A17). */}
      <Button size="sm" isDisabled={isDisabled} data-testid={addTestId}>
        <IconPlus className="size-icon-sm" aria-hidden />
        {t(`${texts}.add`)}
      </Button>
      {/* A column that ends where React Aria's height for the space below the button ends: the list scrolls instead of running past the popover (usability run t6). */}
      <Popover placement="bottom start" offset={POPOVER_OFFSET} className={`${popoverPanelClass} flex flex-col overflow-hidden`}>
        {({ isEntering }) => (
        <Dialog aria-label={t(`${texts}.catalog`)} className="flex min-h-0 flex-col gap-2 p-2 outline-none" data-testid={testId}>
          <Autocomplete filter={contains}>
            <SearchField
              aria-label={t(`${texts}.catalogSearch`)}
              inputRef={search}
              placeholder={t(`${texts}.catalogSearch`)}
              clearLabel={t('settings.search.clear')}
              inputTestId={`${testId}-search`}
            />
            {/* The search moves through the list without focusing it, so the list scrolls in a region of its own the keyboard reaches too (WCAG 2.1.1, axe: scrollable-region-focusable), as a wide chat table does. */}
            <div role="region" aria-label={t(`${texts}.catalog`)} tabIndex={0} className="max-h-menu-max min-h-0 overflow-auto rounded-md outline-none focus-visible:focus-ring">
              <ListBox
                aria-label={t(`${texts}.catalog`)}
                items={sections}
                selectionMode="none"
                onAction={(key) => {
                  onPick(String(key));
                  setOpen(false);
                }}
                renderEmptyState={() => <p className="px-2 py-1 text-sm text-text-muted">{t(`${texts}.catalogEmpty`)}</p>}
                className="outline-none"
              >
                {(group) => (
                  <ListBoxSection id={group.id}>
                    {group.header ? <Header className="px-2 pt-2 pb-1 text-xs font-medium text-text-muted">{group.header}</Header> : null}
                    {group.items.map((entry) => (
                      <ListBoxItem key={entry.id} id={entry.id} textValue={group.header ? `${group.header} ${entry.label}` : entry.label} className={listItemClass} data-testid={`${testId}-option`}>
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        {entry.detail ? <span className="shrink-0 text-xs text-text-muted tabular-nums">{entry.detail}</span> : null}
                      </ListBoxItem>
                    ))}
                  </ListBoxSection>
                )}
              </ListBox>
            </div>
          </Autocomplete>
          <p className="px-2 text-xs text-text-subtle">{t(`${texts}.catalogHint`)}</p>
          <FocusOnEntry entering={isEntering} target={search} />
        </Dialog>
        )}
      </Popover>
    </DialogTrigger>
  );
}
