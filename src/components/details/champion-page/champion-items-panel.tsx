/**
 * The champion page's items, rebuilt 21/12/2026 (owner on the old panel: "ko liên quan gì z" — it led with the
 * client's role suggestion, IE / Last Whisper / Giant Slayer for Smeech while players build Deathblade, Hand of
 * Justice…, and coloured every item green because a champion holding items is on a board that already wins).
 *
 * Laid out like the big stat sites (MetaTFT "Recommended builds" + "Top items", tactics.tools item trios):
 *   - "Bộ đồ hay dùng": the 3-item builds players run, most played first; a champion whose builds are too spread for
 *     one to stand out gets the item pairs that do (Smeech: no build on 20 boards, nine pairs);
 *   - "Từng món": every item it holds, most played first (or best first), with avg place and the change against the
 *     champion holding as many items (insights `adjusted`; an older payload hides that column instead of showing a
 *     delta against the overall average).
 * Numbers only from ranked boards: no game-client suggestion, nothing made up when the sample is thin.
 */
import React, { useMemo, useState } from 'react';
import { getDeltaTextColor, itemById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { UnitBuildStat, UnitItemInsight, UnitItemStat } from '../../../lib/stats/insights-types';
import type { Champion } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { ItemIcon } from '../../common/ItemIcon';
import { ItemTooltipTrigger } from '../../common/TftTooltip';
import { PlaceDelta } from '../../primitives/PlaceDelta';
import { TftSegmented } from '../../primitives/TftSegmented';
import { GameSection, TABLE_HEAD, TABLE_ROW } from '../detail-game/game-primitives';

const BUILDS_SHOWN = 5;
const ITEMS_SHOWN = 8;
/** A change this small (in places) reads as "no difference" and stays neutral */
const FLAT = 0.05;

type ItemSort = 'popular' | 'best';

const ItemLink: React.FC<{ id: string; size?: 'sm' | 'md' }> = ({ id, size = 'md' }) =>
  itemById.has(id) ? (
    <ItemTooltipTrigger itemId={id}>
      <EntityLink kind="item" id={id} className="inline-flex shrink-0">
        <ItemIcon itemId={id} size={size} showTooltip={false} className="cursor-pointer" />
      </EntityLink>
    </ItemTooltipTrigger>
  ) : null;

const deltaStyle = (d: number) => ({ color: Math.abs(d) < FLAT ? '#9CA3AF' : getDeltaTextColor(d) });

/** Avg place · change · pick, one fixed grid so rows line up */
const NUM_COLS =
  'grid grid-cols-[42px_50px_40px] gap-x-2 sm:grid-cols-[72px_88px_72px] sm:gap-x-3 xl:grid-cols-[60px_78px_56px] xl:gap-x-2 items-center text-right';

const NumHead: React.FC<{ adjusted: boolean }> = ({ adjusted }) => (
  <span className={`${NUM_COLS} whitespace-nowrap`}>
    {/* Phones and the side-by-side cards (xl): short labels, the long uppercase ones run into each other */}
    <span>
      <span className="sm:hidden">{tx('Avg', 'Hạng')}</span>
      <span className="hidden sm:inline">{tx('Avg place', 'Hạng TB')}</span>
    </span>
    <span>
      {adjusted ? (
        <>
          <span className="sm:hidden xl:inline">{tx('Change', 'Chênh')}</span>
          <span className="hidden sm:inline xl:hidden">{tx('Change', 'Chênh lệch')}</span>
        </>
      ) : null}
    </span>
    <span>
      <span className="sm:hidden xl:inline">{tx('Pick', 'Chọn')}</span>
      <span className="hidden sm:inline xl:hidden">{tx('Pick', 'TL chọn')}</span>
    </span>
  </span>
);

const NumCells: React.FC<{ s: UnitItemStat | UnitBuildStat; adjusted: boolean }> = ({ s, adjusted }) => (
  <span className={NUM_COLS}>
    {/* Neutral: on a winning champion every avg place sits in the green of the 4.5 scale; the change carries the colour */}
    <span className="font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{s.avgPlace.toFixed(2)}</span>
    <span className="text-[13px] font-semibold" style={adjusted ? deltaStyle(s.placeDelta) : undefined}>
      {adjusted ? <PlaceDelta delta={s.placeDelta} threshold={FLAT} /> : null}
    </span>
    <span className="font-mono-num text-[13px] text-[#D1D5DB]">{s.pickRate < 1 ? '<1' : Math.round(s.pickRate)}%</span>
  </span>
);

/** Compact rows (owner 22/12/2026: "tốn space để hiện list comp ở dưới"): 28px icons, ~40px a row */
const ROW = TABLE_ROW.replace('py-2.5', 'py-1.5');
const HEAD = TABLE_HEAD;

export const ChampionItemsPanel: React.FC<{
  champ: Champion;
  liveItems: UnitItemInsight | null;
  /** False while the request is in flight: placeholders, never another champion's list */
  settled: boolean;
}> = ({ champ, liveItems, settled }) => {
  const { locName } = useLanguage();
  const [sort, setSort] = useState<ItemSort>('popular');
  const adjusted = liveItems?.adjusted === true;

  // Full 3-item builds whenever there are any (owner 22/12/2026: "cần phải 3 món"); the server lowers its build floor
  // until a champion has some, so pairs only show for a champion nobody gives three items
  const { combos, pairs } = useMemo(() => {
    const builds = liveItems?.builds ?? [];
    const pairList = liveItems?.pairs ?? [];
    const useBuilds = builds.length > 0 || pairList.length === 0;
    const list = useBuilds ? builds : pairList;
    return {
      combos: [...list].sort((a, b) => b.pickRate - a.pickRate).slice(0, BUILDS_SHOWN),
      pairs: !useBuilds && list.length > 0,
    };
  }, [liveItems]);

  const items = useMemo(() => {
    const list = (liveItems?.items ?? []).filter((i) => itemById.has(i.id));
    // "best": the server's order (change shrunk toward 0 by its sample); "popular": most held first
    const sorted = sort === 'popular' ? [...list].sort((a, b) => b.pickRate - a.pickRate) : list;
    return sorted.slice(0, ITEMS_SHOWN);
  }, [liveItems, sort]);

  const name = locName(champ);

  if (!settled) {
    return (
      <GameSection title={tx('Items', 'Trang bị')}>
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-11 rounded-[8px] bg-white/[0.03] animate-pulse" />
          ))}
        </div>
      </GameSection>
    );
  }

  // Share of the champion's boards where it held no item: a filler (Kayn ~90%) is played for its traits, and saying so
  // answers "what do I put on it" better than a blank panel
  const noItemShare = liveItems?.itemCounts?.find((c) => c.key === 0)?.share ?? 0;

  if (!liveItems || (items.length === 0 && combos.length === 0)) {
    return (
      <GameSection title={tx('Items', 'Trang bị')}>
        <p className="text-[13px] text-[#9CA3AF]">
          {noItemShare >= 60
            ? tx(
                '{name} is mostly played for its traits: it holds no item in {p}% of games, and no item stands out on it.',
                '{name} chủ yếu được đặt để kích tộc/hệ: {p}% số trận không cầm món nào, chưa có món nào nổi bật.',
                { name, p: Math.round(noItemShare) }
              )
            : tx('{name} is rarely played with items yet.', '{name} chưa được lên đồ nhiều trong các trận gần đây.', { name })}
        </p>
      </GameSection>
    );
  }

  const changeNote = adjusted ? tx('change: vs {name} holding as many items', 'chênh lệch: so với {name} cầm cùng số món', { name }) : undefined;

  // Two cards like Blitz's "Item Trios" / "Single Items", side by side on wide screens so the comps below come up
  return (
    <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:items-start">
      {combos.length > 0 && (
        <GameSection
          title={pairs ? tx('Item pairs players run', 'Cặp đồ hay đi cùng') : tx('Builds players run', 'Bộ đồ hay dùng')}
          sub={changeNote}
        >
          <div className={HEAD}>
            <span className="min-w-0 flex-1">{tx('Item', 'Trang bị')}</span>
            <NumHead adjusted={adjusted} />
          </div>
          <ul>
            {combos.map((b) => (
              <li key={b.items.join('+')} className={ROW}>
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex shrink-0 items-center gap-1">
                    {b.items.map((id, k) => (
                      <ItemLink key={`${id}-${k}`} id={id} size="sm" />
                    ))}
                  </span>
                  {/* Names only while the card is full width; side by side the icons (with their cards) say it */}
                  <span className="hidden sm:block xl:hidden min-w-0 truncate text-[12px] text-[#9CA3AF]">
                    {b.items.map((id) => locName(itemById.get(id))).join(' + ')}
                  </span>
                </span>
                <NumCells s={b} adjusted={adjusted} />
              </li>
            ))}
          </ul>
        </GameSection>
      )}

      {items.length > 0 && (
        <GameSection
          title={tx('Single items', 'Từng món')}
          sub={
            noItemShare >= 60
              ? tx('{name} holds no item in {p}% of games; when it does, these are the items.', '{name} không cầm món nào ở {p}% số trận; khi có đồ thì là các món này.', {
                  name,
                  p: Math.round(noItemShare),
                })
              : combos.length > 0
                ? undefined
                : changeNote
          }
          right={
            <TftSegmented<ItemSort>
              size="sm"
              ariaLabel={tx('Sort items', 'Xếp món')}
              value={sort}
              onChange={setSort}
              options={[
                { value: 'popular', label: tx('Most played', 'Hay dùng') },
                { value: 'best', label: tx('Best', 'Tốt nhất') },
              ]}
            />
          }
        >
          <div className={HEAD}>
            <span className="min-w-0 flex-1">{tx('Item', 'Trang bị')}</span>
            <NumHead adjusted={adjusted} />
          </div>
          <ul>
            {items.map((it) => {
              const item = itemById.get(it.id);
              return (
                <li key={it.id} className={ROW}>
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <ItemLink id={it.id} size="sm" />
                    <EntityLink kind="item" id={it.id} className="truncate text-[13px] text-[#E5E7EB] hover:text-white cursor-pointer">
                      {locName(item)}
                    </EntityLink>
                  </span>
                  <NumCells s={it} adjusted={adjusted} />
                </li>
              );
            })}
          </ul>
        </GameSection>
      )}
    </div>
  );
};
