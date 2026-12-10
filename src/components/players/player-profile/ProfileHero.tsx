import React, { useState } from 'react';
import { getRegaliaUrl } from '../../../data/gameData';
import { useLanguage, type TranslationKey } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { APEX_TIERS, TIER_LABEL_EN, type RankHistoryPoint } from '../../../lib/players/rank-score';
import type { PlayerProfile } from '../../../types/tft';
import { ChampionImage } from '../../common/ChampionImage';
import { formatDuration, type ProfileFacts } from './profile-stats';
import { useCountUp } from './use-count-up';

interface Props {
  profile: PlayerProfile;
  facts: ProfileFacts;
  /** Most played unit: its splash is the banner art */
  splashChampId: string | null;
  /** Highest standing before the live set's ranked start */
  lastSeasonPeak: RankHistoryPoint | null;
  lastSeasonNumber: number;
  /** Region note (auto-switched server, stale copy age): already localized */
  note?: string;
}

const KpiNumber: React.FC<{ value: number; decimals: number; suffix?: string; good?: boolean }> = ({
  value,
  decimals,
  suffix = '',
  good = false,
}) => {
  const v = useCountUp(value);
  return (
    <span className={good ? 'text-[#D4A853]' : undefined}>
      {v.toFixed(decimals)}
      {suffix}
    </span>
  );
};

