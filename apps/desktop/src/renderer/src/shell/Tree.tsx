import { IconChevronRight, IconFolder, IconFolderOpen } from '@tabler/icons-react';
import { createContext, useContext, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button as AriaButton, Focusable } from 'react-aria-components';
import { pressable } from '../ui/Button';
import { fieldBox } from '../ui/Field';
import { commandKeys, type CommandId } from '../commands/registry';
import { useStudio } from '../state/store';
import { Tip } from '../ui/Tooltip';
import { ContextMenu, MENU_GROUPS, MenuHead, MenuItem, MenuSection, useContextMenu, useMenuGroupTitle, type MenuGroup } from '../ui/Menu';

/**
 * The structure tree's frame (CAD-style browser): one ARIA tree with a roving tab stop, sections
 * that fold, rows with a context menu and in-place renaming. Arrow keys move between rows, Home
 * and End jump; each row handles its own Enter, F2, Space, Left and Right.
 */
const Roving = createContext<{ current: string; setCurrent: (id: string) => void }>({ current: '', setCurrent: () => undefined });
/** The level of the row whose group the content sits in (a section 1, a folder its own), for a TreeExtra's level. */
const Depth = createContext(1);
/** The level drawn without indent: 1 under section heads, 2 in a section that is a whole tab (no head). */
const Base = createContext(1);

/**
 * The one row of the project panel (UI 2027, A16; concept section 8): structure, parameters and timeline share it.
 * 28 px high, 13 px text, a 16 px icon, rounded inside the panel; hover one step darker, the selection in the
 * accent's quiet fill (target picture), the focus ring inside the row. `group/row` lets its tools show on hover.
 */
export const rowClass =
  'group/row relative mx-1 flex h-row shrink-0 cursor-default items-center gap-2 rounded-md pr-1 text-md outline-none select-none transition-colors focus-visible:focus-ring-inset';

/** A row's fill and weight: selected, or hover only. */
export const rowTone = (selected: boolean): string => (selected ? 'bg-surface-selected font-medium' : 'hover:bg-surface-hover');

/** The type icon at the start of a row; in the accent's text tone while the row is selected. */
export const rowIcon = 'size-icon shrink-0 text-text-muted group-aria-selected/row:text-accent-text';

/** A row tool shown on hover, focus and selection only; it keeps its room, so the name does not jump. */
export const rowTool = 'opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100 group-aria-selected/row:opacity-100 focus-visible:opacity-100';

/** A level's indent: a chevron and its gap per level, from the panel's 12 px edge (with the row's own 4 px margin). */
function useIndent(level: number): { paddingLeft: string } {
  const base = useContext(Base);
  return { paddingLeft: `calc(var(--cs-space-2) + ${String(Math.max(0, level - base))} * var(--cs-space-5))` };
}

