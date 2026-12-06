/**
 * Left column of the item page:
 * - a completed item: every item built from each of its components (the "slam" options), with avg place;
 * - a component: everything it builds into;
 * - anything else (artifact, radiant, emblem without recipe): the best of its category.
 * The page's item is ringed in gold.
 */
import React from 'react';
import { itemById, tftData } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { EntityStatRow, TftItem } from '../../../types/tft';
import { placeColor } from '../detail-ui';
import { GameItemSlot, GameSection } from '../detail-game/game-primitives';

const CATEGORY_POOL_SHOWN = 20;

const ItemGrid: React.FC<{ items: TftItem[]; rowById: Map<string, EntityStatRow>; currentId: string; wide?: boolean }> = ({ items, rowById, currentId, wide }) => (
  <div className={`grid gap-x-1 gap-y-1.5 ${wide ? 'grid-cols-5 sm:grid-cols-10' : 'grid-cols-5'}`}>
    {items.map((it) => {
      const row = rowById.get(it.apiName);
      return (
        <div
          key={it.apiName}
          className={`flex flex-col items-center gap-0.5 rounded-[6px] py-1 ${
            it.apiName === currentId ? 'bg-[#1B1F27] shadow-[inset_0_0_0_1px_rgba(233,200,111,0.6)]' : 'hover:bg-[#1B1F27]'
          }`}
        >
          <GameItemSlot itemId={it.apiName} size={30} />
          <span className="font-display-num text-[12px] font-semibold leading-none" style={{ color: row ? placeColor(row.avgPlace) : '#848B98' }}>
            {row ? row.avgPlace.toFixed(2) : '—'}
          </span>
        </div>
      );
    })}
  </div>
);

const byAvg = (rowById: Map<string, EntityStatRow>) => (a: TftItem, b: TftItem) =>
  (rowById.get(a.apiName)?.avgPlace ?? 9) - (rowById.get(b.apiName)?.avgPlace ?? 9);

export const ItemFamilyPanel: React.FC<{
  item: TftItem;
  rowById: Map<string, EntityStatRow>;
  categorySiblings: TftItem[];
  /** Full-width layout (no right column on the page): more items per row. */
  wide?: boolean;
}> = ({ item, rowById, categorySiblings, wide }) => {
  const { locName } = useLanguage();
  const builtFrom = (componentId: string) =>
    tftData.items.filter((it) => it.composition.length === 2 && it.composition.includes(componentId)).sort(byAvg(rowById));

  // Components the page groups by: its own recipe, or itself when it is a component
  const groupIds =
    item.category === 'component'
      ? [item.apiName]
      : item.composition.length === 2 && item.composition.every((c) => itemById.get(c)?.category === 'component')
        ? [...new Set(item.composition)]
        : [];

  if (groupIds.length === 0) {
    const same = categorySiblings.filter((it) => it.category === item.category);
    const pool = same.slice(0, CATEGORY_POOL_SHOWN);
    // The page's own item always shows, even when it ranks below the cut
    if (!pool.some((it) => it.apiName === item.apiName) && same.some((it) => it.apiName === item.apiName)) {
      pool[pool.length - 1] = item;
    }
    if (pool.length <= 1) return null;
    return (
      <GameSection title={tx('Same category', 'Cùng loại')}>
        <p className="-mt-1 mb-2 text-[12px] text-[#8B919C]">{tx('Avg place of each, gold = this item', 'Hạng TB từng món, ô vàng là món đang xem')}</p>
        <ItemGrid items={pool} rowById={rowById} currentId={item.apiName} wide={wide} />
      </GameSection>
    );
  }

  return (
    <GameSection title={item.category === 'component' ? tx('Builds into', 'Ghép ra') : tx('Same components', 'Ghép cùng mảnh')}>
      <p className="-mt-1 mb-2 text-[12px] text-[#8B919C]">
        {item.category === 'component'
          ? tx('Avg place of each item it builds', 'Hạng TB từng món ghép ra')
          : tx('Avg place of each, gold = this item', 'Hạng TB từng món, ô vàng là món đang xem')}
      </p>
      <div className="space-y-2.5">
        {groupIds.map((cid) => {
          const comp = itemById.get(cid);
          return (
            <div key={cid}>
              {item.category !== 'component' && comp && (
                <div className="mb-1.5 flex items-center gap-1.5 text-[12px] text-[#C9CDD4]">
                  <GameItemSlot itemId={cid} size={20} />
                  {locName(comp)}
                </div>
              )}
              <ItemGrid items={builtFrom(cid)} rowById={rowById} currentId={item.apiName} wide={wide} />
            </div>
          );
        })}
      </div>
    </GameSection>
  );
};
