/**
 * How the champion's boards split by star level and by items held, each with its share and avg place (MetaTFT
 * "Level / Item distribution", tactics.tools star and item-count tables). Answers "is it worth 3★?" and "does it
 * need full items?" from ranked boards. Bars run on 0–100% (one scale), a bucket under 1% of boards is left out.
 */
import React from 'react';
import { getPlaceTextColor } from '../../../data/gameData';
import { tx } from '../../../lib/i18n/tx';
import type { UnitSpreadStat } from '../../../lib/stats/insights-types';
import { GameSection } from '../detail-game/game-primitives';

const MIN_SHARE = 1;

const Rows: React.FC<{ rows: UnitSpreadStat[]; label: (key: number) => React.ReactNode }> = ({ rows, label }) => (
  <ul className="space-y-1.5">
    {rows
      .filter((r) => r.share >= MIN_SHARE)
      .map((r) => (
        <li key={r.key} className="grid grid-cols-[52px_minmax(0,1fr)_40px_42px] items-center gap-2.5">
          <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[#C8C2B4] whitespace-nowrap">{label(r.key)}</span>
          <span className="game-bar" aria-hidden="true">
            <span className="game-bar-fill" style={{ width: `${Math.min(100, r.share)}%` }} />
          </span>
          <span className="text-right font-mono-num text-[12px] text-[#A09B8C]">{Math.round(r.share)}%</span>
          <span className="text-right font-display-num text-[15px] font-semibold" style={{ color: getPlaceTextColor(r.avgPlace) }}>
            {r.avgPlace.toFixed(2)}
          </span>
        </li>
      ))}
  </ul>
);

export const ChampionSpreadPanel: React.FC<{ stars?: UnitSpreadStat[]; itemCounts?: UnitSpreadStat[] }> = ({ stars, itemCounts }) => {
  const hasStars = (stars ?? []).filter((r) => r.share >= MIN_SHARE).length >= 2;
  const hasItems = (itemCounts ?? []).filter((r) => r.share >= MIN_SHARE).length >= 2;
  if (!hasStars && !hasItems) return null;
  return (
    <GameSection title={tx('Stars and items', 'Sao và số món')} right={tx('games · avg', 'tỉ lệ ván · hạng TB')}>
      {hasStars && (
        <Rows
          rows={stars!}
          label={(k) => (
            <span aria-label={tx('{n} stars', '{n} sao', { n: k })} className="text-[14px] leading-none tracking-[-0.04em] text-[#F0C14B] [text-shadow:0_1px_0_rgba(0,0,0,0.6)]">
              {'★'.repeat(k)}
            </span>
          )}
        />
      )}
      {hasItems && (
        <div className={hasStars ? 'mt-3 border-t border-[#C8AA6E]/[0.12] pt-3' : ''}>
          <Rows rows={itemCounts!} label={(k) => tx('{n} items', '{n} món', { n: k })} />
        </div>
      )}
    </GameSection>
  );
};
