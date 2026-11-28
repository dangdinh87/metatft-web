import React from 'react';

/**
 * Trait breakpoint chip, drawn like the in-game tier markers: a small solid tile in the
 * tier's metal color with a dark number. No border, no tinted glass.
 * style: 1 bronze · 3 silver · 4 unique · 5 gold · 6 prismatic (Riot's TraitEffect.style).
 */
const TIER_FILL: Record<number, string> = {
  1: '#B0784F', // bronze
  3: '#AEB9C6', // silver
  4: '#E3874A', // unique
  5: '#E8B94E', // gold
  6: '#D7B8F5', // prismatic
};

export function traitTierFill(style: number): string {
  return TIER_FILL[style] ?? '#848B98';
}

export const TraitTierChip: React.FC<{
  count: number | string;
  style: number;
  /** Dim chips for breakpoints the board has not reached. */
  reached?: boolean;
  title?: string;
  className?: string;
}> = ({ count, style, reached = true, title, className = '' }) => (
  <span
    title={title}
    className={`inline-flex items-center justify-center h-5 min-w-5 px-1 rounded-[3px] text-[11px] font-mono-num font-bold leading-none text-[#15171C] ${
      reached ? '' : 'opacity-35'
    } ${className}`}
    style={{ backgroundColor: traitTierFill(style) }}
  >
    {count}
  </span>
);

export default TraitTierChip;
