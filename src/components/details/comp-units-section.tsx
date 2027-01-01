/**
 * "Tướng" on the comp page, all from the comp's ranked boards: every unit with how often it is on the board and where
 * the comp places at each star level, what players swap in, and how the games end. Renders nothing it has no data for.
 */
import React, { useMemo, useState } from 'react';
import { champById } from '../../data/gameData';
import { starBreakpoints, unitPresenceMap } from '../../lib/comp-guide-facts';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { Champion, MetaComp, UnitPresence } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { DrawerSectionTitle } from '../comps/comp-list-ui';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { deltaColor, placeColor, PlaceBars } from './detail-ui';

const LABEL = 'text-[12px] text-[#8B919C]';
const STAR = '★';
/** Rows a phone shows before "Xem thêm"; a lone hidden row is just shown */
const PHONE_ROWS = 6;

const fmtPlace = (n: number) => n.toFixed(2);
const fmtPct = (n: number) => (n < 1 ? '<1%' : `${Math.round(n)}%`);

/** Observed placement shares (1st..8th, in %). Null when the sample has no histogram. */
export function placementShares(comp: MetaComp): number[] | null {
  const hist = comp.placeHist;
  if (!hasObservedSample(comp) || !Array.isArray(hist) || hist.length !== 8) return null;
  const clean = hist.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
  const total = clean.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  // Served as fractions by some payloads, as percents by others
  return total <= 1.05 ? clean.map((v) => v * 100) : clean;
}

const starRowsOf = (comp: MetaComp) => {
  const rates = comp.starRates ?? {};
  const presence = [...(comp.coreUnits ?? []), ...(comp.flexUnits ?? [])];
  const byId = new Map(presence.map((p) => [p.champId, p]));
  const ids = presence.length > 0 ? presence.map((p) => p.champId) : comp.units.map((u) => u.champId);
  return ids
    .filter((id) => rates[id]?.length && champById.has(id))
    .map((id) => ({ champ: champById.get(id) as Champion, presence: byId.get(id), stars: rates[id] }));
};

/** Units on 10–30% of the boards: what players swap in, best average first */
const optionsOf = (comp: MetaComp) =>
  (comp.optionUnits ?? [])
    .filter((o) => champById.has(o.champId) && o.avgPlace !== undefined)
    .sort((a, b) => (a.avgPlace ?? 9) - (b.avgPlace ?? 9));

export const hasUnitsSection = (comp: MetaComp): boolean =>
  hasObservedSample(comp) && (starRowsOf(comp).length > 0 || optionsOf(comp).length > 0 || placementShares(comp) !== null);

/** "77% · 3.56 ▲0.24": on-board share, then the comp's avg place with the unit and its gap to the comp */
const PresenceLine: React.FC<{ p: UnitPresence }> = ({ p }) => (
  <span className="flex flex-wrap items-baseline gap-x-1.5 font-mono-num text-[12px] text-[#8B919C]">
    <span>{fmtPct(p.share)}</span>
    {/* A core unit is on nearly every board: its gap is ~0 by definition, so under 0.05 nothing is shown */}
    {p.avgPlace !== undefined && p.placeDelta !== undefined && Math.abs(p.placeDelta) >= 0.05 && (
      <span
        className="inline-flex items-baseline gap-1 whitespace-nowrap"
        title={tx('Avg place with this unit · vs the comp average', 'Hạng TB khi có tướng · so với hạng TB của đội')}
      >
        <span style={{ color: placeColor(p.avgPlace) }}>{fmtPlace(p.avgPlace)}</span>
        <span style={{ color: deltaColor(p.placeDelta) }}>
          <PlaceDelta delta={p.placeDelta} />
        </span>
      </span>
    )}
  </span>
);

const UnitCell: React.FC<{ champ: Champion; presence?: UnitPresence }> = ({ champ, presence }) => {
  const { locName } = useLanguage();
  return (
    <div className="flex min-w-0 items-center gap-2">
      <ChampPortrait champId={champ.apiName} size="xs" />
      <div className="min-w-0">
        <EntityLink
          kind="unit"
          id={champ.apiName}
          className="block cursor-pointer truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white"
        >
          {locName(champ)}
        </EntityLink>
        {presence && <PresenceLine p={presence} />}
      </div>
    </div>
  );
};

/**
 * How often each unit ends at 1★/2★/3★ and the comp's avg place at each. The most common star level is bold; a level
 * on under 5% of boards is greyed (too few games to read).
 */
