/**
 * The reward topics of the cheat sheet: encounters, loot orbs, carousels, PvE drops, runs of augment tiers and trait
 * rewards. The data carries Vietnamese and English; other locales read the English text.
 */
import React, { useState } from 'react';
import { englishName } from '../../data/english-text';
import { getCostColor, itemById, tftData } from '../../data/gameData';
import {
  AUGMENT_ROUNDS, AUGMENT_RUNS, AUGMENT_TIERS, CAROUSELS, ENCOUNTERS, ENCOUNTER_GROUPS, ORBS, PVE_DROPS, REWARD_ICONS, TRAIT_REWARDS, augmentTierChance, pveSummary, rewardParts,
  type AugmentTier, type EncounterGroup, type OrbColor, type Reward,
} from '../../lib/cheat-sheet/cheat-sheet-data';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { TftGoldCoinIcon } from '../common/TftIcons';
import { traitTopStyle } from '../details/champion-page/champion-hero-banner';
import { GameTraitHex } from '../details/detail-game/game-primitives';
import { AUGMENT_TIER_COLOR, augmentTierLabel } from './cheat-sheet-labels';

const PANEL = 'min-w-0 rounded-[10px] bg-[#181B22] px-3 py-3 sm:px-4';
const HEAD = 'text-[14px] font-semibold text-[#F3F4F6]';
const SUB = 'text-[12px] font-normal text-[#9CA3AF]';
const pctText = (pct: number, comma: boolean) => `${comma ? String(pct).replace('.', ',') : pct}%`;

const Pct: React.FC<{ value: number }> = ({ value }) => {
  const { locale } = useLanguage();
  return <span className="font-mono-num text-[13px] font-semibold text-[#F3F4F6]">{pctText(value, locale === 'vi')}</span>;
};

const COMPONENT_IDS = tftData.items.filter((i) => i.category === 'component' && !/Spatula|FryingPan/.test(i.apiName)).map((i) => i.apiName);
const iconUrl = (icon: string) => (icon.endsWith('.webp') ? `/cheat-sheet/rewards/${icon}` : itemById.get(icon)?.icon);

const Icon: React.FC<{ icon: string; className?: string }> = ({ icon, className = 'h-7 w-7' }) => (
  <img src={iconUrl(icon)} alt="" loading="lazy" decoding="async" className={`${className} shrink-0 rounded-[5px] object-cover`} />
);

const RewardLine: React.FC<{ reward: Reward }> = ({ reward }) => {
  const { locale } = useLanguage();
  const parts = rewardParts(reward, locale === 'vi' ? 'vi' : 'en');
  return (
    <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px] leading-snug text-[#D1D5DB]">
      {parts.map((p, i) => (
        <span key={i} className="inline-flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 gap-1">
            {p.icons.map((icon) => <Icon key={icon} icon={icon} />)}
          </span>
          <span style={p.cost ? { color: getCostColor(p.cost).text } : undefined}>{p.text}</span>
        </span>
      ))}
    </span>
  );
};

/** A left number (chance or score) and what it gives */
const Row: React.FC<{ left: React.ReactNode; wide?: boolean; children: React.ReactNode }> = ({ left, wide, children }) => (
  <li className="flex items-center gap-3 border-t border-white/[0.06] py-1.5 first:border-t-0">
    <span className={`shrink-0 text-right ${wide ? 'w-[68px]' : 'w-[46px]'}`}>{left}</span>
    <span className="min-w-0 flex-1">{children}</span>
  </li>
);

/** One choice out of a few (orb, stage): what is picked is filled, the rest is plain */
const Pick: React.FC<{ on: boolean; onClick: () => void; className?: string; children: React.ReactNode }> = ({ on, onClick, className = '', children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`cursor-pointer rounded-[8px] text-[13px] font-semibold transition-colors ${on ? 'bg-[#2B303C] text-[#F3F4F6]' : 'bg-[#181B22] text-[#9CA3AF] hover:bg-[#1F222B] hover:text-[#E5E7EB]'} ${className}`}
  >
    {children}
  </button>
);

