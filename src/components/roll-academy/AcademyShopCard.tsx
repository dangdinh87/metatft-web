import type { CSSProperties } from 'react';
import { COST_HUES, champById, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { StarUpPreview } from '../../lib/roll-academy/inventory';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { AcademyArtwork, artworkStyle } from './AcademyArtwork';
import { AcademyCostPill } from './academy-display';

/** Cost tint variables for a card: the colour wash and the solid pill both read them. */
export const offerStyle = (id: string, cost: AcademyChampion['cost']) =>
  ({ ...artworkStyle(id, cost), '--cost-rgb': COST_HUES[cost].rgb } as CSSProperties);

export function offerAriaLabel(label: string, cost: number, preview: StarUpPreview | null) {
  const base = `${label} · ${cost} ${tx('gold', 'vàng')}`;
  if (!preview) return base;
  return `${base} · ${preview.completes
    ? tx('buying makes a {n}-star', 'mua sẽ lên {n} sao', { n: preview.stars })
    : tx('{n}/3 copies', '{n}/3 bản', { n: preview.held })}`;
}

/** Everything painted on a shop card, shared by the live card and the card that is leaving on a roll. */
export function OfferFace({ rules, id, cost, label, preview }: {
  rules: AcademyRules;
  id: string;
  cost: AcademyChampion['cost'];
  label: string;
  preview?: StarUpPreview | null;
}) {
  const { locName } = useLanguage();
  const traits = (champById.get(id)?.traits ?? []).map(name => {
    const def = traitByName.get(name);
    return { key: name, icon: def?.icon, text: def ? locName(def) : name };
  });
  return <>
    <AcademyArtwork rules={rules} id={id} cost={cost} type="shop" />
    <span className="ra2-offer-wash" aria-hidden="true" />
    {preview && <span className="ra2-offer-owned" data-completes={preview.completes} aria-hidden="true"
      title={preview.completes ? tx('Buying this makes a {n}-star', 'Mua sẽ lên {n} sao', { n: preview.stars }) : tx('Copies toward a 2-star', 'Bản đang gom lên 2 sao')}>
      {preview.completes ? '★'.repeat(preview.stars) : `${preview.held}/3`}
    </span>}
    <span className="ra2-offer-info">
      <span className="ra2-offer-traits">{traits.map(trait => <span key={trait.key} className="ra2-offer-trait">
        {trait.icon && <img src={trait.icon} alt="" draggable={false} />}<span>{trait.text}</span>
      </span>)}</span>
      <span className="ra2-offer-label"><b>{label}</b><AcademyCostPill cost={cost} /></span>
    </span>
  </>;
}
