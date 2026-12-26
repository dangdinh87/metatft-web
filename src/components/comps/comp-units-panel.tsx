/**
 * "Tướng" tab of an open comp (12/12/2026, Định: "web mình rối, nhiều chữ, tỉ lệ khó hiểu"): everything about
 * the units that used to be spread over Bắt đầu nhanh / Trang bị / Tiêu vàng, in one calm panel.
 *  1. Tướng chính / Có thể thay / Lựa chọn khác: share of the comp's boards each unit is on (UnitPresenceBlock).
 *  2. Nên lên mấy sao: one fixed column per star level, each cell = avg place over the share of games, stacked
 *     so a 390px phone fits (the old one-line cells "★★ 35% 3.30" ran into each other and off the screen).
 *     A star level is shown only when it covers ≥ STAR_MIN_BOARDS boards: 3 boards made "★★ 1.33".
 *  3. Chốt bài khi: the comp's hand-written commit conditions, a plain checklist.
 */
import React from 'react';
import { champById, getPlaceTextColor } from '../../data/gameData';
import { STAR_MIN_BOARDS, unitPresenceMap } from '../../lib/comp-guide-facts';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { BoardUnit, MetaComp, UnitStarStat } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { CheckIcon } from '../common/ui-icons';
import { UnitPresenceBlock } from './comp-signals-ui';
import { DrawerSectionTitle } from './comp-list-ui';

/** A star level counts as an option when at least this share of the unit's games ends on it */
const STAR_OPTION_SHARE = 10;

interface StarRow {
  unit: BoardUnit;
  options: UnitStarStat[];
}

/** Units with ≥ 2 star levels, each on ≥ STAR_OPTION_SHARE % of games and ≥ STAR_MIN_BOARDS boards */
export function buildStarRows(comp: MetaComp, units: BoardUnit[]): StarRow[] {
  if (!hasObservedSample(comp)) return [];
  const boards = comp.analysedBoards ?? comp.gamesSampled ?? 0;
  // starRates rates are % of the boards that field the unit: its sample is that share of the comp's boards
  const presence = unitPresenceMap(comp);
  return units
    .map((unit) => ({
      unit,
      options: (comp.starRates?.[unit.champId] ?? [])
        .filter((s) => s.rate >= STAR_OPTION_SHARE && (s.rate / 100) * ((boards * (presence.get(unit.champId) ?? 0)) / 100) >= STAR_MIN_BOARDS)
        .sort((a, b) => a.stars - b.stars),
    }))
    .filter((r) => r.options.length >= 2);
}

/** Whether the tab has anything to show (hidden otherwise, like the augments tab) */
export function hasUnitsPanelContent(comp: MetaComp, units: BoardUnit[], whenToPlay: string[]): boolean {
  return (
    (comp.coreUnits?.length ?? 0) + (comp.flexUnits?.length ?? 0) > 0 ||
    buildStarRows(comp, units).length > 0 ||
    whenToPlay.length > 0
  );
}

const StarTable: React.FC<{ rows: StarRow[] }> = ({ rows }) => {
  const { locName } = useLanguage();
  // Only the star levels some row has: no empty column
  const levels = ([1, 2, 3] as const).filter((st) => rows.some((r) => r.options.some((o) => o.stars === st)));
  const grid = { gridTemplateColumns: `minmax(0,1fr) repeat(${levels.length}, 56px)` };
  return (
    <div className="max-w-[440px] rounded-[10px] bg-[#181B22] border border-white/[0.06] divide-y divide-white/[0.06]">
      <div className="grid items-center gap-x-2 px-3 py-1.5 text-[11px] text-[#8B919C]" style={grid}>
        <span>{tx('Unit', 'Tướng')}</span>
        {levels.map((st) => (
          <span key={st} className="text-center text-[#F5C451] tracking-[-0.05em]" aria-label={tx('{n} stars', '{n} sao', { n: st })}>
            {'★'.repeat(st)}
          </span>
        ))}
      </div>
      {rows.map(({ unit, options }) => {
        const champ = champById.get(unit.champId);
        if (!champ) return null;
        const best = options.reduce((a, b) => (b.avgPlace < a.avgPlace ? b : a));
        return (
          <div key={unit.champId} className="grid items-center gap-x-2 px-3 py-1.5" style={grid}>
            <span className="flex items-center gap-2 min-w-0">
              <ChampPortrait champId={unit.champId} size="xs" link={false} />
              <EntityLink kind="unit" id={unit.champId} className="truncate text-[13px] font-semibold text-[#E5E7EB] hover:text-white">
                {locName(champ)}
              </EntityLink>
            </span>
            {levels.map((st) => {
              const s = options.find((o) => o.stars === st);
              return s ? (
                <span
                  key={st}
                  className={`flex flex-col items-center leading-none rounded-[6px] py-1 ${s === best ? 'bg-white/[0.05]' : ''}`}
                  title={tx('Avg place {avg} · {pct}% of games', 'Hạng TB {avg} · {pct}% số trận', {
                    avg: s.avgPlace.toFixed(2),
                    pct: Math.round(s.rate),
                  })}
                >
                  <span className="font-mono-num text-[14px] font-bold" style={{ color: getPlaceTextColor(s.avgPlace) }}>
                    {s.avgPlace.toFixed(2)}
                  </span>
                  <span className="mt-1 font-mono-num text-[11px] text-[#8B919C]">{Math.round(s.rate)}%</span>
                </span>
              ) : (
                <span key={st} className="text-center text-[#4B5260]">—</span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

export const CompUnitsPanel: React.FC<{ comp: MetaComp; units: BoardUnit[]; whenToPlay: string[]; className?: string }> = ({
  comp,
  units,
  whenToPlay,
  className = '',
}) => {
  const { t } = useLanguage();
  const starRows = buildStarRows(comp, units);
  const hasPresence = (comp.coreUnits?.length ?? 0) + (comp.flexUnits?.length ?? 0) > 0;
  return (
    <div className={`grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-6 ${className}`}>
      {hasPresence && (
        <section className="space-y-3 min-w-0">
          <DrawerSectionTitle note={tx('share of games with the unit · ▲ the comp places better with it, ▼ worse', '% số trận có tướng đó · ▲ có tướng thì đội về hạng cao hơn, ▼ thấp hơn')}>
            {tx('Core and flex units', 'Tướng trong đội')}
          </DrawerSectionTitle>
          <UnitPresenceBlock comp={comp} />
        </section>
      )}
      <div className="space-y-6 min-w-0">
        {starRows.length > 0 && (
          <section className="space-y-2.5">
            <DrawerSectionTitle note={tx('avg place · share of games', 'số trên: hạng TB của đội · số dưới: % số trận')}>
              {tx('How many stars', 'Nên lên mấy sao')}
            </DrawerSectionTitle>
            <StarTable rows={starRows} />
          </section>
        )}
        {whenToPlay.length > 0 && (
          <section className="space-y-2.5">
            <DrawerSectionTitle>{t('comps.drawer.whenToPlay')}</DrawerSectionTitle>
            <ul className="space-y-1.5">
              {whenToPlay.map((cond, idx) => (
                <li key={idx} className="flex items-start gap-2 text-[13px] leading-snug text-[#CBD5E1]">
                  <CheckIcon className="w-3.5 h-3.5 shrink-0 mt-[2px] text-[#10B981]" />
                  <span>{cond}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
};
