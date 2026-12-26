import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { getTftShopRarity } from '../../utils/tftGold';
import { COST7_PRISMATIC, playableChampions } from '../../data/gameData';
import { TftGoldStackIcon } from '../common/TftIcons';

export type CostFilterValue = 'ALL' | 1 | 2 | 3 | 4 | 5 | 7;

/** 1–5 always; 7 when the active set has cost-7 units (Set 19's unlockable headliners), read per render
 *  because the set can switch in place. */
function costOptions(): readonly CostFilterValue[] {
  return playableChampions.some((c) => c.cost === 7) ? ['ALL', 1, 2, 3, 4, 5, 7] : ['ALL', 1, 2, 3, 4, 5];
}

/**
 * Champion cost filter as one segmented control, styled like the in-game cost tiers: every option
 * carries the site's one gold glyph (stacked coins, as on cost pills) and a number in the rarity colour; the chosen one is lit in that colour
 * (tinted fill, 1px ring, 2px bar along the bottom) so the active tier is obvious from across the row.
 * Phones: the tiers shrink to share the row (44px each ran "7" past the edge below 360px, owner 26/12/2026).
 * "Tất cả" never shrinks below its own text: it ran over the 1-cost coin in the builder (owner 27/12/2026).
 */
export const CostSegmented: React.FC<{
  value: number | 'ALL';
  onChange: (value: CostFilterValue) => void;
  className?: string;
}> = ({ value, onChange, className = '' }) => (
  <div
    role="group"
    aria-label={tx('Filter by cost', 'Lọc theo giá')}
    className={`flex gap-0.5 h-8 p-0.5 rounded-[8px] bg-[#1F222B] ${className}`}
  >
    {costOptions().map((cost) => {
      const active = value === cost;
      if (cost === 'ALL') {
        return (
          <button
            key={cost}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(cost)}
            className={`flex-auto min-w-fit px-2.5 max-sm:px-1.5 rounded-[6px] text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors outline-none focus-visible:bg-white/[0.08] ${
              active ? 'bg-[#2A2E39] text-white' : 'text-[#9CA3AF] hover:bg-white/[0.04] hover:text-[#E5E7EB]'
            }`}
          >
            {tx('All', 'Tất cả')}
          </button>
        );
      }
      const rarity = getTftShopRarity(cost);
      return (
        <button
          key={cost}
          type="button"
          aria-pressed={active}
          aria-label={tx('{n} cost', 'Tướng {n} vàng', { n: cost })}
          onClick={() => onChange(cost)}
          style={
            {
              '--gem': rarity.border,
              '--gem-fill': rarity.pillBg,
              color: active ? '#FFFFFF' : rarity.text,
              backgroundColor: active ? rarity.pillBg : undefined,
              boxShadow: active && cost !== 7 ? `inset 0 0 0 1px ${rarity.border}, inset 0 -2px 0 ${rarity.border}` : undefined,
              // Cost 7 lit = prismatic ring (Kim Cương look) instead of a flat colour
              ...(active && cost === 7
                ? { border: '1px solid transparent', background: `linear-gradient(${rarity.pillBg}, ${rarity.pillBg}) padding-box, ${COST7_PRISMATIC} border-box` }
                : {}),
            } as React.CSSProperties
          }
          className={`group relative flex-auto min-w-11 px-2 max-sm:min-w-0 max-sm:px-1 inline-flex items-center justify-center gap-1 rounded-[6px] text-[13px] font-bold font-mono-num whitespace-nowrap cursor-pointer transition-[background-color,box-shadow,color] duration-150 outline-none focus-visible:shadow-[inset_0_0_0_1px_var(--gem)] ${
            active ? '' : 'hover:bg-[var(--gem-fill)]'
          }`}
        >
          <span className="inline-flex shrink-0" style={{ color: rarity.border }}>
            <TftGoldStackIcon className="w-3.5 h-3.5" />
          </span>
          {cost}
        </button>
      );
    })}
  </div>
);

export default CostSegmented;
