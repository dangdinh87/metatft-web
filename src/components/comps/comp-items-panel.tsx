/**
 * "Trang bị" of a comp: the comp drawer's tab AND the comp page's tab render this one component
 * (09/12/2026, Định: "cần làm tốt hơn" on the drawer; the page had its own, different copy).
 *
 *  1. Ai cầm đồ: one cell per item holder, two per row on wide screens (one column left half the drawer empty).
 *     A cell = portrait, name, role; then one line per observed build (≥ MIN_BUILD_GAMES games):
 *     3 items · avg place (change) · share of games (bar on ONE scale for the tab + %). Then "Thay được": items
 *     that stand in for a missing one (suggestions, not stats).
 *  2. Đi chợ (optional): carousel components in order, each with the comp's items it goes into.
 *  3. Mạnh lên khi có: items that lift the comp a tier (comp-item-boosts-ui).
 *  4. Món làm hạng thay đổi: "Tốt lên" / "Tệ đi", name and number side by side (they were 400px apart).
 *  5. Nên lên mấy sao (optional, the drawer: the page has the full star table).
 * One container per list with hairlines between cells (DESIGN.md: never one card per list item).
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
import type { BoardUnit, ItemComboStat, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon, type ItemIconProps } from '../common/ItemIcon';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { ChevronIcon } from '../common/ui-icons';
import { DrawerSectionTitle } from './comp-list-ui';
import { CompItemBoostsSection } from './comp-item-boosts-ui';
import { holderRoleLabel, type CarouselPick, type CompItemHolder } from './comp-item-holders';
import { ITEM_DELTA_MIN_GAMES, splitItemDeltas } from './comp-item-signals';

export type { CompItemHolder } from './comp-item-holders';

interface CompItemsPanelProps {
  comp: MetaComp;
  holders: CompItemHolder[];
  itemDeltaRows: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }>;
  /** Units for "Nên lên mấy sao"; leave out where the page shows its own star table. */
  starUnits?: BoardUnit[];
  /** Items the player can build from the components in their bag: a green ring marks them. */
  bagCraftable?: Set<string>;
  /** Carousel order ("Đi chợ"); leave out to hide the row. */
  carousel?: CarouselPick[];
  /** Live stats failed to load: say so instead of claiming the comp has too few games. */
  statsUnavailable?: boolean;
  className?: string;
}

/** A star level counts as a real option when at least this share of the unit's games ends on it */
const STAR_OPTION_SHARE = 10;

const CELL = 'bg-[#181B22]';
/** Hairline grid: the 1px gaps show the container's tint between cells */
const HAIRLINE_GRID = 'overflow-hidden rounded-[10px] border border-white/[0.06] bg-white/[0.06] grid gap-px';
const LIST = 'rounded-[10px] bg-[#181B22] border border-white/[0.06] divide-y divide-white/[0.06] max-w-[480px]';
const EMPTY_SET: ReadonlySet<string> = new Set();

/** Item icon that opens the item page, with its tooltip */
const ItemLink: React.FC<{ itemId: string; size?: ItemIconProps['size']; className?: string }> = ({
  itemId,
  size = 'md',
  className = '',
}) =>
  itemById.has(itemId) ? (
    <ItemTooltipTrigger itemId={itemId}>
      <EntityLink kind="item" id={itemId} className="inline-flex shrink-0">
        <ItemIcon itemId={itemId} size={size} showTooltip={false} className={`cursor-pointer ${className}`} />
      </EntityLink>
    </ItemTooltipTrigger>
  ) : null;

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

/** Share of games: a short bar on the tab's one scale + "9%" */
const ShareBar: React.FC<{ pct: number; max: number }> = ({ pct, max }) => (
  <span className="flex items-center gap-2">
    <span className="relative h-1.5 w-10 sm:w-16 shrink-0 rounded-full bg-white/[0.06] overflow-hidden">
      <span
        className="absolute inset-y-0 left-0 rounded-full bg-[#8B919C]"
        style={{ width: `${Math.max(4, Math.min(100, (pct / Math.max(max, 1)) * 100))}%` }}
      />
    </span>
    <span className="w-9 font-mono-num text-[12px] text-[#C9CDD4]">{pct < 1 ? '<1' : Math.round(pct)}%</span>
  </span>
);

