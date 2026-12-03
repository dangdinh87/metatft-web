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
  // S+ = an owner-picked comp, styled as a diamond (see DIAMOND_TIER_BG); this is its flat fallback
  'S+': '#9AD8F5',
  S: '#FF7A6E',
  A: '#FFB26B',
  B: '#FFD86B',
  C: '#D4E26B',
  D: '#9CA3AF',
};

/**
 * S+ face: an icy diamond cut into facets. Hard colour stops (not soft blends) draw the facet planes:
 * a bright crown top-left, a lit pavilion bottom-right, over an ice-blue body. Ink on it = DIAMOND_INK.
 */
export const DIAMOND_TIER_BG = [
  'linear-gradient(160deg, rgba(255,255,255,0.8) 0 14%, rgba(255,255,255,0) 14% 100%)',
  'linear-gradient(20deg, rgba(20,80,140,0.28) 0 26%, rgba(20,80,140,0) 26% 100%)',
  'linear-gradient(200deg, rgba(255,255,255,0) 0 52%, rgba(255,255,255,0.38) 52% 70%, rgba(255,255,255,0) 70% 100%)',
  'linear-gradient(120deg, rgba(255,255,255,0) 0 40%, rgba(255,255,255,0.22) 40% 55%, rgba(255,255,255,0) 55% 100%)',
  'linear-gradient(180deg, #DDF5FF 0%, #8FD2F3 48%, #4FA6DE 100%)',
].join(', ');
export const DIAMOND_INK = '#0C2740';

/** Small faceted gem (crown + pavilion), drawn in the ink colour so it reads on the diamond face. */
export const DiamondGlyph: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={className}>
    <path d="M4.2 2h7.6L15 6 8 14.5 1 6z" fill="currentColor" opacity="0.9" />
    <path d="M1 6h14M5.6 6 8 14.5 10.4 6M4.2 2l1.4 4L8 2l2.4 4 1.4-4" fill="none" stroke="#E4F7FF" strokeWidth="0.9" strokeLinejoin="round" />
  </svg>
);

export const MetallicTierBadge: React.FC<MetallicTierBadgeProps> = ({
  tier,
  size = 'md',
  tone = 'solid',
  className = '',
}) => {
  const normalized = String(tier || 'B').trim().toUpperCase();
  const key = normalized === 'S+' ? 'S+' : normalized.charAt(0) || 'B';
  const fill = TIER_FILL[key] ?? TIER_FILL.D;
  const diamond = key === 'S+';
  return (
    <span
      title={tx('Tier {tier}', 'Bậc {tier}', { tier: normalized })}
      className={`inline-flex items-center justify-center shrink-0 select-none font-bold leading-none ${
        tone === 'solid' && !diamond ? 'text-[#15171C]' : ''
      } ${SIZE_MAP[size]} ${className}`}
      style={
        diamond
          ? { background: DIAMOND_TIER_BG, color: DIAMOND_INK } // S+ is always the diamond face, both tones
          : tone === 'solid'
            ? { backgroundColor: fill }
            : { backgroundColor: `${fill}24`, color: fill } // tint only, no outline ring
      }
    >
      {normalized}
    </span>
  );
};

export default MetallicTierBadge;