const StarTable: React.FC<{ comp: MetaComp; rows: ReturnType<typeof starRowsOf> }> = ({ comp, rows }) => {
  const boards = comp.analysedBoards ?? 0;
  const onBoard = unitPresenceMap(comp);
  // Phones: 46px number columns leave the name ~80px at 360px wide ("Seraphine" fits, not "Gra…")
  const [all, setAll] = useState(false);
  const hidden = rows.length - PHONE_ROWS;
  const COLS = 'grid grid-cols-[minmax(0,1fr)_repeat(3,46px)] sm:grid-cols-[minmax(0,1fr)_repeat(3,76px)] items-center gap-x-1.5 sm:gap-x-2';
  return (
    <div className="space-y-2">
      <DrawerSectionTitle note={tx('avg place at each star level, and how often', 'hạng TB của đội ở từng mức sao, và % số trận')}>
        {tx('How many stars', 'Nên lên mấy sao')}
      </DrawerSectionTitle>
      <div>
        <div className={`${COLS} px-2 pb-1 ${LABEL}`}>
          <span className="truncate">{tx('Unit, % on boards', 'Tướng, % có mặt')}</span>
          {[1, 2, 3].map((s) => (
            <span key={s} className="text-right text-[#F5C451]">
              {STAR.repeat(s)}
            </span>
          ))}
        </div>
        <ul className="divide-y divide-white/[0.05] rounded-[8px] bg-[#111318]">
          {rows.map(({ champ, presence, stars }, i) => {
            const by = new Map(stars.map((s) => [s.stars, s]));
            const mostCommon = [...stars].sort((a, b) => b.rate - a.rate)[0]?.stars;
            return (
              <li key={champ.apiName} className={`${COLS} px-2 py-1.5 ${!all && hidden > 1 && i >= PHONE_ROWS ? 'max-sm:hidden' : ''}`}>
                <UnitCell champ={champ} presence={presence} />
                {([1, 2, 3] as const).map((s) => {
                  const st = by.get(s);
                  if (!st || st.rate < 1) {
                    return (
                      <span key={s} className="text-right font-mono-num text-[12px] text-[#848B98]">
                        —
                      </span>
                    );
                  }
                  // under 5% of the unit's boards, or under 8 of them: too few games to read
                  const games = ((st.rate / 100) * boards * (onBoard.get(champ.apiName) ?? 100)) / 100;
                  const thin = st.rate < 5 || (boards > 0 && games < 8);
                  return (
                    <span key={s} className="flex flex-col items-end leading-tight">
                      <span
                        className={`font-mono-num text-[13px] ${s === mostCommon ? 'font-semibold' : ''}`}
                        style={{ color: thin ? '#848B98' : placeColor(st.avgPlace) }}
                      >
                        {fmtPlace(st.avgPlace)}
                      </span>
                      <span className={`font-mono-num text-[12px] ${thin ? 'text-[#848B98]' : 'text-[#8B919C]'}`}>
                        {fmtPct(st.rate)}
                      </span>
                    </span>
                  );
                })}
              </li>
            );
          })}
        </ul>
        {!all && hidden > 1 && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="mt-1.5 h-9 w-full cursor-pointer rounded-[8px] bg-[#1F222B] text-[12px] font-semibold text-[#E5E7EB] sm:hidden"
          >
            {tx('Show {n} more units', 'Xem thêm {n} tướng', { n: hidden })}
          </button>
        )}
      </div>
    </div>
  );
};

/** The short answer to "Nên lên mấy sao": the star levels that move the comp's average most, as portraits */
const BestStars: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const { locName } = useLanguage();
  const best = useMemo(
    () =>
      starBreakpoints(comp.starRates, comp.analysedBoards ?? 0, 4, {
        presence: unitPresenceMap(comp),
        onBoard: new Set(comp.units.map((u) => u.champId)),
      }).filter((b) => champById.has(b.champId)),
    [comp]
  );
  if (best.length === 0) return null;
  return (
    <div className="space-y-2.5">
      <DrawerSectionTitle note={tx('comp average, against one star less', 'hạng TB của đội, so với khi ít hơn 1 sao')}>
        {tx('Stars worth hitting', 'Đáng lên sao nhất')}
      </DrawerSectionTitle>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        {best.map((b) => {
          const champ = champById.get(b.champId) as Champion;
          return (
            <li key={b.champId} className="flex min-w-0 items-end gap-2">
              <ChampPortrait champId={b.champId} stars={b.stars} size="xs" />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-semibold text-[#F3F4F6]">{locName(champ)}</div>
                <div className="flex flex-wrap items-baseline gap-x-1.5 text-[12px] text-[#9CA3AF]">
                  <span className="font-mono-num font-semibold" style={{ color: placeColor(b.avgPlace) }}>
                    {fmtPlace(b.avgPlace)}
                  </span>
                  <span className="font-mono-num" style={{ color: deltaColor(b.avgPlace - b.belowAvgPlace) }}>
                    <PlaceDelta delta={b.avgPlace - b.belowAvgPlace} />
                  </span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export const CompUnitsSection: React.FC<{ comp: MetaComp }> = ({ comp }) => {
  const rows = useMemo(() => starRowsOf(comp), [comp]);
  const options = useMemo(() => optionsOf(comp), [comp]);
  const shares = useMemo(() => placementShares(comp), [comp]);
  return (
    <div className={`grid grid-cols-1 gap-x-10 gap-y-6 ${rows.length > 0 ? 'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]' : ''}`}>
      {rows.length > 0 && <StarTable comp={comp} rows={rows} />}
      {/* Phones: the short blocks first, the long table last */}
      <div className="space-y-6 max-lg:order-first">
        <BestStars comp={comp} />
        {shares && (
          <div className="space-y-3">
            <DrawerSectionTitle>{tx('Placement spread', 'Phân bố hạng')}</DrawerSectionTitle>
            <div className="max-w-[440px]">
              <PlaceBars hist={shares} />
              <div className="mt-1 grid grid-cols-8 gap-1.5 text-center font-mono-num text-[11px] text-[#D1D5DB]">
                {shares.map((pct, i) => (
                  <span key={i}>{pct.toFixed(0)}%</span>
                ))}
              </div>
            </div>
          </div>
        )}
        {options.length > 0 && (
          <div className="space-y-2.5">
            <DrawerSectionTitle note={tx('on 10–30% of boards', 'có trong 10–30% số trận')}>
              {tx('Other options', 'Lựa chọn khác')}
            </DrawerSectionTitle>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {options.map((o) => (
                <li key={o.champId} className="min-w-0">
                  <UnitCell champ={champById.get(o.champId) as Champion} presence={o} />
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
