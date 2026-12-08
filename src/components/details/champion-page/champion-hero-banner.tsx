/**
 * Top band of the champion page: the inspect card (art, name, cost, core items, traits) beside the "Hiệu quả" numbers (tier, avg place, top 4, top 1, pick rate, placement spread).
 */
import React from 'react';
import { getCostColor, traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, EntityStatRow, StatsRegion, Trait } from '../../../types/tft';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { TftGoldStackIcon } from '../../common/TftIcons';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { GameItemSlot, GameTraitHex } from '../detail-game/game-primitives';
import { DetailPerformancePanel } from '../detail-game/performance-panel';

/** Health ×1.8 and attack damage ×1.5 per star (Riot's scaling); 0 = no value in the source data. */
export function statAtStar(base: number, mult: number, star: number): string {
  if (!(base > 0)) return '—';
  return String(Math.round(base * mult ** (star - 1)));
}

/** The trait's top tier style, so a crest looks the same wherever it appears on the page. */
export function traitTopStyle(trait: Trait): number {
  return trait.effects.reduce((best, e) => Math.max(best, e.style), 1);
}

/**
 * Inspect card, Blitz style: a short art strip carrying the name, role and cost, then on a solid fill the
 * traits as chips and the core items. Nothing sits on the busy part of the art, nothing floats in empty space.
 */
const InspectCard: React.FC<{
  champ: Champion;
  coreItems: string[];
}> = ({ champ, coreItems }) => {
  const { locName, locRole } = useLanguage();
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  const cost = getCostColor(champ.cost);
  return (
    <div className="flex flex-col">
      <div className="relative h-[150px] md:h-[164px] overflow-hidden">
        <ChampionImage
          championId={champ.apiName}
          kind="hero"
          loading="eager"
          alt=""
          className="absolute inset-0 w-full h-full object-cover object-[60%_32%]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(0deg,#15181F_0%,rgba(21,24,31,0.75)_30%,rgba(21,24,31,0)_70%)]"
        />
        <span
          className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 font-display-num text-[13px] font-bold"
          style={{ background: cost.border, color: cost.badgeText }}
          title={tx('{n} gold', '{n} vàng', { n: champ.cost })}
        >
          <TftGoldStackIcon className="w-3.5 h-3.5" />
          {champ.cost}
        </span>
        <div className="absolute left-3.5 right-3.5 bottom-2.5">
          <h1 className="font-tft-display text-[26px] leading-none uppercase tracking-[0.03em] text-[#F3F4F6] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)]">
            {locName(champ)}
          </h1>
          <div className="mt-1 text-[12px] font-semibold text-[#5EEAD4]">{locRole(champ)}</div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2.5 px-3.5 pt-1.5 pb-3">
        {traits.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {traits.map((t) => (
              <TraitTooltipTrigger key={t.apiName} traitNameOrId={t.apiName || t.name}>
                <EntityLink
                  kind="trait"
                  id={t.apiName}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[8px] bg-[#1B1F27] pl-1 pr-2.5 text-[13px] font-medium text-[#F3F4F6] hover:bg-[#232833] cursor-pointer"
                >
                  <GameTraitHex icon={t.icon} style={traitTopStyle(t)} />
                  {locName(t)}
                </EntityLink>
              </TraitTooltipTrigger>
            ))}
          </div>
        )}
        {coreItems.length > 0 && (
          <div>
            <div className="mb-1 text-[12px] text-[#8B919C]">{tx('Core items', 'Đồ chuẩn')}</div>
            <div className="flex items-center gap-1.5">
              {coreItems.slice(0, 3).map((iid) => (
                <GameItemSlot key={iid} itemId={iid} size={34} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ChampionHeroBanner: React.FC<{
  champ: Champion;
  coreItems: string[];
  unitRow: EntityStatRow | null;
  region: StatsRegion;
}> = ({ champ, coreItems, unitRow, region }) => (
  <section className="grid grid-cols-1 md:grid-cols-[400px_minmax(0,1fr)] overflow-hidden rounded-[12px] bg-[#15181F]">
    <InspectCard champ={champ} coreItems={coreItems} />
    <DetailPerformancePanel row={unitRow} region={region} />
  </section>
);
