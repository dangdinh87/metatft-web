/**
 * "Trang bị" of a comp: the comp drawer's tab AND the comp page's tab render this one component
 * (09/12/2026, Định: "cần làm tốt hơn" on the drawer; the page had its own, different copy).
 *
 *  1. Ai cầm đồ: one cell per item holder, two per row on wide screens (one column left half the drawer empty).
 *     A cell = portrait, name, role; then one line per observed build (≥ MIN_BUILD_GAMES games):
 *     3 items · avg place (change) · share of games (bar on ONE scale for the tab + %). Then "Thay được": items
 *     that stand in for a missing one (suggestions, not stats).
 *  2. Ấn hay ghép: emblems players add to the comp and who holds them (comp-emblem-use.tsx, Emblem Lab's helper).
 *  3. Đi chợ (optional): carousel components in order, each with the comp's items it goes into.
 *  4. Mạnh lên khi có: items that lift the comp a tier (comp-item-boosts-ui).
 *  5. Món làm hạng thay đổi: "Tốt lên" / "Tệ đi", name and number side by side (they were 400px apart).
 * "Nên lên mấy sao" moved to the drawer's "Tướng" tab (comp-units-panel.tsx, 12/12/2026).
 * No "Chưa đủ ván để thống kê" lines: a holder without enough games shows its lineup items, a list without
 * enough games is left out (Định 12/12/2026: the sentence repeated 4 times in one tab).
 * One container per list with hairlines between cells (DESIGN.md: never one card per list item).
 */
import React, { Suspense, lazy } from 'react';
import {
  getDeltaTextColor,
  itemById,
  resolveCanonicalItemId,
} from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { ItemComboStat, MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { ChevronIcon } from '../common/ui-icons';
import { ITEM_LIST_FRAME, ItemLink } from './comp-item-link';
import { DrawerSectionTitle } from './comp-list-ui';
import { loadCompEmblemUse, loadedCompEmblemUse } from './comp-emblem-use-loader';
import { CompItemBoostsSection } from './comp-item-boosts-ui';
import { holderRoleLabel, type CarouselPick, type CompItemHolder } from './comp-item-holders';
import { splitItemDeltas } from './comp-item-signals';
import { commonHolderItems, shareRange, showCommonItemsInstead } from '../../lib/holder-common-items';

export type { CompItemHolder } from './comp-item-holders';

// Its emblem rules load with the drawer (comp-emblem-use-loader.ts), not with the home page that renders the drawer
const CompEmblemUse = lazy(loadCompEmblemUse);

interface CompItemsPanelProps {
  comp: MetaComp;
  holders: CompItemHolder[];
  itemDeltaRows: Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }>;
  /** Items the player can build from the components in their bag: a green ring marks them. */
  bagCraftable?: Set<string>;
  /** Carousel order ("Đi chợ"); leave out to hide the row. */
  carousel?: CarouselPick[];
  /** Live stats failed to load: say so instead of claiming the comp has too few games. */
  statsUnavailable?: boolean;
  className?: string;
}

const CELL = 'bg-[#181B22]';
const EMPTY_SET: ReadonlySet<string> = new Set();

/** A build needs this share of the comp's games to be called the best one (a 1% build's avg is luck) */
const BEST_MIN_SHARE = 3;

/**
 * At most two builds per holder (owner 17/12/2026: "cải thiện lại hoàn toàn UI dễ hiểu và ko qá dài"): the most
 * played one, and the one that places best when it is a different build that places clearly better. Each says what
 * it is in words instead of the old "3.33 (−1.21) ▬▬ 6%" row.
 */
function pickBuilds(combos: ItemComboStat[], share: (c: ItemComboStat) => number) {
  if (combos.length === 0) return [];
  const popular = combos.reduce((a, c) => (c.games > a.games ? c : a));
  const best = combos
    .filter((c) => share(c) >= BEST_MIN_SHARE)
    .reduce<ItemComboStat | null>((a, c) => (!a || c.avgPlace < a.avgPlace ? c : a), null);
  const out: Array<{ c: ItemComboStat; tag: 'popular' | 'best' }> = [{ c: popular, tag: 'popular' }];
  if (best && best !== popular && best.avgPlace < popular.avgPlace - 0.05) out.push({ c: best, tag: 'best' });
  return out;
}

