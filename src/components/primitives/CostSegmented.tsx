import React from 'react';
import { tx } from '../../lib/i18n/tx';
import { getTftShopRarity } from '../../utils/tftGold';
import { playableChampions } from '../../data/gameData';

export type CostFilterValue = 'ALL' | 1 | 2 | 3 | 4 | 5 | 7;

/** 1–5 always; 7 when the active set has cost-7 units (Set 19's unlockable headliners), read per render
 *  because the set can switch in place. */
function costOptions(): readonly CostFilterValue[] {
  return playableChampions.some((c) => c.cost === 7) ? ['ALL', 1, 2, 3, 4, 5, 7] : ['ALL', 1, 2, 3, 4, 5];
}

/**
 * Champion cost filter as one segmented control. Each number is drawn in its shop
 * rarity color, so the options need no coin icon or colored border.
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
      const rarity = cost === 'ALL' ? null : getTftShopRarity(cost);
      return (
        <button
          key={cost}
          type="button"
          aria-pressed={active}
          aria-label={cost === 'ALL' ? undefined : tx('{n} cost', 'Tướng {n} vàng', { n: cost })}
          onClick={() => onChange(cost)}
          style={rarity ? { color: rarity.text } : undefined}
          className={`flex-auto min-w-9 px-2.5 rounded-[6px] text-[12px] font-semibold whitespace-nowrap cursor-pointer transition-colors outline-none focus-visible:bg-white/[0.08] ${
            active ? 'bg-[#2A2E39]' : 'hover:bg-white/[0.04]'
          } ${rarity ? 'font-mono-num' : active ? 'text-white' : 'text-[#9CA3AF]'}`}
        >
          {cost === 'ALL' ? tx('All', 'Tất cả') : cost}
        </button>
      );
    })}
  </div>
);

export default CostSegmented;
