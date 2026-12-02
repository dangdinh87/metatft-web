import React, { useMemo, useState } from 'react';
import { tftData } from '../../../data/gameData';
import { LIVE_SET_RANKED_START_MS } from '../../../data/set-registry';
import { tx } from '../../../lib/i18n/tx';
import { rankScore, type RankHistoryPoint } from '../../../lib/players/rank-score';
import type { BoardUnit, PlayerProfile } from '../../../types/tft';
import { RankHistoryChart } from '../RankHistoryChart';
import { ProfileHero } from './ProfileHero';
import { ProfileMatchList, type MatchListHelpers } from './ProfileMatchList';
import { ProfileSidebar, type ProfileLeak } from './ProfileSidebar';
import { buildProfileFacts } from './profile-stats';

interface Props {
  profile: PlayerProfile;
  helpers: MatchListHelpers;
  leaks: ProfileLeak[];
  /** Region / freshness note for the banner, already localized */
  note?: string;
  onInspect: (riotId: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

/**
 * Player profile, game-style (owner-approved preview v2, 03/12): banner with rank crest and 7 KPIs,
 * a sticky summary rail (form, takeaways, play style, comps, units, traits) and the match list.
 * Every number comes from the player's own games or Riot's ladder data.
 */
export const ProfileView: React.FC<Props> = ({ profile, helpers, leaks, note, onInspect, onOpenInBuilder }) => {
  const [history, setHistory] = useState<RankHistoryPoint[]>([]);
  const matches = profile.matches.slice(0, 20);
  const recent = profile.recentPlacements.slice(0, 20);

  // Facts read only the shown set's games: the board data of another set can't be resolved
  const facts = useMemo(
    () =>
      buildProfileFacts(
        matches
          .filter((m) => helpers.matchSetNumber(m) === tftData.setNumber)
          .map((m) => ({ match: m, units: helpers.normalizeUnits(m.units) }))
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers are stable module functions
    [profile.matches]
  );

  const lastSeasonPeak = useMemo(() => {
    const before = history.filter((p) => LIVE_SET_RANKED_START_MS > 0 && p.t < LIVE_SET_RANKED_START_MS);
    return before.sort((a, b) => (rankScore(b) ?? -1) - (rankScore(a) ?? -1))[0] ?? null;
  }, [history]);

  const compLabel = (raw: string) => {
    const m = matches.find((x) => x.compName === raw);
    return helpers.compName(raw, m ? helpers.normalizeUnits(m.units) : []);
  };

  const sideProps = { recent, facts, leaks, compLabel };
  const list = (
    <div className="min-w-0">
      {profile.source !== 'demo' && (
        <div className="mb-3">
          <RankHistoryChart
            region={profile.region}
            riotId={profile.riotId}
            sinceMs={LIVE_SET_RANKED_START_MS}
            onPoints={setHistory}
          />
        </div>
      )}
      <div className="anim-rise mx-1 mb-2.5 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between" style={{ ['--i' as string]: 1 }}>
        <h2 className="text-[15px] font-bold text-[#F3F4F6]">{tx('Match history', 'Lịch sử trận')}</h2>
        <span className="text-[12px] text-[#848B98]">
          {tx('Ranked · click a game to see all 8 players', 'Xếp hạng · bấm một trận để xem cả 8 người')}
        </span>
      </div>
      {matches.length > 0 ? (
        <ProfileMatchList
          matches={matches}
          region={profile.region}
          ownerRiotId={profile.riotId}
          helpers={helpers}
          onInspect={onInspect}
          onOpenInBuilder={onOpenInBuilder}
        />
      ) : (
        <p className="rounded-[12px] bg-[#181B22] px-4 py-6 text-[13px] text-[#9CA3AF]">
          {tx('No ranked games yet this set.', 'Chưa có trận xếp hạng nào trong mùa này.')}
        </p>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <ProfileHero
        profile={profile}
        facts={facts}
        splashChampId={facts.champs[0]?.champId ?? null}
        lastSeasonPeak={lastSeasonPeak}
        lastSeasonNumber={tftData.setNumber - 1}
        note={note}
      />

      {/* Desktop: sticky rail + list. Phones: form, list, then the rest of the rail */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
        <aside className="hidden lg:sticky lg:top-[72px] lg:flex lg:max-h-[calc(100vh-88px)] lg:flex-col lg:gap-3 lg:overflow-y-auto lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden">
          <ProfileSidebar {...sideProps} />
        </aside>
        <div className="flex flex-col gap-3 lg:hidden">
          <ProfileSidebar {...sideProps} part="form" />
        </div>
        {list}
        <div className="flex flex-col gap-3 lg:hidden">
          <ProfileSidebar {...sideProps} part="rest" />
        </div>
      </div>
    </div>
  );
};
