import React, { useEffect, useRef, useState } from 'react';
import { getRegaliaUrl } from '../../../data/gameData';
import { useLanguage, type TranslationKey } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { APEX_TIERS, TIER_LABEL_EN, type RankHistoryPoint } from '../../../lib/players/rank-score';
import type { PlayerProfile } from '../../../types/tft';
import { ButtonSpinner } from '../../primitives/loading-states';
import { useCountUp } from './use-count-up';
import type { ServerRank } from './use-server-rank';

export type RefreshResult = 'ok' | 'failed';

interface Props {
  profile: PlayerProfile;
  /** Highest standing before the live set's ranked start */
  lastSeasonPeak: RankHistoryPoint | null;
  lastSeasonNumber: number;
  /** Line on the server's ladder, when the player is on the stored part of it */
  serverRank: ServerRank | null;
  /** LP won or lost over the last 7 days, when enough of them were seen */
  weekLp: number | null;
  regionLabel: string;
  /** Region note (auto-switched server, stale copy age): already localized */
  note?: string;
  onRefresh: () => Promise<RefreshResult>;
}

const KpiNumber: React.FC<{ value: number; decimals: number; suffix?: string; good?: boolean }> = ({
  value,
  decimals,
  suffix = '',
  good = false,
}) => {
  const v = useCountUp(value);
  return (
    <span className={good ? 'text-[#E9C86F]' : undefined}>
      {v.toFixed(decimals)}
      {suffix}
    </span>
  );
};

const action =
  'relative inline-flex h-8 items-center justify-center rounded-[8px] text-[13px] font-semibold transition-colors cursor-pointer';

/** A short word in place of a button's label, back to normal by itself */
function useFlash(ms = 2500): [string | null, (word: string) => void] {
  const [word, setWord] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [
    word,
    (w) => {
      window.clearTimeout(timer.current);
      setWord(w);
      timer.current = window.setTimeout(() => setWord(null), ms);
    },
  ];
}

/** One number with its name under it */
const Kpi: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex flex-col">
    <dd className="m-0 font-display-num text-[22px] leading-none text-[#F3F4F6] md:text-[26px]">{children}</dd>
    <dt className="order-last mt-1.5 whitespace-nowrap text-[12px] leading-4 text-[#9CA3AF]">{label}</dt>
  </div>
);

/**
 * Head of a player page: who, their standing, the numbers, in one low band (owner 28/12/2026: "ko cần to như vậy, người
 * ta quan trọng là các chỉ số và user top chơi bài gì"). Picture, name, numbers and buttons share one middle line, the way
 * op.gg and lolchess set a name beside a picture: plain picture, tier crest in the line of the tier. The client's wings only
 * work above a centred name (metatft.com, tactics.tools); beside one they push the picture off the line ("bị lệch quá").
 * Two groups of numbers, each under its sample: the recent games, and the whole set.
 */
