import React, { useMemo } from 'react';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { TftStatIcon, type TftStatKey } from '../common/TftIcons';
import { AbilityDescription } from '../common/ability-description';
import { liveItemSuggestions, staticItemSuggestions } from '../common/champion-item-suggestions';
import { gameItemSuggestions } from '../../lib/game-item-suggestions';
import { UnlockConditionCallout } from '../common/unlock-condition-callout';
import { Mascot } from '../common/mascot';
import { type DetailPageCommonProps } from './detailTypes';
import { UnitPatchTrendBlock } from './UnitLiveStats';
import { GameSection } from './detail-game/game-primitives';
import { ChampionHeroBanner, statAtStar } from './champion-page/champion-hero-banner';
import { ChampionItemsPanel } from './champion-page/champion-items-panel';
import { ChampionTraitsPanel } from './champion-page/champion-traits-panel';
import { ChampionCompsPanel } from './champion-page/champion-comps-panel';
import { useChampionPageData } from './champion-page/use-champion-page-data';

/**
 * Champion detail, look "B" (owner pick 2026-12-06 from three previews):
 * site surfaces + in-game pieces, compact.
 *   top    = inspect card (art, cost, core items, traits) | performance (tier, avg place,
 *            top 4, top 1, pick, placement spread) for the selected server and rank;
 *   left   = ability, base stats, traits (one row each, text in the tooltip);
 *   right  = items (core with recipe + flex), comps fielding the champion, patch trend when it exists.
 * Every number comes from our own Riot match data or the set data; panels without data hide or show "—".
 */

/** Health and attack damage at 1★ / 2★ / 3★, Mobalytics style: no star picker, all three shown, 2★ emphasised. */
const SCALED_ROWS: Array<{ stat: TftStatKey; vi: string; en: string; value: (s: StatsLike, star: number) => string }> = [
  { stat: 'hp', en: 'Health', vi: 'Máu', value: (s, star) => statAtStar(s.hp, 1.8, star) },
  { stat: 'ad', en: 'Attack damage', vi: 'Sát thương', value: (s, star) => statAtStar(s.damage, 1.5, star) },
];

/** The star level boards field most; ability numbers and scaled stats emphasise it. */
const EMPHASIS_STAR = 2;

const STAT_ROWS: Array<{ stat: TftStatKey; vi: string; en: string; value: (s: StatsLike) => string }> = [
  { stat: 'mana', en: 'Mana', vi: 'Năng lượng', value: (s) => `${s.initialMana}/${s.mana}` },
  { stat: 'as', en: 'Attack speed', vi: 'Tốc độ đánh', value: (s) => String(s.attackSpeed) },
  { stat: 'armor', en: 'Armor', vi: 'Giáp', value: (s) => String(s.armor) },
  { stat: 'mr', en: 'Magic resist', vi: 'Kháng phép', value: (s) => String(s.magicResist) },
  { stat: 'range', en: 'Range', vi: 'Tầm đánh', value: (s) => String(s.range) },
  { stat: 'crit', en: 'Crit chance', vi: 'Chí mạng', value: (s) => `${Math.round(s.critChance * 100)}%` },
];

interface StatsLike {
  hp: number;
  damage: number;
  initialMana: number;
  mana: number;
  attackSpeed: number;
  armor: number;
  magicResist: number;
  range: number;
  critChance: number;
}

