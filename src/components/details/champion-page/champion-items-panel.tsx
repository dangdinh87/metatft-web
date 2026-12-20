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
import { PlaceDelta } from '../../primitives/PlaceDelta';
import { GameItemSlot, GameSection, GameTabs } from '../detail-game/game-primitives';

const BUILDS_SHOWN = 5;
const ITEMS_SHOWN = 10;
/** A change this small (in places) reads as "no difference" and stays neutral */
const FLAT = 0.05;

type ItemSort = 'popular' | 'best';

const deltaStyle = (d: number) => ({ color: Math.abs(d) < FLAT ? '#9CA3AF' : getDeltaTextColor(d) });

/** Avg place · change · pick, one fixed grid so rows line up */
const NUM_COLS = 'grid grid-cols-[44px_54px_56px] gap-x-1.5 sm:grid-cols-[66px_90px_66px] sm:gap-x-0 items-center text-right';

const NumHead: React.FC<{ adjusted: boolean }> = ({ adjusted }) => (
  <span className={`${NUM_COLS} text-[10.5px] font-semibold uppercase tracking-[0.03em] text-[#A09B8C] whitespace-nowrap`}>
    {/* Phones: the short labels, three uppercase headers don't fit 170px */}
    <span>
      <span className="sm:hidden">{tx('Avg', 'Hạng')}</span>
      <span className="hidden sm:inline">{tx('Avg place', 'Hạng TB')}</span>
    </span>
    <span>
      {adjusted ? (
        <>
          <span className="sm:hidden">{tx('Change', 'Chênh')}</span>
          <span className="hidden sm:inline">{tx('Placement change', 'Chênh lệch')}</span>
        </>
      ) : null}
    </span>
    <span>{tx('Pick', 'TL chọn')}</span>
  </span>
);

const NumCells: React.FC<{ s: UnitItemStat | UnitBuildStat; adjusted: boolean }> = ({ s, adjusted }) => (
  <span className={NUM_COLS}>
    {/* Neutral: on a winning champion every avg place sits in the green of the 4.5 scale; the change carries the colour */}
    <span className="font-display-num text-[16px] font-semibold text-[#F0E6D2]">{s.avgPlace.toFixed(2)}</span>
    <span className="text-[13px] font-semibold" style={adjusted ? deltaStyle(s.placeDelta) : undefined}>
      {adjusted ? <PlaceDelta delta={s.placeDelta} threshold={FLAT} /> : null}
    </span>
    <span className="font-mono-num text-[13px] text-[#D1D5DB]">{s.pickRate < 1 ? '<1' : Math.round(s.pickRate)}%</span>
  </span>
);

const ROW = 'game-row flex items-center gap-3 px-2.5 py-1.5';
/** Sub-heading inside the panel: cream small caps */
const SUB = 'text-[12px] font-semibold uppercase tracking-[0.06em] text-[#C8AA6E]';

export const ChampionItemsPanel: React.FC<{
  champ: Champion;
  liveItems: UnitItemInsight | null;
  /** False while the request is in flight: placeholders, never another champion's list */
  settled: boolean;
}> = ({ champ, liveItems, settled }) => {
  const { locName } = useLanguage();
  const [sort, setSort] = useState<ItemSort>('popular');
  const adjusted = liveItems?.adjusted === true;

  // Builds when any reach the floor, else pairs; most played first (the list the server keeps is best + most played)
  const { combos, pairs } = useMemo(() => {
    const builds = liveItems?.builds ?? [];
    const list = builds.length > 0 ? builds : (liveItems?.pairs ?? []);
    return {
      combos: [...list].sort((a, b) => b.pickRate - a.pickRate).slice(0, BUILDS_SHOWN),
      pairs: builds.length === 0 && list.length > 0,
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
            <div key={i} className="h-11 rounded-[4px] bg-[#C8AA6E]/[0.04] animate-pulse" />
          ))}
        </div>
      </GameSection>
    );
  }

  if (!liveItems || (items.length === 0 && combos.length === 0)) {
    return (
      <GameSection title={tx('Items', 'Trang bị')}>
        <p className="text-[13px] text-[#9CA3AF]">
          {tx('{name} is rarely played with items yet.', '{name} chưa được lên đồ nhiều trong các ván gần đây.', { name })}
        </p>
      </GameSection>
    );
  }

  return (
    <GameSection
      title={tx('Items', 'Trang bị')}
      right={
        adjusted ? (
          <span className="hidden sm:inline">
            {tx('change: vs {name} holding as many items', 'chênh lệch: so với {name} cầm cùng số món', { name })}
          </span>
        ) : undefined
      }
    >
      {adjusted && (
        <p className="sm:hidden -mt-1.5 mb-2.5 text-[12px] text-[#A09B8C]">
          {tx('change: vs {name} holding as many items', 'chênh lệch: so với {name} cầm cùng số món', { name })}
        </p>
      )}
      {combos.length > 0 && (
        <div>
          <div className="flex items-center gap-3 px-2.5 pb-1">
            <h3 className={`min-w-0 flex-1 ${SUB}`}>
              {pairs ? tx('Item pairs players run', 'Cặp đồ hay đi cùng') : tx('Builds players run', 'Bộ đồ hay dùng')}
            </h3>
            <NumHead adjusted={adjusted} />
          </div>
          <ul>
            {combos.map((b) => (
              <li key={b.items.join('+')} className={ROW}>
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex shrink-0 items-center gap-1">
                    {b.items.map((id, k) => (
                      <GameItemSlot key={`${id}-${k}`} itemId={id} size={34} />
                    ))}
                  </span>
                  <span className="hidden sm:block min-w-0 truncate text-[12px] text-[#9CA3AF]">
                    {b.items.map((id) => locName(itemById.get(id))).join(' + ')}
                  </span>
                </span>
                <NumCells s={b} adjusted={adjusted} />
              </li>
            ))}
          </ul>
        </div>
      )}

      {items.length > 0 && (
        <div className={combos.length > 0 ? 'mt-4 border-t border-[#C8AA6E]/[0.12] pt-3' : ''}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-2.5 pb-1">
            <h3 className={SUB}>{tx('Single items', 'Từng món')}</h3>
            <GameTabs<ItemSort>
              ariaLabel={tx('Sort items', 'Xếp món')}
              value={sort}
              onChange={setSort}
              options={[
                { value: 'popular', label: tx('Most played', 'Hay dùng') },
                { value: 'best', label: tx('Best', 'Tốt nhất') },
              ]}
            />
            <span className="ml-auto">
              <NumHead adjusted={adjusted} />
            </span>
          </div>
          <ul>
            {items.map((it) => {
              const item = itemById.get(it.id);
              return (
                <li key={it.id} className={ROW}>
                  <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    <GameItemSlot itemId={it.id} size={30} />
                    <EntityLink kind="item" id={it.id} className="truncate text-[13px] font-medium text-[#E5E7EB] hover:text-[#F0E6D2] cursor-pointer">
                      {locName(item)}
                    </EntityLink>
                  </span>
                  <NumCells s={it} adjusted={adjusted} />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </GameSection>
  );
};
