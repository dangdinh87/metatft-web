import { champById, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getAcademyAsset } from '../../lib/roll-academy/academy-assets';
import type { StarUpPreview } from '../../lib/roll-academy/inventory';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { AcademyArtwork, AcademyAssetImage, artworkStyle } from './AcademyArtwork';
import { AcademyPlateCost, AcademyStars } from './academy-display';

/** Cost variables for a card: the frame reads `--cost-rgb`, the art tint reads `--rarity`. */
export const offerStyle = artworkStyle;

export function offerAriaLabel(label: string, cost: number, preview: StarUpPreview | null) {
  const base = `${label} · ${cost} ${tx('gold', 'vàng')}`;
  if (!preview) return base;
  return `${base} · ${preview.completes
    ? tx('buying makes a {n}-star', 'mua sẽ lên {n} sao', { n: preview.stars })
    : tx('{n}/3 copies', '{n}/3 bản', { n: preview.held })}`;
}

/**
 * Everything painted inside a shop card's frame: art with trait chips over its bottom edge, the star-up hint,
 * and the dark name plate (name left, gold cost right). Shared by the live card and the card leaving on a roll.
 */
export function OfferFace({ rules, id, cost, label, preview }: {
  rules: AcademyRules;
  id: string;
  cost: AcademyChampion['cost'];
  label: string;
  preview?: StarUpPreview | null;
}) {
  const { locName } = useLanguage();
  const traits = (champById.get(id)?.traits ?? []).map(key => {
    const def = traitByName.get(key);
    const official = def && getAcademyAsset(rules.setNumber, rules.patch, def.apiName, 'trait')?.url;
    return { key, icon: official ?? def?.icon, text: def ? locName(def) : key };
  });
  return <>
    <span className="ra2-card-art" aria-hidden="true">
      <AcademyArtwork rules={rules} id={id} cost={cost} type="shop" />
      <span className="ra2-offer-wash" />
      <span className="ra2-offer-sheen" />
    </span>
    {preview && <span className="ra2-offer-owned" data-completes={preview.completes} aria-hidden="true"
      title={preview.completes ? tx('Buying this makes a {n}-star', 'Mua sẽ lên {n} sao', { n: preview.stars }) : tx('Copies toward a 2-star', 'Bản đang gom lên 2 sao')}>
      {preview.completes ? <><AcademyStars count={preview.stars} /><span>{tx('on buy', 'khi mua')}</span></> : `${preview.held}/3`}
    </span>}
    <span className="ra2-offer-traits" aria-hidden="true" data-count={traits.length}>{traits.map(trait => <span key={trait.key} className="ra2-offer-trait" title={trait.text}>
      <AcademyAssetImage url={trait.icon} /><span>{trait.text}</span>
    </span>)}</span>
    <span className="ra2-offer-plate"><b>{label}</b><AcademyPlateCost cost={cost} /></span>
  </>;
}
