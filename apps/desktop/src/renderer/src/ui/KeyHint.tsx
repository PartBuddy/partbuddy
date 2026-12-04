import { useTranslation } from 'react-i18next';

import { commandKeys, keyLabel, type CommandId } from '../commands/registry';

const caps = {
  sm: 'h-4 min-w-4 px-1 text-xs leading-none',
  md: 'h-control-sm min-w-control-sm px-1 text-sm shadow-1',
} as const;

export interface KeyHintProps {
  /** A command of the register; its first key combination is shown. */
  command?: CommandId | undefined;
  /** Or the tokens of a combination as the register writes them (`['ctrl', 'z']`). */
  keys?: readonly string[] | undefined;
  /** `sm` in tooltips and menus, `md` in the shortcut overview. */
  size?: keyof typeof caps;
  className?: string;
}

/**
 * A key combination as key caps ("Strg" "Z"), in the interface font with even digits (UI 2027 concept, section 11).
 * Renders nothing for a command without keys.
 */
export function KeyHint({ command, keys, size = 'sm', className }: KeyHintProps) {
  const { t } = useTranslation();
  const combo = keys ?? (command ? commandKeys(command) : undefined);
  if (!combo?.length) return null;
  return (
    <kbd className={`inline-flex items-center gap-1 font-sans ${className ?? ''}`}>
      {combo.map((key) => (
        <kbd key={key} className={`inline-flex items-center justify-center rounded-sm border border-border-strong bg-surface-sunken font-sans text-text tabular-nums ${caps[size]}`}>
          {keyLabel(key, (name, options) => t(name, options))}
        </kbd>
      ))}
    </kbd>
  );
}