// items (3 × 32px + gaps) | avg (change) | share. Fixed tracks so every line of every cell lines up
const BUILD_GRID = 'grid grid-cols-[104px_88px_auto] sm:grid-cols-[104px_96px_auto] items-center gap-x-3';

const HolderCell: React.FC<{
  holder: CompItemHolder;
  boards: number;
  bagCraftable: ReadonlySet<string>;
  maxShare: number;
  statsUnavailable?: boolean;
}> = ({ holder, boards, bagCraftable, maxShare, statsUnavailable = false }) => {
  const { locName } = useLanguage();
  const ring = (iid: string) => (bagCraftable.has(resolveCanonicalItemId(iid)) ? 'ring-1 ring-[#10B981]' : '');
  const share = (c: ItemComboStat) => (boards > 0 ? (c.games / boards) * 100 : 0);

  return (
    <div className={`${CELL} min-w-0 px-3 py-3 sm:px-4`}>
      <div className="flex items-center gap-2.5 min-w-0">
        <ChampPortrait champId={holder.unit.champId} stars={holder.unit.stars} size="xs" />
        <div className="min-w-0">
          <EntityLink
            kind="unit"
            id={holder.unit.champId}
            className="block truncate text-[14px] font-semibold text-[#F3F4F6] hover:text-white cursor-pointer"
          >
            {locName(holder.champ)}
          </EntityLink>
          <div className="text-[12px] text-[#8B919C]">{holderRoleLabel(holder.role)}</div>
        </div>
      </div>

      <div className="mt-2.5 space-y-1.5">
        {holder.combos.length > 0 ? (
          holder.combos.map((c) => (
            <div key={c.items.join('+')} className={BUILD_GRID} title={tx('{n} games', '{n} ván', { n: c.games })}>
              <span className="flex items-center gap-1">
                {c.items.map((iid, k) => (
                  <ItemLink key={`${iid}-${k}`} itemId={iid} className={ring(iid)} />
                ))}
              </span>
              <PlaceWithDelta avgPlace={c.avgPlace} placeDelta={c.placeDelta} />
              <ShareBar pct={share(c)} max={maxShare} />
            </div>
          ))
        ) : (
          // No build with enough games: the lineup's items, plainly marked as not a stat
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              {holder.guideItems.map((iid, k) => (
                <ItemLink key={`${iid}-${k}`} itemId={iid} className={ring(iid)} />
              ))}
            </span>
            <span className="text-[12px] text-[#8B919C]">
              {statsUnavailable
                ? tx('Stats did not load', 'Chưa tải được số liệu')
                : tx('Not enough games yet', 'Chưa đủ ván để thống kê')}
            </span>
          </div>
        )}
      </div>

      {holder.flexItems.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[12px] text-[#8B919C]">{tx('Can swap in', 'Thay được')}</span>
          <span className="flex items-center gap-1">
            {holder.flexItems.map((it) => (
              <ItemLink key={it.apiName} itemId={it.apiName} size="sm" className="opacity-90" />
            ))}
          </span>
        </div>
      )}
    </div>
  );
};

/** Star levels worth showing for a unit: ≥ 2 levels each on ≥ STAR_OPTION_SHARE % of its games */
function starOptions(comp: MetaComp, unit: BoardUnit) {
  if (!hasObservedSample(comp)) return [];
  const rates = (comp.starRates?.[unit.champId] ?? []).filter((s) => s.rate >= STAR_OPTION_SHARE);
  return rates.length >= 2 ? [...rates].sort((a, b) => a.stars - b.stars) : [];
}

