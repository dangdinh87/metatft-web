/**
 * "Trang bị" tab of an open comp (rebuilt 08/12/2026 after "không có ai thiết kế như vậy, thật sự quá tệ").
 * Follows what MetaTFT / Blitz / tactics.tools share: every number is labeled, how often a build is played is a
 * bar with "% ván", and the placement change sits in brackets right after the avg place ("3.06 (−0.44)").
 *
 *  1. Ai cầm đồ — one group per item holder; one line per observed 3-item build (most played first):
 *     items | share-of-games bar | avg place (change). Fallback swaps ("Thiếu đồ thì thay bằng") are labeled as
 *     suggestions, not stats.
 *  2. Món làm hạng thay đổi — items that lift the comp (green) and items that drag it (red), each labeled.
 *  3. Nên lên mấy sao — only units whose star level really changes the result (≥ 2 levels each on ≥ 10% of
 *     games); no 1★/2★/3★ grid full of dashes.
 * One container per section with row hairlines (DESIGN.md: never one card per list item).
 */
import React from 'react';
import {
  champById,
  getDeltaTextColor,
  getPlaceTextColor,
  itemById,
  resolveCanonicalItemId,
} from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { hasObservedSample } from '../../lib/observed-stats';
import type { BoardUnit, Champion, ItemComboStat, MetaComp, TftItem } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { ItemIcon } from '../common/ItemIcon';
import { DrawerSectionTitle } from './comp-list-ui';
import { CompItemBoostsSection } from './comp-item-boosts-ui';

export interface CompItemHolder {
  unit: BoardUnit;
  champ: Champion;
  role: 'carry' | 'tank' | 'flex';
  /** Observed combos, best first. Empty → `guideItems` is shown without numbers. */
  combos: ItemComboStat[];
  /** Hand-authored build (already resolved to known item ids). */
  guideItems: string[];
  flexItems: TftItem[];
}

interface CompItemsPanelProps {
  comp: MetaComp;
  holders: CompItemHolder[];
  itemDeltaRows: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }>;
  starUnits: BoardUnit[];
  /** Items the player can build from the components in their bag: a green ring marks them. */
  bagCraftable: Set<string>;
}

/** Builds shown per holder (the big sites show 2–3) */
const BUILDS_PER_HOLDER = 3;
/** A build needs this many games to be listed: a handful of games gives 1.00 avg places that mean nothing */
const MIN_BUILD_GAMES = 10;
/** A star level counts as a real option when at least this share of the unit's games ends on it */
const STAR_OPTION_SHARE = 10;

const CONTAINER = 'rounded-[10px] bg-[#181B22] border border-white/[0.06]';
const HAIRLINE = 'border-t border-white/[0.06]';

/** "3.06 (−0.44)": avg place in its place colour, the change in brackets in green/red (MetaTFT's format) */
const PlaceWithDelta: React.FC<{ avgPlace: number; placeDelta: number }> = ({ avgPlace, placeDelta }) => (
  <span className="inline-flex items-baseline gap-1 font-mono-num whitespace-nowrap">
    <span className="text-[13px] font-bold" style={{ color: getPlaceTextColor(avgPlace) }}>
      {avgPlace.toFixed(2)}
    </span>
    {Number.isFinite(placeDelta) && Math.abs(placeDelta) >= 0.005 && (
      <span className="text-[11px] font-semibold" style={{ color: getDeltaTextColor(placeDelta) }}>
        ({placeDelta > 0 ? '+' : '−'}
        {Math.abs(placeDelta).toFixed(2)})
      </span>
    )}
  </span>
);

