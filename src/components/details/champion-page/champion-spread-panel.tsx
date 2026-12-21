/**
 * How the champion's boards split by star level and by items held, Blitz style (owner 21/12/2026): two cards,
 * "Phân bố sao" and "Phân bố số món"; each row is a key box (stars / item count) and a box as wide as its share of
 * boards holding the share and the avg place. Answers "is it worth 3★?" and "does it need full items?" from ranked
 * boards. A bucket under 1% of boards is left out; a card with fewer than two buckets is not drawn.
 */
import React from 'react';
import { tx } from '../../../lib/i18n/tx';
import type { UnitSpreadStat } from '../../../lib/stats/insights-types';
import { GameSection } from '../detail-game/game-primitives';

const MIN_SHARE = 1;

const Rows: React.FC<{ rows: UnitSpreadStat[]; label: (key: number) => React.ReactNode }> = ({ rows, label }) => (
  <ul className="space-y-1.5">
    {rows.map((r) => (
      <li key={r.key} className="flex items-stretch gap-1.5">
        <span className="grid w-11 shrink-0 place-items-center rounded-[8px] bg-white/[0.04] text-[13px] font-semibold text-[#E5E7EB]">
          {label(r.key)}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className="block rounded-[8px] bg-white/[0.08] px-2.5 py-1.5"
            style={{ width: `max(${Math.min(100, r.share)}%, 6.5rem)` }}
          >
            <span className="block font-mono-num text-[13px] font-semibold leading-tight text-[#F3F4F6]">{r.share.toFixed(1)}%</span>
            <span className="block text-[12px] leading-tight text-[#9CA3AF]">
              {tx('Avg', 'Hạng TB')} <span className="font-mono-num text-[#E5E7EB]">{r.avgPlace.toFixed(2)}</span>
            </span>
          </span>
        </span>
      </li>
    ))}
  </ul>
);

export const ChampionSpreadPanel: React.FC<{ stars?: UnitSpreadStat[]; itemCounts?: UnitSpreadStat[] }> = ({ stars, itemCounts }) => {
  const starRows = (stars ?? []).filter((r) => r.share >= MIN_SHARE).sort((a, b) => b.key - a.key);
  const itemRows = (itemCounts ?? []).filter((r) => r.share >= MIN_SHARE).sort((a, b) => b.key - a.key);
  return (
    <>
      {starRows.length >= 2 && (
        <GameSection title={tx('Star distribution', 'Phân bố sao')}>
          <Rows rows={starRows} label={(k) => <span className="text-[#E9C86F] tracking-[-0.08em]">{'★'.repeat(k)}</span>} />
        </GameSection>
      )}
      {itemRows.length >= 2 && (
        <GameSection title={tx('Item distribution', 'Phân bố số món')}>
          <Rows rows={itemRows} label={(k) => k} />
        </GameSection>
      )}
    </>
  );
};
