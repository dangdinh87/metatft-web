import React, { useMemo, useRef, useState } from 'react';
import { calculateSynergies, champById, itemById, tftData } from '../../../data/gameData';
import { LIVE_SET_RANKED_START_MS } from '../../../data/set-registry';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { rankScore, type RankHistoryPoint } from '../../../lib/players/rank-score';
import { track } from '../../../lib/track';
import { isUniqueTrait } from '../../../lib/trait-kind';
import { orderTraits } from '../../../lib/trait-order';
import { scrollBehavior } from '../../../lib/ui/scroll-behavior';
import type { BoardUnit, PlayerProfile } from '../../../types/tft';
import { regionName } from '../../Navbar';
import { TftSegmented } from '../../primitives/TftSegmented';
import { RankHistoryChart } from '../RankHistoryChart';
import { filterGames, summarizeGames, type ListedGame, type MatchPick, type PlaceFilter } from './match-filter';
import { ProfileHero, type RefreshResult } from './ProfileHero';
import { ProfileMatchList, type MatchListHelpers } from './ProfileMatchList';
import { ProfileSidebar, type ProfileLeak } from './ProfileSidebar';
import { buildProfileFacts } from './profile-stats';
import { useServerRank } from './use-server-rank';
import { useStickyRail } from './use-sticky-rail';

const DAY_MS = 24 * 60 * 60 * 1000;

