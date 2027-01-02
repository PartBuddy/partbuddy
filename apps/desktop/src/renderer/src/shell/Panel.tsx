import { IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconLayoutSidebarRightCollapse, IconLayoutSidebarRightExpand } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '../ui/Button';
import { ChatResizer } from './ChatResizer';
import { maxPanelWidth, PANEL_WIDTHS, useLayout, useShownLayout, type PanelId } from './layout';

export interface RailItem {
  id: string;
  label: string;
  icon: ReactNode;
  /** The view the panel opens at: marked on the rail. */
  active?: boolean;
  onPress: () => void;
}

/**
 * A side panel of the work area (UI 2027 concept, section 3): its name and a fold button on top, the content, and
 * a divider on its inner edge to drag (double-click: standard width). Folded, it is a 48 px rail with the unfold
 * button and its views as icons, each of which unfolds it there; the content stays mounted, hidden. Both are F6 regions.
 */
export function Panel({ id, title, rail, railExtra, actions, cover, children }: { id: PanelId; title: string; rail: RailItem[]; railExtra?: ReactNode; actions?: ReactNode; /** Shown in place of the head and the content, which stay mounted. */ cover?: ReactNode; children: ReactNode }) {
  const { t } = useTranslation();
  const { shown, windowWidth } = useShownLayout();
  const setOpen = useLayout((s) => s.setOpen);
  const setWidth = useLayout((s) => s.setWidth);
  const use = useLayout((s) => s.use);
  const left = id === 'project';
  const command = left ? 'layout.toggleProject' : 'layout.toggleAssistant';
  const side = left ? 'border-r' : 'border-l';
  const { open, width } = shown[id];

  const folded = open ? null : (
    <nav
      data-region={id}
      tabIndex={-1}
      aria-label={title}
      className={`flex w-rail shrink-0 flex-col items-center gap-1 ${side} border-border bg-surface py-2 outline-none focus-visible:focus-ring-inset`}
      data-testid={`${id}-rail`}
    >
      <IconButton
        command={command}
        label={t(`layout.${id}Expand`)}
        size="md"
        tooltipPlacement={left ? 'right' : 'left'}
        onPress={() => {
          setOpen(id, true, windowWidth);
        }}
        data-testid={`${id}-expand`}
      >
        {left ? <IconLayoutSidebarLeftExpand className="size-icon" aria-hidden /> : <IconLayoutSidebarRightExpand className="size-icon" aria-hidden />}
      </IconButton>
      {rail.length > 0 ? <span aria-hidden className="my-1 h-hairline w-5 bg-border" /> : null}
      {rail.map((item) => (
        <IconButton
          key={item.id}
          label={item.label}
          size="md"
          tooltipPlacement={left ? 'right' : 'left'}
          onPress={() => {
            item.onPress();
            setOpen(id, true, windowWidth);
          }}
          className={item.active ? 'bg-accent-subtle text-accent-text!' : ''}
          data-active={item.active === true}
          data-testid={`${id}-rail-${item.id}`}
        >
          {item.icon}
        </IconButton>
      ))}
      {railExtra}
    </nav>
  );

  // Folded, the content stays mounted but hidden: a draft, a scroll position and open sections survive.
  return (
    <>
      {folded}
      <section
        hidden={!open}
        data-region={open ? id : undefined}
        tabIndex={-1}
        aria-labelledby={`${id}-title`}
        style={{ width }}
        // Working in a panel makes it the one that stays open when the window gets narrow.
        onFocus={() => {
          use(id);
        }}
        onPointerDown={() => {
          use(id);
        }}
        className={`relative flex min-h-0 shrink-0 flex-col ${side} border-border bg-surface outline-none focus-visible:focus-ring-inset`}
        data-testid={`panel-${id}`}
        data-width={width}
      >
        {cover}
        <div className={cover ? 'hidden' : 'contents'}>
        <header className="flex h-titlebar shrink-0 items-center gap-1 pr-2 pl-3">
          <h2 id={`${id}-title`} className="min-w-0 flex-1 truncate font-display text-lg font-semibold text-text">
            {title}
          </h2>
          {actions}
          {/* Its own actions apart from folding the panel (W3 review). */}
          {actions ? <span aria-hidden className="mx-1 h-4 w-hairline bg-border" /> : null}
          <IconButton
            command={command}
            label={t(`layout.${id}Collapse`)}
            size="md"
            tooltipPlacement="bottom"
            onPress={() => {
              setOpen(id, false, windowWidth);
            }}
            data-testid={`${id}-collapse`}
          >
            {left ? <IconLayoutSidebarLeftCollapse className="size-icon" aria-hidden /> : <IconLayoutSidebarRightCollapse className="size-icon" aria-hidden />}
          </IconButton>
        </header>
        {children}
        </div>
        {open ? (
          <ChatResizer
            edge={left ? 'right' : 'left'}
            width={width}
            min={PANEL_WIDTHS[id].min}
            max={maxPanelWidth(id, shown, windowWidth)}
            standard={PANEL_WIDTHS[id].standard}
            onChange={(next) => {
              setWidth(id, Math.min(next, maxPanelWidth(id, shown, windowWidth)));
            }}
            label={left ? t('layout.projectResize') : t('assistant.resize')}
            testId={left ? 'project-resizer' : 'chat-resizer'}
          />
        ) : null}
      </section>
    </>
  );
}
