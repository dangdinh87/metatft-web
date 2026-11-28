import React from 'react';
import { champById, itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { EntityLink } from './EntityLink';
import { TftGoldCoinIcon } from './TftIcons';
import { ChampionTooltipTrigger, ItemTooltipTrigger, useResilientImg } from './TftTooltip';

export type ChampPortraitSize = 'xs' | 'sm9' | 'sm' | 'md' | 'lg';

export interface ChampPortraitProps {
  champId: string;
  stars?: 1 | 2 | 3;
  items?: string[];
  luxElement?: string;
  size?: ChampPortraitSize;
  showName?: boolean;
  showCost?: boolean;
  onClick?: () => void;
  /**
   * false → render a plain div whose clicks bubble to the parent. Use it when the portrait sits
   * inside another link or button, so the page never nests <a> in <a>/<button>.
   */
  link?: boolean;
  className?: string;
}

const SIZE_MAP: Record<ChampPortraitSize, string> = {
  xs: 'w-9 h-9',
  sm9: 'w-[52px] h-[52px]',
  sm: 'w-11 h-11',
  md: 'w-13 h-13',
  lg: 'w-16 h-16',
};

const ITEM_SIZE_MAP: Record<ChampPortraitSize, string> = {
  xs: 'w-[11px] h-[11px]',
  sm9: 'w-[17px] h-[17px]',
  sm: 'w-[13px] h-[13px]',
  md: 'w-[15px] h-[15px]',
  lg: 'w-[18px] h-[18px]',
};

const ITEM_GAP_MAP: Record<ChampPortraitSize, string> = {
  xs: 'gap-[1px]',
  sm9: 'gap-[1px]',
  sm: 'gap-[1px]',
  md: 'gap-[1px]',
  lg: 'gap-[2px]',
};

const NAME_WIDTH_MAP: Record<ChampPortraitSize, string> = {
  xs: 'w-9 max-w-[38px]',
  sm9: 'w-[52px] max-w-[54px]',
  sm: 'w-11 max-w-[46px]',
  md: 'w-13 max-w-[54px]',
  lg: 'w-16 max-w-[64px]',
};

export const CHAMP_COST_COLORS: Record<
  number,
  { border: string; badgeText: string }
> = {
  1: { border: '#7A8699', badgeText: '#E2E8F0' },
  2: { border: '#11B288', badgeText: '#111318' },
  3: { border: '#207AC7', badgeText: '#F8FAFC' },
  4: { border: '#C440DA', badgeText: '#F8FAFC' },
  5: { border: '#FFB93B', badgeText: '#111318' },
};

export function getExactCostPalette(cost: number): { border: string; badgeText: string } {
  if (cost <= 1) return CHAMP_COST_COLORS[1];
  return CHAMP_COST_COLORS[cost] ?? CHAMP_COST_COLORS[5];
}

const EquippedMiniItemImg: React.FC<{ src?: string; alt: string; sizeClass: string }> = ({
  src,
  alt,
  sizeClass,
}) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return (
      <span
        className={`${sizeClass} rounded-[3px] bg-[#1F222B] inline-flex items-center justify-center text-[7px] font-bold text-[#94A3B8] shrink-0`}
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
      className={`${sizeClass} rounded-[3px] bg-[#111318] object-cover shrink-0`}
    />
  );
};