export const CompItemsPanel: React.FC<CompItemsPanelProps> = ({
  comp,
  holders,
  itemDeltaRows,
  starUnits,
  bagCraftable = EMPTY_SET as Set<string>,
  carousel,
  statsUnavailable = false,
  className = '',
}) => {
  const { locName, locale } = useLanguage();
  const boards = comp.analysedBoards ?? comp.gamesSampled ?? 0;
  const observed = holders.some((h) => h.combos.length > 0);
  const maxShare = Math.max(1, ...holders.flatMap((h) => h.combos.map((c) => (boards > 0 ? (c.games / boards) * 100 : 0))));
  // The detail blocks read the newest analysed boards, not the comp's headline games: name that sample
  // ("từ 240 ván gần nhất"). Old payloads without the field just leave the count out.
  const sample = comp.analysedBoards != null && comp.analysedBoards > 0 ? comp.analysedBoards : null;
  const formatCount = (n: number) => new Intl.NumberFormat(locale).format(n);
  const sampleNote = (note: string) =>
    sample == null ? note : `${tx('from the {n} latest games', 'từ {n} ván gần nhất', { n: formatCount(sample) })} · ${note}`;

  // Items that move the placement, split by direction; enough boards and ≥ 0.05 places so noise doesn't make the list
  const { lift, drag } = splitItemDeltas(itemDeltaRows);
  const starRows = (starUnits ?? [])
    .map((u) => ({ unit: u, options: starOptions(comp, u) }))
    .filter((r) => r.options.length > 0);

  const itemList = (rows: typeof itemDeltaRows, label: string, color: string) =>
    rows.length > 0 && (
      <div className="min-w-0">
        <div className="mb-1 text-[11px] font-semibold" style={{ color }}>
          {label}
        </div>
        <div className={LIST}>
          {rows.map((row) => {
            const item = itemById.get(row.itemId);
            if (!item) return null;
            return (
              <div
                key={row.itemId}
                className="grid grid-cols-[minmax(0,220px)_auto] items-center gap-4 px-3 py-1.5"
                title={tx('{n} games', '{n} ván', { n: row.games })}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ItemLink itemId={item.apiName} size="sm" />
                  <span className="text-[13px] text-[#E5E7EB] truncate">{locName(item)}</span>
                </span>
                <PlaceWithDelta avgPlace={row.avgPlace} placeDelta={row.placeDelta} />
              </div>
            );
          })}
        </div>
      </div>
    );

  const deltasTitle = (
    <DrawerSectionTitle note={sampleNote(tx('avg place of the comp with the item (change)', 'hạng TB của đội khi có món (chênh lệch)'))}>
      {tx('Items that change the placement', 'Món làm hạng thay đổi')}
    </DrawerSectionTitle>
  );
  // Live boards but no item on enough of them (ITEM_DELTA_MIN_GAMES): say so instead of hiding the block
  const deltasSection =
    lift.length > 0 || drag.length > 0 ? (
    <section className="space-y-2.5 min-w-0">
      {deltasTitle}
      {/* Side by side when the section has the full width, stacked beside the star list */}
      <div className={`grid grid-cols-1 gap-4 ${starRows.length > 0 ? '' : 'md:grid-cols-2 max-w-[880px]'}`}>
        {itemList(lift, tx('Better', 'Tốt lên'), '#10B981')}
        {itemList(drag, tx('Worse', 'Tệ đi'), '#F43F5E')}
      </div>
    </section>
    ) : observed && !statsUnavailable && !itemDeltaRows.some((r) => r.games >= ITEM_DELTA_MIN_GAMES) ? (
      <section className="space-y-2.5 min-w-0">
        {deltasTitle}
        <p className="text-[12px] text-[#848B98]">{tx('Not enough games to tell yet', 'Chưa đủ ván để thống kê')}</p>
      </section>
    ) : null;

  return (
    <div className={`space-y-6 ${className}`}>
      {holders.length > 0 && (
        <section className="space-y-2.5">
          <DrawerSectionTitle
            note={
              !observed
                ? tx('lineup items', 'đồ của đội hình')
                : sample == null
                  ? tx('ranked games · build · avg place (change) · share of games', 'trận rank · bộ đồ · hạng TB (chênh lệch) · tỉ lệ ván')
                  : tx(
                      'from the {n} latest ranked games · build · avg place (change) · share of games',
                      'từ {n} ván rank gần nhất · bộ đồ · hạng TB (chênh lệch) · tỉ lệ ván',
                      { n: formatCount(sample) }
                    )
            }
          >
            {tx('Who holds items', 'Ai cầm đồ')}
          </DrawerSectionTitle>
          <div className={`${HAIRLINE_GRID} lg:grid-cols-2`}>
            {holders.map((h) => (
              <HolderCell
                key={h.unit.champId}
                holder={h}
                boards={boards}
                bagCraftable={bagCraftable}
                maxShare={maxShare}
                statsUnavailable={statsUnavailable}
              />
            ))}
            {/* Odd count: fill the last row so the hairline grid has no hole */}
            {holders.length % 2 === 1 && <div aria-hidden="true" className={`${CELL} hidden lg:block`} />}
          </div>
        </section>
      )}

      {carousel && carousel.length > 0 && (
        <section className="space-y-2.5">
          <DrawerSectionTitle note={tx('components in order, and what they build here', 'mảnh đồ theo thứ tự, và món ghép ra trong đội')}>
            {tx('Carousel', 'Đi chợ')}
          </DrawerSectionTitle>
          <div className="flex flex-wrap items-center gap-1.5">
            {carousel.map(({ itemId, buildsInto }, idx) => (
              <span key={itemId} className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.04] py-1 pl-2 pr-1.5">
                <span className="font-mono-num text-[11px] text-[#8B919C]">{idx + 1}</span>
                <ItemLink itemId={itemId} size="sm" />
                {buildsInto.length > 0 && (
                  <>
                    <ChevronIcon direction="right" className="h-3 w-3 text-[#848B98]" />
                    {buildsInto.map((bid) => (
                      <ItemLink key={bid} itemId={bid} size="xs" />
                    ))}
                  </>
                )}
              </span>
            ))}
          </div>
        </section>
      )}

      <CompItemBoostsSection comp={comp} />

      {starRows.length > 0 ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {deltasSection || <div />}
          <section className="space-y-2.5 min-w-0">
            <DrawerSectionTitle note={sampleNote(tx('share of games · avg place', 'tỉ lệ ván · hạng TB'))}>
              {tx('How many stars', 'Nên lên mấy sao')}
            </DrawerSectionTitle>
            <div className={LIST}>
              {starRows.map(({ unit, options }) => {
                const champ = champById.get(unit.champId);
                if (!champ) return null;
                const best = options.reduce((a, b) => (b.avgPlace < a.avgPlace ? b : a));
                return (
                  <div key={unit.champId} className="grid grid-cols-[130px_repeat(3,minmax(0,1fr))] items-center gap-x-3 px-3 py-1.5">
                    <span className="flex items-center gap-2 min-w-0">
                      <ChampPortrait champId={unit.champId} size="xs" />
                      <span className="text-[13px] font-semibold text-[#E5E7EB] truncate">{locName(champ)}</span>
                    </span>
                    {[1, 2, 3].map((stars) => {
                      const s = options.find((o) => o.stars === stars);
                      return s ? (
                        <span key={stars} className="inline-flex items-baseline gap-1.5 font-mono-num whitespace-nowrap">
                          <span className={`text-[12px] ${s === best ? 'text-[#F5C451]' : 'text-[#9CA3AF]'}`}>{'★'.repeat(stars)}</span>
                          <span className="text-[12px] text-[#8B919C]">{Math.round(s.rate)}%</span>
                          <span className="text-[13px] font-bold" style={{ color: getPlaceTextColor(s.avgPlace) }}>
                            {s.avgPlace.toFixed(2)}
                          </span>
                        </span>
                      ) : (
                        <span key={stars} />
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        deltasSection
      )}
    </div>
  );
};