const GROUP_LABEL: Record<EncounterGroup, () => string> = {
  augments: () => tx('Changes augments', 'Đổi Lõi'),
  items: () => tx('Gives items', 'Cho trang bị'),
  units: () => tx('Gives champions', 'Cho tướng'),
  economy: () => tx('Gold, XP and loot', 'Vàng, XP và phần thưởng'),
};
export const Encounters: React.FC<{ l: 'vi' | 'en' }> = ({ l }) => (
  <div className="gap-2 space-y-2 lg:columns-2 lg:space-y-0">
    {(Object.keys(ENCOUNTER_GROUPS) as EncounterGroup[]).map((group) => {
      const list = ENCOUNTERS.filter((e) => (ENCOUNTER_GROUPS[group] as readonly string[]).includes(e.host));
      return (
        <section key={group} className={`${PANEL} break-inside-avoid lg:mb-2`}>
          <h3 className={`${HEAD} flex items-baseline justify-between gap-3`}>
            {GROUP_LABEL[group]()}
            <span className={SUB}>{tx('{n}% of games', '{n}% số ván', { n: Math.round(list.reduce((sum, e) => sum + e.pct, 0)) })}</span>
          </h3>
          <ul className="mt-1">
            {list.map((e) => {
              const host = tftData.champions.find((c) => englishName(c) === e.host);
              return (
                <li key={e.name.en} className="flex items-center gap-3 py-1.5">
                  {/* Every host is a unit of the set but the crab */}
                  <img src={host?.squareIcon ?? '/cheat-sheet/scuttle-crab.png'} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-[6px] object-cover" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-[#F3F4F6]">{e.name[l]}</span>
                    <span className="block text-[12.5px] leading-snug text-[#9CA3AF]">{e.effect[l]}</span>
                  </span>
                  <Pct value={e.pct} />
                </li>
              );
            })}
          </ul>
        </section>
      );
    })}
  </div>
);

const ORB_LOOK: Record<OrbColor, { label: () => string; color: string }> = {
  silver: { label: () => tx('Silver orb', 'Cầu bạc'), color: '#C3CAD6' },
  blue: { label: () => tx('Blue orb', 'Cầu xanh'), color: '#60A5FA' },
  gold: { label: () => tx('Gold orb', 'Cầu vàng'), color: '#F5C451' },
  prismatic: { label: () => tx('Prismatic orb', 'Cầu kim cương'), color: '#CEB4FF' },
};

/** The game's own orb */
const Orb: React.FC<{ orb: OrbColor; className?: string }> = ({ orb, className = 'h-7 w-7' }) => (
  <img src={`/cheat-sheet/rewards/orb-${orb}.webp`} alt="" loading="lazy" decoding="async" className={`${className} shrink-0`} />
);

const ORB_COLORS = ['silver', 'blue', 'gold', 'prismatic'] as const;