/** Share of games as a thin bar + "38%": how often players actually run this */
const ShareBar: React.FC<{ pct: number; max: number }> = ({ pct, max }) => (
  <span className="flex items-center gap-2 min-w-0">
    <span className="relative h-1.5 flex-1 min-w-[48px] rounded-full bg-white/[0.06] overflow-hidden">
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-[#8B919C]"
        style={{ width: `${Math.max(3, Math.min(100, (pct / Math.max(max, 1)) * 100))}%` }}
      />
    </span>
    <span className="w-10 text-right font-mono-num text-[12px] text-[#C9CDD4]">{pct < 1 ? '<1' : Math.round(pct)}%</span>
  </span>
);

// Build line: items (fixed, so every bar starts at the same x) | share bar + % | avg (change). Fixed tracks,
// left-aligned: a bar stretched across the whole drawer read as a progress bar, not a share
const BUILD_GRID = 'grid grid-cols-[104px_minmax(96px,180px)_auto] items-center gap-x-4 justify-start';

const HolderGroup: React.FC<{
  holder: CompItemHolder;
  boards: number;
  bagCraftable: Set<string>;
  first: boolean;
  /** Largest share among every listed build of the tab: one scale for all bars, so 10% reads longer than 7% */
  maxShare: number;
}> = ({ holder, boards, bagCraftable, first, maxShare }) => {
  const { locName } = useLanguage();
  const ring = (iid: string) => (bagCraftable.has(resolveCanonicalItemId(iid)) ? 'ring-1 ring-[#10B981]' : '');
  const builds = holder.combos.filter((c) => c.games >= MIN_BUILD_GAMES).slice(0, BUILDS_PER_HOLDER);
  const share = (c: ItemComboStat) => (boards > 0 ? (c.games / boards) * 100 : 0);
  const role =
    holder.role === 'carry' ? tx('Carry', 'Chủ lực') : holder.role === 'tank' ? tx('Tank', 'Đỡ đòn') : tx('Holder', 'Cầm đồ');

  return (
    <div className={`grid grid-cols-1 md:grid-cols-[180px_minmax(0,1fr)] gap-x-6 gap-y-2 px-4 py-3 ${first ? '' : HAIRLINE}`}>
      <div className="flex items-center gap-3 min-w-0">
        <ChampPortrait champId={holder.unit.champId} stars={holder.unit.stars} size="sm" />
        <div className="min-w-0">
          <div className="text-[14px] font-semibold text-[#F3F4F6] truncate">{locName(holder.champ)}</div>
          <div className="text-[12px] text-[#8B919C]">{role}</div>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 min-w-0">
        {builds.length > 0
          ? builds.map((c, i) => (
              <div key={c.items.join('+')} className={BUILD_GRID} title={tx('{n} games', '{n} ván', { n: c.games })}>
                <span className="flex items-center gap-1">
                  {c.items.map((iid, k) => (
                    <ItemIcon key={`${iid}-${k}`} itemId={iid} size="md" className={`${ring(iid)} ${i === 0 ? '' : 'opacity-80'}`} />
                  ))}
                </span>
                <ShareBar pct={share(c)} max={maxShare} />
                <PlaceWithDelta avgPlace={c.avgPlace} placeDelta={c.placeDelta} />
              </div>
            ))
          : (
            // No observed builds yet: the guide build, plainly marked as a suggestion
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                {holder.guideItems.map((iid, k) => (
                  <ItemIcon key={`${iid}-${k}`} itemId={iid} size="md" className={ring(iid)} />
                ))}
              </span>
              <span className="text-[12px] text-[#8B919C]">
                {holder.guideItems.length > 0
                  ? tx('suggested build', 'bộ gợi ý')
                  : tx('Not enough games yet', 'Chưa đủ ván để thống kê')}
              </span>
            </div>
          )}
        {holder.flexItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-0.5">
            <span className="text-[12px] text-[#8B919C]">{tx('Missing items? Swap in', 'Thiếu đồ thì thay bằng')}</span>
            <span className="flex items-center gap-1">
              {holder.flexItems.map((it) => (
                <ItemIcon key={it.apiName} itemId={it.apiName} size="xs" />
              ))}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

/** Star levels worth showing for a unit: ≥ 2 levels each on ≥ STAR_OPTION_SHARE % of its games */
function starOptions(comp: MetaComp, unit: BoardUnit) {
  if (!hasObservedSample(comp)) return [];
  const rates = (comp.starRates?.[unit.champId] ?? []).filter((s) => s.rate >= STAR_OPTION_SHARE);
  return rates.length >= 2 ? [...rates].sort((a, b) => a.stars - b.stars) : [];
}

export const CompItemsPanel: React.FC<CompItemsPanelProps> = ({ comp, holders, itemDeltaRows, starUnits, bagCraftable }) => {
  const { locName } = useLanguage();
  const boards = comp.analysedBoards ?? comp.gamesSampled ?? 0;
  const observed = holders.some((h) => h.combos.some((c) => c.games >= MIN_BUILD_GAMES));
  const maxShare = Math.max(
    1,
    ...holders.flatMap((h) => h.combos.filter((c) => c.games >= MIN_BUILD_GAMES).map((c) => (boards > 0 ? (c.games / boards) * 100 : 0)))
  );

  // Items that move the placement, split by direction; ≥ 0.05 places so noise doesn't make the list
  const lift = itemDeltaRows.filter((r) => r.placeDelta <= -0.05).sort((a, b) => a.placeDelta - b.placeDelta).slice(0, 5);
  const drag = itemDeltaRows.filter((r) => r.placeDelta >= 0.05).sort((a, b) => b.placeDelta - a.placeDelta).slice(0, 3);
  const starRows = starUnits.map((u) => ({ unit: u, options: starOptions(comp, u) })).filter((r) => r.options.length > 0);

  const itemLine = (row: (typeof itemDeltaRows)[number], first: boolean) => {
    const item = itemById.get(row.itemId);
    if (!item) return null;
    return (
      <div
        key={row.itemId}
        className={`flex items-center justify-between gap-3 px-3 py-2 ${first ? '' : HAIRLINE}`}
        title={tx('{n} games', '{n} ván', { n: row.games })}
      >
        <span className="flex items-center gap-2 min-w-0">
          <ItemIcon itemId={item.apiName} size="sm" />
          <span className="text-[13px] text-[#E5E7EB] truncate">{locName(item)}</span>
        </span>
        <PlaceWithDelta avgPlace={row.avgPlace} placeDelta={row.placeDelta} />
      </div>
    );
  };

  return (
    <div className="p-4 sm:p-5 space-y-6">
      {holders.length > 0 && (
        <section className="space-y-2.5">
          <DrawerSectionTitle note={observed ? tx('from ranked games', 'từ trận rank') : tx('suggested', 'gợi ý')}>
            {tx('Who holds items', 'Ai cầm đồ')}
          </DrawerSectionTitle>
          <div className={CONTAINER}>
            {/* Phones: no column row, so one line names the numbers */}
            {observed && (
              <div className="md:hidden px-4 pt-2.5 text-[11px] text-[#8B919C]">
                {tx('Build · share of games · avg place (change)', 'Bộ đồ · tỉ lệ ván · hạng TB (chênh lệch)')}
              </div>
            )}
            {/* Column labels once, aligned with the build lines (md+) */}
            {observed && (
              <div className="hidden md:grid grid-cols-[180px_minmax(0,1fr)] gap-x-6 px-4 pt-2.5 pb-1 text-[11px] text-[#8B919C]">
                <span>{tx('Unit', 'Tướng')}</span>
                <span className={BUILD_GRID}>
                  <span>{tx('Build', 'Bộ đồ')}</span>
                  <span>{tx('Share of games', 'Tỉ lệ ván')}</span>
                  <span>{tx('Avg place (change)', 'Hạng TB (chênh lệch)')}</span>
                </span>
              </div>
            )}
            {holders.map((h, i) => (
              <HolderGroup
                key={`${h.role}-${h.unit.champId}`}
                holder={h}
                boards={boards}
                bagCraftable={bagCraftable}
                first={i === 0}
                maxShare={maxShare}
              />
            ))}
          </div>
        </section>
      )}

      <CompItemBoostsSection comp={comp} />

      {(lift.length > 0 || drag.length > 0 || starRows.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {(lift.length > 0 || drag.length > 0) && (
            <section className="space-y-2.5">
              <DrawerSectionTitle note={tx('avg place when the comp has the item (change)', 'hạng TB khi có món (chênh lệch)')}>
                {tx('Items that move the placement', 'Món làm hạng thay đổi')}
              </DrawerSectionTitle>
              {lift.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-[#10B981]">{tx('Better', 'Tốt lên')}</div>
                  <div className={CONTAINER}>{lift.map((r, i) => itemLine(r, i === 0))}</div>
                </div>
              )}
              {drag.length > 0 && (
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-[#F43F5E]">{tx('Worse', 'Tệ đi')}</div>
                  <div className={CONTAINER}>{drag.map((r, i) => itemLine(r, i === 0))}</div>
                </div>
              )}
            </section>
          )}

          {starRows.length > 0 && (
            <section className="space-y-2.5">
              <DrawerSectionTitle note={tx('share of games · avg place', 'tỉ lệ ván · hạng TB')}>
                {tx('How many stars', 'Nên lên mấy sao')}
              </DrawerSectionTitle>
              <div className={CONTAINER}>
                {starRows.map(({ unit, options }, i) => {
                  const champ = champById.get(unit.champId);
                  if (!champ) return null;
                  const best = options.reduce((a, b) => (b.avgPlace < a.avgPlace ? b : a));
                  return (
                    <div key={unit.champId} className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2 ${i === 0 ? '' : HAIRLINE}`}>
                      <span className="flex items-center gap-2 w-[130px] min-w-0">
                        <ChampPortrait champId={unit.champId} size="xs" />
                        <span className="text-[13px] font-semibold text-[#E5E7EB] truncate">{locName(champ)}</span>
                      </span>
                      {options.map((s) => (
                        <span key={s.stars} className="inline-flex items-baseline gap-1.5 font-mono-num">
                          <span className={`text-[12px] ${s === best ? 'text-[#F5C451]' : 'text-[#C9CDD4]'}`}>{'★'.repeat(s.stars)}</span>
                          <span className="text-[12px] text-[#8B919C]">{Math.round(s.rate)}%</span>
                          <span className="text-[13px] font-bold" style={{ color: getPlaceTextColor(s.avgPlace) }}>
                            {s.avgPlace.toFixed(2)}
                          </span>
                        </span>
                      ))}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