export const ChampPortrait: React.FC<ChampPortraitProps> = ({
  champId,
  stars: starsProp,
  items = [],
  luxElement,
  size = 'md',
  showName = false,
  showCost = false,
  onClick,
  link,
  className = '',
}) => {
  const { locName } = useLanguage();
  const champ = champById.get(champId);
  const stars = starsProp ?? 1;
  // Stars sit inside the art (top), so no row is reserved above the tile.
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(champ?.tileIcon);

  if (!champ) return null;

  const displayName = locName(champ);
  const costPalette = getExactCostPalette(champ.cost);
  const equippedItems = items.slice(0, 3).filter((id) => itemById.has(id));
  const hasEquippedItems = equippedItems.length > 0;

  const rootClassName = `group relative inline-flex flex-col items-center select-none cursor-pointer ${className}`;

  const content = (
    <>
      {/* Portrait square wrapped in zero-overlap ChampionTooltipTrigger */}
      <ChampionTooltipTrigger
        champId={champId}
        stars={stars}
        items={items}
        luxElement={luxElement}
      >
        <div
          className={`${SIZE_MAP[size]} rounded-[7px] overflow-hidden relative bg-[#181B22] group-hover:brightness-110 transition-[filter] duration-150`}
        >
          {!err && !retrying && resolvedSrc ? (
            <img
              key={retryCount}
              src={resolvedSrc}
              alt={displayName}
              loading="lazy"
              decoding="async"
              onError={handleError}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-bold text-[#94A3B8] bg-[#181B22]">
              {displayName.slice(0, 2).toUpperCase()}
            </div>
          )}

          {/* Cost as a colour wash rising from the bottom of the art (no frame: user rule, no borders) */}
          <span
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ background: `linear-gradient(0deg, ${costPalette.border}B3 0%, ${costPalette.border}00 40%)` }}
          />
          {stars > 1 && (
            <span
              className={`absolute top-[2px] inset-x-0 text-center text-[9px] leading-none tracking-[0.5px] font-bold pointer-events-none ${
                stars === 3 ? 'text-[#F5C451]' : 'text-[#F1F5F9]'
              }`}
              style={{ textShadow: '0 1px 2px #000, 0 0 4px rgba(0,0,0,0.9)' }}
            >
              {'★'.repeat(stars)}
            </span>
          )}

          {showCost && !hasEquippedItems && (
            <span className="absolute bottom-0 right-0 px-1 py-[1px] rounded-tl-[3px] bg-[#111318]/92 inline-flex items-center gap-[2px] text-[9px] font-mono-num font-bold text-[#FDE047] leading-none pointer-events-none">
              <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
              <span>{champ.cost}</span>
            </span>
          )}
        </div>
      </ChampionTooltipTrigger>

      {/* Equipped items sit under the art (never over it) */}
      {hasEquippedItems && (
        <div className={`flex items-center justify-center ${ITEM_GAP_MAP[size]} mt-1 z-20`}>
          {equippedItems.map((itemId, idx) => {
            const it = itemById.get(itemId);
            if (!it) return null;
            return (
              <ItemTooltipTrigger key={`${itemId}-${idx}`} itemId={itemId}>
                <EquippedMiniItemImg
                  src={it.icon}
                  alt={locName(it)}
                  sizeClass={ITEM_SIZE_MAP[size]}
                />
              </ItemTooltipTrigger>
            );
          })}
        </div>
      )}
      {/* Keep lineup rows level: reserve the item row height for units without items */}
      {!hasEquippedItems && showName && (
        <div className={`${ITEM_SIZE_MAP[size]} mt-1 shrink-0`} aria-hidden="true" />
      )}

      {showName ? (
        hasEquippedItems && showCost ? (
          <span
            title={`${displayName} (${champ.cost})`}
            className={`mt-0.5 ${NAME_WIDTH_MAP[size]} px-0.5 inline-flex items-center justify-center gap-0.5 text-[10px] font-medium text-[#CBD5E1] leading-tight`}
          >
            <span className="truncate">{displayName}</span>
            <span className="inline-flex items-center gap-[1px] text-[9px] font-mono-num font-bold text-[#FDE047] leading-none shrink-0 pointer-events-none">
              <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
              <span>{champ.cost}</span>
            </span>
          </span>
        ) : (
          // One line of height is reserved; a long name ("Miss Fortune") wraps into the gap below
          // instead of pushing this tile up out of line with its neighbours
          <span title={displayName} className={`relative mt-0.5 h-[13px] ${NAME_WIDTH_MAP[size]}`}>
            <span className="absolute inset-x-0 top-0 px-0.5 line-clamp-2 break-words text-center text-[10px] font-medium text-[#CBD5E1] leading-tight">
              {displayName}
            </span>
          </span>
        )
      ) : (
        hasEquippedItems &&
        showCost && (
          <span className="mt-0.5 px-1 py-[1px] rounded-[3px] bg-[#111318]/92 inline-flex items-center gap-[2px] text-[8.5px] font-mono-num font-bold text-[#FDE047] leading-none pointer-events-none">
            <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
            <span>{champ.cost}</span>
          </span>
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
