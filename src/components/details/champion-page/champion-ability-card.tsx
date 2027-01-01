/**
 * Ability + base stats in one card, Blitz style: role over the ability name, mana beside it, the description, then
 * the base stats as one row of six tiles (1★ values, like Blitz).
 */
import React from 'react';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { Champion } from '../../../types/tft';
import { TftStatIcon, type TftStatKey } from '../../common/TftIcons';
import { AbilityDescription } from '../../common/ability-description';
import { statAtStar } from './champion-hero-banner';

/** The star level boards field most; ability numbers and scaled stats emphasise it. */
const EMPHASIS_STAR = 2;

type Stats = Champion['stats'];

/** Base stats as Blitz shows them: one row of six tiles, 1★ values (mana sits under the ability name). */
const TILES: Array<{ stat: TftStatKey; label: () => string; value: (s: Stats) => React.ReactNode }> = [
  { stat: 'hp', label: () => tx('Health', 'Máu'), value: (s) => statAtStar(s.hp, 1.8, 1) },
  { stat: 'armor', label: () => tx('Armor', 'Giáp'), value: (s) => s.armor },
  { stat: 'mr', label: () => tx('Magic resist', 'Kháng phép'), value: (s) => s.magicResist },
  { stat: 'ad', label: () => tx('Attack damage', 'Sát thương'), value: (s) => statAtStar(s.damage, 1.5, 1) },
  { stat: 'as', label: () => tx('Attack speed', 'Tốc độ đánh'), value: (s) => s.attackSpeed },
  { stat: 'range', label: () => tx('Range', 'Tầm đánh'), value: (s) => s.range },
];

export const ChampionAbilityCard: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { lang, locName, locDesc, locRole } = useLanguage();
  const abilityName = lang === 'en' ? champ.ability.nameEn || champ.ability.name : champ.ability.name;
  const abilityDesc = locDesc(champ.ability) || champ.ability.desc;
  const s = champ.stats;

  return (
    <section className="rounded-[12px] border border-white/[0.07] bg-[#15181F]" aria-label={tx('Ability', 'Kỹ năng')}>
      <div className="flex items-center gap-3.5 border-b border-white/[0.07] px-4 py-3.5">
        {champ.ability.icon ? (
          <img src={champ.ability.icon} alt="" className="h-12 w-12 shrink-0 rounded-[6px] object-cover" />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="text-[12px] text-[#9CA3AF]">{locRole(champ)}</div>
          <h2 className="truncate text-[16px] font-semibold leading-snug text-[#F3F4F6]">
            {tx('{name} ability: {ability}', 'Kỹ năng {name}: {ability}', { name: locName(champ), ability: abilityName })}
          </h2>
          <div className="text-[12px] text-[#9CA3AF]">
            {tx('Mana', 'Năng lượng')}: <span className="font-mono-num text-[#C3C8D0]">{s.initialMana} / {s.mana}</span>
          </div>
        </div>
      </div>

      <div className="px-4 pt-3 pb-4">
        <p className="text-[13px] leading-relaxed text-[#C9CDD4] whitespace-pre-line">
          <AbilityDescription text={abilityDesc.replace(/\n{2,}/g, '\n')} stars={EMPHASIS_STAR} />
        </p>
        {champ.ability.valuesMissing && (
          <p className="mt-1.5 text-[12px] text-[#848B98]">
            {tx('Riot has not published the ability numbers for this set yet.', 'Riot chưa công bố chỉ số kỹ năng của mùa này.')}
          </p>
        )}

        <dl className="mt-3.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
          {TILES.map((t) => (
            <div key={t.stat} className="rounded-[8px] bg-white/[0.04] px-2.5 py-2">
              <dt className="flex items-center gap-1 truncate text-[12px] text-[#9CA3AF]">
                <TftStatIcon stat={t.stat} className="w-3.5 h-3.5" />
                {t.label()}
              </dt>
              <dd className="mt-0.5 font-display-num text-[15px] font-semibold text-[#F3F4F6]">{t.value(s)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
};
