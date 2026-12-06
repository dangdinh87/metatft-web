/**
 * Building blocks of the champion page, look "B" picked by the owner on 2026-12-06:
 * the site's flat surfaces (#15181F panels,
 * no borders or shadows on panels) plus the in-game pieces: Oswald uppercase headings with a short brass
 * underline, Riot trait-tier hex and star-badge textures, gold-bevel item slots, cost-coloured portrait frames.
 */
import React from 'react';
import { getCostColor, itemById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion } from '../../../types/tft';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { ChampionTooltipTrigger, ItemTooltipTrigger } from '../../common/TftTooltip';
import { starBadgeTexture, TRAIT_HEX_RATIO, traitTierTexture } from '../../primitives/game-textures';


/** Avg-place change colour: green places higher, red lower, grey flat (same rule as detail-ui deltaColor). */
export function deltaTone(delta: number): string {
  if (delta <= -0.03) return '#10B981';
  if (delta >= 0.03) return '#F43F5E';
  return '#9CA3AF';
}

/** "−0.42" with a real minus sign, "+0.17", "±0.00". */
export function signedDelta(delta: number): string {
  const sign = delta > 0.004 ? '+' : delta < -0.004 ? '−' : '±';
  return `${sign}${Math.abs(delta).toFixed(2)}`;
}

/** 48.4 → "48.4%", 10 → "10%". */
export function percent(n: number): string {
  return `${Number.isInteger(n) ? n : n.toFixed(1)}%`;
}

/** Panel: flat fill, heading in Oswald caps with the brass underline the site already uses for tabs. */
export const GameSection: React.FC<{
  title: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, right, className = '', children }) => (
  <section className={`rounded-[12px] bg-[#15181F] px-3 pt-2.5 pb-3 ${className}`}>
    <div className="mb-2 flex items-center gap-2">
      <h2 className="relative pb-1.5 font-tft-display text-[14px] uppercase tracking-[0.06em] text-[#F3F4F6]">
        {title}
        <span aria-hidden="true" className="absolute left-0 bottom-0 h-[2px] w-7 rounded-full bg-[#E9C86F]" />
      </h2>
      {right ? <div className="ml-auto flex items-center gap-1.5 text-[12px] text-[#8B919C]">{right}</div> : null}
    </div>
    {children}
  </section>
);

/** Trait crest: the client's tier hex texture with the trait glyph in black on top. */
export const GameTraitHex: React.FC<{ icon?: string; style: number; size?: number }> = ({ icon, style, size = 24 }) => (
  <span aria-hidden="true" className="relative inline-block shrink-0" style={{ width: size, height: Math.round(size * TRAIT_HEX_RATIO) }}>
    <img src={traitTierTexture(style)} alt="" className="absolute inset-0 w-full h-full" />
    {icon ? (
      <img
        src={icon}
        alt=""
        className="absolute left-[22%] top-1/2 w-[56%] h-auto -translate-y-1/2 brightness-0 opacity-[0.88]"
      />
    ) : null}
  </span>
);

/** Breakpoint count on its tier texture (3 · 4 · 5 · 7). */
export const TraitBreakpointHex: React.FC<{ count: number; style: number; title?: string }> = ({ count, style, title }) => (
  <span title={title} className="relative inline-grid place-items-center w-5 h-[23px] shrink-0">
    <img src={traitTierTexture(style)} alt="" className="absolute inset-0 w-full h-full" />
    <span className="relative font-display-num text-[12px] font-bold text-[#0B0C10]">{count}</span>
  </span>
);

/** Item in a gold-bevel slot (like the item bench), tooltip + link to the item page. */
export const GameItemSlot: React.FC<{ itemId: string; size?: number; link?: boolean }> = ({ itemId, size = 28, link = true }) => {
  const { locName } = useLanguage();
  const item = itemById.get(itemId);
  if (!item) return null;
  const face = (
    <span
      className="block shrink-0 rounded-[4px] p-[2px] bg-[linear-gradient(145deg,#F0E6D2_0%,#C8AA6E_30%,#785A28_70%,#C8AA6E_100%)]"
      style={{ width: size, height: size }}
    >
      <img src={item.icon} alt={locName(item)} loading="lazy" className="block w-full h-full rounded-[2px] object-cover outline outline-1 outline-[#0B0C10]" />
    </span>
  );
  return (
    <ItemTooltipTrigger itemId={itemId}>
      {link ? (
        <EntityLink kind="item" id={itemId} className="inline-block cursor-pointer" aria-label={locName(item)}>
          {face}
        </EntityLink>
      ) : (
        face
      )}
    </ItemTooltipTrigger>
  );
};

/** Square portrait in its cost colour (frame as in game), 3★ badge on top, gold ring for the page's champion. */
export const CostPortrait: React.FC<{ champ: Champion; size?: number; stars?: number; current?: boolean }> = ({
  champ,
  size = 30,
  stars,
  current,
}) => {
  const { locName } = useLanguage();
  const color = getCostColor(champ.cost).border;
  const face = (
    <span
      className={`relative block shrink-0 rounded-[4px] p-[2px] ${current ? 'outline outline-2 outline-offset-1 outline-[#E9C86F]' : ''}`}
      style={{ width: size, height: size, background: `linear-gradient(160deg, ${color}, ${color}99)` }}
    >
      <ChampionImage championId={champ.apiName} kind="square" alt="" loading="lazy" className="block w-full h-full rounded-[2px] object-cover" />
      {stars && stars >= 3 ? (
        <img src={starBadgeTexture(3)} alt="" className="absolute left-[8%] -top-[24%] w-[84%] h-auto pointer-events-none" />
      ) : null}
    </span>
  );
  return (
    <ChampionTooltipTrigger champId={champ.apiName} stars={stars === 2 || stars === 3 ? stars : 1}>
      {current ? (
        <span aria-current="page" aria-label={locName(champ)} className="inline-block">
          {face}
        </span>
      ) : (
        <EntityLink kind="unit" id={champ.apiName} aria-label={locName(champ)} className="inline-block cursor-pointer">
          {face}
        </EntityLink>
      )}
    </ChampionTooltipTrigger>
  );
};

/** 1★ / 2★ / 3★ picker drawn with the in-game star badges. */
export const StarBadgePicker: React.FC<{ value: 1 | 2 | 3; onChange: (n: 1 | 2 | 3) => void }> = ({ value, onChange }) => (
  <div role="radiogroup" aria-label={tx('Star level', 'Số sao')} className="inline-flex gap-0.5 rounded-[8px] bg-[rgba(11,12,16,0.8)] p-[3px]">
    {([1, 2, 3] as const).map((n) => (
      <button
        key={n}
        type="button"
        role="radio"
        aria-checked={value === n}
        title={tx('{n} star', '{n} sao', { n })}
        onClick={() => onChange(n)}
        className={`grid place-items-center w-[58px] h-[26px] rounded-[6px] cursor-pointer transition-[opacity,background-color] active:scale-[0.97] ${
          value === n ? 'bg-[#262A34] opacity-100' : 'opacity-45 hover:opacity-80'
        }`}
      >
        <img src={starBadgeTexture(n)} alt={tx('{n} star', '{n} sao', { n })} className="w-[52px] h-auto" />
      </button>
    ))}
  </div>
);
