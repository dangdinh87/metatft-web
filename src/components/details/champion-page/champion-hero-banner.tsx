/**
 * Top band of the champion page: the inspect card (art, name, cost, core items, traits, star-scaled HP/AD,
 * star picker) beside the "Hiệu quả" numbers (tier, avg place, top 4, top 1, pick rate, placement spread).
 */
import React from 'react';
import { traitByName } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion, EntityStatRow, StatsRegion, Trait } from '../../../types/tft';
import { getUnitGoldValue } from '../../../utils/tftGold';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { TftGoldStackIcon, TftStatIcon } from '../../common/TftIcons';
import { TraitTooltipTrigger } from '../../common/TftTooltip';
import { GameItemSlot, GameTraitHex, StarBadgePicker } from '../detail-game/game-primitives';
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

const InspectCard: React.FC<{
  champ: Champion;
  coreItems: string[];
  star: 1 | 2 | 3;
  onStar: (n: 1 | 2 | 3) => void;
}> = ({ champ, coreItems, star, onStar }) => {
  const { locName, locRole } = useLanguage();
  const traits = champ.traits.map((n) => traitByName.get(n)).filter((t): t is Trait => Boolean(t));
  const shadow = '[text-shadow:0_1px_3px_rgba(0,0,0,0.95)]';
  return (
    <div className="relative min-h-[300px] md:min-h-[210px] overflow-hidden">
      <ChampionImage
        championId={champ.apiName}
        kind="hero"
        loading="eager"
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-[60%_22%]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(21,24,31,0.92)_0%,rgba(21,24,31,0.5)_45%,rgba(21,24,31,0)_75%),linear-gradient(0deg,rgba(21,24,31,0.95)_0%,rgba(21,24,31,0)_50%)] md:after:absolute md:after:inset-0 md:after:bg-[linear-gradient(270deg,#15181F_0%,rgba(21,24,31,0)_22%)]"
      />

      <div className="absolute left-3.5 right-3.5 top-3">
        <h1 className="font-tft-display text-[30px] leading-none uppercase tracking-[0.03em] text-[#F3F4F6] [-webkit-text-stroke:4px_#0B0C10] [paint-order:stroke_fill]">
          {locName(champ)}
        </h1>
        <div className={`mt-1 text-[12px] font-semibold text-[#5EEAD4] ${shadow}`}>{locRole(champ)}</div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex rounded-[5px] p-[2px] bg-[linear-gradient(180deg,#F0C75E,#785A28)]" title={tx('{n} gold', '{n} vàng', { n: champ.cost })}>
            <span className="inline-flex items-center gap-1.5 rounded-[3px] bg-[#15181F] px-2 py-0.5 font-display-num text-[13px] font-bold text-[#F3F4F6]">
              <TftGoldStackIcon className="w-3.5 h-3.5" />
              {champ.cost}
            </span>
          </span>
          <span className={`text-[12px] text-[#D1D5DB] ${shadow}`}>
            {tx('Value', 'Giá trị')}: 1★ {getUnitGoldValue(champ.cost, 1)} · 2★ {getUnitGoldValue(champ.cost, 2)} · 3★{' '}
            {getUnitGoldValue(champ.cost, 3)} {tx('g', 'vàng')}
          </span>
        </div>
        {coreItems.length > 0 && (
          <div className="mt-3.5 flex items-center gap-1.5">
            <span className={`mr-1 text-[12px] text-[#D1D5DB] ${shadow}`}>{tx('Core items', 'Đồ chuẩn')}</span>
            {coreItems.slice(0, 3).map((iid) => (
              <GameItemSlot key={iid} itemId={iid} size={34} />
            ))}
          </div>
        )}
      </div>

      <div className="absolute left-3.5 right-3.5 bottom-2.5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          {traits.map((t) => (
            <TraitTooltipTrigger key={t.apiName} traitNameOrId={t.apiName || t.name}>
              <EntityLink
                kind="trait"
                id={t.apiName}
                className={`inline-flex items-center gap-1.5 font-tft-display text-[13px] tracking-[0.04em] text-[#F3F4F6] cursor-pointer ${shadow}`}
              >
                <GameTraitHex icon={t.icon} style={traitTopStyle(t)} />
                {locName(t)}
              </EntityLink>
            </TraitTooltipTrigger>
          ))}
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className={`flex gap-3 px-1 font-display-num text-[14px] font-semibold text-[#E9C86F] ${shadow}`}>
            <span className="inline-flex items-center gap-1">
              <TftStatIcon stat="hp" className="w-3.5 h-3.5" />
              {statAtStar(champ.stats.hp, 1.8, star)}
              <small className="font-sans text-[12px] font-medium text-[#D1D5DB]">{tx('Health', 'Máu')}</small>
            </span>
            <span className="inline-flex items-center gap-1">
              <TftStatIcon stat="ad" className="w-3.5 h-3.5" />
              {statAtStar(champ.stats.damage, 1.5, star)}
              <small className="font-sans text-[12px] font-medium text-[#D1D5DB]">{tx('Damage', 'Sát thương')}</small>
            </span>
          </div>
          <StarBadgePicker value={star} onChange={onStar} />
        </div>
      </div>
    </div>
  );
};

export const ChampionHeroBanner: React.FC<{
  champ: Champion;
  coreItems: string[];
  star: 1 | 2 | 3;
  onStar: (n: 1 | 2 | 3) => void;
  unitRow: EntityStatRow | null;
  region: StatsRegion;
}> = ({ champ, coreItems, star, onStar, unitRow, region }) => (
  <section className="grid grid-cols-1 md:grid-cols-[400px_minmax(0,1fr)] overflow-hidden rounded-[12px] bg-[#15181F]">
    <InspectCard champ={champ} coreItems={coreItems} star={star} onStar={onStar} />
    <DetailPerformancePanel row={unitRow} region={region} />
  </section>
);