export const ProfileHero: React.FC<Props> = ({
  profile,
  lastSeasonPeak,
  lastSeasonNumber,
  serverRank,
  weekLp,
  regionLabel,
  note,
  onRefresh,
}) => {
  const { t, locTierName } = useLanguage();
  const [copied, flashCopied] = useFlash(1800);
  const [refreshed, flashRefreshed] = useFlash(4000);
  const [refreshing, setRefreshing] = useState(false);
  const cut = profile.riotId.lastIndexOf('#');
  const name = cut > 0 ? profile.riotId.slice(0, cut) : profile.riotId;
  const tag = cut > 0 ? profile.riotId.slice(cut) : '';
  const tierKey = (profile.tierKey || '').toUpperCase();
  const isApex = (k: string) => (APEX_TIERS as readonly string[]).includes(k);
  // "Provisional" is the server's key for a player without a rank: no "0 LP, 100 to the next division"
  const unranked = !tierKey || tierKey === 'UNRANKED' || tierKey === 'PROVISIONAL';
  const recent = profile.recentPlacements.length;
  const lpUnit = tx('LP', 'ĐNG');
  const tierLabel = (k: string) => (k in TIER_LABEL_EN ? t(`rank.${k}` as TranslationKey) : k);

  const copyLink = () => {
    void navigator.clipboard?.writeText(window.location.href).then(() => flashCopied(tx('Link copied', 'Đã chép liên kết')));
  };
  const refresh = async () => {
    setRefreshing(true);
    const result = await onRefresh();
    setRefreshing(false);
    flashRefreshed(result === 'ok' ? tx('Up to date', 'Đã mới nhất') : tx('Could not update', 'Chưa cập nhật được'));
  };

  const facts = [
    serverRank ? tx('#{n} in {region}', 'Hạng {n} {region}', { n: serverRank.rank, region: regionLabel }) : regionLabel,
    !unranked && !isApex(tierKey) && tx('{lp} LP to the next division', 'còn {lp} ĐNG lên bậc', { lp: Math.max(0, 100 - profile.lp) }),
    lastSeasonPeak &&
      `${tx('Set {n}', 'Mùa {n}', { n: lastSeasonNumber })}: ${tierLabel(lastSeasonPeak.tier)}${
        lastSeasonPeak.rank && !isApex(lastSeasonPeak.tier) ? ` ${lastSeasonPeak.rank}` : ''
      } ${lastSeasonPeak.lp} ${lpUnit}`,
    note,
  ].filter((x): x is string => Boolean(x));

  return (
    <section className="anim-rise rounded-[12px] bg-[#181B22] p-4" style={{ ['--i' as string]: 0 }}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-4 lg:flex-nowrap lg:gap-x-8">
        <div className="flex min-w-0 flex-1 items-center gap-3.5 md:gap-4">
          <img src={profile.profileIconUrl} alt="" className="h-16 w-16 shrink-0 rounded-[12px] bg-[#111318] object-cover md:h-20 md:w-20" />
          <div className="min-w-0 flex-1">
            <h1 className="font-tft-display break-words text-[20px] leading-tight text-[#F3F4F6] md:text-[26px]">
              {name}
              <span className="font-medium text-[#9CA3AF]">{tag}</span>
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[15px] font-bold leading-6 text-[#F3F4F6] md:text-[16px]">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                {!unranked && <img src={getRegaliaUrl(tierKey)} alt="" className="h-6 w-6 shrink-0 object-contain md:h-7 md:w-7" />}
                {unranked ? tx('Unranked', 'Chưa xếp hạng') : locTierName(profile.tierName)}
                {!unranked && (
                  <span className="font-mono-num text-[#E9C86F]">
                    {profile.lp} {lpUnit}
                  </span>
                )}
              </span>
              {weekLp !== null && weekLp !== 0 && (
                <span className={`font-mono-num whitespace-nowrap text-[13px] font-semibold ${weekLp > 0 ? 'text-[#34D399]' : 'text-[#FB7185]'}`}>
                  {tx('{lp} LP in 7 days', '{lp} ĐNG trong 7 ngày', { lp: `${weekLp > 0 ? '+' : ''}${weekLp}` })}
                </span>
              )}
            </p>
            <p className="mt-0.5 text-[12px] leading-[18px] text-[#9CA3AF] md:text-[13px]">
              {facts.join(' · ')}
              {/* Phones: the button is an icon, its answer is read here */}
              {refreshed && <span className="md:hidden"> · {refreshed}</span>}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-x-6 gap-y-4 max-lg:order-3 max-lg:basis-full md:gap-x-10 lg:gap-x-7 xl:gap-x-10">
          {recent > 0 && (
            <div>
              <p className="text-[12px] text-[#8B919C]">{tx('Last {n} games', '{n} trận gần nhất', { n: recent })}</p>
              <dl className="mt-2 flex gap-5 md:gap-7 lg:gap-5 xl:gap-7">
                <Kpi label={tx('Avg place', 'Hạng TB')}>
                  <KpiNumber value={profile.avgPlace} decimals={2} good={profile.avgPlace <= 4.15} />
                </Kpi>
                <Kpi label="Top 4">
                  <KpiNumber value={profile.top4Rate} decimals={0} suffix="%" />
                </Kpi>
                <Kpi label={tx('Win rate', 'Top 1')}>
                  <KpiNumber value={profile.winRate} decimals={0} suffix="%" />
                </Kpi>
              </dl>
            </div>
          )}
          <div>
            <p className="text-[12px] text-[#8B919C]">{tx('This set', 'Cả mùa')}</p>
            <dl className="mt-2 flex gap-5 md:gap-7 lg:gap-5 xl:gap-7">
              <Kpi label={tx('Games', 'Số trận')}>
                <KpiNumber value={profile.gamesPlayed} decimals={0} />
              </Kpi>
              {serverRank && serverRank.wins + serverRank.losses > 0 && (
                <Kpi label="Top 4">
                  <KpiNumber value={(serverRank.wins / (serverRank.wins + serverRank.losses)) * 100} decimals={0} suffix="%" />
                </Kpi>
              )}
            </dl>
          </div>
        </div>

        <div className="flex shrink-0 gap-1.5 max-md:self-start">
          <button
            type="button"
            onClick={copyLink}
            aria-label={copied ?? tx('Copy link', 'Sao chép liên kết')}
            title={copied ?? tx('Copy link', 'Sao chép liên kết')}
            className={`${action} w-8 bg-[#262A34] text-[#E5E7EB] hover:bg-[#2F3440]`}
          >
            {copied ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34D399" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m5 12.5 4.5 4.5L19 7.5" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
                <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
              </svg>
            )}
          </button>
          {profile.source !== 'demo' && (
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              aria-busy={refreshing}
              aria-label={tx('Update', 'Cập nhật')}
              className={`${action} bg-[#262A34] text-[#E5E7EB] hover:bg-[#2F3440] max-md:w-8 md:px-3`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={`md:hidden ${refreshing ? 'invisible' : ''}`}
              >
                <path d="M20 11a8 8 0 0 0-14.3-4L3 9.5M4 13a8 8 0 0 0 14.3 4l2.7-2.5" />
                <path d="M3 4.5v5h5M21 19.5v-5h-5" />
              </svg>
              <span aria-live="polite" className={`max-md:hidden ${refreshing ? 'invisible' : ''}`}>
                {refreshed ?? tx('Update', 'Cập nhật')}
              </span>
              {refreshing && (
                <span className="absolute inset-0 grid place-items-center">
                  <ButtonSpinner />
                </span>
              )}
            </button>
          )}
          <span className="sr-only" aria-live="polite">
            {copied}
          </span>
        </div>
      </div>
    </section>
  );
};
