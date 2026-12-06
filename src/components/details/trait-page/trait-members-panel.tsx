/**
 * "Tướng <tộc/hệ>": every member with cost, role and its own avg place / top 4 (units row of the
 * selected server and rank). Two columns on wide screens.
 */
import React from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, EntityStatRow, Trait } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { placeColor } from '../detail-ui';
import { CostPortrait, GameSection, percent } from '../detail-game/game-primitives';

export const TraitMembersPanel: React.FC<{
  trait: Trait;
  members: Champion[];
  unitRowById: Map<string, EntityStatRow>;
}> = ({ trait, members, unitRowById }) => {
  const { locName, locRole } = useLanguage();
  if (members.length === 0) return null;
  const anyNumbers = members.some((m) => unitRowById.has(m.apiName));
  return (
    <GameSection
      title={tx('{trait} champions', 'Tướng {trait}', { trait: locName(trait) })}
      right={tx('{n} units', '{n} tướng', { n: members.length })}
    >
      {anyNumbers && <p className="-mt-1 mb-2 text-[12px] text-[#8B919C]">{tx('Avg place of each champion', 'Hạng TB của từng tướng')}</p>}
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {members.map((c) => {
          const row = unitRowById.get(c.apiName);
          return (
            <div key={c.apiName} className="flex min-w-0 items-center gap-2 rounded-[8px] bg-[#1B1F27] px-2 py-1.5 hover:bg-[#20242E]">
              <CostPortrait champ={c} size={32} />
              <div className="min-w-0">
                <EntityLink kind="unit" id={c.apiName} className="block truncate font-tft-display text-[13px] tracking-[0.02em] text-[#F3F4F6] hover:text-white cursor-pointer">
                  {locName(c)}
                </EntityLink>
                <div className="truncate text-[12px] text-[#8B919C]">
                  {tx('{n} gold', '{n} vàng', { n: c.cost })} · {locRole(c)}
                </div>
              </div>
              {row && (
                <div className="ml-auto shrink-0 text-right">
                  <b className="block font-display-num text-[16px] font-semibold leading-none" style={{ color: placeColor(row.avgPlace) }}>
                    {row.avgPlace.toFixed(2)}
                  </b>
                  <small className="text-[12px] text-[#8B919C]">Top 4 {percent(row.top4Rate)}</small>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </GameSection>
  );
};
