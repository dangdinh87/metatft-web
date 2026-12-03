import React from 'react';
import { tx } from '../../lib/i18n/tx';
import type { TierRank } from '../../types/tft';

/**
 * Tier letter as a flat colored tile (tier-list convention: S red, A orange, B yellow, C lime, D grey).
 * No metal gradient, no octagon frame, no glow. Name kept for existing imports.
 */
export interface MetallicTierBadgeProps {
  tier: TierRank | string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** `solid`: filled tile (filters, small chips). `soft`: tinted tile + colored letter, for long
   *  repeated lists where 48 filled tiles would outweigh the row's own content. */
  tone?: 'solid' | 'soft';
  className?: string;
}

const SIZE_MAP: Record<'sm' | 'md' | 'lg' | 'xl', string> = {
  sm: 'w-5 h-5 text-[11px] rounded-[4px]',
  md: 'w-6 h-6 text-[12px] rounded-[5px]',
  lg: 'w-8 h-8 text-[15px] rounded-[6px]',
  xl: 'w-10 h-10 text-[20px] rounded-[8px] font-bold',
};

export const TIER_FILL: Record<string, string> = {
  S: '#FF7A6E',
  A: '#FFB26B',
  B: '#FFD86B',
  C: '#D4E26B',
  D: '#9CA3AF',
};

export const MetallicTierBadge: React.FC<MetallicTierBadgeProps> = ({
  tier,
  size = 'md',
  tone = 'solid',
  className = '',
}) => {
  const normalized = String(tier || 'B').trim().toUpperCase();
  const letter = normalized.charAt(0) || 'B';
  const fill = TIER_FILL[letter] ?? TIER_FILL.D;
  return (
    <span
      title={tx('Tier {tier}', 'Bậc {tier}', { tier: normalized })}
      className={`inline-flex items-center justify-center shrink-0 select-none font-bold leading-none ${
        tone === 'solid' ? 'text-[#15171C]' : ''
      } ${SIZE_MAP[size]} ${className}`}
      style={
        tone === 'solid'
          ? { backgroundColor: fill }
          : { backgroundColor: `${fill}24`, color: fill } // tint only, no outline ring
      }
    >
      {normalized}
    </span>
  );
};

export default MetallicTierBadge;
