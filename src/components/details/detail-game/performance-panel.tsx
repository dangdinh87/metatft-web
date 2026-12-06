/**
 * Shared by the champion, item and trait pages: the numbers of one entity for the selected server and rank
 * (a units / items / traits row of /api/tft/stats). "—" everywhere when the row is missing.
 */
import React from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { EntityStatRow, StatsRegion } from '../../../types/tft';
import { RegionFlag, regionName } from '../../Navbar';
import { PLACE_BG } from '../../players/player-profile/place-chip';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { placeColor } from '../detail-ui';
import { deltaTone, percent, signedDelta } from './game-primitives';

const Kpi: React.FC<{ label: string; value: string; color: string; sub?: React.ReactNode }> = ({ label, value, color, sub }) => (
  <div className="min-w-0 rounded-[8px] bg-[#1B1F27] px-1.5 py-1.5 md:px-2.5">
    <div className="truncate text-[12px] text-[#8B919C]">{label}</div>
    <div className="font-display-num text-[19px] md:text-[22px] font-semibold leading-tight" style={{ color }}>
      {value}
    </div>
    {sub ? <div className="hidden md:block text-[12px] leading-tight text-[#8B919C]">{sub}</div> : null}
  </div>
);

/** "Hiệu quả" panel: tier, avg place (with change vs 4.50), top 4, top 1, pick rate, 1-8 placement spread. */
export const DetailPerformancePanel: React.FC<{ row: EntityStatRow | null; region: StatsRegion }> = ({ row, region }) => {
  const { t } = useLanguage();
  const hist = row?.placeHist?.length === 8 ? row.placeHist : null;
  const max = hist ? Math.max(...hist, 1) : 1;
  return (
    <div className="flex flex-col px-3.5 pt-2.5 pb-2.5">
      <div className="mb-2 flex items-center gap-2">
        <h2 className="relative pb-1.5 font-tft-display text-[14px] uppercase tracking-[0.06em] text-[#F3F4F6]">
          {tx('Performance', 'Hiệu quả')}
          <span aria-hidden="true" className="absolute left-0 bottom-0 h-[2px] w-7 rounded-full bg-[#E9C86F]" />
        </h2>
        {row ? <MetallicTierBadge tier={row.tier} size="sm" /> : null}
        <span className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-[#8B919C]">
          <RegionFlag region={region} />
          {regionName(t(`region.${region}`))}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1">
        <Kpi
          label={tx('Avg place', 'Hạng TB')}
          value={row ? row.avgPlace.toFixed(2) : '—'}
          color={row ? placeColor(row.avgPlace) : '#848B98'}
          sub={
            row ? (
              <>
                <b className="font-semibold" style={{ color: deltaTone(row.placeDelta) }}>
                  {signedDelta(row.placeDelta)}
                </b>{' '}
                {tx('vs avg', 'so với TB')}
              </>
            ) : null
          }
        />
        <Kpi label="Top 4" value={row ? percent(row.top4Rate) : '—'} color={row ? '#F3F4F6' : '#848B98'} />
        <Kpi label="Top 1" value={row ? percent(row.winRate) : '—'} color={row ? '#E9C86F' : '#848B98'} />
        <Kpi label={tx('Pick', 'TL chọn')} value={row && Number.isFinite(row.pickRate) ? percent(row.pickRate) : '—'} color={row && Number.isFinite(row.pickRate) ? '#F3F4F6' : '#848B98'} />
      </div>

      {hist ? (
        <div className="mt-2 flex-1 flex flex-col">
          <div className="text-[12px] text-[#8B919C]">{tx('Finishes', 'Về hạng')}</div>
          <div className="mt-1 grid grid-cols-8 gap-1.5 items-end">
            {hist.map((p, i) => {
              const place = i + 1;
              const fill = PLACE_BG[place] ?? '#2B303B';
              return (
                <div key={place} className="flex flex-col items-center">
                  <span className="mb-0.5 font-mono-num text-[12px] text-[#D1D5DB]">{Math.round(p)}%</span>
                  <span
                    className="anim-grow-y block w-full max-w-[26px] rounded-t-[4px] rounded-b-[2px]"
                    style={{ height: Math.max(4, Math.round((p / max) * 58)), background: fill, ['--i' as string]: i }}
                  />
                  <span
                    className="mt-1 grid place-items-center w-5 h-5 rounded-[5px] font-display-num text-[12px] font-bold"
                    style={place <= 4 ? { background: fill, color: '#191409' } : { background: '#2B303B', color: '#9CA3AF' }}
                  >
                    {place}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
};

