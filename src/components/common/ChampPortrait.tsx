import { COST7_PRISMATIC, getCostColor } from '../../data/gameData';
import { UnitCostTag } from './UnitCostTag';
import React from 'react';
import { champById, itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { ChampionImage } from './ChampionImage';
import { UnlockBadge } from './UnlockBadge';
import { EntityLink } from './EntityLink';
import { ChampionTooltipTrigger, ItemTooltipTrigger, useResilientImg } from './TftTooltip';

export type ChampPortraitSize = 'xxs' | 'xs' | 'sm8' | 'sm9' | 'sm' | 'md' | 'lg';

export interface ChampPortraitProps {
  champId: string;
  stars?: 1 | 2 | 3;
  items?: string[];
  luxElement?: string;
  size?: ChampPortraitSize;
  /**
   * `square` (default): rounded tile with a cost-coloured frame.
   * `circle`: round portrait with a cost-coloured ring (Blitz-style comp rows). Pair it with
   * showName/items, not showCost: the corner cost badge would be clipped by the circle.
   */
  shape?: 'square' | 'circle';
  showName?: boolean;
  showCost?: boolean;
  /**
   * Lowest star level drawn above the portrait (default 2). Comp rows pass 3: 2★ is the norm, so only the
   * units you must 3-star carry stars (Định 08/12: "show sao các tướng cần thiết"). No row is reserved
   * then; rows bottom-align their portraits.
   */
  starsFrom?: 2 | 3;
  /** The Hero Augment this unit is played off in the comp: its icon on the top-right corner (lib/hero-augment) */
  heroAugment?: { icon: string; name: string };
  /** Emblem Lab: an amber ring and glow around the portrait (shape-true, no layout change) */
  highlight?: boolean;
  /** Emblem Lab: these items get an amber frame in the mini item row (the emblem the unit wears) */
  markedItems?: ReadonlyArray<string>;
  onClick?: () => void;
  /**
   * false → render a plain div whose clicks bubble to the parent. Use it when the portrait sits
   * inside another link or button, so the page never nests <a> in <a>/<button>.
   */
  link?: boolean;
  className?: string;
}

const SIZE_MAP: Record<ChampPortraitSize, string> = {
  // Comp rows on phones: the whole lineup on one line (9 × 30px), owner 14/12/2026 "chỉ hiện đủ 1 comp"
  xxs: 'w-[30px] h-[30px] max-[380px]:w-[27px] max-[380px]:h-[27px]',
  xs: 'w-9 h-9',
  // Comp rows: 46px (phones wrap the lineup onto two lines instead of shrinking it), 52px on wide screens
  sm9: 'w-[46px] h-[46px] xl:w-[52px] xl:h-[52px]',
  // sm9 without its growth on wide screens: ten portraits in a comp row (a searched unit beside a nine-unit lineup)
  sm8: 'w-[46px] h-[46px]',
  sm: 'w-11 h-11',
  md: 'w-13 h-13',
  lg: 'w-16 h-16',
};

// Top-left corner, but starting at the portrait's top edge (top-0): the star row sits directly
// above the portrait, and a badge poking up into it covered the first star (3★ read as 2★).
const UNLOCK_BADGE_MAP: Record<ChampPortraitSize, string> = {
  xxs: 'w-3.5 h-3.5 top-0 -left-1',
  xs: 'w-4 h-4 top-0 -left-1',
  sm9: 'w-[18px] h-[18px] top-0 -left-1.5',
  sm8: 'w-[18px] h-[18px] top-0 -left-1.5',
  sm: 'w-[18px] h-[18px] top-0 -left-1.5',
  md: 'w-5 h-5 top-0 -left-1.5',
  lg: 'w-[22px] h-[22px] top-0 -left-1.5',
};

// Hero Augment marker: the unlock marker's size, inside the portrait's top-left corner (the unlock marker pokes out by
// a few px; the comp row's lineup scrolls sideways and clipped that part on its first unit, owner 16/12/2026 "lõi anh
// hùng bị đè"). On an unlockable unit it takes the top-right corner instead, also inside.
const HERO_BADGE_LEFT = (cls: string) => cls.replace(/-left-[\d.[\]px]+/, 'left-0');
const HERO_BADGE_RIGHT = (cls: string) => cls.replace(/-left-[\d.[\]px]+/, 'right-0');

const ITEM_SIZE_MAP: Record<ChampPortraitSize, string> = {
  // Phone comp rows: each item takes a third of the unit's column (the root stretches to it), up to 14px.
  // A fixed 9px with a 1px border left a 7px picture (Owner 15/12/2026: "trang bị nhỏ quá").
  xxs: 'w-1/3 max-w-[14px] aspect-square',
  xs: 'w-[11px] h-[11px]',
  sm9: 'w-4 h-4 xl:w-[18px] xl:h-[18px]',
  sm8: 'w-4 h-4',
  sm: 'w-[13px] h-[13px]',
  md: 'w-[15px] h-[15px]',
  lg: 'w-[18px] h-[18px]',
};

const ITEM_GAP_MAP: Record<ChampPortraitSize, string> = {
  xxs: 'gap-0 self-stretch',
  xs: 'gap-[1px]',
  sm9: 'gap-[1px]',
  sm8: 'gap-[1px]',
  sm: 'gap-[1px]',
  md: 'gap-[1px]',
  lg: 'gap-[2px]',
};

const NAME_WIDTH_MAP: Record<ChampPortraitSize, string> = {
  xxs: 'w-[30px] max-w-[32px]',
  xs: 'w-9 max-w-[38px]',
  // 58px label under a 52px slot (bleeds 3px into each 4px gap). Names render at the site's 12px type floor
  // (index.css), so one-word names ("Renekton", "Malzahar") fit; two-word ones truncate with a tooltip.
  // Phones (6 portraits a line): exactly the 46px slot, see NAME_TEXT_MAP. A tap opens the champion page,
  // so without a name under it there was no way to tell who a portrait is (audit 10/12/2026 P2-22).
  sm9: 'w-[58px] max-w-[58px] xl:w-[64px] xl:max-w-[64px] -mx-[3px] max-sm:w-[46px] max-sm:max-w-[46px] max-sm:mx-0 max-sm:px-0 tracking-[-0.2px]',
  sm8: 'w-[58px] max-w-[58px] -mx-[3px] tracking-[-0.2px]',
  sm: 'w-11 max-w-[46px]',
  md: 'w-13 max-w-[54px]',
  lg: 'w-16 max-w-[64px]',
};

/**
 * Name size. `text-[10px]` is lifted to the 12px type floor (index.css). Comp-row names on phones are the
 * one exception, at 11px: 12px truncated most names in a 46px slot. The `max-sm:` class is not caught
 * by the floor rule, which only matches the bare `text-[10px]` / `text-[11px]` classes.
 */
const NAME_TEXT_MAP: Record<ChampPortraitSize, string> = {
  xxs: 'text-[10px]',
  xs: 'text-[10px]',
  sm9: 'text-[12px] max-sm:text-[11px]',
  sm8: 'text-[12px]',
  sm: 'text-[10px]',
  md: 'text-[10px]',
  lg: 'text-[10px]',
};

/** Derived from the single site palette (gameData COST_HUES), kept for existing callers. */
export const CHAMP_COST_COLORS: Record<number, { border: string; badgeText: string }> = Object.fromEntries(
  [1, 2, 3, 4, 5, 7].map((c) => [c, { border: getCostColor(c).border, badgeText: getCostColor(c).badgeText }])
);

export function getExactCostPalette(cost: number): { border: string; badgeText: string } {
  if (cost <= 1) return CHAMP_COST_COLORS[1];
  return CHAMP_COST_COLORS[cost] ?? CHAMP_COST_COLORS[5];
}

const EquippedMiniItemImg: React.FC<{ src?: string; alt: string; sizeClass: string; bare?: boolean; marked?: boolean }> = ({
  src,
  alt,
  sizeClass,
  bare = false,
  marked = false,
}) => {
  // A 1px border on a tiny tile eats a fifth of the picture: phone rows draw the icon edge to edge. A marked item
  // (Emblem Lab: the emblem the unit wears) keeps an amber frame drawn as a ring, so the picture keeps its size
  const frame = `${bare ? 'rounded-[2px]' : 'rounded-[2px] border border-[#111318]'}${marked ? ' ring-1 ring-[#F5A623]' : ''}`;
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return (
      <span
        className={`${sizeClass} ${frame} bg-[#1F222B] inline-flex items-center justify-center text-[7px] font-bold text-[#94A3B8] shrink-0`}
      >
        {alt.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      key={retryCount}
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={handleError}
      className={`${sizeClass} ${frame} bg-[#111318] object-cover shrink-0`}
    />
  );
};

export const ChampPortrait: React.FC<ChampPortraitProps> = ({
  champId,
  stars: starsProp,
  items = [],
  luxElement,
  size = 'md',
  shape = 'square',
  showName = false,
  showCost = false,
  starsFrom = 2,
  heroAugment,
  highlight = false,
  markedItems,
  onClick,
  link,
  className = '',
}) => {
  const { locName } = useLanguage();
  const champ = champById.get(champId);
  const stars = starsProp ?? 1;
  // Reserve the star row only when the caller shows stars (board lineups), so plain
  // picker grids and rosters do not carry 12px of empty space above every tile.
  const reserveStarRow = starsProp !== undefined && starsFrom === 2;

  if (!champ) return null;

  const displayName = locName(champ);
  const costPalette = getExactCostPalette(champ.cost);
  const circle = shape === 'circle';
  const equippedItems = items.slice(0, 3).filter((id) => itemById.has(id));
  const hasEquippedItems = equippedItems.length > 0;

  // A highlighted 30px portrait (phone comp rows, 2px apart) keeps its ring off the neighbours' frames and unlock badges
  const rootClassName = `group relative inline-flex flex-col items-center select-none cursor-pointer ${
    highlight && size === 'xxs' ? 'mx-1.5' : ''
  } ${className}`;

  const content = (
    <>
      {/* Normal-flow h-3 star row: floating crisp stars with zero pill box and zero top clipping */}
      {stars >= starsFrom ? (
        <div
          // xxs/xs: a 10px "★★★" is 41px, wider than the 30/36px portrait: it pushed the lineup off the card and knocked
          // the columns of stacked rows out of line (owner 23/12/2026 "sao to")
          className={`h-3 flex items-center justify-center ${size === 'xxs' || size === 'xs' ? 'text-[8px] tracking-normal' : 'text-[10px] tracking-[1px]'} leading-none font-bold whitespace-nowrap pointer-events-none ${
            stars === 3 ? 'text-[#F5C451]' : 'text-[#E2E8F0]'
          }`}
          style={{ textShadow: '0 1px 3px rgba(0,0,0,0.95), 0 0 2px #000' }}
        >
          {'★'.repeat(stars)}
        </div>
      ) : reserveStarRow ? (
        <div className="h-3 shrink-0 pointer-events-none" aria-hidden="true" />
      ) : null}

      {/* Portrait square wrapped in zero-overlap ChampionTooltipTrigger */}
      <ChampionTooltipTrigger
        champId={champId}
        stars={stars}
        items={items}
        luxElement={luxElement}
      >
        {/* Outer box (unclipped) carries the unlock marker over the corner; the inner one clips the art */}
        <div className="relative">
        <div
          // What "Chép mã game" flies into its button (lib/ui/fly-faces.ts)
          data-face={champ.apiName}
          // Circle (comp rows) has no hover effect at all: the row's gold ring is the only hover cue
          className={`${SIZE_MAP[size]} overflow-hidden relative bg-[#181B22] ${
            circle ? 'rounded-full' : 'rounded-[6px] group-hover:brightness-110 transition-[filter] duration-150'
          }`}
          style={{
            ...(champ.cost === 7
              ? {
                  // Prismatic ring (Kim Cương look): gradient on the border box under a solid padding box
                  border: `${circle ? 2 : 1.5}px solid transparent`,
                  background: `linear-gradient(#181B22, #181B22) padding-box, ${COST7_PRISMATIC} border-box`,
                }
              : { border: `${circle ? 2 : 1.5}px solid ${costPalette.border}` }),
            // Highlight: a dark gap keeps the cost colour readable (a 5-cost gold frame against the amber), then the
            // amber ring and a soft glow. A shadow follows the frame's own shape and never moves the layout. At 30px
            // the gap and ring are thinner and the glow goes (it lit the neighbours), the dark gap still sets the ring
            // apart from a 5-cost frame
            ...(highlight
              ? {
                  boxShadow:
                    size === 'xxs'
                      ? '0 0 0 1.5px #111318, 0 0 0 3px #F5A623'
                      : '0 0 0 2px #111318, 0 0 0 3.5px #F5A623, 0 0 12px 2px rgba(245,166,35,0.45)',
                }
              : {}),
          }}
        >
          <ChampionImage championId={champId} alt={displayName} className="w-full h-full object-cover" />

          {showCost && !hasEquippedItems && <UnitCostTag cost={champ.cost} size="xs" corner className="absolute bottom-0 right-0" />}
        </div>
          {/* Set 19+ unlockable unit: Riot's marker on the top-left corner */}
          {champ.unlockCondition && <UnlockBadge className={`absolute z-10 ${UNLOCK_BADGE_MAP[size]}`} />}
          {heroAugment && (
            <img
              src={heroAugment.icon}
              alt={heroAugment.name}
              title={heroAugment.name}
              loading="lazy"
              className={`absolute z-10 rounded-[4px] border border-[#F5C451] bg-[#111318] object-cover ${
                champ.unlockCondition ? HERO_BADGE_RIGHT(UNLOCK_BADGE_MAP[size]) : HERO_BADGE_LEFT(UNLOCK_BADGE_MAP[size])
              }`}
            />
          )}
        </div>
      </ChampionTooltipTrigger>

      {/* Equipped mini item icons scaled strictly within portrait frame width */}
      {hasEquippedItems && (
        // A highlighted xxs portrait gives 6px a side to its ring: its items take them back, or the emblem's wearer has the
        // smallest items of the row
        <div className={`flex items-center justify-center ${ITEM_GAP_MAP[size]} -mt-1.5 z-20 ${highlight && size === 'xxs' ? '-mx-1.5 self-stretch' : ''}`}>
          {equippedItems.map((itemId, idx) => {
            const it = itemById.get(itemId);
            if (!it) return null;
            return (
              <ItemTooltipTrigger key={`${itemId}-${idx}`} itemId={itemId}>
                <EquippedMiniItemImg
                  src={it.icon}
                  alt={locName(it)}
                  sizeClass={ITEM_SIZE_MAP[size]}
                  bare={size === 'xxs'}
                  marked={markedItems?.includes(itemId)}
                />
              </ItemTooltipTrigger>
            );
          })}
        </div>
      )}
      {/* Keep lineup rows level: reserve the item row height for units without items */}
      {!hasEquippedItems && showName && (
        <div className={`${ITEM_SIZE_MAP[size]} -mt-1.5 shrink-0`} aria-hidden="true" />
      )}

      {showName ? (
        hasEquippedItems && showCost ? (
          // The picture's alt is the name screen readers get; once is enough
          <span
            aria-hidden="true"
            title={`${displayName} (${champ.cost})`}
            className={`mt-0.5 px-0.5 ${NAME_WIDTH_MAP[size]} inline-flex items-center justify-center gap-0.5 ${NAME_TEXT_MAP[size]} font-medium text-[#CBD5E1] leading-tight`}
          >
            <span className="truncate">{displayName}</span>
            <UnitCostTag cost={champ.cost} size="xs" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            title={displayName}
            className={`mt-0.5 px-0.5 ${NAME_WIDTH_MAP[size]} truncate text-center ${NAME_TEXT_MAP[size]} font-medium text-[#CBD5E1] leading-tight`}
          >
            {displayName}
          </span>
        )
      ) : (
        hasEquippedItems &&
        showCost && (
          <UnitCostTag cost={champ.cost} size="xs" className="mt-0.5" />
        )
      )}
    </>
  );

  // With a custom onClick (builder shop/board, pickers) the portrait stays a plain div; otherwise
  // it is a crawlable link to the champion detail page.
  if (onClick || link === false) {
    return (
      <div data-tft-unit-anchor="true" onClick={onClick} className={rootClassName}>
        {content}
      </div>
    );
  }

  return (
    <EntityLink kind="unit" id={champId} data-tft-unit-anchor="true" className={rootClassName}>
      {content}
    </EntityLink>
  );
};
