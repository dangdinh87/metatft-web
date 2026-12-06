/**
 * "Tộc / Hệ", compact (owner: people come for stats and comps, traits need not be spelled out):
 * one row per trait with its crest, breakpoints and members; the full trait text sits in the tooltip.
 */
import React, { useMemo } from 'react';
import { champById, playableChampions, traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, Trait } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { traitTopStyle } from './champion-hero-banner';
import { CostPortrait, GameSection, GameTraitHex, TraitBreakpointHex } from '../detail-game/game-primitives';

const TraitRow: React.FC<{ trait: Trait; currentId: string }> = ({ trait, currentId }) => {
  const { locName } = useLanguage();
  const members = useMemo(
    () =>
      playableChampions
        .filter((c) => c.traits.includes(trait.name))
        .sort((a, b) => a.cost - b.cost || locName(a).localeCompare(locName(b))),
    [trait.name, locName]
  );
  return (
    <div className="rounded-[8px] bg-[#1B1F27] px-2 py-1.5">
      <div className="flex items-center gap-2">
        <TraitTooltipTrigger traitNameOrId={trait.apiName || trait.name}>
          <EntityLink kind="trait" id={trait.apiName} className="inline-flex min-w-0 items-center gap-2 cursor-pointer">
            <GameTraitHex icon={trait.icon} style={traitTopStyle(trait)} size={22} />
            <span className="truncate font-tft-display text-[14px] tracking-[0.03em] text-[#F3F4F6] hover:text-white">{locName(trait)}</span>
          </EntityLink>
        </TraitTooltipTrigger>
        <div className="ml-auto flex shrink-0 gap-0.5">
          {trait.effects.map((e) => (
            <TraitBreakpointHex
              key={e.minUnits}
              count={e.minUnits}
              style={e.style}
              title={tx('{n} units', '{n} tướng', { n: e.minUnits })}
            />
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {members.map((c) => (
          <CostPortrait key={c.apiName} champ={c} size={28} current={c.apiName === currentId} />
        ))}
      </div>
    </div>
  );
};

export const ChampionTraitsPanel: React.FC<{ champ: Champion }> = ({ champ }) => {
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  if (traits.length === 0 || !champById.has(champ.apiName)) return null;
  return (
    <GameSection title={tx('Traits', 'Tộc / Hệ')}>
      <div className="flex flex-col gap-1">
        {traits.map((t) => (
          <TraitRow key={t.apiName} trait={t} currentId={champ.apiName} />
        ))}
      </div>
    </GameSection>
  );
};
