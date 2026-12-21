/**
 * One trait on /traits, Blitz style (owner 21/12/2026: "làm giống blitz cho trang tộc hệ"): crest and name centred,
 * the description, each breakpoint with its effect, then the trait's champions by cost. Name and crest open the
 * trait page; each portrait opens its champion. Phones skip the description of a trait with breakpoints (47 cards
 * were ~19,000px tall); a unique trait keeps it, it has nothing else.
 */
import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { traitScoreTable } from '../../lib/trait-desc-lines';
import { tx } from '../../lib/i18n/tx';
import type { Champion, Trait } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { CostPortrait, GameTraitHex, TraitBreakpointHex } from '../details/detail-game/game-primitives';
import { formatBreakpointRange, parseTraitDesc } from '../details/trait-page/trait-detail-helpers';

export const TraitCatalogCard: React.FC<{ trait: Trait; champs: Champion[] }> = ({ trait, champs }) => {
  const { locName, locDesc } = useLanguage();
  const { intro, effectTexts } = parseTraitDesc(locDesc(trait), trait.effects.length);
  const scoreTable = traitScoreTable(locDesc(trait));
  const topStyle = trait.effects.reduce((best, e) => Math.max(best, e.style), 1);
  const members = [...champs].sort((a, b) => a.cost - b.cost || locName(a).localeCompare(locName(b)));

  return (
    <section className="flex h-full flex-col rounded-[12px] border border-white/[0.07] bg-[#15181F] px-4 pt-4 pb-4">
      <EntityLink kind="trait" id={trait.apiName} className="group flex flex-col items-center gap-2 cursor-pointer">
        <GameTraitHex icon={trait.icon} style={topStyle} size={44} />
        <h2 className="text-[18px] font-bold text-[#F3F4F6] group-hover:text-white">{locName(trait)}</h2>
      </EntityLink>

      {intro.length > 0 && (
        <div className={`mt-2 space-y-1 text-[13px] leading-relaxed text-[#AEB4BE] ${trait.effects.length > 1 ? 'hidden sm:block' : ''}`}>
          {intro.map((l, i) => (
            <p key={i}>{l.replace(/^\(\d+\)\s*/, '')}</p>
          ))}
          {scoreTable && (
            <p>
              <span className="font-semibold text-[#E9C86F]">
                {scoreTable.label === 'High Scores' ? tx('High scores', 'Mốc kỷ lục') : scoreTable.label}:
              </span>{' '}
              <span className="font-mono-num text-[#E5E7EB]">{scoreTable.values.join(' · ')}</span>
            </p>
          )}
        </div>
      )}

      {trait.effects.length > 1 && (
        <ul className="mt-3 space-y-1.5 border-t border-white/[0.07] pt-3 max-sm:border-t-0 max-sm:pt-0">
          {trait.effects.map((e, i) => (
            <li key={e.minUnits} className="flex items-start gap-2">
              <TraitBreakpointHex count={e.minUnits} style={e.style} />
              <span className="text-[13px] leading-snug text-[#E5E7EB]">
                {effectTexts[i]?.replace(/^\(\d+\)\s*/, '') || tx('{n} units', '{n} tướng', { n: formatBreakpointRange(e.minUnits, e.maxUnits) })}
              </span>
            </li>
          ))}
        </ul>
      )}

      {members.length > 0 && (
        <div className="mt-auto pt-3">
          <div className="flex flex-wrap gap-1.5 border-t border-white/[0.07] pt-3">
            {members.map((c) => (
              <CostPortrait key={c.apiName} champ={c} size={36} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
