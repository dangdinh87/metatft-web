import { useLayoutEffect, useRef, useState } from 'react';
import { champById, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getAcademyAsset } from '../../lib/roll-academy/academy-assets';
import type { StarUpPreview } from '../../lib/roll-academy/inventory';
import type { AcademyChampion, AcademyRules } from '../../lib/roll-academy/types';
import { AcademyArtwork, AcademyAssetImage, artworkStyle } from './AcademyArtwork';
import { AcademyPlateCost, AcademyStars } from './academy-display';
import { useFitText } from './academy-fit';

/** Cost variables for a card: the frame reads `--cost-rgb`, the art tint reads `--rarity`. */
export const offerStyle = artworkStyle;

export function offerAriaLabel(label: string, cost: number, preview: StarUpPreview | null) {
  const base = `${label} · ${cost} ${tx('gold', 'vàng')}`;
  if (!preview) return base;
  return `${base} · ${preview.completes
    ? tx('buying makes a {n}-star', 'mua sẽ lên {n} sao', { n: preview.stars })
    : tx('{n}/3 copies', '{n}/3 bản', { n: preview.held })}`;
}

/** Trait chips keep their names while the row fits the card and fall back to icons only (name in the tooltip) once a name would be cut. */
function useFitTraits(count: number) {
  const row = useRef<HTMLSpanElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const element = row.current;
    if (!element || count === 0) return undefined;
    const fit = () => {
      // Measure in the roomy layout every time, so the verdict never depends on the previous one
      const had = element.hasAttribute('data-compact');
      element.removeAttribute('data-compact');
      const chips = Array.from(element.children, chip => chip as HTMLElement);
      let need = (parseFloat(getComputedStyle(element).columnGap) || 0) * Math.max(0, chips.length - 1);
      for (const chip of chips) {
        const style = getComputedStyle(chip);
        const icon = chip.querySelector('img');
        const label = chip.querySelector<HTMLElement>(':scope > span');
        need += parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
          + (icon ? icon.offsetWidth + (parseFloat(style.columnGap) || 0) : 0) + (label?.scrollWidth ?? 0);
      }
      // scrollWidth is rounded to whole pixels and a sub-pixel squeeze still prints an ellipsis, so keep a few pixels spare
      const fits = need + 3 <= element.getBoundingClientRect().width;
      if (had && fits === false) element.setAttribute('data-compact', 'true');
      setCompact(!fits);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    let live = true;
    void document.fonts?.ready.then(() => { if (live) fit(); });
    return () => { live = false; observer.disconnect(); };
  }, [count]);
  return { row, compact };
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
  const { row, compact } = useFitTraits(traits.length);
  const nameRef = useFitText<HTMLElement>(label, 0.72);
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
    <span ref={row} className="ra2-offer-traits" aria-hidden="true" data-count={traits.length} data-compact={compact || undefined}>{traits.map(trait => <span key={trait.key} className="ra2-offer-trait" title={trait.text}>
      <AcademyAssetImage url={trait.icon} /><span>{trait.text}</span>
    </span>)}</span>
    <span className="ra2-offer-plate"><b ref={nameRef}>{label}</b><AcademyPlateCost cost={cost} /></span>
  </>;
}
