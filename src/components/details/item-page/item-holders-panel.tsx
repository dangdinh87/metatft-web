/**
 * "Tướng hợp cầm": champions whose own item stats say they place best holding this item
 * (avg place with it minus their own average; item-holders insight). Two columns on wide screens.
 */
import React from 'react';
import { champById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { ItemHolderInsight } from '../../../lib/stats/insights-types';
import { EntityLink } from '../../common/EntityLink';
import { CostPortrait, deltaTone, GameSection, percent, signedDelta } from '../detail-game/game-primitives';

export const ItemHoldersPanel: React.FC<{ holders: ItemHolderInsight }> = ({ holders }) => {
  const { locName, locRole } = useLanguage();
  const rows = holders.units.flatMap((h) => {
    const champ = champById.get(h.unit);
    return champ && !champ.isSummon ? [{ h, champ }] : [];
  });
  if (rows.length === 0) return null;
  return (
    <GameSection title={tx('Best holders', 'Tướng hợp cầm')}>
      <p className="-mt-1 mb-2 text-[12px] text-[#8B919C]">
        {tx('Place change when holding it vs the same champion without it', 'Chênh hạng khi cầm so với lúc tướng đó không cầm')}
      </p>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {rows.map(({ h, champ }) => (
          <div key={h.unit} className="flex min-w-0 items-center gap-2 rounded-[8px] bg-[#1B1F27] px-2 py-1.5 hover:bg-[#20242E]">
            <CostPortrait champ={champ} size={32} />
            <div className="min-w-0">
              <EntityLink kind="unit" id={champ.apiName} className="block truncate font-tft-display text-[13px] tracking-[0.02em] text-[#F3F4F6] hover:text-white cursor-pointer">
                {locName(champ)}
              </EntityLink>
              <div className="truncate text-[12px] text-[#8B919C]">
                {locRole(champ)} · {tx('holds it', 'cầm')} {percent(h.pickRate)}
              </div>
            </div>
            <div className="ml-auto shrink-0 text-right">
              <b className="block font-display-num text-[16px] font-semibold leading-none" style={{ color: deltaTone(h.placeDelta) }}>
                {signedDelta(h.placeDelta)}
              </b>
              <small className="text-[12px] text-[#8B919C]">Top 4 {percent(h.top4Rate)}</small>
            </div>
          </div>
        ))}
      </div>
    </GameSection>
  );
};
