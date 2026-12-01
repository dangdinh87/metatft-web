import type { CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { StarUpPreview } from '../../lib/roll-academy/inventory';
import type { AcademyChampion, AcademyRules, ShopOffer } from '../../lib/roll-academy/types';
import { costStyle } from './AcademyArtwork';
import { OfferFace, offerAriaLabel } from './AcademyShopCard';
import { useCardTilt } from './academy-motion';

const SkipIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M6 6l8 6-8 6z" /><path d="M18 6v12" />
</svg>;
const SkippedIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M5 12.5l4.5 4.5L19 7.5" />
</svg>;

/**
 * One shop position: a cost-framed card that leans toward the pointer. The whole card is the buy button; the
 * skip button (a deliberate pass, scored in reaction mode) sits top right and shows on hover.
 */
export function ShopSlot({ rules, index, offer, champion, label, gold, highlighted, purchased, preview, blocked, disabled, motion, onBuy, onSkip }: {
  rules: AcademyRules;
  index: number;
  offer: ShopOffer | null;
  champion: AcademyChampion | undefined;
  label: string;
  gold: number;
  highlighted: boolean;
  purchased: boolean;
  preview: StarUpPreview | null;
  /** The bench has no room for this unit. */
  blocked: boolean;
  disabled: boolean;
  motion: boolean;
  onBuy: () => void;
  onSkip: () => void;
}) {
  const tilt = useCardTilt(motion);
  const empty = !offer || !champion;
  return <div className="ra2-offer" data-highlight={highlighted} data-empty={empty} data-purchased={purchased} style={{ '--i': index } as CSSProperties}>
    {empty
      ? <span className="ra2-offer-empty">{purchased ? tx('Purchased', 'Đã mua') : tx('Empty', 'Trống')}</span>
      : <div className="ra2-card" data-cost={champion.cost} data-disabled={disabled || undefined} style={costStyle(champion.cost)} {...tilt}>
        <button type="button" className="ra2-card-face ra2-offer-buy" data-shop-buy={index}
          data-unaffordable={gold < champion.cost} data-blocked={blocked}
          disabled={disabled} aria-label={offerAriaLabel(label, champion.cost, preview)} onClick={onBuy}>
          <OfferFace rules={rules} id={champion.id} cost={champion.cost} label={label} preview={preview} />
        </button>
        <button type="button" className="ra2-skip" disabled={disabled} aria-pressed={offer.skipped}
          aria-label={tx('Skip {name}', 'Bỏ qua {name}', { name: label })} onClick={onSkip}>
          {offer.skipped ? <SkippedIcon /> : <SkipIcon />}
        </button>
      </div>}
  </div>;
}
