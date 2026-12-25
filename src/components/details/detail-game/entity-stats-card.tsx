/**
 * "Số liệu" card of the item and trait pages, Blitz style: the tier badge centred, then avg place, pick rate,
 * top 1 and top 4 in a 2×2 grid, white values of one size. "—" where the row is missing (a component has no pick
 * rate of its own: one board holds several of the items it builds). Phones: tier and numbers in one row, like the
 * champion page's strip (the centred badge over a 2×2 grid took 200px for five values).
 */
import React from 'react';
import { tx } from '../../../lib/i18n/tx';
import type { EntityStatRow } from '../../../types/tft';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { GameSection, percent } from './game-primitives';

const Cell: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <div className="text-[12px] text-[#9CA3AF]">{label}</div>
    <div className="font-display-num text-[18px] sm:text-[20px] font-semibold leading-tight text-[#F3F4F6]">{value}</div>
  </div>
);

export const EntityStatsCard: React.FC<{ row: EntityStatRow | null }> = ({ row }) => (
  <GameSection title={tx('Stats', 'Số liệu')}>
    <div className="max-sm:flex max-sm:items-center max-sm:gap-4">
    <div className="flex justify-center max-sm:shrink-0 sm:pb-3">{row ? <MetallicTierBadge tier={row.tier} size="lg" /> : <span className="text-[#6B7280]">—</span>}</div>
    <div className="grid grid-cols-4 sm:grid-cols-2 gap-x-2 sm:gap-x-3 gap-y-2.5 max-sm:flex-1 sm:border-t border-white/[0.07] sm:pt-3">
      <Cell label={tx('Avg place', 'Hạng TB')} value={row ? row.avgPlace.toFixed(2) : '—'} />
      <Cell label={tx('Pick rate', 'TL chọn')} value={row && Number.isFinite(row.pickRate) ? percent(row.pickRate) : '—'} />
      <Cell label="Top 1" value={row ? percent(row.winRate) : '—'} />
      <Cell label="Top 4" value={row ? percent(row.top4Rate) : '—'} />
    </div>
    </div>
  </GameSection>
);
