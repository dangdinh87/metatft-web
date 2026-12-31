/**
 * "Ai cầm đồ" of the quick start (owner 31/12/2026: "màn hình bắt đầu nhanh cần đầy đủ thông tin cho user"): one line
 * per item holder with the three items of the board beside it, readable (on the board they are 14px), and what can stand
 * in for a missing one. No stats here: builds with their numbers stay in the "Trang bị" tab, and both read the same
 * holders (comp-item-holders.ts).
 */
import React, { useMemo } from 'react';
import { resolveCanonicalItemId } from '../../data/gameData';
import { swapsNotShown } from '../../lib/holder-common-items';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { buildCompItemHolders, holderRoleLabel } from './comp-item-holders';
import { ItemLink } from './comp-item-link';
import { DrawerSectionTitle } from './comp-list-ui';

const SWAPS = 3;

export const CompQuickHolders: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { locName } = useLanguage();
  const rows = useMemo(
    () =>
      buildCompItemHolders(comp).map((h) => {
        const items = h.unit.items.map(resolveCanonicalItemId);
        return { ...h, items, swaps: swapsNotShown(h.flexItems, items).slice(0, SWAPS) };
      }),
    [comp]
  );
  if (rows.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      <DrawerSectionTitle>{tx('Who holds items', 'Ai cầm đồ')}</DrawerSectionTitle>
      <ul className="space-y-2">
        {rows.map((h) => (
          <li key={h.unit.champId} className="flex items-center gap-3">
            <ChampPortrait champId={h.unit.champId} size="xs" />
            {/* Three slots wide even for Thief's Gloves, so the names line up */}
            <span className="flex w-[92px] shrink-0 items-center gap-1">
              {h.items.map((id, i) => (
                <ItemLink key={`${id}-${i}`} itemId={id} size="sm" />
              ))}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] leading-tight">
                <EntityLink kind="unit" id={h.unit.champId} className="font-semibold text-[#F3F4F6] hover:text-white cursor-pointer">
                  {locName(h.champ)}
                </EntityLink>
                <span className="text-[12px] text-[#8B919C]"> · {holderRoleLabel(h.role)}</span>
              </p>
              {h.swaps.length > 0 && (
                <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  {/* Short: a phone has 150px here. A longer translation sends the icons to a second line, never cut */}
                  <span className="text-[12px] leading-none text-[#8B919C]">{tx('Swap', 'Thay bằng')}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {h.swaps.map((it) => (
                      <ItemLink key={it.apiName} itemId={it.apiName} size="xs" />
                    ))}
                  </span>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
