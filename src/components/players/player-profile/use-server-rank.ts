import { useEffect, useState } from 'react';
import { isApexTier } from '../../../lib/players/rank-score';
import type { PlayerProfile } from '../../../types/tft';
import { fetchRiotLeaderboard } from '../../../utils/apiClient';

export interface ServerRank {
  rank: number;
  /** Top 4 finishes and the rest, this set (Riot's league entry) */
  wins: number;
  losses: number;
}

/**
 * The player's line on their server's ladder, read from the site's stored ladder (the /leaderboards page). Asked only
 * for Master and up: nobody below is on it. Null when the player is not on the stored part or it did not load.
 */
export function useServerRank(profile: PlayerProfile): ServerRank | null {
  const { puuid, riotId, region, tierKey, source } = profile;
  const [rank, setRank] = useState<ServerRank | null>(null);
  const ask = source !== 'demo' && isApexTier(tierKey ?? '');
  useEffect(() => {
    setRank(null);
    if (!ask) return;
    let live = true;
    void fetchRiotLeaderboard(region)
      .then((res) => {
        if (!live || res.mode !== 'live' || res.scope === 'division') return;
        const id = riotId.toLowerCase();
        const row = res.entries?.find((e) => (puuid && e.puuid === puuid) || e.riotId.toLowerCase() === id);
        setRank(row ? { rank: row.rank, wins: row.wins, losses: row.losses } : null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ask, puuid, riotId, region]);
  return rank;
}
