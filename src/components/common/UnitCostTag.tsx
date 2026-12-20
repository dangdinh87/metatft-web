/**
 * A unit's cost, the one way the site shows it: a pill in the cost's colour (1–5 the in-game rarity hues, 7 the
 * prismatic "Kim Cương" sheen), the stacked-coins glyph and the number — as the tooltip, ⌘K, the database cards and
 * the champion banner already drew it (costFillStyle).
 *
 * Owner 21/12/2026: "7 vàng sao mỗi chỗ mỗi màu" — the stats rows, the portrait corner badges, the database and
 * builder unit grids each drew a yellow coin with a yellow number whatever the cost, so a 7-cost read as a 5-cost.
 */
import React from 'react';
import { costFillStyle } from '../../data/gameData';
import { tx } from '../../lib/i18n/tx';
import { TftGoldStackIcon } from './TftIcons';

const SIZE = {
  /** On a portrait corner / under a small portrait */
  xs: { box: 'h-[13px] px-[3px] gap-[2px] text-[9px]', icon: 'w-2 h-2' },
  /** Inline next to a name */
  sm: { box: 'h-[16px] pl-[3px] pr-[5px] gap-[3px] text-[10.5px]', icon: 'w-2.5 h-2.5' },
} as const;

export const UnitCostTag: React.FC<{
  cost: number;
  size?: keyof typeof SIZE;
  /** Sits in a portrait's bottom-right corner: only the outer top-left corner is rounded */
  corner?: boolean;
  className?: string;
}> = ({ cost, size = 'sm', corner = false, className = '' }) => {
  const s = SIZE[size];
  return (
    <span
      className={`inline-flex items-center shrink-0 font-mono-num font-bold leading-none pointer-events-none ${s.box} ${
        corner ? 'rounded-tl-[4px]' : 'rounded-[4px]'
      } ${className}`}
      style={costFillStyle(cost, '#FFFFFF')}
      title={tx('{n} gold', '{n} vàng', { n: cost })}
    >
      <TftGoldStackIcon className={`${s.icon} shrink-0`} />
      {cost}
    </span>
  );
};
