/**
 * "Lên đồ" of the quick start (owner 31/12/2026: "màn hình bắt đầu nhanh cần đầy đủ thông tin cho user"): each item
 * holder with its three items, readable (on the board they are 11px). Two holders a line on a computer. What can stand in
 * for a missing item, and the builds with their numbers, are in the "Trang bị" tab (owner 01/01/2027: "metatft.com làm
 * rất gọn"); both read the same holders (comp-item-holders.ts).
 */
import React, { useMemo } from 'react';
import { resolveCanonicalItemId } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { buildCompItemHolders, holderRoleLabel } from './comp-item-holders';
import { ItemLink } from './comp-item-link';
import { DrawerSectionTitle } from './comp-list-ui';

export const CompQuickHolders: React.FC<{ comp: MetaComp; className?: string }> = ({ comp, className = '' }) => {
  const { locName } = useLanguage();
  const rows = useMemo(() => buildCompItemHolders(comp).map((h) => ({ ...h, items: h.unit.items.map(resolveCanonicalItemId) })), [comp]);
  if (rows.length === 0) return null;
  return (
    <section className={`space-y-2.5 ${className}`}>
      <DrawerSectionTitle>{tx('Who holds items', 'Lên đồ')}</DrawerSectionTitle>
      <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {rows.map((h) => (
          <li key={h.unit.champId} className="flex min-w-0 items-center gap-2.5">
            <ChampPortrait champId={h.unit.champId} size="xs" />
            {/* Three slots wide even for Thief's Gloves, so the names line up */}
            <span className="flex w-[92px] shrink-0 items-center gap-1">
              {h.items.map((id, i) => (
                <ItemLink key={`${id}-${i}`} itemId={id} size="sm" />
              ))}
            </span>
            <p className="min-w-0 flex-1 leading-tight">
              <EntityLink kind="unit" id={h.unit.champId} className="block truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white cursor-pointer">
                {locName(h.champ)}
              </EntityLink>
              <span className="block truncate text-[12px] text-[#9CA3AF]">{holderRoleLabel(h.role)}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
};