/** "Hạng TB 3.33 · 6% số ván": green when it places better than the comp overall, red when worse */
const BuildFacts: React.FC<{ c: ItemComboStat; pct: number }> = ({ c, pct }) => (
  <span className="text-[12px] text-[#9CA3AF] whitespace-nowrap">
    <span
      className="font-mono-num font-semibold"
      style={{ color: Math.abs(c.placeDelta) < 0.05 ? '#E5E7EB' : getDeltaTextColor(c.placeDelta) }}
    >
      {tx('Avg {avg}', 'Hạng TB {avg}', { avg: c.avgPlace.toFixed(2) })}
    </span>
    {' · '}
    {tx('{pct}% of games', '{pct}% số ván', { pct: pct < 1 ? '<1' : Math.round(pct) })}
  </span>
);

const HolderCell: React.FC<{
  holder: CompItemHolder;
  boards: number;
  itemRows?: MetaComp['itemDeltas'];
  bagCraftable: ReadonlySet<string>;
  statsUnavailable?: boolean;
}> = ({ holder, boards, itemRows, bagCraftable, statsUnavailable = false }) => {
  const { locName } = useLanguage();
  const ring = (iid: string) => (bagCraftable.has(resolveCanonicalItemId(iid)) ? 'ring-1 ring-[#10B981]' : '');
  const share = (c: ItemComboStat) => (boards > 0 ? (c.games / boards) * 100 : 0);
  const builds = pickBuilds(holder.combos, share);
  const common = commonHolderItems(itemRows, holder.unit.champId, boards);
  // No common exact build (tanks swap one item game to game): its single most held items instead
  const spread = builds.length > 0 && showCommonItemsInstead(share(builds[0].c), common);

  return (
    <div className={`${CELL} min-w-0 rounded-[10px] border border-white/[0.06] px-3 py-3`}>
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
        {spread && (
          <div className="flex items-center gap-3">
            <span className="flex shrink-0 items-center gap-1">
              {common.map((it) => (
                <ItemLink key={it.itemId} itemId={resolveCanonicalItemId(it.itemId)} className={ring(it.itemId)} />
              ))}
            </span>
            <span className="min-w-0 leading-snug">
              <span className="block text-[12px] font-semibold text-[#E5E7EB]">{tx('Most held items', 'Món hay cầm nhất')}</span>
              <span className="text-[12px] text-[#9CA3AF] whitespace-nowrap">
                {tx('each on {pct}% of games', 'mỗi món {pct}% số ván', { pct: shareRange(common) })}
              </span>
            </span>
          </div>
        )}
        {holder.combos.length > 0 ? (
          builds.filter(({ tag }) => !(spread && tag === 'popular')).map(({ c, tag }) => (
            <div key={c.items.join('+')} className="flex items-center gap-3">
              <span className="flex shrink-0 items-center gap-1">
                {c.items.map((iid, k) => (
                  <ItemLink key={`${iid}-${k}`} itemId={iid} className={ring(iid)} />
                ))}
              </span>
              <span className="min-w-0 leading-snug">
                <span className="block text-[12px] font-semibold text-[#E5E7EB]">
                  {tag === 'popular' ? tx('Most played', 'Hay dùng nhất') : tx('Places best', 'Lên hạng tốt nhất')}
                </span>
                <BuildFacts c={c} pct={share(c)} />
              </span>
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
            {statsUnavailable && (
              <span className="text-[12px] text-[#8B919C]">{tx('Stats did not load', 'Chưa tải được số liệu')}</span>
            )}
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

export const CompItemsPanel: React.FC<CompItemsPanelProps> = ({
  comp,
  holders,
  itemDeltaRows,
  bagCraftable = EMPTY_SET as Set<string>,
  carousel,
  statsUnavailable = false,
  className = '',
}) => {
  const { locName } = useLanguage();
  const boards = comp.analysedBoards ?? comp.gamesSampled ?? 0;
  const observed = holders.some((h) => h.combos.length > 0);
  // The detail blocks read the newest analysed boards, not the comp's headline games: say so, without the raw count
  // (owner 16/12/2026: "ko có show số liệu thật, số liệu quá nhỏ mất uy tín"). Details pooled from every server (a
  // comp thin on its own server, meta-engine DETAIL_MIN_BOARDS) say that instead.
  const sampleNote = (note: string) =>
    `${
      comp.detailScope === 'GLOBAL'
        ? tx('pooled from all servers', 'gộp mọi server')
        : tx('latest games', 'các ván gần nhất')
    } · ${note}`;

  // "Ấn hay ghép": drawn directly once the drawer's preload has landed (no Suspense pass), else lazily
  const emblemNote = sampleNote(tx('boards with the emblem, and who holds it', 'bàn có ấn, và người cầm'));
  const LoadedEmblemUse = loadedCompEmblemUse();
  const emblemUse = LoadedEmblemUse ? (
    <LoadedEmblemUse comp={comp} note={emblemNote} />
  ) : (
    <Suspense fallback={null}>
      <CompEmblemUse comp={comp} note={emblemNote} />
    </Suspense>
  );

  // Items that move the placement, split by direction; enough boards and ≥ 0.05 places so noise doesn't make the list
  const { lift, drag } = splitItemDeltas(itemDeltaRows);

  // One side only (e.g. nothing makes it worse): its rows spread over 2–3 columns instead of one narrow list
  const oneSide = lift.length === 0 || drag.length === 0;
  const itemList = (rows: typeof itemDeltaRows, label: string, color: string) =>
    rows.length > 0 && (
      <div className="min-w-0">
        <div className="mb-1 text-[11px] font-semibold" style={{ color }}>
          {label}
        </div>
        <div className={`${ITEM_LIST_FRAME} ${oneSide ? 'sm:grid-cols-2 xl:grid-cols-3' : ''}`}>
          {rows.map((row) => {
            const item = itemById.get(row.itemId);
            if (!item) return null;
            return (
              <div
                key={row.itemId}
                className="flex items-center justify-between gap-4 border-b border-white/[0.04] px-3 py-1.5"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ItemLink itemId={item.apiName} size="sm" />
                  <span className="text-[13px] text-[#E5E7EB] truncate">{locName(item)}</span>
                </span>
                <span className="font-mono-num text-[12px] font-semibold whitespace-nowrap" style={{ color: getDeltaTextColor(row.placeDelta) }}>
                  {tx('Avg {avg}', 'Hạng TB {avg}', { avg: row.avgPlace.toFixed(2) })}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );

  const deltasTitle = (
    <DrawerSectionTitle note={sampleNote(tx('avg place of the comp with the item', 'hạng TB của đội khi có món'))}>
      {tx('Items that change the placement', 'Món làm hạng thay đổi')}
    </DrawerSectionTitle>
  );
  // No item on enough boards (ITEM_DELTA_MIN_GAMES): the block is left out
  const deltasSection =
    lift.length > 0 || drag.length > 0 ? (
    <section className="space-y-2.5 min-w-0">
      {deltasTitle}
      {/* Side by side when the section has the full width, stacked beside the star list */}
      <div className={`grid grid-cols-1 gap-4 ${oneSide ? '' : 'md:grid-cols-2'}`}>
        {itemList(lift, tx('Better', 'Tốt lên'), '#10B981')}
        {itemList(drag, tx('Worse', 'Tệ đi'), '#F43F5E')}
      </div>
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
                : tx('avg place: lower is better · green beats the comp overall, red trails it', 'hạng TB càng nhỏ càng tốt · xanh: tốt hơn mức chung của đội, đỏ: kém hơn')
            }
          >
            {tx('Who holds items', 'Ai cầm đồ')}
          </DrawerSectionTitle>
          {/* Three holders a row on wide screens (owner 17/12/2026: "qá to, hàng to chỉ show được 2 tướng"), each its
              own card so an odd count leaves no hole */}
          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-3">
            {holders.map((h) => (
              <HolderCell
                key={h.unit.champId}
                holder={h}
                boards={boards}
                itemRows={comp.itemDeltas}
                bagCraftable={bagCraftable}
                statsUnavailable={statsUnavailable}
              />
            ))}
          </div>
        </section>
      )}

      {emblemUse}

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

      {deltasSection}
    </div>
  );
};
