/**
 * One champion on /champions (/database): a compact tile — art in a cost-coloured frame, cost, name, traits — many a
 * row, so the whole roster fits in a couple of screens. Hover opens the champion card (ability, stats); a tap or click
 * opens the champion page. Replaced the Blitz-style roster card with the full ability text, which made the page
 * 15,000px tall (owner 21/12/2026: "phần /database khá tệ").
 */
import React from 'react';
import { COST7_PRISMATIC, getCostColor, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { Champion } from '../../types/tft';
import { ChampionArtTransition } from '../common/champion-art-transition';
import { ChampionImage } from '../common/ChampionImage';
import { EntityLink } from '../common/EntityLink';
import { ChampionTooltipTrigger, TraitHexBadge } from '../common/TftTooltip';
import { UnitCostTag } from '../common/UnitCostTag';

export const ChampionCatalogTile: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { locName } = useLanguage();
  const rim = getCostColor(champ.cost).border;
  const traits = champ.traits.map((tName) => ({ tName, tr: traitByName.get(tName) }));

  return (
    <ChampionTooltipTrigger champId={champ.apiName} className="block h-full">
      <EntityLink
        kind="unit"
        id={champ.apiName}
        aria-label={locName(champ)}
        className="group flex h-full flex-col overflow-hidden rounded-[10px] border border-white/[0.07] bg-[#15181F] cursor-pointer outline-none transition-colors hover:border-white/[0.18] hover:bg-[#1A1E26] focus-visible:ring-1 focus-visible:ring-white/60"
      >
        <span
          className="relative block aspect-[16/10] p-[2px]"
          style={{ background: champ.cost === 7 ? COST7_PRISMATIC : `linear-gradient(160deg, ${rim}, ${rim}99)` }}
        >
          <ChampionArtTransition champId={champ.apiName}>
            <ChampionImage
              championId={champ.apiName}
              kind="hero"
              alt=""
              loading="lazy"
              decoding="async"
              className="block h-full w-full rounded-t-[8px] object-cover object-[50%_25%] transition-transform duration-200 group-hover:scale-[1.04]"
            />
          </ChampionArtTransition>
          <UnitCostTag cost={champ.cost} className="absolute right-1 top-1 sm:right-1.5 sm:top-1.5" />
        </span>
        <span className="flex flex-1 flex-col gap-1 px-1.5 pt-1.5 pb-2 sm:px-2">
          <span className="truncate text-[12px] font-semibold leading-tight text-[#F3F4F6] group-hover:text-white sm:text-[13px]">{locName(champ)}</span>
          {/* Phones (four tiles a row): trait crests only; wider: crest + name, one a line */}
          <span className="flex flex-wrap gap-0.5 sm:flex-col sm:flex-nowrap">
            {traits.map(({ tName, tr }) => (
              <span key={tName} title={tr ? locName(tr) : tName} className="inline-flex min-w-0 items-center gap-1 text-[11px] leading-tight text-[#9CA3AF]">
                <TraitHexBadge icon={tr?.icon} className="h-4 w-4 shrink-0" />
                <span className="hidden truncate sm:inline">{tr ? locName(tr) : tName}</span>
              </span>
            ))}
          </span>
        </span>
      </EntityLink>
    </ChampionTooltipTrigger>
  );
};