/** Pick the orb on the board, read its one or two tables (all seven at once were a wall) */
export const Orbs: React.FC<{ l: 'vi' | 'en' }> = ({ l }) => {
  const [orb, setOrb] = useState<OrbColor>('gold');
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ORB_COLORS.map((color) => {
          const worth = ORBS.filter((o) => o.orb === color).map((o) => o.worth);
          return (
            <Pick key={color} on={orb === color} onClick={() => setOrb(color)} className="flex items-center gap-2.5 px-3 py-2.5 text-left">
              <Orb orb={color} className="h-10 w-10" />
              <span className="min-w-0">
                <span className="block" style={{ color: ORB_LOOK[color].color }}>{ORB_LOOK[color].label()}</span>
                <span className="flex items-center gap-1 whitespace-nowrap font-mono-num text-[12px] font-normal text-[#9CA3AF]">≈ {[...new Set(worth)].join('–')}<TftGoldCoinIcon className="h-3 w-3" /></span>
              </span>
            </Pick>
          );
        })}
      </div>
      <div className="grid items-start gap-2 md:grid-cols-2">
        {ORBS.filter((o) => o.orb === orb).map((o) => (
          <section key={o.when.en} className={PANEL}>
            <h3 className={HEAD}>{o.when[l]}</h3>
            <ul className="mt-1">{o.rewards.map(([pct, reward]) => <Row key={reward} left={<Pct value={pct} />}><RewardLine reward={reward} /></Row>)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
};

/** The answer first (how much each stage pays), then every drop of one stage */
export const Pve: React.FC = () => {
  const { locale } = useLanguage();
  const [stage, setStage] = useState(PVE_DROPS[0].stage);
  const drops = PVE_DROPS.find((p) => p.stage === stage)!.drops;
  return (
    <div className="space-y-2">
      <section className={PANEL}>
        <h3 className={HEAD}>{tx('What each stage gives', 'Mỗi giai đoạn rơi gì')}</h3>
        <p className="mt-0.5 text-[12px] text-[#9CA3AF]">{tx('The number under an orb is the chance to get at least one. The whole lobby gets the same drops.', 'Số dưới quả cầu là tỉ lệ có ít nhất một quả. Cả phòng rơi giống nhau.')}</p>
        <table className="mt-3 w-full table-fixed border-collapse text-center">
          <thead>
            <tr className="text-[12px] text-[#9CA3AF]">
              <th scope="col" className="w-[21%] pb-2 text-left align-bottom font-normal">{tx('Stage', 'Giai đoạn')}</th>
              <th scope="col" className="pb-2 font-normal"><span className="flex flex-col items-center gap-1"><Icon icon="component.webp" />{tx('Components', 'Mảnh')}</span></th>
              {ORB_COLORS.map((orb) => (
                <th key={orb} scope="col" aria-label={ORB_LOOK[orb].label()} className="pb-2 align-top font-normal"><Orb orb={orb} className="mx-auto h-8 w-8" /></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PVE_DROPS.map((p) => {
              const sum = pveSummary(p.drops);
              return (
                <tr key={p.stage} className="border-t border-white/[0.06]">
                  <th scope="row" className="h-9 text-left font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{p.stage}</th>
                  <td className="font-mono-num text-[14px] font-semibold text-[#F3F4F6]">{sum.min}–{sum.max}</td>
                  {ORB_COLORS.map((orb) => {
                    const pct = sum.orbs[orb];
                    return <td key={orb} className={`font-mono-num text-[13px] ${pct ? 'text-[#D1D5DB]' : 'text-[#848B98]'}`}>{pct ? pctText(pct < 10 ? Math.round(pct * 10) / 10 : Math.round(pct), locale === 'vi') : '–'}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <section className={PANEL}>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h3 className={HEAD}>{tx('Every possible drop', 'Từng kiểu rơi')}</h3>
          <div className="flex gap-1">
            {PVE_DROPS.map((p) => (
              <Pick key={p.stage} on={stage === p.stage} onClick={() => setStage(p.stage)} className="h-9 whitespace-nowrap px-3">{tx('S{n}', 'GĐ{n}', { n: p.stage })}</Pick>
            ))}
          </div>
        </div>
        <ul className="mt-2 lg:columns-2 lg:gap-8">
          {drops.map(([pct, components, ...orbs]) => (
            <li key={[pct, components, ...orbs].join('-')} className="flex break-inside-avoid items-center gap-3 py-1.5">
              <span className="w-[46px] shrink-0 text-right"><Pct value={pct} /></span>
              <span className="inline-flex w-[52px] shrink-0 items-center gap-1.5 font-mono-num text-[13px] text-[#D1D5DB]" aria-label={tx('{n} components', '{n} mảnh', { n: components })}>
                <Icon icon="component.webp" />×{components}
              </span>
              {ORB_COLORS.map((orb, i) =>
                orbs[i] ? (
                  <span key={orb} role="img" aria-label={`${orbs[i]} ${ORB_LOOK[orb].label()}`} className="inline-flex gap-0.5">
                    {Array.from({ length: orbs[i] }, (_, n) => <Orb key={n} orb={orb} />)}
                  </span>
                ) : null
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

export const Carousels: React.FC<{ l: 'vi' | 'en' }> = ({ l }) => (
  <div className="grid items-start gap-2 lg:grid-cols-3">
    {CAROUSELS.map((c) => (
      <section key={c.rounds} className={PANEL}>
        <h3 className={HEAD}>{tx('Round {rounds}', 'Vòng {rounds}', { rounds: c.rounds })}</h3>
        <ul className="mt-1">
          {c.offers.map(([pct, offer, icons]) => (
            <Row key={offer.en} left={<Pct value={pct} />}>
              <span className="flex flex-wrap gap-1">
                {icons.flatMap((name) => (name === 'components' ? COMPONENT_IDS : REWARD_ICONS[name])).map((icon, i) => <Icon key={i} icon={icon} />)}
              </span>
              <span className="mt-1 block text-[13px] leading-snug text-[#D1D5DB]">{offer[l]}</span>
            </Row>
          ))}
        </ul>
      </section>
    ))}
  </div>
);

const TierHex: React.FC<{ tier: AugmentTier; className?: string }> = ({ tier, className = 'size-5' }) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className={`${className} shrink-0`} style={{ color: AUGMENT_TIER_COLOR[tier] }}>
    <path d="M10 1l8 4.5v9L10 19l-8-4.5v-9z" fill="currentColor" fillOpacity=".3" stroke="currentColor" strokeWidth="1.6" />
  </svg>
);

/** What a player asks after 2-1: "my first augment was silver, what comes next?" Chances are within that first tier. */
export const AugmentRuns: React.FC = () => {
  const { locale } = useLanguage();
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-[#9CA3AF]">{tx('Find the tier of your first augment, then read what the next two are likely to be.', 'Tìm bậc Lõi đầu của bạn, rồi xem hai lần sau dễ ra bậc nào.')}</p>
      <div className="grid items-start gap-2 md:grid-cols-3">
        {AUGMENT_TIERS.map((first) => {
          const total = augmentTierChance(first, 0);
          return (
            <section key={first} className={PANEL}>
              <h3 className={`${HEAD} flex items-center gap-2`}>
                <TierHex tier={first} />
                <span>{tx('First augment: {tier}', 'Lõi đầu bậc {tier}', { tier: augmentTierLabel(first) })}</span>
              </h3>
              <table className="mt-2 w-full border-collapse text-left text-[13px]">
                <thead>
                  <tr className="text-[12px] text-[#9CA3AF]">
                    {AUGMENT_ROUNDS.slice(1).map((r) => <th key={r} scope="col" className="pb-1 font-mono-num font-normal">{r}</th>)}
                    <th scope="col" className="pb-1 text-right font-normal">{tx('Chance', 'Tỉ lệ')}</th>
                  </tr>
                </thead>
                <tbody>
                  {AUGMENT_RUNS.filter((run) => run.tiers[0] === first).sort((a, b) => b.pct - a.pct).map((run) => (
                    <tr key={run.tiers.join()} className="border-t border-white/[0.06]">
                      {run.tiers.slice(1).map((tier, i) => (
                        <td key={i} className="py-1.5 pr-2" style={{ color: AUGMENT_TIER_COLOR[tier] }}><span className="inline-flex items-center gap-1.5"><TierHex tier={tier} className="size-4" />{augmentTierLabel(tier)}</span></td>
                      ))}
                      <td className="text-right font-mono-num font-semibold text-[#F3F4F6]">{pctText(Math.round((run.pct / total) * 100), locale === 'vi')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          );
        })}
      </div>
    </div>
  );
};

export const TraitRewards: React.FC<{ l: 'vi' | 'en' }> = ({ l }) => {
  const { locName } = useLanguage();
  return (
    <div className="grid items-start gap-2 md:grid-cols-2">
      {TRAIT_REWARDS.map((t) => {
        const trait = tftData.traits.find((x) => englishName(x) === t.traitEn);
        return (
          <section key={t.traitEn} className={PANEL}>
            <h3 className={`${HEAD} flex items-center gap-2`}>
              {trait && <GameTraitHex icon={trait.icon} style={traitTopStyle(trait)} size={28} />}
              <span>{trait ? locName(trait) : t.traitEn} <span className={SUB}>{t.score[l]}</span></span>
            </h3>
            <ul className="mt-1">
              {t.rewards.map(([at, reward]) => (
                <Row key={at} wide left={<span className="font-mono-num text-[13px] font-semibold text-[#F3F4F6]">{at.toLocaleString(l === 'vi' ? 'vi-VN' : 'en-US')}</span>}>
                  <RewardLine reward={reward} />
                </Row>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
