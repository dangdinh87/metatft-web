/**
 * "Trang bị" tab of an open comp, Blitz-style rows (owner pick "B", 30/11):
 *  - one row per item holder: portrait + name/role | 3 core items (large) | flex slams at the right edge;
 *    extra observed combos sit under the core items, smaller;
 *  - observed-only extras below: per-item placement change and the 1★/2★/3★ table.
 * Flat: rows are fills separated by small gaps; no borders, dividers or nested boxes.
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
import { PlaceDelta } from '../primitives/PlaceDelta';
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

// Shared by the column labels and the rows so they line up
const ROW_GRID = 'md:grid-cols-[200px_auto_minmax(0,1fr)_auto]';

const ComboStats: React.FC<{ combo: ItemComboStat }> = ({ combo }) => (
  <span className="flex items-center gap-2 font-mono-num text-[11px] font-bold shrink-0">
    <span style={{ color: combo.placeDelta > 0 ? '#CBD5E1' : getPlaceTextColor(combo.avgPlace) }}>
      {combo.avgPlace.toFixed(2)}
    </span>
    <span style={{ color: getDeltaTextColor(combo.placeDelta) }}>
      <PlaceDelta delta={combo.placeDelta} />
    </span>
  </span>
);

const HolderRow: React.FC<{ holder: CompItemHolder; bagCraftable: Set<string> }> = ({ holder, bagCraftable }) => {
  const { locName } = useLanguage();
  const [best, ...more] = holder.combos;
  const coreItems = best?.items ?? holder.guideItems;
  const ring = (iid: string) => (bagCraftable.has(resolveCanonicalItemId(iid)) ? 'ring-1 ring-[#10B981]' : '');

  return (
    <div className={`grid grid-cols-1 ${ROW_GRID} items-center gap-x-5 gap-y-2.5 rounded-[10px] bg-[#1F222B] px-4 py-3`}>
      <div className="flex items-center gap-3 min-w-0">
        <ChampPortrait champId={holder.unit.champId} stars={holder.unit.stars} size="sm" />
        <div className="min-w-0">
          <div className="text-sm font-bold text-white truncate">{locName(holder.champ)}</div>
          <div className="text-xs text-[#9CA3AF]">
            {holder.role === 'carry' ? tx('Carry', 'Chủ lực') : holder.role === 'tank' ? tx('Tank', 'Đỡ đòn') : tx('Support', 'Phụ')}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          {coreItems.map((iid, i) => (
            <ItemIcon key={`${iid}-${i}`} itemId={iid} size="lg" className={ring(iid)} />
          ))}
        </div>
        {best && <ComboStats combo={best} />}
      </div>

      <span className="hidden md:block" />

      {holder.flexItems.length > 0 && (
        <div className="flex items-center gap-2 md:justify-self-end">
          <span className="md:hidden text-[11px] text-[#848B98]">{tx('Flex', 'Ghép tạm')}</span>
          <div className="flex items-center gap-1">
            {holder.flexItems.map((it) => (
              <ItemIcon key={it.apiName} itemId={it.apiName} size="sm" />
            ))}
          </div>
        </div>
      )}

      {more.length > 0 && (
        <div className="md:col-start-2 md:col-span-3 flex flex-wrap gap-x-5 gap-y-1.5">
          {more.map((combo, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                {combo.items.map((iid, i) => (
                  <ItemIcon key={`${iid}-${i}`} itemId={iid} size="sm" className={ring(iid)} />
                ))}
              </div>
              <ComboStats combo={combo} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** Observed star-level rates for a unit. Empty when the sample has none. */
function unitStarRates(comp: MetaComp, unit: BoardUnit) {
  return hasObservedSample(comp) ? comp.starRates?.[unit.champId] ?? [] : [];
}