/** The chevron of a row that folds: turned down when open. */
export function Chevron({ open }: { open: boolean }) {
  return <IconChevronRight className={`size-icon shrink-0 text-text-subtle transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden />;
}

/** Room of a chevron in a row that has none, so its icon lines up with its neighbours'. */
export function NoChevron() {
  return <span aria-hidden className="w-icon shrink-0" />;
}

/** Kept in the renderer's localStorage: which sections and groups are open. */
function useStored<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? initial : (JSON.parse(stored) as T);
    } catch {
      return initial;
    }
  });
  const set = (next: T) => {
    setValue(next);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Without storage it lasts until the window closes.
    }
  };
  return [value, set];
}

const rows = (tree: Element) => [...tree.querySelectorAll<HTMLElement>('[role="treeitem"]:not([data-extra])')];

/** What a row is called for typeahead: its name, or the text it shows without what is hidden from it (a note's number). */
const nameOf = (row: HTMLElement) =>
  (row.getAttribute('aria-label') ?? [...row.childNodes].map((node) => (node instanceof HTMLElement && node.ariaHidden === 'true' ? '' : node.textContent)).join('')).trim().toLocaleLowerCase();

/** How long typed letters add up to one search (as in the explorer and in React Aria's own lists). */
const TYPEAHEAD_MS = 600;

export function Tree({ label, first, several = false, children, testId }: { label: string; first: string; /** Ctrl adds rows to the selection. */ several?: boolean; children: ReactNode; testId: string }) {
  const [current, setCurrent] = useState(first);
  const typed = useRef({ text: '', at: 0 });
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const from = (event.target as HTMLElement).closest<HTMLElement>('[role="treeitem"]');
    if (!from || event.target !== from || event.defaultPrevented) return;
    const all = rows(event.currentTarget);
    const at = all.indexOf(from);
    // Typeahead: letters jump to the next row whose name starts with them; Space stays the rows' own key.
    if (event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const now = event.timeStamp;
      const text = (now - typed.current.at < TYPEAHEAD_MS ? typed.current.text : '') + event.key.toLocaleLowerCase();
      typed.current = { text, at: now };
      // A new search starts after the focused row, a longer one may stay on it.
      const order = [...all.slice(at + (text.length === 1 ? 1 : 0)), ...all.slice(0, at + (text.length === 1 ? 1 : 0))];
      const match = order.find((row) => nameOf(row).startsWith(text));
      if (match) {
        event.preventDefault();
        match.focus();
      }
      return;
    }
    const to = event.key === 'ArrowDown' ? all[at + 1] : event.key === 'ArrowUp' ? all[at - 1] : event.key === 'Home' ? all[0] : event.key === 'End' ? all.at(-1) : undefined;
    if (!to) return;
    event.preventDefault();
    to.focus();
  };
  // The tab stop falls back to the first row when the row that had it is gone (a tab's tree may have no `first` row).
  const stop = (tree: HTMLDivElement | null) => {
    if (!tree || tree.querySelector(`[data-tree-id="${CSS.escape(current)}"]`)) return;
    const fallback = tree.querySelector(`[data-tree-id="${CSS.escape(first)}"]`) ? first : rows(tree)[0]?.dataset.treeId;
    if (fallback) setCurrent(fallback);
  };
  return (
    <Roving.Provider value={{ current, setCurrent }}>
      {/* The whole tree scrolls as one, the section heads stick on top (decided 2026-12-08); a row reached by the keys stops below them. */}
      <div
        ref={stop}
        role="tree"
        aria-label={label}
        aria-multiselectable={several}
        onKeyDown={onKeyDown}
        className="flex min-h-0 w-full min-w-0 flex-1 scroll-pt-row flex-col overflow-y-auto py-1"
        data-testid={testId}
      >
        {children}
      </div>
    </Roving.Provider>
  );
}

/** Tab stop, focus tracking and the move to the parent row (Left on a closed or leaf row). */
function useRow(id: string) {
  const { current, setCurrent } = useContext(Roving);
  return {
    'data-tree-id': id,
    tabIndex: current === id ? 0 : -1,
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      if (event.target === event.currentTarget) setCurrent(id);
    },
  };
}

function marking(): boolean {
  const { scanMark, scanTool } = useStudio.getState();
  return scanMark !== null || scanTool === 'lasso' || scanTool === 'loose';
}

const toParent = (row: HTMLElement) => row.parentElement?.closest('[role="group"]')?.previousElementSibling as HTMLElement | null | undefined;

/**
 * A folding section: chevron, type icon, name and a count badge; Left and Right fold it. Whether it is open is
 * remembered (decided 2026-11-14). It is as high as its rows and scrolls with the whole tree, its head sticking on top
 * while its rows pass under it (decided 2026-12-08; before, each section scrolled on its own with a divider for its
 * height, and an open parts card left two bodies in sight at 1024 × 640). An empty section starts folded, its head and
 * its 0 only, and opens once it has rows, unless the user opened or closed it: that choice is kept (decided 2026-11-14).
 */
export function TreeSection({
  id,
  icon,
  title,
  label,
  count,
  empty = count === 0,
  meta,
  bare = false,
  children,
  testId,
}: {
  id: string;
  icon: ReactNode;
  title: string;
  /** What a screen reader says for the head, the title with the count ("Bodies (3)"). */
  label: string;
  count: number;
  /** Nothing to show but its hint (default: a count of 0). */
  empty?: boolean;
  meta?: ReactNode;
  /** The section is a whole tab of the project panel (UI 2027, A10): no head, always open, as high as the tab. */
  bare?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  // null: the user has not chosen, so it is open when it has something to show.
  const [chosen, choose] = useStored<boolean | null>(`partbuddy.tree.${id}.open`, null);
  const open = chosen ?? !empty;
  // A choice the default makes anyway is not kept, so a section closed while empty opens with its first row.
  const setOpen = (next: boolean) => {
    choose(next === !empty ? null : next);
  };
  const row = useRow(id);
  const indent = useIndent(1);
  if (bare) {
    return (
      <div role="group" aria-label={label} className="relative min-h-0 flex-1 animate-fade-in overflow-y-auto pb-1" data-testid={testId}>
        {/* Without a head its rows start at the panel's edge, where the structure's section heads do. */}
        <div className="flex min-h-full flex-col" data-testid={testId ? `${testId}-body` : undefined}>
          <Base.Provider value={2}>
            <Depth.Provider value={1}>{children}</Depth.Provider>
          </Base.Provider>
        </div>
      </div>
    );
  }
  return (
    <div className="shrink-0 border-border not-first:mt-1 not-first:border-t not-first:pt-1" data-testid={testId}>
      <div
        {...row}
        role="treeitem"
        aria-level={1}
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ' || (event.key === 'ArrowLeft' && open) || (event.key === 'ArrowRight' && !open)) {
            event.preventDefault();
            setOpen(!open);
          } else if (event.key === 'ArrowRight' && open) {
            event.preventDefault();
            (event.currentTarget.nextElementSibling?.querySelector('[role="treeitem"]:not([data-extra])') as HTMLElement | null)?.focus();
          }
        }}
        style={indent}
        // Sticks on top of the tree: the panel's fill under it reaches the panel's edges and the tree's top padding, so
        // passing rows do not show beside or above it; its own hover tone stays rounded inside the row, as on every row.
        className={`${rowClass.replace('relative', 'sticky top-0 z-10')} font-semibold text-text before:absolute before:-inset-x-1 before:-top-1 before:bottom-0 before:-z-20 before:bg-surface after:absolute after:inset-0 after:-z-10 after:rounded-md after:transition-colors hover:after:bg-surface-hover active:after:bg-surface-pressed [container-type:scroll-state]`}
      >
        {/* A line under the head only while rows pass under it, so a cut-off card does not seem to hang from it. */}
        <span aria-hidden className="pointer-events-none absolute -inset-x-1 -bottom-px h-px bg-border opacity-0 [@container_scroll-state(stuck:top)]:opacity-100" />
        <Chevron open={open} />
        <span className="inline-flex shrink-0 text-text-muted">{icon}</span>
        <span className="min-w-0 flex-1 truncate">
          {title}
          <span className="sr-only">{label.slice(title.length)}</span>
        </span>
        {meta}
        {/* The right column holds the count, as it holds a value or a state in the other rows. */}
        <span className="shrink-0 pr-1 text-sm font-normal text-text-subtle tabular-nums" aria-hidden>
          {count}
        </span>
      </div>
      {open ? (
        <div role="group" className="animate-fade-in pb-1" data-testid={testId ? `${testId}-body` : undefined}>
          <Depth.Provider value={1}>{children}</Depth.Provider>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A group of rows inside a section (the parameters' groups, their computed values): a row with a chevron, the
 * name and a count, its rows one level deeper. Right and Left open and close it, Enter and Space too; whether
 * it is open is remembered by `id`.
 */
export function TreeFolder({
  id,
  title,
  count,
  level = 2,
  initiallyOpen = true,
  children,
  testId,
}: {
  id: string;
  title: string;
  count: number;
  level?: number;
  initiallyOpen?: boolean;
  children: ReactNode;
  testId?: string;
}) {
  const [open, setOpen] = useStored(`partbuddy.tree.${id}.open`, initiallyOpen);
  const row = useRow(id);
  const indent = useIndent(level);
  return (
    <div data-testid={testId} data-group={title}>
      <div
        {...row}
        role="treeitem"
        aria-level={level}
        aria-expanded={open}
        aria-selected={false}
        onClick={() => {
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          if (event.key === 'Enter' || event.key === ' ' || (event.key === 'ArrowLeft' && open) || (event.key === 'ArrowRight' && !open)) {
            event.preventDefault();
            setOpen(!open);
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            (event.currentTarget.nextElementSibling?.querySelector('[role="treeitem"]:not([data-extra])') as HTMLElement | null)?.focus();
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            toParent(event.currentTarget)?.focus();
          }
        }}
        style={indent}
        className={`${rowClass} ${rowTone(false)} font-medium text-text-muted`}
      >
        <Chevron open={open} />
        {open ? <IconFolderOpen className={rowIcon} aria-hidden /> : <IconFolder className={rowIcon} aria-hidden />}
        <span className="min-w-0 flex-1 truncate">
          {title}
          <span className="sr-only">{` (${String(count)})`}</span>
        </span>
        <span className="shrink-0 pr-1 text-sm font-normal text-text-subtle tabular-nums" aria-hidden>
          {count}
        </span>
      </div>
      {open ? (
        <div role="group">
          <Depth.Provider value={level}>{children}</Depth.Provider>
        </div>
      ) : null}
    </div>
  );
}

/** An empty section: icon, one short line and one action. */
export function TreeEmpty({ icon, text, action }: { icon: ReactNode; text: string; action?: { label: string; icon: ReactNode; onPress: () => void; testId: string } }) {
  return (
    <TreeExtra className="relative mx-3 mt-1 mb-2 grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-hairline rounded-md border border-dashed border-border bg-surface px-2 py-2 text-sm text-text-muted">
      <span className="inline-flex text-text-subtle">{icon}</span>
      <span className="min-w-0">{text}</span>
      {action ? (
        <AriaButton
          onPress={action.onPress}
          className={`col-start-2 -ml-1 inline-flex h-control-sm items-center gap-1 justify-self-start rounded-sm px-1 font-medium text-accent-text hover:bg-accent-subtle pressed:bg-surface-pressed ${pressable}`}
          data-testid={action.testId}
        >
          {action.icon}
          {action.label}
        </AriaButton>
      ) : null}
    </TreeExtra>
  );
}

/**
 * Content under a row that is not a row itself (an empty state, the parts details, a note's
 * actions): a tree may only hold rows, so it is one, left out of the arrow keys and reached with Tab.
 */
export function TreeExtra({ className, children, testId, level, indent = false }: { className?: string; children: ReactNode; testId?: string; level?: number; indent?: boolean | 'text' }) {
  const depth = useContext(Depth);
  // `indent`: starts after the chevron of the row one level up, where its icon is, so it reads as that row's content;
  // `'text'` for a row without a chevron, where its text starts.
  const inset = useIndent((level ?? depth + 1) - 1);
  const slot = indent === 'text' ? '' : ' + var(--cs-size-icon) + var(--cs-space-2)';
  return (
    <div
      role="treeitem"
      aria-level={level ?? depth + 1}
      aria-selected={false}
      data-extra
      className={className}
      style={indent ? { marginLeft: `calc(${inset.paddingLeft} + var(--cs-space-1)${slot})` } : undefined}
      data-testid={testId}
    >
      {children}
    </div>
  );
}

export interface TreeAction {
  id: string;
  label: string;
  icon: ReactNode;
  /** The section of the context menu it sits in (UI 2027 concept, section 7). */
  group: MenuGroup;
  /** The command of the register whose keys the row shows. */
  command?: CommandId;
  /** In the symbol row on top of the menu instead of the list (UI 2027 concept, section 7). */
  tool?: boolean;
  /** Why it cannot run now. */
  reason?: string | undefined;
  danger?: boolean;
  onAction: () => void;
}

/**
 * One row: click selects, double-click runs `onOpen`, Enter selects (or `onEnter`), F2 renames,
 * Space toggles visibility, Right and Left open and close the row's details. The context menu
 * (right click, the menu key or Shift+F10) lists `actions`.
 */
export function TreeItem({
  id,
  label,
  selected,
  dimmed,
  expanded,
  onExpand,
  onSelect,
  onOpen,
  onEnter,
  onSpace,
  onRename,
  rename,
  actions,
  menuHead,
  commands,
  tip,
  lead,
  children,
  testId,
  data,
  level = 2,
  className = '',
}: {
  id: string;
  /** The row's name; without one, its visible text names it (WCAG 2.5.3: the name contains what is shown). */
  label?: string;
  selected?: boolean;
  dimmed?: boolean;
  expanded?: boolean;
  onExpand?: (open: boolean) => void;
  /** `adding`: Ctrl was held, in a tree that takes several. */
  onSelect?: (adding: boolean) => void;
  onOpen?: () => void;
  onEnter?: () => void;
  onSpace?: () => void;
  /** Starts renaming in place (F2 and the menu); `rename` then holds the field. */
  onRename?: () => void;
  rename?: ReactNode;
  actions?: TreeAction[];
  /** The head of its context menu: the name and the kind, as the timeline's steps have (UI 2027, A16). */
  menuHead?: string;
  /** Letter keys of the register that act on this row (H hides, I isolates: B8); they win over the tree's typeahead. */
  commands?: Partial<Record<CommandId, () => void>>;
  /**
   * More about the row (a parameter's note, formula and range) in the house tooltip, on hover and focus (A16); null while
   * the row is typed in: its Esc must reach the field, not close the tooltip (the row keeps its place in the tree).
   */
  tip?: ReactNode;
  /** Before the icon, in the chevron's place: the row's own chevron, or `NoChevron` to line up with rows that have one. */
  lead?: ReactNode;
  children: ReactNode;
  testId?: string;
  data?: Record<string, string | boolean>;
  /** Deeper inside a group (TreeFolder). */
  level?: number;
  className?: string;
}) {
  const row = useRow(id);
  const indent = useIndent(level);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useContextMenu(ref);
  const title = useMenuGroupTitle();
  const dataAttributes = Object.fromEntries(Object.entries(data ?? {}).map(([key, value]) => [`data-${key}`, String(value)]));
  // A plain letter whose command acts on this row: the row runs it for itself, not for what the view has picked.
  const own = (event: KeyboardEvent<HTMLDivElement>) =>
    event.ctrlKey || event.altKey || event.metaKey
      ? undefined
      : Object.entries(commands ?? {}).find(([id]) => commandKeys(id as CommandId)?.join('+') === event.key.toLowerCase())?.[1];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const handled = (run: (() => void) | undefined) => {
      if (!run) return;
      event.preventDefault();
      run();
    };
    if (event.key === 'Enter') handled(onEnter ?? (onSelect && (() => onSelect(event.ctrlKey || event.metaKey))));
    else if (event.key === 'F2') handled(onRename);
    // Delete runs the row's own delete (W4), as its menu row would; not while that says why it cannot. While places of a
    // scan are being marked to go, the key takes those (`scan.cut`), not the scan itself.
    else if (event.key === 'Delete' && !event.repeat && !marking() && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) handled(actions?.find((action) => action.command === 'tree.delete' && action.reason === undefined)?.onAction);
    else if (event.key === ' ') handled(onSpace);
    else if (event.key === 'ArrowRight' && expanded === false) handled(() => onExpand?.(true));
    else if (event.key === 'ArrowLeft' && expanded === true) handled(() => onExpand?.(false));
    else if (event.key === 'ArrowLeft') handled(() => toParent(event.currentTarget)?.focus());
    else if (own(event)) handled(own(event));
    else if (actions?.length) menu.onKeyDown(event);
  };
  const item = (
    <div
      {...row}
      {...dataAttributes}
      ref={ref}
      role="treeitem"
      aria-level={level}
      {...(label === undefined ? {} : { 'aria-label': label })}
      aria-selected={selected ?? false}
      {...(expanded === undefined ? {} : { 'aria-expanded': expanded })}
      // React passes events up through portals: a click in the popover of a row's tool is not one on the row.
      onClick={(event) => {
        if (event.detail <= 1 && event.currentTarget.contains(event.target as Node)) onSelect?.(event.ctrlKey || event.metaKey);
      }}
      onDoubleClick={(event) => {
        if (event.currentTarget.contains(event.target as Node)) onOpen?.();
      }}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => {
        if (!actions?.length) return;
        // A row among the picked ones keeps them all: its colour goes to each.
        if (!selected) onSelect?.(false);
        menu.onContextMenu(event);
      }}
      style={indent}
      className={`${rowClass} ${rowTone(selected ?? false)} ${dimmed ? 'text-text-subtle' : 'text-text'} ${className}`}
      data-testid={testId}
    >
      {lead}
      {rename ?? children}
    </div>
  );
  return (
    <>
      {tip !== undefined ? (
        <Tip label={<span className="whitespace-pre-line">{tip}</span>} placement="right" isDisabled={!tip}>
          <Focusable>{item}</Focusable>
        </Tip>
      ) : (
        item
      )}
      {actions?.length ? (
        <ContextMenu
          menu={menu}
          triggerRef={ref}
          label={label ?? id}
          tools={actions.filter((action) => action.tool).map((action) => ({ id: action.id, label: action.label, icon: action.icon, command: action.command, reason: action.reason, onAction: action.onAction, testId: `tree-tool-${action.id}` }))}
          head={menuHead ? <MenuHead title={menuHead} /> : undefined}
          testId="tree-menu"
        >
          {/* The list does not repeat the symbol row, as in the view's menu (B8 review: it fits at 1024 × 640 without scrolling). */}
          {MENU_GROUPS.filter((group) => actions.some((action) => action.group === group && !action.tool)).map((group) => (
            <MenuSection key={group} heading={title(group)}>
              {actions
                .filter((action) => action.group === group && !action.tool)
                .map((action) => (
                  <MenuItem
                    key={action.id}
                    id={action.id}
                    icon={action.icon}
                    label={action.label}
                    command={action.command}
                    reason={action.reason}
                    danger={action.danger ?? group === 'danger'}
                    onAction={action.onAction}
                  />
                ))}
            </MenuSection>
          ))}
        </ContextMenu>
      ) : null}
    </>
  );
}

/**
 * The name field of a row being renamed: Enter and leaving the field keep the name, as in the explorer (audit SH-409),
 * Escape cancels; the focus goes back to the row.
 */
export function RenameField({ name, label, onDone }: { name: string; label: string; onDone: (name: string | null) => void }) {
  // Enter or Escape ends it once; the blur of the field going away must not end it again.
  const settled = useRef(false);
  const finish = (input: HTMLInputElement, keep: boolean, back: boolean) => {
    if (settled.current) return;
    settled.current = true;
    const next = input.value.trim();
    const row = input.closest<HTMLElement>('[role="treeitem"]');
    onDone(keep && next && next !== name ? next : null);
    if (back) row?.focus();
  };
  return (
    <input
      aria-label={label}
      defaultValue={name}
      // renaming starts in the field, as in every file browser
      autoFocus
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter' || event.key === 'Escape') {
          event.preventDefault();
          finish(event.currentTarget, event.key === 'Enter', true);
        }
      }}
      onBlur={(event) => {
        finish(event.currentTarget, true, false);
      }}
      onClick={(event) => {
        event.stopPropagation();
      }}
      className={`h-control-sm min-w-0 flex-1 px-1 text-md ${fieldBox}`}
      data-testid="tree-rename"
    />
  );
}
