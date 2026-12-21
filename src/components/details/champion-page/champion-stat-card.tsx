/**
 * The champion's numbers laid out as Blitz's stat card (owner 21/12/2026: the 5-cell strip with a coloured avg,
 * a stray delta line and a lone region row was "xấu kinh điển"; then "tối ưu 1 hàng thôi"): one row of five cells split
 * by rules — tier, avg place, top 4, top 1, pick rate — centred grey label over a white value, one size for all.
 * The server/region moved to the page header line.
 */
import React from 'react';
import { tx } from '../../../lib/i18n/tx';
import type { EntityStatRow } from '../../../types/tft';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { percent } from '../detail-game/game-primitives';

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex min-w-0 flex-col items-center px-1 text-center">
    <div className="text-[12px] leading-none text-[#9CA3AF]">{label}</div>
    <div className="mt-2 flex h-7 items-center font-display-num text-[17px] sm:text-[22px] font-semibold leading-none text-[#F3F4F6]">{children}</div>
  </div>
);

export const ChampionStatCard: React.FC<{ row: EntityStatRow | null }> = ({ row }) => {
  const dash = <span className="text-[#6B7280]">—</span>;
  return (
    <section className="grid grid-cols-5 divide-x divide-white/[0.1] rounded-[12px] border border-white/[0.07] bg-[#15181F] py-3.5">
      <Stat label={tx('Tier', 'Bậc')}>{row ? <MetallicTierBadge tier={row.tier} size="md" /> : dash}</Stat>
      <Stat label={tx('Avg place', 'Hạng TB')}>{row ? row.avgPlace.toFixed(2) : dash}</Stat>
      <Stat label="Top 4">{row ? percent(row.top4Rate) : dash}</Stat>
      <Stat label="Top 1">{row ? percent(row.winRate) : dash}</Stat>
      <Stat label={tx('Pick rate', 'TL chọn')}>{row && Number.isFinite(row.pickRate) ? percent(row.pickRate) : dash}</Stat>
    </section>
  );
};
