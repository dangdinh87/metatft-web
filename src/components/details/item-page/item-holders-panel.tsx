/**
 * "Tướng hợp cầm" as Blitz's champions table (owner 21/12/2026): champion, change when holding it vs the same champion
 * without it, top 4, how often it holds it. From the item-holders insight (each champion's own item stats).
 */
import React from 'react';
import { champById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { ItemHolderInsight } from '../../../lib/stats/insights-types';
import { EntityLink } from '../../common/EntityLink';
import { CostPortrait, deltaTone, GameSection, percent, signedDelta, TABLE_HEAD, TABLE_ROW } from '../detail-game/game-primitives';

const COLS = 'grid grid-cols-[56px_48px_52px] gap-x-2 sm:grid-cols-[96px_72px_88px] sm:gap-x-3 items-center text-right';

export const ItemHoldersPanel: React.FC<{ holders: ItemHolderInsight }> = ({ holders }) => {
  const { locName, locRole } = useLanguage();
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
      <div className={TABLE_HEAD}>
        <span className="min-w-0 flex-1">{tx('Champion', 'Tướng')}</span>
        <span className={`${COLS} whitespace-nowrap`}>
          <span>{tx('Change', 'Chênh')}</span>
          <span>Top 4</span>
          <span>{tx('Holds it', 'Cầm')}</span>
        </span>
      </div>
      <ul>
        {rows.map(({ h, champ }) => (
          <li key={h.unit} className={TABLE_ROW}>
            <span className="flex min-w-0 flex-1 items-center gap-2.5">
              <CostPortrait champ={champ} size={32} />
              <span className="min-w-0">
                <EntityLink kind="unit" id={champ.apiName} className="block truncate text-[13px] font-medium text-[#E5E7EB] hover:text-white cursor-pointer">
                  {locName(champ)}
                </EntityLink>
                <span className="block truncate text-[12px] text-[#8B919C]">{locRole(champ)}</span>
              </span>
            </span>
            <span className={COLS}>
              <span className="font-display-num text-[15px] font-semibold" style={{ color: deltaTone(h.placeDelta) }}>
                {signedDelta(h.placeDelta)}
              </span>
              <span className="font-mono-num text-[13px] text-[#D1D5DB]">{percent(h.top4Rate)}</span>
              <span className="font-mono-num text-[13px] text-[#D1D5DB]">{percent(h.pickRate)}</span>
            </span>
          </li>
        ))}
      </ul>
    </GameSection>
  );
};
