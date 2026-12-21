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
import { histLabel, histScaleMax, PLACE_SHARE_AVG, rateDiffTone, signedPoints } from './performance-panel-math';

/** Least height of the bar area in px (it grows to fill the panel beside the art). */
const BAR_MAX = 72;
/** Below this many games the Pick tile shows no count line (a small raw count makes the data look thin). */
const SHOWN_GAMES_MIN = 1000;

const Kpi: React.FC<{ label: string; value: string; color: string; sub?: React.ReactNode }> = ({ label, value, color, sub }) => (
  <div className="min-w-0 rounded-[8px] bg-[#1B1F27] px-1.5 py-1.5 md:px-2.5 md:py-2">
    <div className="truncate text-[12px] text-[#8B919C]">{label}</div>
    <div className="font-display-num text-[19px] md:text-[22px] font-semibold leading-tight" style={{ color }}>
      {value}
    </div>
    {/* Every tile carries a line so the four stay the same height. */}
    <div className="hidden md:block min-h-[16px] truncate text-[12px] leading-tight text-[#8B919C]">{sub}</div>
  </div>
);

/** "+1.7% so với TB" — the change against the 50% / 12.5% a random board would get. */
const RateSub: React.FC<{ diff: number }> = ({ diff }) => (
  <>
    <b className="font-semibold" style={{ color: rateDiffTone(diff) }}>
      {signedPoints(diff)}
    </b>{' '}
    {tx('vs avg', 'so với TB')}
  </>
);

/** "Về hạng": share of games per finish, bars on one fixed scale with the 12.5% line every place averages. */
const PlaceHistogram: React.FC<{ hist: number[] }> = ({ hist }) => {
  const scale = histScaleMax(hist);
  const guide = (PLACE_SHARE_AVG / scale) * 100;
  return (
    <div className="mt-2.5 flex-1 flex flex-col">
      <div className="flex items-baseline justify-between gap-2 text-[12px] text-[#8B919C]">
        <span>{tx('Finishes', 'Về hạng')}</span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block w-4 border-t border-dashed border-[#6B7280]" />
          {tx('12.5% = average per place', '12.5% = mức trung bình mỗi hạng')}
        </span>
      </div>
      {/* Bars fill the height left beside the art; 20px on top for the tallest bar's label. */}
      <div className="relative mt-1 flex-1 pt-5" style={{ minHeight: BAR_MAX + 20 }}>
        <div className="absolute inset-x-0 bottom-0 top-5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#9CA3AF]/60"
            style={{ bottom: `${guide}%` }}
          />
          <div className="relative grid h-full grid-cols-8 gap-1.5 md:gap-2.5 items-end">
            {hist.map((p, i) => {
              const place = i + 1;
              const fill = PLACE_BG[place] ?? '#3A404C';
              const h = p > 0 ? Math.max(2, (Math.min(p, scale) / scale) * 100) : 0;
              return (
                <div key={place} className="relative flex h-full items-end justify-center" title={`${place}: ${p.toFixed(1)}%`}>
                  <span
                    className="anim-grow-y block w-[64%] max-w-[56px] rounded-t-[4px]"
                    style={{ height: p > 0 ? `max(2px, ${h}%)` : 0, background: fill, ['--i' as string]: i }}
                  />
                  {/* Label rides on the bar top; its own fill hides the guide line behind it. */}
                  <span
                    className={`absolute left-1/2 -translate-x-1/2 mb-1 rounded-[4px] bg-[#15181F] px-1 font-mono-num text-[12px] md:text-[13px] leading-[16px] whitespace-nowrap ${
                      p >= PLACE_SHARE_AVG ? 'font-semibold text-[#F3F4F6]' : 'text-[#8B919C]'
                    }`}
                    style={{ bottom: `${h}%` }}
                  >
                    {histLabel(p)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-8 gap-1.5 md:gap-2.5 border-t border-[#2B303B] pt-1.5">
        {hist.map((_, i) => {
          const place = i + 1;
          const fill = PLACE_BG[place];
          return (
            <span
              key={place}
              className="mx-auto grid place-items-center w-5 h-5 rounded-[5px] font-display-num text-[12px] font-bold"
              style={fill ? { background: fill, color: '#191409' } : { background: '#2B303B', color: '#9CA3AF' }}
            >
              {place}
            </span>
          );
        })}
      </div>
    </div>
  );
};

/** "Hiệu quả" panel: tier, avg place (with change vs 4.50), top 4, top 1, pick rate, 1-8 placement spread. */
export const DetailPerformancePanel: React.FC<{ row: EntityStatRow | null; region: StatsRegion }> = ({ row, region }) => {
  const { t } = useLanguage();
  const hist = row?.placeHist?.length === 8 ? row.placeHist : null;
  const hasPick = Boolean(row && Number.isFinite(row.pickRate));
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
        <Kpi
          label="Top 4"
          value={row ? percent(row.top4Rate) : '—'}
          color={row ? '#F3F4F6' : '#848B98'}
          sub={row ? <RateSub diff={row.top4Rate - 50} /> : null}
        />
        <Kpi
          label="Top 1"
          value={row ? percent(row.winRate) : '—'}
          color={row ? '#E9C86F' : '#848B98'}
          sub={row ? <RateSub diff={row.winRate - PLACE_SHARE_AVG} /> : null}
        />
        <Kpi
          label={tx('Pick', 'TL chọn')}
          value={row && hasPick ? percent(row.pickRate) : '—'}
          color={hasPick ? '#F3F4F6' : '#848B98'}
          // The raw count only when it is large: '378 ván' under a rare trait reads as too little data (owner 16/12)
          sub={row && row.games >= SHOWN_GAMES_MIN ? tx('{n} games', '{n} ván', { n: row.games.toLocaleString('vi-VN') }) : null}
        />
      </div>

      {hist ? <PlaceHistogram hist={hist} /> : null}
    </div>
  );
};