export const ChampionDetailView: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack }) => {
  const { lang, locName, locDesc } = useLanguage();
  const champ = champById.get(id);
  const { unitRow, liveItems, liveItemsSettled, trend, comps } = useChampionPageData(champ, region, rankFilter);

  // The game's suggestion for the champion's role (Owner 14/12/2026: "đồ chuẩn giống trong game"). Match stats
  // only fill in when the set data has none: "most built" on a 1-cost was a few dozen boards dumping spare items
  // (Gnar: Red Buff 2%, Tactician's Crown 1.3%).
  const coreItems = useMemo(() => {
    if (!champ) return [];
    const game = gameItemSuggestions(champ, 3);
    if (game.length > 0) return game;
    if (!liveItemsSettled) return [];
    const live = liveItemSuggestions(liveItems);
    return (live.length > 0 ? live : staticItemSuggestions(champ)).slice(0, 3);
  }, [champ, liveItems, liveItemsSettled]);

  if (!champ) {
    return (
      <div className="py-16 text-center">
        <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
        <p className="text-[14px] text-[#E5E7EB]">{tx('Champion not found', 'Không tìm thấy tướng')}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] text-[#E5E7EB] cursor-pointer"
        >
          {tx('Back', 'Quay lại')}
        </button>
      </div>
    );
  }

  const abilityName = lang === 'en' ? champ.ability.nameEn || champ.ability.name : champ.ability.name;
  const abilityDesc = locDesc(champ.ability) || champ.ability.desc;
  const s = champ.stats;
  const manaSegments = Math.max(1, Math.min(6, Math.round((s.mana || 40) / 10)));

  return (
    <div className="space-y-2.5 pb-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[13px] text-[#9CA3AF] hover:text-white cursor-pointer"
      >
        <span aria-hidden="true">‹</span> {tx('Back', 'Quay lại')}
      </button>

      <div className="anim-rise">
        <ChampionHeroBanner champ={champ} coreItems={coreItems} unitRow={unitRow} region={region} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[300px_minmax(0,1fr)] gap-2.5 items-start">
        {/* LEFT: ability, base stats, traits */}
        <aside className="space-y-2.5 lg:sticky lg:top-[112px]">
          {champ.unlockCondition && (
            <UnlockConditionCallout
              label={tx('How to unlock', 'Cách mở khóa')}
              text={lang === 'vi' ? champ.unlockCondition : champ.unlockConditionEn || champ.unlockCondition}
            />
          )}

          <GameSection title={tx('Ability', 'Kỹ năng')} className="anim-rise [--i:1]">
            <div className="flex items-center gap-2.5">
              {champ.ability.icon ? (
                <span className="shrink-0 rounded-[4px] p-[2px] bg-[linear-gradient(145deg,#F0E6D2_0%,#C8AA6E_30%,#785A28_70%,#C8AA6E_100%)]">
                  <img src={champ.ability.icon} alt="" className="block w-8 h-8 rounded-[2px] outline outline-1 outline-[#0B0C10]" />
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="truncate font-tft-display text-[14px] tracking-[0.02em] text-[#F3F4F6]">{abilityName}</div>
                <div className="mt-1 flex items-center gap-2">
                  <span aria-hidden="true" className="grid flex-1 gap-[2px] rounded-[2px] bg-[#0F1116] p-[1px] h-1.5" style={{ gridTemplateColumns: `repeat(${manaSegments}, 1fr)` }}>
                    {Array.from({ length: manaSegments }, (_, i) => (
                      <i key={i} className="rounded-[1px] bg-[linear-gradient(180deg,#5FA8FF,#2D6CC0)] opacity-25" />
                    ))}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-num text-[12px] text-[#9EC5F5]">
                    <TftStatIcon stat="mana" className="w-3.5 h-3.5" />
                    {s.initialMana}/{s.mana}
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-[#C9CDD4] whitespace-pre-line">
              <AbilityDescription text={abilityDesc} stars={EMPHASIS_STAR} />
            </p>
            {champ.ability.valuesMissing && (
              <p className="mt-1.5 text-[12px] text-[#848B98]">
                {tx('Riot has not published the ability numbers for this set yet.', 'Riot chưa công bố chỉ số kỹ năng của mùa này.')}
              </p>
            )}
          </GameSection>

          <GameSection title={tx('Stats', 'Chỉ số')} right="1★ / 2★ / 3★" className="anim-rise [--i:2]">
            {SCALED_ROWS.map((r) => (
              <div key={r.stat} className="flex items-center gap-1.5 py-[3px]">
                <TftStatIcon stat={r.stat} className="w-[15px] h-[15px]" />
                <span className="flex-1 truncate text-[12px] text-[#8B919C]">{lang === 'en' ? r.en : r.vi}</span>
                <span className="font-display-num text-[14px] text-[#E9C86F]">
                  {([1, 2, 3] as const).map((n) => (
                    <React.Fragment key={n}>
                      {n > 1 && <span className="mx-1 opacity-40">/</span>}
                      <span className={n === EMPHASIS_STAR ? 'font-semibold' : 'opacity-60'}>{r.value(s, n)}</span>
                    </React.Fragment>
                  ))}
                </span>
              </div>
            ))}
            <div className="mt-1 grid grid-cols-2 gap-x-3 border-t border-[#2B303B] pt-1">
              {STAT_ROWS.map((r) => (
                <div key={r.stat} className="flex items-center gap-1.5 py-[3px]">
                  <TftStatIcon stat={r.stat} className="w-[15px] h-[15px]" />
                  <span className="flex-1 truncate text-[12px] text-[#8B919C]">{lang === 'en' ? r.en : r.vi}</span>
                  <span className="font-display-num text-[14px] font-semibold text-[#F3F4F6]">
                    {r.value(s)}
                  </span>
                </div>
              ))}
            </div>
          </GameSection>

          <div className="anim-rise [--i:3]">
            <ChampionTraitsPanel champ={champ} />
          </div>
        </aside>

        {/* RIGHT: items, comps, patch trend */}
        <div className="min-w-0 space-y-2.5">
          <div className="anim-rise [--i:2]">
            <ChampionItemsPanel
              champ={champ}
              coreItems={coreItems}
              liveItems={liveItems}
              unitGames={unitRow?.games}
            />
          </div>
          <div className="anim-rise [--i:3]">
            <ChampionCompsPanel champ={champ} comps={comps} />
          </div>
          {trend && <UnitPatchTrendBlock trend={trend} unitName={locName(champ)} />}
        </div>
      </div>
    </div>
  );
};

export default ChampionDetailView;
