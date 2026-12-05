import { IconCheck, IconChevronRight } from '@tabler/icons-react';
import { useRef, useState, type ContextType, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Header,
  Menu as AriaMenu,
  MenuItem as AriaMenuItem,
  MenuSection as AriaMenuSection,
  Popover,
  Separator,
  Tooltip as AriaTooltip,
  TooltipTriggerStateContext,
  type MenuProps as AriaMenuProps,
  type MenuSectionProps as AriaMenuSectionProps,
  type PopoverProps,
} from 'react-aria-components';

import { ariaKeys, commandKeys, type CommandId } from '../commands/registry';
import { IconButton } from './Button';
import { KeyHint } from './KeyHint';
import { POPOVER_OFFSET } from './Overlay';
import { TipContent, tooltipClass } from './Tooltip';

/**
 * The surface of every menu (UI 2027 concept, sections 7 and 8): 200 to 300 px wide, corners `xl`, the floating
 * shadow. It rises from its trigger and closes at once: a fade-out kept the closing menu's focus scope alive, which
 * pulled the focus back out of the next menu and swallowed keys pressed right after Escape (A4 E2E, 05.12.2026).
 */
export const menuPopoverClass =
  'min-w-menu-min max-w-menu-wide rounded-xl border border-border bg-surface-raised p-1 shadow-2 outline-none ' +
  'entering:animate-pop-in placement-top:[--cs-pop-y:var(--cs-motion-offset)]';

/** The list: scrolls when it is taller than most of the window. */
const listClass = 'max-h-menu-max overflow-auto outline-none';

/**
 * A row: lit when pointed at or reached with the keys (React Aria's `data-focused` follows both). Disabled is the
 * disabled text step; a row locked with a reason keeps its focus, so the reason can show (`aria-disabled`).
 */
const itemClass =
  'group flex min-h-row cursor-default items-center gap-2 rounded-md px-2 py-1 text-sm outline-none ' +
  'focus:bg-surface-hover pressed:bg-surface-pressed disabled:text-text-disabled aria-disabled:cursor-not-allowed aria-disabled:text-text-disabled open:bg-surface-hover';

const iconClass = 'inline-flex size-icon shrink-0 items-center justify-center group-disabled:text-text-disabled group-aria-disabled:text-text-disabled';

export const menuHeadingClass = 'px-2 pt-2 pb-1 text-xs font-semibold text-text-muted';

/** The menu popover; `placement` and the rest as React Aria's popover. */
export function MenuPopover({ className, offset = POPOVER_OFFSET, ...props }: Omit<PopoverProps, 'className'> & { className?: string }) {
  return <Popover offset={offset} {...props} className={`${menuPopoverClass} ${className ?? ''}`} />;
}

export type MenuProps<T> = Omit<AriaMenuProps<T>, 'className' | 'onAction'>;

/**
 * A menu: arrow keys, Home/End and typeahead from React Aria. Each `MenuItem` carries its own action, so a row
 * locked with a reason runs nothing.
 */
export function Menu<T extends object>(props: MenuProps<T>) {
  return <AriaMenu {...props} className={listClass} />;
}

export interface MenuItemProps {
  id: string;
  /** The name; also what typeahead matches. */
  label: string;
  /** A Tabler icon (`size-icon-sm`), shown in front. */
  icon?: ReactNode;
  /** A short second line under the name (about 40 characters at most); more goes into `hint`. */
  description?: ReactNode;
  /** A longer explanation, shown beside the row while it is pointed at or reached with the keys. */
  hint?: string | undefined;
  /** Quiet text before the keys (a value, a count). */
  detail?: ReactNode;
  /** The command of the register whose keys are shown as caps. */
  command?: CommandId | undefined;
  /** Keys that are no command of their own; never mouse gestures, which are no keys to press. */
  keys?: readonly string[] | undefined;
  /** Why the row cannot run now. It stays reachable, shows the reason in a tooltip and does nothing. */
  reason?: string | undefined;
  /** Disabled without a reason (rare: nothing to explain). */
  isDisabled?: boolean;
  /** Deletes or cannot be undone: red. */
  danger?: boolean;
  onAction?: () => void;
  testId?: string;
  /** More `data-*` attributes for tests. */
  data?: Record<string, string>;
}

/**
 * One row (target picture `kontextmenue.webp`): icon, name, keys as caps on the right; a check in front when it
 * is the chosen one of a selection; the arrow of a submenu; locked with the reason in a tooltip; red for deleting.
 */
