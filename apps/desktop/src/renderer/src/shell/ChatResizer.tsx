import { useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { TextTip } from '../ui/Tooltip';

const KEY_STEP = 16;

/**
 * Where a panel's handle lies across its edge (UI 2027, A10): 24 px wide to grab (WCAG 2.5.8), mostly over the view
 * on the project panel's side, so the tree's scroll bar stays free (the view has no controls along its left edge);
 * half and half at the chat, whose text keeps a 12 px margin as the view's controls on the right do.
 */
const ZONE: Record<'left' | 'right', CSSProperties> = {
  left: { left: 'calc(-1 * var(--cs-space-3))' },
  right: { right: 'calc(var(--cs-space-1) - var(--cs-layout-splitter))' },
};

/**
 * The handle on a panel's inner edge: drag it, use the arrow keys (Shift for bigger steps), Home
 * and End, or double-click to go back to the standard width. A window splitter in the WAI-ARIA
 * sense: a focusable separator with its value. On the chat (`edge` left) moving left widens it;
 * on the structure panel (`edge` right) moving right does.
 */
export function ChatResizer({
  width,
  max,
  onChange,
  edge = 'left',
  min,
  standard,
  label,
  hint,
  testId = 'chat-resizer',
}: {
  width: number;
  max: number;
  onChange: (width: number) => void;
  edge?: 'left' | 'right';
  min: number;
  standard: number;
  label?: string;
  hint?: string;
  testId?: string;
}) {
  const { t } = useTranslation();
  const grow = edge === 'left' ? -1 : 1;
  const drag = useRef<{ x: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  return (
    // Beside a panel's divider, where the window has room.
    <TextTip label={hint ?? t('assistant.resizeHint')} placement={edge}>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={label ?? t('assistant.resize')}
        aria-valuenow={width}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        data-testid={testId}
        style={ZONE[edge]}
        className={`group absolute inset-y-0 w-splitter cursor-col-resize ${edge === 'left' ? 'justify-center' : 'justify-start pl-1'} z-10 flex touch-none outline-none ${dragging ? 'bg-accent-subtle' : ''}`}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, width };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          if (drag.current) onChange(drag.current.width + grow * (event.clientX - drag.current.x));
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onDoubleClick={() => {
          onChange(standard);
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? KEY_STEP * 4 : KEY_STEP;
          if (event.key === 'ArrowLeft') onChange(width - grow * step);
          else if (event.key === 'ArrowRight') onChange(width + grow * step);
          else if (event.key === 'Home') onChange(min);
          else if (event.key === 'End') onChange(max);
          else if (event.key === 'Enter') onChange(standard);
          else return;
          event.preventDefault();
        }}
      >
        <span
          aria-hidden
          className={`h-full rounded-full transition-[width,background-color] ${edge === 'right' ? '-translate-x-1/2' : ''} ${dragging ? 'w-1 bg-accent' : 'w-px bg-transparent group-hover:w-1 group-hover:bg-accent group-focus-visible:w-1 group-focus-visible:bg-accent'}`}
        />
      </div>
    </TextTip>
  );
}
