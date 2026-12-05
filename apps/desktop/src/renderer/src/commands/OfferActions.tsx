import { useTranslation } from 'react-i18next';
import { Button as AriaButton } from 'react-aria-components';

import { Button } from '../ui/Button';
import { tipTextClass } from '../ui/Tooltip';
import { offerKey, offers } from './offers';
import { commandState } from './useCommand';
import { useOfferLabel, useOfferState, useRunOffer } from './useOffers';

/**
 * The offers of the empty work area (two buttons, the first primary) and of the status bar (one text link), from the
 * one offer model (UI 2027, A9). Nothing shows when nothing helps now.
 */
export function OfferActions({ place }: { place: 'empty' | 'status' }) {
  const { t } = useTranslation();
  const state = useOfferState();
  const run = useRunOffer(state.findingList);
  const label = useOfferLabel(state.findings);
  const list = offers(state, place, (id) => commandState(id) === true);
  if (list.length === 0) return null;
  if (place === 'status') {
    const [offer] = list;
    if (!offer) return null;
    return (
      <AriaButton
        onPress={() => {
          void run(offer);
        }}
        aria-label={t('status.offer', { action: label(offer) })}
        className={`shrink-0 text-xs text-accent-text hover:underline ${tipTextClass}`}
        data-testid="status-offer"
        data-offer={offerKey(offer)}
      >
        {label(offer)}
      </AriaButton>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-2" data-testid="empty-offers">
      {list.map((offer, index) => (
        <Button
          key={offerKey(offer)}
          variant={index === 0 ? 'primary' : 'secondary'}
          onPress={() => {
            void run(offer);
          }}
          data-testid={`empty-offer-${offerKey(offer)}`}
        >
          {label(offer)}
        </Button>
      ))}
    </div>
  );
}
