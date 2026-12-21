/**
 * "Tướng hợp cầm" as compact tiles, like the trait page's champions (owner 21/12/2026: "làm gọn trang trang bị như
 * trang tộc hệ"): portrait in its cost frame, name, then the change when holding it vs the same champion without it
 * (large, coloured), top 4 and how often it holds it. Two or three a row, so the comps sit right under them.
 * From the item-holders insight (each champion's own item stats).
 */
import React from 'react';
import { champById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { ItemHolderInsight } from '../../../lib/stats/insights-types';
import { EntityLink } from '../../common/EntityLink';
import { CostPortrait, deltaTone, GameSection, percent, signedDelta } from '../detail-game/game-primitives';

export const ItemHoldersPanel: React.FC<{ holders: ItemHolderInsight }> = ({ holders }) => {
  const { locName } = useLanguage();
  const rows = holders.units.flatMap((h) => {
    const champ = champById.get(h.unit);
    return champ && !champ.isSummon ? [{ h, champ }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <GameSection
      title={tx('Best holders', 'Tướng hợp cầm')}
      sub={tx('Place change when holding it vs the same champion without it', 'Chênh hạng khi cầm so với lúc tướng đó không cầm')}
    >
      <ul className="grid grid-cols-1 gap-1.5 min-[480px]:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ h, champ }) => (
          <li key={h.unit} className="flex min-w-0 items-center gap-2.5 rounded-[8px] bg-white/[0.03] px-2 py-1.5 hover:bg-white/[0.05]">
            <CostPortrait champ={champ} size={36} />
            <div className="min-w-0 flex-1">
              <EntityLink kind="unit" id={champ.apiName} className="block truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white cursor-pointer">
                {locName(champ)}
              </EntityLink>
              <div className="truncate text-[12px] text-[#8B919C]">
                Top 4 {percent(h.top4Rate)} · {tx('holds it', 'cầm')} {percent(h.pickRate)}
              </div>
            </div>
            <b className="shrink-0 font-display-num text-[16px] font-semibold" style={{ color: deltaTone(h.placeDelta) }}>
              {signedDelta(h.placeDelta)}
            </b>
          </li>
        ))}
      </ul>
    </GameSection>
  );
};
