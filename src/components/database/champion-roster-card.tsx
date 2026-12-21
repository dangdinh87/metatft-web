/**
 * One champion on the /champions roster, Blitz style (owner 21/12/2026: "học hỏi style của blitz về list tướng"):
 * the art fades in from the right behind the name, role and traits; the unlock condition sits in its own box; the
 * ability (name, mana, full description) fills the rest, so the roster answers "what does it do" without a hover.
 * The fill and rim take the cost colour. Phones keep the compact art card, two a row (a full ability on every card made the
 * page tens of thousands of pixels tall; audit 10/12/2026 P2-22).
 */
import React from 'react';
import { COST_HUES, costFillStyle, getCostColor, traitByName } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { Champion } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { EntityLink } from '../common/EntityLink';
import { TftGoldStackIcon, TftStatIcon } from '../common/TftIcons';
import { TraitHexBadge } from '../common/TftTooltip';
import { UnlockBadge } from '../common/UnlockBadge';
import { AbilityDescription } from '../common/ability-description';

const CostPill: React.FC<{ cost: number; className?: string }> = ({ cost, className = '' }) => (
  <span
    className={`absolute inline-flex items-center gap-1 rounded-full font-bold ${className}`}
    style={costFillStyle(cost, '#FFFFFF')}
  >
    <TftGoldStackIcon className="w-3.5 h-3.5" />
    {cost}
  </span>
);

const TraitList: React.FC<{ champ: Champion; className?: string }> = ({ champ, className = '' }) => {
  const { locName } = useLanguage();
  return (
    <span className={`flex flex-col ${className}`}>
      {champ.traits.map((tName) => {
        const tr = traitByName.get(tName);
        return (
          <span key={tName} className="inline-flex items-center gap-2 truncate font-semibold text-white">
            <TraitHexBadge icon={tr?.icon} className="w-[20px] h-[20px] shrink-0" />
            {tr ? locName(tr) : tName}
          </span>
        );
      })}
    </span>
  );
};

/** Phones: the compact art card (name, cost, traits on the art). */
const CompactCard: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { locName } = useLanguage();
  return (
    <EntityLink
      kind="unit"
      id={champ.apiName}
      className="sm:hidden group relative block h-[118px] rounded-[10px] overflow-hidden bg-[#181B22] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/60"
    >
      <ChampionImage
        championId={champ.apiName}
        kind="hero"
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-full object-cover object-[50%_28%]"
      />
      <span
        aria-hidden="true"
        className="absolute inset-0"
        style={{ background: 'linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 46%, rgba(0,0,0,0.72) 100%)' }}
      />
      <span className="absolute left-2.5 top-2 right-12 truncate text-[15px] font-bold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
        {locName(champ)}
      </span>
      <CostPill cost={champ.cost} className="right-2 top-2 h-5 pl-1.5 pr-2 text-[12px]" />
      <TraitList champ={champ} className="absolute left-2 bottom-2 right-2 gap-0.5 text-[12px] [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]" />
    </EntityLink>
  );
};

/** The card fill: the site's panel colour with a little of the cost hue mixed in (Blitz tints its cards by cost). */
function costTint(cost: number, amount = 0.16): { solid: string; rgb: string } {
  const hue = (COST_HUES[cost] ?? COST_HUES[1]).rgb.split(',').map(Number);
  const base = [21, 24, 31];
  const mix = base.map((b, i) => Math.round(b * (1 - amount) + hue[i] * amount));
  return { solid: `rgb(${mix.join(',')})`, rgb: mix.join(',') };
}

/** Tablets and up: the Blitz roster card. */
const RosterCard: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { lang, locName, locRole, locDesc } = useLanguage();
  const abilityName = lang === 'en' ? champ.ability.nameEn || champ.ability.name : champ.ability.name;
  const abilityDesc = (locDesc(champ.ability) || champ.ability.desc || '').replace(/\n{2,}/g, '\n');
  const unlock = champ.unlockCondition ? (lang === 'vi' ? champ.unlockCondition : champ.unlockConditionEn || champ.unlockCondition) : '';
  const rim = getCostColor(champ.cost).border;
  const tint = costTint(champ.cost);

  return (
    <EntityLink
      kind="unit"
      id={champ.apiName}
      aria-label={locName(champ)}
      className="hidden sm:flex group relative h-full flex-col overflow-hidden rounded-[12px] cursor-pointer outline-none transition-[box-shadow] duration-150 focus-visible:ring-1 focus-visible:ring-white/60"
      style={{ background: tint.solid, boxShadow: `inset 0 0 0 1px ${rim}59` }}
    >
      {/* Art from the right, fading into the fill behind the text */}
      <span aria-hidden="true" className="absolute right-0 top-0 h-[178px] w-[78%] overflow-hidden">
        <ChampionImage
          championId={champ.apiName}
          kind="hero"
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-[60%_25%] transition-transform duration-300 group-hover:scale-105"
        />
        <span
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, rgb(${tint.rgb}) 0%, rgba(${tint.rgb},0.6) 40%, rgba(${tint.rgb},0) 75%), linear-gradient(0deg, rgb(${tint.rgb}) 0%, rgba(${tint.rgb},0) 55%)`,
          }}
        />
      </span>
      {/* Hover: the rim brightens in the cost colour */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[12px] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
        style={{ boxShadow: `inset 0 0 0 1px ${rim}` }}
      />
      <CostPill cost={champ.cost} className="right-3 top-3 h-6 pl-2 pr-2.5 text-[13px]" />

      <span className="relative flex flex-1 flex-col px-4 pt-3.5 pb-4">
        <span className="pr-14 truncate text-[20px] font-bold leading-tight text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
          {locName(champ)}
        </span>
        <span className="mt-0.5 text-[12px] text-[#C3C8D0] [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">{locRole(champ)}</span>

        <TraitList champ={champ} className="mt-5 gap-2 text-[14px] [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]" />

        {unlock && (
          <span className="mt-4 flex items-start gap-2 rounded-[8px] bg-black/30 px-2.5 py-2 text-[12.5px] font-semibold leading-snug text-[#F3F4F6]">
            <UnlockBadge className="mt-px h-4 w-4 shrink-0" />
            {unlock}
          </span>
        )}

        <span className={`${unlock ? 'mt-4' : 'mt-5'} truncate text-[14px] font-semibold text-[#F3F4F6]`}>{abilityName}</span>
        <span className="mt-0.5 inline-flex items-center gap-1 font-mono-num text-[15px] text-[#E5E7EB]">
          <TftStatIcon stat="mana" className="w-3.5 h-3.5" />
          {champ.stats.initialMana} / {champ.stats.mana}
        </span>
        <span className="mt-2 whitespace-pre-line text-[12.5px] leading-[1.55] text-[#B7BDC7]">
          <AbilityDescription text={abilityDesc} stars={2} />
        </span>
      </span>
    </EntityLink>
  );
};

export const ChampionRosterCard: React.FC<{ champ: Champion }> = ({ champ }) => (
  <>
    <CompactCard champ={champ} />
    <RosterCard champ={champ} />
  </>
);
