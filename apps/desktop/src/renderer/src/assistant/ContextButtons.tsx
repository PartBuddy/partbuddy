import { IconArrowUpRight, IconDownload, IconPrinter, IconSparkles, IconTool, IconTransform } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { useOfferLabel, useOfferState, useRunOffer } from '../commands/useOffers';
import { pressable } from '../ui/Button';
import { contextButtons } from './contextRules';

const ICONS = { repair: IconTool, convert: IconTransform, ask: IconSparkles, slicer: IconPrinter, export: IconDownload, suggest: IconArrowUpRight } as const;

/**
 * The next steps that help now, above the chat's input (Manuel, 2026-12-04): a mesh to convert, an open part to repair,
 * findings to fix, sizes to name, a green part to print. Work for the assistant only fills the input (`ask`).
 */
export function ContextButtons({ hidden, ask, suggestion }: { hidden: boolean; ask: (text: string) => void; suggestion: string | null }) {
  const { t } = useTranslation();
  const state = useOfferState(suggestion);
  const run = useRunOffer(state.findingList, ask);
  const label = useOfferLabel(state.findings);
  /** The repair or conversion that runs: its button spins, the others wait. */
  const [working, setWorking] = useState<string | null>(null);
  const buttons = contextButtons(state);
  if (hidden || buttons.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1 px-1" role="group" aria-label={t('assistant.context.title')} data-testid="context-buttons">
      {buttons.map((button) => {
        const Icon = ICONS[button.kind];
        return (
          <AriaButton
            key={button.kind === 'ask' ? button.ask : button.kind}
            isDisabled={working !== null && working !== button.kind}
            isPending={working === button.kind}
            onPress={() => {
              if (button.kind !== 'repair' && button.kind !== 'convert') {
                void run(button);
                return;
              }
              setWorking(button.kind);
              void run(button).finally(() => {
                setWorking(null);
              });
            }}
            className={`inline-flex max-w-full min-w-0 items-center gap-1 rounded-full border border-border bg-surface px-2 py-1 text-xs text-text hover:border-border-strong hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`}
            data-testid={`context-${button.kind === 'ask' ? button.ask : button.kind}`}
          >
            <Icon className={`size-icon-sm shrink-0 ${button.kind === 'ask' || button.kind === 'suggest' ? 'text-accent' : 'text-text-subtle'}`} aria-hidden />
            <span className="truncate">{label(button)}</span>
          </AriaButton>
        );
      })}
    </div>
  );
}