export const CompItemsPanel: React.FC<CompItemsPanelProps> = ({
  comp,
  holders,
  itemDeltaRows,
  starUnits,
  bagCraftable,
}) => {
  const { t, locName } = useLanguage();
  const observed = holders.some((h) => h.combos.length > 0);
  const hasStarRates = hasObservedSample(comp) && Object.keys(comp.starRates ?? {}).length > 0;

  return (
    <div className="p-4 sm:p-5 space-y-6">
      {holders.length > 0 && (
        <section className="space-y-3">
          <DrawerSectionTitle note={observed ? undefined : tx('guide', 'gợi ý')}>
            {tx('Items', 'Trang bị')}
          </DrawerSectionTitle>
          <div className={`hidden md:grid ${ROW_GRID} gap-x-5 px-4 text-[11px] text-[#848B98]`}>
            <span>{tx('Unit', 'Tướng')}</span>
            <span>{tx('Core items', 'Đồ chuẩn')}</span>
            <span />
            <span className="justify-self-end">{tx('Flex', 'Ghép tạm')}</span>
          </div>
          <div className="flex flex-col gap-1">
            {holders.map((h) => (
              <HolderRow key={`${h.role}-${h.unit.champId}`} holder={h} bagCraftable={bagCraftable} />
            ))}
          </div>
        </section>
      )}

      <CompItemBoostsSection comp={comp} />

      {(itemDeltaRows.length > 0 || hasStarRates) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {itemDeltaRows.length > 0 && (
            <section className="space-y-3">
              <DrawerSectionTitle>{tx('Placement change per item', 'Chênh lệch hạng theo trang bị')}</DrawerSectionTitle>
              <div className="flex flex-col gap-1">
                {itemDeltaRows.slice(0, 5).map((row) => {
                  const item = itemById.get(row.itemId);
                  if (!item) return null;
                  return (
                    <div
                      key={row.itemId}
                      className="flex items-center justify-between gap-2 rounded-[8px] bg-[#1F222B] px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ItemIcon itemId={item.apiName} size="sm" />
                        <span className="text-[#E4E7EC] font-medium truncate">{locName(item)}</span>
                      </div>
                      <ComboStats combo={{ items: [], games: row.games, avgPlace: row.avgPlace, placeDelta: row.placeDelta }} />
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {hasStarRates && (
            <section className="space-y-3">
              <DrawerSectionTitle>{t('comps.drawer.starRates')}</DrawerSectionTitle>
              <div className="flex flex-col gap-1">
                <div className="grid grid-cols-[1fr_64px_64px_64px] gap-1.5 px-3 text-[11px] font-semibold text-[#848B98]">
                  <span>{tx('Unit', 'Tướng')}</span>
                  <span className="text-right">1★</span>
                  <span className="text-right">2★</span>
                  <span className="text-right">3★</span>
                </div>
                {starUnits.map((u) => {
                  const champ = champById.get(u.champId);
                  if (!champ) return null;
                  const stars = unitStarRates(comp, u);
                  return (
                    <div
                      key={u.champId}
                      className="grid grid-cols-[1fr_64px_64px_64px] items-center gap-1.5 rounded-[8px] bg-[#1F222B] px-3 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ChampPortrait champId={u.champId} stars={u.stars} size="xs" />
                        <span className="font-semibold text-[#E4E7EC] truncate">{locName(champ)}</span>
                      </div>
                      {([1, 2, 3] as const).map((n) => {
                        const st = stars.find((s) => s.stars === n);
                        return (
                          <div key={n} className="text-right font-mono-num">
                            {st ? (
                              <>
                                <div className="text-[11px] font-bold leading-tight" style={{ color: getPlaceTextColor(st.avgPlace) }}>
                                  {st.avgPlace.toFixed(2)}
                                </div>
                                <div className="text-[10px] text-[#848B98] leading-tight">{st.rate.toFixed(0)}%</div>
                              </>
                            ) : (
                              <span className="text-[11px] text-[#4B5160]">—</span>
                            )}
                          </div>
                        );
                      })}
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
