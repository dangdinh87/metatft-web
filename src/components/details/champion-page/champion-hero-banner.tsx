/**
 * Top band of the champion page: the inspect card (art, name, cost, role, traits) beside the "Hiệu quả" numbers (tier,
 * avg place, top 4, top 1, pick rate, placement spread). No "Đồ chuẩn" row: it showed the client's role suggestion,
 * which players often don't build (Smeech: IE / Last Whisper / Giant Slayer; owner 21/12/2026 "ko liên quan gì"). The
 * items players do build are the page's items panel.
 */
import React from 'react';
import { costFillStyle, getCostFill, traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, EntityStatRow, StatsRegion, Trait } from '../../../types/tft';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { TftGoldStackIcon } from '../../common/TftIcons';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { GameTraitHex } from '../detail-game/game-primitives';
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
const InspectCard: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { locName, locRole } = useLanguage();
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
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
          className="absolute inset-0 bg-[linear-gradient(0deg,#121822_0%,rgba(18,24,34,0.75)_30%,rgba(18,24,34,0)_70%)]"
        />
        {/* The shop card's rarity edge: a line in the cost colour along the bottom of the art */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px]" style={{ background: getCostFill(champ.cost) }} />
        <span
          className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 font-display-num text-[13px] font-bold"
          style={costFillStyle(champ.cost)}
          title={tx('{n} gold', '{n} vàng', { n: champ.cost })}
        >
          <TftGoldStackIcon className="w-3.5 h-3.5" />
          {champ.cost}
        </span>
        <div className="absolute left-3.5 right-3.5 bottom-2.5">
          <h1 className="font-tft-display text-[28px] leading-none uppercase tracking-[0.04em] text-[#F0E6D2] [text-shadow:0_1px_6px_rgba(0,0,0,0.8)]">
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
                  className="inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-[linear-gradient(180deg,#1B2430,#131A23)] shadow-[inset_0_0_0_1px_rgba(200,170,110,0.22)] pl-1 pr-2.5 text-[13px] font-semibold text-[#F0E6D2] hover:shadow-[inset_0_0_0_1px_rgba(200,170,110,0.55)] transition-shadow cursor-pointer"
                >
                  <GameTraitHex icon={t.icon} style={traitTopStyle(t)} />
                  {locName(t)}
                </EntityLink>
              </TraitTooltipTrigger>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const ChampionHeroBanner: React.FC<{
  champ: Champion;
  unitRow: EntityStatRow | null;
  region: StatsRegion;
}> = ({ champ, unitRow, region }) => (
  <section className="grid grid-cols-1 md:grid-cols-[400px_minmax(0,1fr)] game-panel overflow-hidden">
    <InspectCard champ={champ} />
    <DetailPerformancePanel row={unitRow} region={region} />
  </section>
);
