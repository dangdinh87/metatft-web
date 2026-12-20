/**
 * Building blocks of the detail pages (champion, item, trait). 21/12/2026 the owner asked for a game look instead of
 * flat SaaS cards ("cải thiện style cho ra web game"): Hextech panels (`game-panel` in index.css: navy fill, gold
 * hairline, corner brackets), cream caps headings on a fading gold rule with a diamond, plus the in-game pieces
 * already here: Riot trait-tier hex and star-badge textures, gold-bevel item slots, cost-coloured portrait frames.
 */
import React from 'react';
import {
  getCostColor,
  itemById,
  COST7_PRISMATIC,
} from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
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

/** Section heading as in the client: a gold diamond, cream caps, a gold rule fading out to the right. */
export const GameHeading: React.FC<{ children: React.ReactNode; right?: React.ReactNode; extra?: React.ReactNode }> = ({
  children,
  right,
  extra,
}) => (
  <div className="mb-3 flex items-center gap-2.5">
    <span aria-hidden="true" className="size-[7px] shrink-0 rotate-45 bg-[linear-gradient(135deg,#F0E6D2,#C8AA6E_55%,#785A28)]" />
    <h2 className="shrink-0 font-tft-display text-[15px] uppercase tracking-[0.08em] text-[#F0E6D2]">{children}</h2>
    {extra}
    <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-[linear-gradient(90deg,rgba(200,170,110,0.45),rgba(200,170,110,0.08)_70%,transparent)]" />
    {right ? <div className="flex shrink-0 items-center gap-1.5 text-[12px] text-[#A09B8C]">{right}</div> : null}
  </div>
);

/** Panel: a Hextech frame (game-panel) with the client-style heading. */
export const GameSection: React.FC<{
  title: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}> = ({ title, right, className = '', children }) => (
  <section className={`game-panel px-3.5 pt-3 pb-3.5 ${className}`}>
    <GameHeading right={right}>{title}</GameHeading>
    {children}
  </section>
);

/** Two-or-three-way switch styled as client buttons: the chosen one gold-rimmed with cream text. */
export function GameTabs<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: React.ReactNode }>;
  ariaLabel: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="inline-flex shrink-0 items-center gap-1">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`h-7 px-3 rounded-[3px] text-[12px] font-semibold uppercase tracking-[0.04em] cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[#F0E6D2]/60 ${
              on
                ? 'text-[#F0E6D2] bg-[linear-gradient(180deg,#1E2A36,#141C26)] shadow-[inset_0_0_0_1px_#C8AA6E]'
                : 'text-[#A09B8C] shadow-[inset_0_0_0_1px_rgba(200,170,110,0.18)] hover:text-[#F0E6D2] hover:shadow-[inset_0_0_0_1px_rgba(200,170,110,0.45)]'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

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
      style={{ width: size, height: size, background: champ.cost === 7 ? COST7_PRISMATIC : `linear-gradient(160deg, ${color}, ${color}99)` }}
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