interface Props {
  profile: PlayerProfile;
  helpers: MatchListHelpers;
  leaks: ProfileLeak[];
  /** Region / freshness note for the banner, already localized */
  note?: string;
  onInspect: (riotId: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** Asks the server again and keeps the shown profile when it does not answer */
  onRefresh: () => Promise<RefreshResult>;
}

/**
 * Player profile: a low head with the numbers, then a rail (form, units and items, rank history, habits) beside the
 * games, which the rail and the place tabs narrow. Every number comes from the player's own games or Riot's ladder data.
 */
export const ProfileView: React.FC<Props> = ({ profile, helpers, leaks, note, onInspect, onOpenInBuilder, onRefresh }) => {
  const { t, locName } = useLanguage();
  const [history, setHistory] = useState<RankHistoryPoint[]>([]);
  const [place, setPlace] = useState<PlaceFilter>('all');
  const [pick, setPick] = useState<MatchPick | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const serverRank = useServerRank(profile);
  const [railRef, railTop] = useStickyRail();
  const recent = profile.recentPlacements.slice(0, 20);

  // Another set's board can't be read with the shown set's data: listed without it, left out of the facts
  const games = useMemo<ListedGame[]>(
    () =>
      profile.matches.slice(0, 20).map((match) => {
        const set = helpers.matchSetNumber(match);
        const otherSet = set !== tftData.setNumber;
        const units = otherSet ? [] : helpers.normalizeUnits(match.units);
        const active = orderTraits(calculateSynergies(units)).filter((s) => s.style > 0);
        // One-unit traits come with their unit: after the ones the board was built for
        const traits = [...active.filter((s) => !isUniqueTrait(s.trait)), ...active.filter((s) => isUniqueTrait(s.trait))];
        return { match, set, otherSet, units, traits };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers are stable module functions
    [profile.matches]
  );
  const facts = useMemo(() => buildProfileFacts(games.filter((g) => !g.otherSet)), [games]);

  const lastSeasonPeak = useMemo(() => {
    const before = history.filter((p) => LIVE_SET_RANKED_START_MS > 0 && p.t < LIVE_SET_RANKED_START_MS);
    return before.sort((a, b) => (rankScore(b) ?? -1) - (rankScore(a) ?? -1))[0] ?? null;
  }, [history]);

  // Won or lost over the last 7 days seen; an old last point is not "7 days"
  const weekLp = useMemo(() => {
    const scored = history.flatMap((p) => {
      const score = rankScore(p);
      return score === null || p.t < LIVE_SET_RANKED_START_MS ? [] : [{ t: p.t, score }];
    });
    const last = scored[scored.length - 1];
    if (!last || Date.now() - last.t > 2 * DAY_MS) return null;
    const week = scored.filter((p) => p.t >= last.t - 7 * DAY_MS);
    return week.length >= 3 ? Math.round(last.score - week[0].score) : null;
  }, [history]);

  const compLabel = (raw: string) => helpers.compName(raw, games.find((g) => g.match.compName === raw)?.units ?? []);
  const pickName = (p: MatchPick): string => {
    if (p.kind === 'unit') return locName(champById.get(p.id)) || p.id;
    if (p.kind === 'item') return locName(itemById.get(p.id)) || p.id;
    return locName(facts.traits.find((x) => x.sample.trait.apiName === p.id)?.sample.trait) || p.id;
  };

  const choosePick = (next: MatchPick | null) => {
    setPick(next);
    if (!next) return;
    track('player_match_filter', { by: next.kind });
    // The list can be a screen away (phones: above the rail): bring its head into view
    const top = listRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 64 || top > window.innerHeight * 0.75) listRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  };

  const ofPick = filterGames(games, 'all', pick);
  const shown = filterGames(ofPick, place, null);
  const pickSummary = pick ? summarizeGames(ofPick) : null;
  const count = (f: PlaceFilter) => filterGames(ofPick, f, null).length;

  // Nothing played this set: no rail of zeros beside the empty list
  const played = recent.length > 0;

  return (
    <div className="space-y-4">
      <ProfileHero
        profile={profile}
        lastSeasonPeak={lastSeasonPeak}
        lastSeasonNumber={tftData.setNumber - 1}
        serverRank={serverRank}
        weekLp={weekLp}
        regionLabel={regionName(t(`region.${profile.region}`))}
        note={note}
        onRefresh={onRefresh}
      />

      {/* Rail + games; one column under lg, games first */}
      <div className={`grid grid-cols-1 items-start gap-4 ${played ? 'lg:grid-cols-[330px_minmax(0,1fr)]' : ''}`}>
        {played && (
          <aside ref={railRef} style={{ top: railTop }} className="flex min-w-0 flex-col gap-3 max-lg:order-2 lg:sticky">
            <ProfileSidebar
              recent={recent}
              facts={facts}
              leaks={leaks}
              compLabel={compLabel}
              pick={pick}
              onPick={choosePick}
              chart={
                profile.source !== 'demo' && (
                  <RankHistoryChart region={profile.region} riotId={profile.riotId} sinceMs={LIVE_SET_RANKED_START_MS} onPoints={setHistory} />
                )
              }
            />
          </aside>
        )}

        <div className="min-w-0">
          <div ref={listRef} className="scroll-mt-20">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-1">
              <div className="min-w-0">
                <h2 className="text-[17px] font-bold text-[#F3F4F6]">{tx('Match history', 'Lịch sử trận')}</h2>
                {games.length > 0 && (
                  <p className="text-[12px] text-[#848B98]">{tx('Click a game to see all 8 players', 'Bấm một trận để xem cả 8 người')}</p>
                )}
              </div>
              {games.length > 0 && (
                <TftSegmented<PlaceFilter>
                  value={place}
                  onChange={setPlace}
                  ariaLabel={tx('Filter by place', 'Lọc theo hạng')}
                  options={(
                    [
                      ['all', tx('All', 'Tất cả')],
                      ['top4', 'Top 4'],
                      ['bot4', tx('Bottom 4', 'Bot 4')],
                    ] as const
                  ).map(([value, label]) => ({
                    value,
                    label: (
                      <>
                        {label} <span className="ml-1 font-mono-num text-[#848B98]">{count(value)}</span>
                      </>
                    ),
                  }))}
                />
              )}
            </div>

            {pick && (
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 px-1 text-[13px] text-[#D1D5DB]" aria-live="polite">
                <button
                  type="button"
                  onClick={() => setPick(null)}
                  aria-label={tx('Remove the filter {name}', 'Bỏ lọc {name}', { name: pickName(pick) })}
                  className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-[8px] bg-[#D4A853]/[0.14] pl-3 pr-2 font-semibold text-[#F3D58A] transition-colors hover:bg-[#D4A853]/25"
                >
                  {pickName(pick)}
                  <svg viewBox="0 0 12 12" aria-hidden="true" className="h-3 w-3">
                    <path d="m3 3 6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </button>
                {pickSummary && (
                  <span className="font-mono-num">
                    {tx('{n} games · avg place {avg} · {top4} top 4', '{n} trận · hạng TB {avg} · {top4} lần top 4', {
                      n: pickSummary.games,
                      avg: pickSummary.avgPlace.toFixed(2),
                      top4: pickSummary.top4,
                    })}
                  </span>
                )}
              </div>
            )}

            {shown.length > 0 ? (
              <ProfileMatchList
                games={shown}
                region={profile.region}
                ownerRiotId={profile.riotId}
                helpers={helpers}
                onInspect={onInspect}
                onOpenInBuilder={onOpenInBuilder}
              />
            ) : games.length > 0 ? (
              <div className="flex flex-wrap items-center gap-3 rounded-[12px] bg-[#181B22] px-4 py-6 text-[13px] text-[#9CA3AF]">
                {tx('No game matches this filter.', 'Không có trận nào khớp bộ lọc.')}
                <button
                  type="button"
                  className="h-8 cursor-pointer rounded-[8px] bg-[#262A34] px-3 font-semibold text-[#E5E7EB] transition-colors hover:bg-[#2F3440]"
                  onClick={() => {
                    setPlace('all');
                    setPick(null);
                  }}
                >
                  {tx('Show every game', 'Xem tất cả trận')}
                </button>
              </div>
            ) : (
              <p className="rounded-[12px] bg-[#181B22] px-4 py-6 text-[13px] text-[#9CA3AF]">
                {tx('No ranked games yet this set.', 'Chưa có trận xếp hạng nào trong mùa này.')}
              </p>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