export function MenuItem({ id, label, icon, description, hint, detail, command, keys, reason, isDisabled, danger, onAction, testId, data }: MenuItemProps) {
  const ref = useRef<HTMLDivElement>(null);
  const shownKeys = keys ?? (command ? commandKeys(command) : undefined);
  const locked = reason !== undefined;
  const extra = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, value]));
  return (
    <AriaMenuItem
      ref={ref}
      id={id}
      textValue={label}
      isDisabled={isDisabled ?? false}
      {...(locked ? { shouldCloseOnSelect: false } : onAction ? { onAction } : {})}
      render={(props) => <div {...(props as object)} {...extra} aria-disabled={locked || undefined} aria-keyshortcuts={shownKeys ? ariaKeys(shownKeys) : undefined} data-testid={testId} />}
      className={`${itemClass} ${danger ? 'text-danger' : 'text-text'} ${description ? 'items-start' : ''}`}
    >
      {({ isSelected, selectionMode, hasSubmenu, isFocused }) => (
        <>
          {selectionMode === 'none' ? (
            icon ? <span className={`${iconClass} ${danger ? 'text-danger' : 'text-text-muted'}`}>{icon}</span> : null
          ) : (
            <span className={iconClass}>{isSelected ? <IconCheck className="size-icon-sm text-accent-text" aria-hidden /> : null}</span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{label}</span>
            {description ? <span className="text-xs text-text-muted group-aria-disabled:text-text-disabled">{description}</span> : null}
            {/* The reason is part of what assistive technology reads; the tooltip shows it to the eye. */}
            {locked ? <span className="sr-only">{`, ${reason}`}</span> : hint ? <span className="sr-only">{`, ${hint}`}</span> : null}
          </span>
          {detail ? <span className="shrink-0 text-xs text-text-muted tabular-nums">{detail}</span> : null}
          {/* Assistive technology hears the keys from aria-keyshortcuts; the name stays the name. */}
          {shownKeys ? (
            <span aria-hidden className="ml-2 shrink-0">
              <KeyHint keys={shownKeys} />
            </span>
          ) : null}
          {hasSubmenu ? <IconChevronRight className="size-icon-sm shrink-0 text-text-subtle" aria-hidden /> : null}
          {isFocused && (locked || hint) ? <RowTip trigger={ref} reason={reason} hint={hint} /> : null}
        </>
      )}
    </AriaMenuItem>
  );
}

/**
 * A tooltip state that is always open. React Aria's tooltip reads its state from the trigger's context even when it
 * gets `isOpen` (react-aria-components 1.22.1); without one it crashed the interface.
 */
const SHOWN: NonNullable<ContextType<typeof TooltipTriggerStateContext>> = { isOpen: true, shouldSkipAnimation: false, open: () => undefined, close: () => undefined };

/** The reason of a locked row, or a row's longer explanation, beside it while it is pointed at or reached with the keys. */
function RowTip({ trigger, reason, hint }: { trigger: RefObject<HTMLDivElement | null>; reason: string | undefined; hint: string | undefined }) {
  return (
    <TooltipTriggerStateContext.Provider value={SHOWN}>
      <AriaTooltip triggerRef={trigger} isOpen placement="end" offset={POPOVER_OFFSET} className={tooltipClass}>
        {reason ? <TipContent reason={reason} /> : <span className="block">{hint}</span>}
      </AriaTooltip>
    </TooltipTriggerStateContext.Provider>
  );
}

/** A group of rows with an optional heading (Edit, View, Structure, Danger). */
export function MenuSection<T extends object>({ heading, children, ...props }: Omit<AriaMenuSectionProps<T>, 'className' | 'children'> & { heading?: string | undefined; children: ReactNode }) {
  return (
    <AriaMenuSection {...props} className="not-first:mt-1 not-first:border-t not-first:border-border not-first:pt-1">
      {heading ? <Header className={menuHeadingClass}>{heading}</Header> : null}
      {children}
    </AriaMenuSection>
  );
}

export function MenuSeparator() {
  return <Separator className="mx-1 my-1 border-t border-border" />;
}

/** The sections of every context menu, in this order (UI 2027 concept, section 7). */
export const MENU_GROUPS = ['edit', 'view', 'structure', 'danger'] as const;
export type MenuGroup = (typeof MENU_GROUPS)[number];

/** The heading of a context menu group, translated. */
export function useMenuGroupTitle(): (group: MenuGroup) => string {
  const { t } = useTranslation();
  return (group) => t(`menu.group.${group}`);
}

/** Where an open context menu sits: at the pointer, or at its element (keys). */
type Anchor = { x: number; y: number } | 'element';

export interface ContextMenuHandle {
  anchor: Anchor | null;
  /** For `onContextMenu` of the element (or an ancestor): opens at the pointer. */
  onContextMenu: (event: MouseEvent) => void;
  /** For `onKeyDown` of the element: the menu key and Shift+F10 open at it. Returns whether it opened. */
  onKeyDown: (event: KeyboardEvent | { key: string; shiftKey: boolean; preventDefault: () => void }) => boolean;
  open: (anchor: Anchor) => void;
  close: () => void;
}

/**
 * The state of one context menu: opened by right click, the menu key or Shift+F10. `triggerRef` is the element the
 * menu belongs to; it opens at it from the keyboard and gets the focus back.
 */
export function useContextMenu(triggerRef: RefObject<HTMLElement | null>): ContextMenuHandle {
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  // Opened by the keys: Chromium follows the menu key and Shift+F10 with a contextmenu event of its own.
  const keyed = useRef(false);
  return {
    anchor,
    onContextMenu: (event) => {
      event.preventDefault();
      // React passes events up through portals: a right click inside the open menu is not one on the element.
      if (!(event.currentTarget as Node).contains(event.target as Node)) return;
      // Raised by the menu key or Shift+F10: the key handler opened it at the element already, and the focus stays
      // in the menu.
      if (keyed.current) return;
      if ((event.nativeEvent as PointerEvent).pointerType === '') {
        setAnchor('element');
        return;
      }
      // Focus first, so it comes back here when the menu closes.
      triggerRef.current?.focus();
      setAnchor({ x: event.clientX, y: event.clientY });
    },
    onKeyDown: (event) => {
      if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return false;
      event.preventDefault();
      keyed.current = true;
      setAnchor('element');
      return true;
    },
    open: setAnchor,
    close: () => {
      keyed.current = false;
      setAnchor(null);
    },
  };
}

/** A command of the symbol row on top of a context menu (WinUI: copy, duplicate, rename, delete). */
export interface ContextMenuTool {
  id: string;
  label: string;
  icon: ReactNode;
  command?: CommandId | undefined;
  reason?: string | undefined;
  onAction: () => void;
  testId?: string;
}

/**
 * A context menu (UI 2027 concept, section 7): at the pointer after a right click, at the element after the menu key
 * or Shift+F10; an optional row of icon buttons on top, then `MenuSection`s. The focus goes back where it was.
 */
export function ContextMenu({
  menu,
  triggerRef,
  label,
  tools,
  children,
  testId,
}: {
  menu: ContextMenuHandle;
  triggerRef: RefObject<HTMLElement | null>;
  label: string;
  tools?: ContextMenuTool[];
  children: ReactNode;
  testId?: string;
}) {
  const point = useRef<HTMLSpanElement>(null);
  const { anchor } = menu;
  return (
    <>
      {anchor && anchor !== 'element'
        ? createPortal(<span ref={point} aria-hidden className="pointer-events-none fixed size-0" style={{ left: anchor.x, top: anchor.y }} />, document.body)
        : null}
      <MenuPopover
        triggerRef={anchor === 'element' ? triggerRef : point}
        isOpen={anchor !== null}
        onOpenChange={(open) => {
          if (!open) menu.close();
        }}
        placement="bottom start"
        offset={anchor === 'element' ? POPOVER_OFFSET : 0}
      >
        {tools?.length ? (
          <div role="toolbar" aria-label={label} className="mb-1 flex items-center gap-1 border-b border-border pb-1" data-testid="context-menu-tools">
            {tools.map((tool) => (
              <IconButton
                key={tool.id}
                label={tool.label}
                command={tool.command}
                isDisabled={tool.reason !== undefined}
                disabledReason={tool.reason}
                onPress={() => {
                  menu.close();
                  tool.onAction();
                }}
                data-testid={tool.testId}
              >
                {tool.icon}
              </IconButton>
            ))}
          </div>
        ) : null}
        <Menu aria-label={label} autoFocus="first" onClose={menu.close} data-testid={testId}>
          {children}
        </Menu>
      </MenuPopover>
    </>
  );
}
