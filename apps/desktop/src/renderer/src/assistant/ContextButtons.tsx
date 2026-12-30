import { IconDownload, IconLoader2, IconPrinter, IconSparkles, IconTool, IconTransform } from '@tabler/icons-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';
import { useOfferLabel, useOfferState, useRunOffer } from '../commands/useOffers';
import { lockedProps, pressable } from '../ui/Button';
import { Tip } from '../ui/Tooltip';
import { contextButtons } from './contextRules';

/** What PartBuddy does itself has the action's icon; work for the assistant (ask, its suggestion) the assistant's. */
const ICONS = { repair: IconTool, convert: IconTransform, ask: IconSparkles, slicer: IconPrinter, export: IconDownload, suggest: IconSparkles } as const;

/** One offer a row, as in the click dummy's offer bar: 32 px, a neutral contour, the icon, the words cut with the whole in the tooltip. */
const row = `flex h-control-lg min-w-0 items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-md text-text hover:border-border-hover hover:bg-surface-hover pressed:bg-surface-pressed ${pressable}`;

/**
 * The next steps that help now, above the chat's input (Manuel, 2026-12-04; UI 2027 A15b, target picture
 * `arbeitsbereich`): a mesh to convert, an open part to repair, findings to fix, sizes to name, a green part to print,
 * the assistant's suggestion last. Work for the assistant only fills the input (`ask`), and its tooltip says so (AS-218).
 */
export function ContextButtons({ hidden, ask, suggestion }: { hidden: boolean; ask: (text: string) => void; suggestion: string | null }) {
  const { t } = useTranslation();
  const state = useOfferState(suggestion);
  const run = useRunOffer(state.findingList, ask);
  const label = useOfferLabel(state.findings);
  /** The repair or conversion that runs: its row spins, the others wait. */
  const [working, setWorking] = useState<string | null>(null);
  const buttons = contextButtons(state);
  if (hidden || buttons.length === 0) return null;

  return (
    <div className="flex flex-col gap-1" role="group" aria-label={t('assistant.context.title')} data-testid="context-buttons">
      {buttons.map((button) => {
        const fills = button.kind === 'ask' || button.kind === 'suggest';
        const Icon = working === button.kind ? IconLoader2 : ICONS[button.kind];
        const words = label(button);
        return (
          <Tip
            key={button.kind === 'ask' ? button.ask : button.kind}
            // While a repair runs the others wait, and say why (review A15b).
            reason={working !== null && working !== button.kind ? t('reasons.waitForAction') : undefined}
            label={
              <>
                {words}
                {fills ? <span className="block text-text-muted">{t('assistant.context.fills')}</span> : null}
              </>
            }
          >
            <AriaButton
              {...lockedProps(t('reasons.waitForAction'), working !== null && working !== button.kind)}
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
              className={`${row} aria-disabled:cursor-not-allowed aria-disabled:text-text-disabled`}
              data-testid={`context-${button.kind === 'ask' ? button.ask : button.kind}`}
            >
              <Icon className={`size-icon shrink-0 ${working === button.kind ? 'animate-spin motion-reduce:animate-none' : ''} ${fills ? 'text-accent-text' : 'text-text-muted'}`} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{words}</span>
            </AriaButton>
          </Tip>
        );
      })}
    </div>
  );
}
