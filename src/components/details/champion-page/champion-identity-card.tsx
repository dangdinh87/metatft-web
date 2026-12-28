/**
 * Left column of the champion page, Blitz style (owner 21/12/2026: "học hỏi style của blitz về list tướng và detail
 * tướng"): the art with name, cost, role and traits on it, the unlock condition under it, then the items players put
 * on the champion most (ranked boards, most held first). Nothing from the game client's role suggestion.
 */
import React, { useMemo } from 'react';
import { costFillStyle, getCostColor, itemById, traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { UnitItemInsight } from '../../../lib/stats/insights-types';
import type { Champion, Trait } from '../../../types/tft';
import { ChampionArtTransition } from '../../common/champion-art-transition';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { TftGoldStackIcon } from '../../common/TftIcons';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { UnlockBadge } from '../../common/UnlockBadge';
import { Skeleton } from '../../primitives/loading-states';
import { GameItemSlot, GameTraitHex } from '../detail-game/game-primitives';
import { traitTopStyle } from './champion-hero-banner';

const TOP_ITEMS = 6;

export const ChampionIdentityCard: React.FC<{
  champ: Champion;
  liveItems: UnitItemInsight | null;
  /** The items request has answered (or failed) */
  settled: boolean;
}> = ({ champ, liveItems, settled }) => {
  const { lang, locName, locRole } = useLanguage();
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  const unlock = champ.unlockCondition ? (lang === 'vi' ? champ.unlockCondition : champ.unlockConditionEn || champ.unlockCondition) : '';
  const topItems = useMemo(
    () =>
      (liveItems?.items ?? [])
        .filter((i) => itemById.has(i.id))
        .sort((a, b) => b.pickRate - a.pickRate)
        .slice(0, TOP_ITEMS),
    [liveItems]
  );

  return (
    <section
      className="relative overflow-hidden rounded-[12px] bg-[#15181F]"
      style={{ boxShadow: `inset 0 0 0 1px ${getCostColor(champ.cost).border}40` }}
    >
      <div className="relative h-[176px] overflow-hidden">
        <ChampionArtTransition champId={champ.apiName}>
          <ChampionImage
            championId={champ.apiName}
            kind="hero"
            loading="eager"
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-[60%_30%]"
          />
        </ChampionArtTransition>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(21,24,31,0.92)_0%,rgba(21,24,31,0.55)_45%,rgba(21,24,31,0)_75%),linear-gradient(0deg,#15181F_0%,rgba(21,24,31,0)_45%)]"
        />
        <span
          className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-display-num text-[13px] font-bold"
          style={costFillStyle(champ.cost, '#FFFFFF')}
          title={tx('{n} gold', '{n} vàng', { n: champ.cost })}
        >
          <TftGoldStackIcon className="w-3.5 h-3.5" />
          {champ.cost}
        </span>
        <div className="absolute left-3.5 top-3 right-16">
          <div className="truncate text-[20px] font-bold leading-tight text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">{locName(champ)}</div>
          <div className="mt-0.5 text-[12px] font-medium text-[#C3C8D0]">{locRole(champ)}</div>
        </div>
        {traits.length > 0 && (
          <ul className="absolute left-3 bottom-2.5 flex flex-col gap-1">
            {traits.map((t) => (
              <li key={t.apiName}>
                <TraitTooltipTrigger traitNameOrId={t.apiName || t.name}>
                  <EntityLink
                    kind="trait"
                    id={t.apiName}
                    className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)] hover:text-[#E9C86F] cursor-pointer"
                  >
                    <GameTraitHex icon={t.icon} style={traitTopStyle(t)} size={20} />
                    {locName(t)}
                  </EntityLink>
                </TraitTooltipTrigger>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-3 px-3.5 pt-2.5 pb-3.5">
        {unlock && (
          <p className="flex items-start gap-2 text-[13px] font-medium leading-[1.45] text-[#F3F4F6]">
            <UnlockBadge className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{unlock}</span>
          </p>
        )}
        {/* The row's place is kept while its numbers load: on phones it pushed the whole page down 58px (CLS 0.30) */}
        {(topItems.length > 0 || !settled) && (
          <div>
            <h2 className="mb-1.5 text-[12px] font-semibold text-[#9CA3AF]">{tx('Top items', 'Đồ hay lên')}</h2>
            <div className="flex flex-wrap gap-1.5">
              {topItems.length > 0
                ? topItems.map((i) => <GameItemSlot key={i.id} itemId={i.id} size={34} />)
                : Array.from({ length: TOP_ITEMS }, (_, i) => <Skeleton key={i} className="h-[34px] w-[34px] rounded-[4px]" />)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