/** Game-style banner: splash art, Riot ID, rank crest with LP bar, last season's peak, 7 KPIs. */
export const ProfileHero: React.FC<Props> = ({ profile, facts, splashChampId, lastSeasonPeak, lastSeasonNumber, note }) => {
  const { t, locTierName } = useLanguage();
  const [copied, setCopied] = useState(false);
  const [name, tag] = profile.riotId.split('#');
  const tierKey = (profile.tierKey || '').toUpperCase();
  const crest = getRegaliaUrl(profile.tierKey || profile.tierName);
  const apex = (APEX_TIERS as readonly string[]).includes(tierKey);
  const unranked = !tierKey || tierKey === 'UNRANKED';
  const lpToNext = Math.max(0, 100 - profile.lp);
  const hasGames = profile.recentPlacements.length > 0;
  const lpUnit = tx('LP', 'ĐNG');
  const tierLabel = (k: string) => (k in TIER_LABEL_EN ? t(`rank.${k}` as TranslationKey) : k);

  const copyId = () => {
    void navigator.clipboard?.writeText(profile.riotId).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  const kpis: Array<{ label: string; node: React.ReactNode }> = [
    {
      label: tx('Avg place', 'Hạng TB'),
      node: hasGames ? (
        <KpiNumber value={profile.avgPlace} decimals={2} good={profile.avgPlace <= 4.15} />
      ) : (
        '—'
      ),
    },
    { label: 'Top 4', node: hasGames ? <KpiNumber value={profile.top4Rate} decimals={0} suffix="%" /> : '—' },
    { label: tx('Win rate', 'Top 1'), node: hasGames ? <KpiNumber value={profile.winRate} decimals={1} suffix="%" /> : '—' },
    { label: tx('Games this set', 'Trận mùa này'), node: <KpiNumber value={profile.gamesPlayed} decimals={0} /> },
    {
      label: tx('Avg level', 'Cấp TB'),
      node: facts.avgLevel !== null ? <KpiNumber value={facts.avgLevel} decimals={1} /> : '—',
    },
    {
      label: tx('Avg gold left', 'Vàng dư TB'),
      node: facts.avgGoldLeft !== null ? <KpiNumber value={facts.avgGoldLeft} decimals={0} /> : '—',
    },
    {
      label: tx('Avg game length', 'Thời lượng TB'),
      node: formatDuration(facts.avgDurationSec),
    },
  ];

  return (
    <section className="anim-rise relative overflow-hidden rounded-[14px] bg-[#181B22]" style={{ ['--i' as string]: 0 }}>
      {splashChampId && (
        <ChampionImage
          championId={splashChampId}
          kind="hero"
          hideMissing
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_18%] opacity-30 [mask-image:linear-gradient(180deg,#000,transparent_75%)] md:left-[38%] md:w-[62%] md:opacity-55 md:[mask-image:linear-gradient(90deg,transparent,#000_55%)]"
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,rgba(24,27,34,0.95))]" />

      <div className="relative px-4 pt-4 md:px-6 md:pt-6">
        <div className="flex flex-wrap items-center gap-3 md:flex-nowrap md:gap-5">
          {profile.profileIconUrl && (
            <img
              src={profile.profileIconUrl}
              alt=""
              className="h-[60px] w-[60px] shrink-0 rounded-[12px] bg-[#111318] object-cover md:h-[84px] md:w-[84px] md:rounded-[16px]"
            />
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-tft-display break-words text-[22px] leading-tight text-[#F3F4F6] md:text-[30px]">
              {name}
              {tag && <span className="font-medium text-[#848B98]">#{tag}</span>}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-[#D1D5DB]">
              <span className="inline-flex h-[26px] items-center rounded-[6px] bg-[#111318]/75 px-2.5 font-semibold text-[#F3F4F6]">
                {profile.region}
              </span>
              {lastSeasonPeak && (
                <span
                  className="inline-flex h-[26px] items-center gap-1.5 rounded-[6px] bg-[#111318]/75 px-2.5"
                  title={tx('Highest rank last set', 'Hạng cao nhất mùa trước')}
                >
                  {getRegaliaUrl(lastSeasonPeak.tier) && (
                    <img src={getRegaliaUrl(lastSeasonPeak.tier)} alt="" className="h-4 w-4 object-contain" />
                  )}
                  {tx('Set {n}', 'Mùa {n}', { n: lastSeasonNumber })} ·{' '}
                  <b className="font-semibold text-[#F3F4F6]">
                    {tierLabel(lastSeasonPeak.tier)}
                    {lastSeasonPeak.rank && !(APEX_TIERS as readonly string[]).includes(lastSeasonPeak.tier) ? ` ${lastSeasonPeak.rank}` : ''}{' '}
                    {lastSeasonPeak.lp} {lpUnit}
                  </b>
                </span>
              )}
              {note && (
                <span className="inline-flex h-[26px] items-center rounded-[6px] bg-[#111318]/75 px-2.5">{note}</span>
              )}
              <button
                type="button"
                onClick={copyId}
                title={tx('Copy Riot ID', 'Sao chép Riot ID')}
                className="inline-flex h-[26px] items-center gap-1.5 rounded-[6px] bg-[#111318]/75 px-2.5 text-[#9CA3AF] transition-colors hover:bg-[#1F222B] hover:text-[#F3F4F6] cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                </svg>
                {copied ? tx('Copied', 'Đã chép') : null}
              </button>
            </div>
          </div>

          <div className="flex w-full items-center gap-3.5 rounded-[12px] bg-[#111318]/75 py-3 pl-2.5 pr-4 md:ml-auto md:w-auto">
            {crest ? (
              <img src={crest} alt="" className="h-14 w-14 shrink-0 object-contain md:h-[72px] md:w-[72px]" />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="font-tft-display text-[22px] leading-tight text-[#F3F4F6]">
                {unranked ? tx('Unranked', 'Chưa xếp hạng') : locTierName(profile.tierName)}
              </div>
              {!unranked && (
                <div className="mt-0.5 text-[13px] text-[#9CA3AF]">
                  <b className="font-semibold text-[#E9C86F]">
                    {profile.lp} {lpUnit}
                  </b>
                  {!apex && <> · {tx('{lp} LP to the next division', 'còn {lp} ĐNG lên bậc', { lp: lpToNext })}</>}
                </div>
              )}
              {!unranked && !apex && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[3px] bg-[#0B0C10] md:w-[190px]">
                  <div className="anim-fill-x h-full rounded-[3px] bg-[#D4A853]" style={{ width: `${Math.min(100, profile.lp)}%` }} />
                </div>
              )}
            </div>
          </div>
        </div>

        <dl className="mt-3 grid grid-cols-4 md:mt-5 md:grid-cols-7">
          {kpis.map((k) => (
            <div key={k.label} className="py-2.5 md:pb-[18px] md:pt-3.5">
              <dd className="m-0 font-display-num text-[20px] leading-none text-[#F3F4F6] md:text-[26px]">{k.node}</dd>
              <dt className="mt-1 text-[12px] text-[#9CA3AF]">{k.label}</dt>
            </div>
          ))}
        </dl>
        {/* The rates read the recent games only, next to a season total: say which sample (audit P2-17) */}
        {hasGames && (
          <p className="pb-3 text-[12px] text-[#848B98] md:-mt-2">
            {tx('Avg place, Top 4 and Top 1: last {n} games', 'Hạng TB, Top 4, Top 1: {n} trận gần nhất', {
              n: profile.recentPlacements.length,
            })}
          </p>
        )}
      </div>
    </section>
  );
};
