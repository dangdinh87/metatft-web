import React from 'react';
import { champById, getDeltaTextColor } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { CompPatchTrend, MetaComp, UnitPresence } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { PlaceDelta } from '../primitives/PlaceDelta';

/**
 * Small views of what a comp's observed boards show: how it moved against the previous patch, and
 * which units are on (nearly) every board. Both render nothing when the data is not there.
 */

/** Deltas inside this band read as no change (placement noise), shown flat and grey */
const TREND_FLAT_BAND = 0.05;

/** ▲ / ▼ of the comp's avg place against the previous patch (▲ = places higher than before) */
export const PatchTrendChip: React.FC<{ trend: CompPatchTrend; withLabel?: boolean; className?: string }> = ({
  trend,
  withLabel = false,
  className = '',
}) => {
  const tip = tx('Avg place vs previous patch ({prev} to {cur})', 'Hạng TB so với bản trước ({prev} → {cur})', {
    prev: trend.prevPatch,
    cur: trend.patch,
  });
  return (
    <span
      className={`inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold whitespace-nowrap ${className}`}
      style={{ color: Math.abs(trend.delta) < TREND_FLAT_BAND ? '#9CA3AF' : getDeltaTextColor(trend.delta) }}
      title={tip}
    >
      <PlaceDelta delta={trend.delta} threshold={TREND_FLAT_BAND} />
      {withLabel && (
        <span className="font-sans font-normal text-[#8B919C]">{tx('vs previous patch', 'so với bản trước')}</span>
      )}
    </span>
  );
};

const PresenceGroup: React.FC<{ label: string; hint: string; units: UnitPresence[] }> = ({ label, hint, units }) => {
  const { locName } = useLanguage();
  if (units.length === 0) return null;
  return (
    <div>
      <div className="flex items-baseline gap-2 text-[11px] text-[#8B919C]">
        <span className="font-semibold text-[#F3F4F6] text-[12px]">{label}</span>
        <span>{hint}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-start gap-x-2 gap-y-2.5">
        {units.map((u) => {
          const champ = champById.get(u.champId);
          return (
            <div key={u.champId} className="flex flex-col items-center w-[44px]" title={champ ? locName(champ) : u.champId}>
              <ChampPortrait champId={u.champId} size="xs" />
              <span className="mt-1 font-mono-num text-[11px] font-semibold text-[#D1D5DB] leading-none">
                {Math.round(u.share)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/** Core (on 80%+ of boards) and flex (30-80%) units with the share of boards each appears on */
export const UnitPresenceBlock: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const core = comp.coreUnits ?? [];
  const flex = comp.flexUnits ?? [];
  if (core.length === 0 && flex.length === 0) return null;
  return (
    <div className={`space-y-3.5 ${className}`}>
      <PresenceGroup
        label={tx('Core', 'Tướng chính')}
        hint={tx('On at least 80% of boards', 'Có trong từ 80% đội hình trở lên')}
        units={core}
      />
      <PresenceGroup
        label={tx('Swappable', 'Có thể thay')}
        hint={tx('On 30% to 80% of boards', 'Có trong 30% đến 80% đội hình')}
        units={flex}
      />
    </div>
  );
};
