/**
 * The trait's champions as compact tiles (Mobalytics / lolchess trait pages): portrait in its cost frame, name, cost,
 * the champion's other traits as icons. The roster cards with the full ability (21/12 first pass) were so tall that
 * the comps sat far down the page (owner: "show tướng to làm các đội hình show tít phía dưới").
 */
import React from 'react';
import { traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, Trait } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { UnitCostTag } from '../../common/UnitCostTag';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { CostPortrait, GameSection } from '../detail-game/game-primitives';

export const TraitMembersGrid: React.FC<{ trait: Trait; members: Champion[] }> = ({ trait, members }) => {
  const { locName, locRole } = useLanguage();
  const name = locName(trait);
  return (
    <GameSection title={tx('{name} champions', 'Tướng {name}', { name })} right={tx('{n} units', '{n} tướng', { n: members.length })}>
      <ul className="grid grid-cols-1 gap-1.5 min-[480px]:grid-cols-2 xl:grid-cols-3">
        {members.map((c) => {
          const others = c.traits.filter((t) => t !== trait.name).map((t) => traitByName.get(t)).filter((t): t is Trait => Boolean(t));
          return (
            <li key={c.apiName} className="flex min-w-0 items-center gap-2.5 rounded-[8px] bg-white/[0.03] px-2 py-1.5 hover:bg-white/[0.05]">
              <CostPortrait champ={c} size={40} />
              <div className="min-w-0 flex-1">
                <div className="flex min-w-0 items-center gap-1.5">
                  <EntityLink kind="unit" id={c.apiName} className="truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white cursor-pointer">
                    {locName(c)}
                  </EntityLink>
                  <UnitCostTag cost={c.cost} />
                </div>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-[12px] text-[#8B919C]">{locRole(c)}</span>
                  {others.map((t) => (
                    <TraitTooltipTrigger key={t.apiName} traitNameOrId={t.apiName}>
                      <EntityLink kind="trait" id={t.apiName} aria-label={locName(t)} className="inline-flex shrink-0 cursor-pointer">
                        {t.icon ? <img src={t.icon} alt="" className="h-3.5 w-3.5 object-contain brightness-125 opacity-80 hover:opacity-100" /> : null}
                      </EntityLink>
                    </TraitTooltipTrigger>
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </GameSection>
  );
};
