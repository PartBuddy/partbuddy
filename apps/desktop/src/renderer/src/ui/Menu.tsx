import { IconAlertCircle, IconAlertTriangle, IconCheck, IconChevronRight, IconLock } from '@tabler/icons-react';
import { useEffect, useRef, useState, type ContextType, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  Button as AriaButton,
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
import { lockedProps, pressable } from './Button';
import { KeyHint } from './KeyHint';
import { POPOVER_OFFSET } from './Overlay';
import { Tip, TipArrow, TOOLTIP_OFFSET, tooltipClass } from './Tooltip';

/**
 * The surface of every menu (UI 2027 concept, sections 7 and 8): 200 to 300 px wide, corners `xl`, the floating
 * shadow. It rises from its trigger and closes at once: a fade-out kept the closing menu's focus scope alive, which
 * pulled the focus back out of the next menu and swallowed keys pressed right after Escape (A4 E2E, 05.12.2026).
 */
export const menuPopoverClass =
  // A column that keeps its head and symbol row and scrolls the list when the window leaves less room (B6 review).
  'flex flex-col overflow-hidden min-w-menu-min max-w-menu-wide rounded-xl border border-border bg-surface-raised p-1 shadow-2 outline-none ' +
  'entering:animate-pop-in placement-top:[--cs-pop-y:var(--cs-motion-offset)]';

/** The list: scrolls when it is taller than most of the window. */
const listClass = 'max-h-menu-max min-h-0 overflow-auto outline-none';

/**
 * A row: lit when pointed at, and in the accent's selected step when reached with the keys, so the keyboard's place
 * stands out on the dark surface too (React Aria's `data-focus-visible` marks keyboard focus). Disabled is the
 * disabled text step. A row locked with a reason stays reachable by the keys (`aria-disabled`) but never lights up
 * like one that runs: only the focus ring shows where the keys are. Its name stays readable in the muted step, its icon
 * dims (the disabled step was too pale on white for a row the search finds on purpose, A8 review).
 */
const itemClass =
  'group flex min-h-row cursor-default items-center gap-2 rounded-md px-2 py-1 text-sm font-menu outline-none disabled:text-text-disabled ' +
  'aria-disabled:cursor-not-allowed aria-disabled:text-text-muted aria-disabled:focus:bg-transparent aria-disabled:focus-visible:bg-transparent aria-disabled:pressed:bg-transparent ' +
  'aria-disabled:focus-visible:focus-ring-inset';
const litClass = 'focus:bg-surface-hover focus-visible:bg-surface-selected pressed:bg-surface-pressed open:bg-surface-hover';
/** Red reads 4.0–4.3:1 on the grey and blue lit steps (light theme, axe in the usability run): a deleting row lights up in its own subtle red (4.55:1). */
const dangerLitClass = 'focus:bg-danger-subtle pressed:bg-danger-subtle open:bg-danger-subtle';

// The row's symbol fills its 16 px slot whatever size the caller drew it in (target picture `kontextmenue.webp`).
const iconClass = 'inline-flex size-icon shrink-0 items-center justify-center *:size-icon group-disabled:text-text-disabled group-aria-disabled:text-text-disabled';

/** A group's heading: bold in the text tone and the rows' size, as in the target picture `kontextmenue.webp` (A3/A4 review). */
export const menuHeadingClass = 'px-2 pt-2 pb-1 text-sm font-menu-heading text-text';

/** The menu popover; `placement` and the rest as React Aria's popover. */
export function MenuPopover({ className, offset = POPOVER_OFFSET, ...props }: Omit<PopoverProps, 'className'> & { className?: string; ref?: Ref<HTMLElement> }) {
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
  /** Parts of the name in bold, as [start, end) ranges: where a search query matched it (`matchRanges`). Given, the name is a search row's, in medium. */
  marks?: readonly (readonly [number, number])[] | undefined;
  /** A Tabler icon (`size-icon-sm`), shown in front. */
  icon?: ReactNode;
  /** A small picture in front instead of the icon (a saved view's, W5), as a data URL. */
  preview?: string | undefined;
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
  /** Why the row cannot run now. It stays reachable, shows the reason as its second line and does nothing. */
  reason?: string | undefined;
  /** Disabled without a reason (rare: nothing to explain). */
  isDisabled?: boolean;
  /** Deletes or cannot be undone: red. */
  danger?: boolean;
  onAction?: () => void;
  testId?: string | undefined;
  /** More `data-*` attributes for tests. */
  data?: Record<string, string>;
}

/**
 * One row (target picture `kontextmenue.webp`): icon, name, keys as caps on the right; a check in front when it
 * is the chosen one of a selection; the arrow of a submenu; locked with the reason as second line; red for deleting.
 */
export function MenuItem({ id, label, marks, icon, preview, description, hint, detail, command, keys, reason, isDisabled, danger, onAction, testId, data }: MenuItemProps) {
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
      className={`${itemClass} ${danger ? `text-danger ${dangerLitClass}` : `text-text ${litClass}`} ${description || locked ? 'items-start' : ''}`}
    >
      {({ isSelected, selectionMode, hasSubmenu, isFocused }) => (
        <>
          {preview ? <img src={preview} alt="" className="h-control-lg w-auto shrink-0 rounded-sm border border-border" data-testid="menu-preview" /> : null}
          {preview ? null : selectionMode === 'none' || icon ? (
            icon ? <span className={`${iconClass} ${danger ? 'text-danger' : 'text-text'}`}>{icon}</span> : null
          ) : (
            <span className={iconClass}>{isSelected ? <IconCheck className="size-icon-sm text-accent-text" aria-hidden /> : null}</span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            {/* Search rows carry their names in medium, as the target picture `befehlssuche` and the click dummy do. */}
            <span className={`truncate ${marks && !locked ? 'font-medium' : ''}`}>{marks?.length ? <Marked text={label} marks={marks} /> : label}</span>
            {/* Name and reason differ by form, not colour (decision 08.12.2026): the reason smaller, behind a lock. */}
            {locked ? (
              <span className="flex items-start gap-1 text-xs text-pretty text-text-subtle" data-testid="menu-reason">
                <IconLock className="size-icon-sm shrink-0" aria-hidden />
                <span className="min-w-0">{reason}</span>
              </span>
            ) : description ? (
              <span className="text-xs text-pretty text-text-muted">{description}</span>
            ) : null}
            {/* The long explanation is read with the row; the tooltip shows it to the eye. */}
            {hint && !locked ? <span className="sr-only">{`, ${hint}`}</span> : null}
          </span>
          {detail ? <span className="shrink-0 text-xs text-text-muted tabular-nums">{detail}</span> : null}
          {/* A switch with its own symbol (the 3D view's menus) keeps the symbol in front and shows its check here. */}
          {selectionMode !== 'none' && (icon || preview) ? <span className={iconClass}>{isSelected ? <IconCheck className="size-icon-sm text-accent-text" aria-hidden /> : null}</span> : null}
          {/* Assistive technology hears the keys from aria-keyshortcuts; the name stays the name. */}
          {shownKeys ? (
            // A locked row's caps step down with its name: full caps on a row that runs nothing invited the key (A8, dark). They
            // also lose their fill, a difference of form as the lock's: dark, the filled cap still read as one to press (#769 review).
            <span aria-hidden className={`ml-2 shrink-0 ${locked ? '[&_kbd]:text-text-muted [&_kbd_kbd]:bg-transparent' : ''}`}>
              <KeyHint keys={shownKeys} />
            </span>
          ) : null}
          {hasSubmenu ? <IconChevronRight className="size-icon-sm shrink-0 text-text-subtle" aria-hidden /> : null}
          {isFocused && hint && !locked ? <RowTip trigger={ref} hint={hint} /> : null}
        </>
      )}
    </AriaMenuItem>
  );
}

/** A name with the matched parts in bold. */
function Marked({ text, marks }: { text: string; marks: readonly (readonly [number, number])[] }) {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const [start, end] of marks) {
    parts.push(text.slice(from, start), <b key={start} className="font-bold">{text.slice(start, end)}</b>);
    from = end;
  }
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/**
 * A tooltip state that is always open. React Aria's tooltip reads its state from the trigger's context even when it
 * gets `isOpen` (react-aria-components 1.22.1); without one it crashed the interface.
 */
const SHOWN: NonNullable<ContextType<typeof TooltipTriggerStateContext>> = { isOpen: true, shouldSkipAnimation: false, open: () => undefined, close: () => undefined };

/** A row's longer explanation beside it, while it is pointed at or reached with the keys. */
function RowTip({ trigger, hint }: { trigger: RefObject<HTMLDivElement | null>; hint: string }) {
  return (
    <TooltipTriggerStateContext.Provider value={SHOWN}>
      <AriaTooltip triggerRef={trigger} isOpen placement="end" offset={TOOLTIP_OFFSET} className={tooltipClass}>
        <TipArrow />
        <span className="block">{hint}</span>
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

/**
 * The head of a context menu (UI 2027, A16): what it belongs to and its kind in the text tone, a quiet note on the
 * right (a step's rebuild time, in the muted tone: subtle was hard to read on the dark menu), a problem below in its
 * tone; above the symbol row, so it reads as no group title.
 * The tree's and the timeline's menus start alike. Pass it as `ContextMenu`'s `head`.
 */
export function MenuHead({ title, note, problem }: { title: string; note?: string | undefined; problem?: { tone: 'danger' | 'warning'; text: string } | null }) {
  return (
    <div className="mb-1 flex flex-col gap-hairline border-b border-border px-2 pt-1 pb-2" data-testid="menu-head">
      <p className="flex items-baseline gap-2 text-sm font-medium text-text">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {note ? <span className="shrink-0 text-xs font-normal text-text-muted tabular-nums">{note}</span> : null}
      </p>
      {problem ? (
        <p className={`flex items-start gap-1 text-sm ${problem.tone === 'danger' ? 'text-danger' : 'text-warning'}`} data-testid="menu-problem">
          {problem.tone === 'danger' ? <IconAlertCircle className="mt-hairline size-icon-sm shrink-0" aria-hidden /> : <IconAlertTriangle className="mt-hairline size-icon-sm shrink-0" aria-hidden />}
          <span className="min-w-0">{problem.text}</span>
        </p>
      ) : null}
    </div>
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

/** Room a symbol's tooltip needs beside the menu: its name and keys. */
const TOOLTIP_ROOM = 200;

/** A command of the symbol row on top of a context menu (WinUI: copy, duplicate, rename, delete). */
export interface ContextMenuTool {
  id: string;
  label: string;
  /** The word under the symbol; the label without its "…" unless given. */
  caption?: string;
  /** Deletes: red, like the danger rows of the menus. */
  danger?: boolean;
  icon: ReactNode;
  command?: CommandId | undefined;
  reason?: string | undefined;
  onAction: () => void;
  testId?: string;
}

/**
 * One command of the symbol row: the symbol with a short word under it (target picture), its name and keys as tooltip.
 * The tooltip stands beside the menu at the row's height, as a row's hint does (`RowTip`): above the symbol it covered
 * the menu's head and read weakly on the same surface (W4 review), above the menu the row the menu belongs to.
 */
function ToolButton({ tool, onPress }: { tool: ContextMenuTool; onPress: () => void }) {
  const locked = tool.reason !== undefined;
  const keys = tool.command ? commandKeys(tool.command) : undefined;
  const [side, setSide] = useState<{ placement: 'end' | 'start'; offset: number }>({ placement: 'end', offset: TOOLTIP_OFFSET });
  // Measured when the pointer or the focus comes, before the tooltip opens: from the symbol to the menu's outer edge
  // (its 1-px frame included), on the side with room for the tooltip.
  const place = (button: Element) => {
    if (!(button instanceof HTMLElement) || !(button.offsetParent instanceof HTMLElement)) return;
    const menu = button.offsetParent;
    const room = window.innerWidth - menu.getBoundingClientRect().right >= TOOLTIP_ROOM;
    const gap = room ? menu.clientWidth - button.offsetLeft - button.offsetWidth : button.offsetLeft;
    setSide({ placement: room ? 'end' : 'start', offset: gap + 1 + TOOLTIP_OFFSET });
  };
  // Word and tooltip say the same; the symbol starts the action, the dialog's "…" belongs to the menu row.
  const caption = tool.caption ?? tool.label.replace(/\s…$/, '');
  return (
    <Tip label={caption} command={tool.command} reason={tool.reason} placement={side.placement} offset={side.offset} shouldFlip={false}>
      <AriaButton
        aria-label={caption}
        onHoverStart={(event) => {
          place(event.target);
        }}
        onFocus={(event) => {
          place(event.target);
        }}
        aria-keyshortcuts={keys ? ariaKeys(keys) : undefined}
        {...lockedProps(tool.reason, locked)}
        {...(locked ? {} : { onPress })}
        className={`flex min-w-0 flex-1 flex-col items-center justify-start gap-hairline rounded-md px-0 py-1 text-xs font-menu ${pressable} ${
          locked ? 'cursor-not-allowed text-text-disabled' : tool.danger ? 'text-danger hover:bg-danger-subtle focus-visible:bg-danger-subtle pressed:bg-danger-subtle' : 'text-text hover:bg-surface-pressed focus-visible:bg-surface-selected pressed:bg-surface-pressed'
        }`}
        data-testid={tool.testId}
      >
        {/* 20 px symbols, as in the target picture, whatever size the caller drew them in. */}
        <span aria-hidden className={`inline-flex *:size-icon-lg ${locked ? '' : tool.danger ? 'text-danger' : 'text-text'}`}>
          {tool.icon}
        </span>
        <span aria-hidden className="max-w-full truncate">
          {caption}
        </span>
        {/* Its keys under the word: the list no longer repeats the symbol row (#767), the target picture shows keys in the menu. */}
        {keys ? <KeyHint keys={keys} className="mt-hairline" /> : null}
      </AriaButton>
    </Tip>
  );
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
  head,
  children,
  testId,
}: {
  menu: ContextMenuHandle;
  triggerRef: RefObject<HTMLElement | null>;
  label: string;
  tools?: ContextMenuTool[];
  /** Above everything: what the menu belongs to (`MenuHead`). */
  head?: ReactNode;
  children: ReactNode;
  testId?: string;
}) {
  const point = useRef<HTMLSpanElement>(null);
  const popover = useRef<HTMLElement>(null);
  const { anchor, close } = menu;
  // An open tooltip (a symbol's, or one left under the menu) takes Escape on the document before the menu hears it, so
  // the menu needed a second Esc. The window hears it first; in a submenu (outside this popover) the key stays its own.
  useEffect(() => {
    if (anchor === null) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && popover.current?.contains(event.target as Node) && document.querySelector('[role="tooltip"]')) close();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [anchor, close]);
  return (
    <>
      {anchor && anchor !== 'element'
        ? createPortal(<span ref={point} aria-hidden className="pointer-events-none fixed size-0" style={{ left: anchor.x, top: anchor.y }} />, document.body)
        : null}
      <MenuPopover
        ref={popover}
        triggerRef={anchor === 'element' ? triggerRef : point}
        isOpen={anchor !== null}
        onOpenChange={(open) => {
          if (!open) menu.close();
        }}
        placement="bottom start"
        offset={anchor === 'element' ? POPOVER_OFFSET : 0}
        // A symbol row with words under the symbols needs the full width; its divider stays inside the frame.
        {...(tools?.length ? { className: 'w-menu-wide' } : {})}
      >
        {head}
        {tools?.length ? (
          <div role="toolbar" aria-label={label} className="mb-1 flex items-stretch gap-1 border-b border-border pb-1" data-testid="context-menu-tools">
            {tools.map((tool) => (
              <ToolButton
                key={tool.id}
                tool={tool}
                onPress={() => {
                  menu.close();
                  tool.onAction();
                }}
              />
            ))}
          </div>
        ) : null}
        {/* From the keys the first row has the focus; after a click nothing is lit until the pointer or a key moves. */}
        <Menu aria-label={label} autoFocus={anchor === 'element' ? 'first' : true} onClose={menu.close} data-testid={testId}>
          {children}
        </Menu>
      </MenuPopover>
    </>
  );
}
