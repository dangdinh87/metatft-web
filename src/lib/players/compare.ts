/**
 * Side-by-side summary of two looked-up profiles. Built only from the PlayerProfile the lookup
 * already returns (recent ranked games), so a comparison costs two normal lookups and nothing else.
 */
import type { PlayerProfile } from '../../types/tft';

export interface CompareSide {
  riotId: string;
  region: string;
  profileIconUrl?: string;
  tierName: string;
  tierKey?: string;
  lp: number;
  avgPlace: number;
  top4Rate: number;
  winRate: number;
  /** Most recent first */
  recentPlacements: number[];
  /** Most played first (ties: better average first) */
  topComps: Array<{ name: string; avgPlace: number }>;
  topChamps: Array<{ champId: string; avgPlace: number }>;
}

interface Tally {
  games: number;
  sum: number;
}

function ranked(map: Map<string, Tally>, limit: number): Array<{ key: string; avgPlace: number }> {
  return [...map.entries()]
    .sort((a, b) => b[1].games - a[1].games || a[1].sum / a[1].games - b[1].sum / b[1].games)
    .slice(0, limit)
    .map(([key, t]) => ({ key, avgPlace: t.sum / t.games }));
}

export function summarizePlayer(profile: PlayerProfile): CompareSide {
  const comps = new Map<string, Tally>();
  const champs = new Map<string, Tally>();
  const bump = (map: Map<string, Tally>, key: string, place: number) => {
    const t = map.get(key) ?? { games: 0, sum: 0 };
    t.games += 1;
    t.sum += place;
    map.set(key, t);
  };
  for (const m of profile.matches ?? []) {
    if (m.compName) bump(comps, m.compName, m.placement);
    // One count per champion per game, whatever its star level
    for (const id of new Set((m.units ?? []).map((u) => u.champId))) bump(champs, id, m.placement);
  }
  return {
    riotId: profile.riotId,
    region: profile.region,
    profileIconUrl: profile.profileIconUrl,
    tierName: profile.tierName,
    tierKey: profile.tierKey,
    lp: profile.lp,
    avgPlace: profile.avgPlace,
    top4Rate: profile.top4Rate,
    winRate: profile.winRate,
    recentPlacements: (profile.recentPlacements ?? []).slice(0, 20),
    topComps: ranked(comps, 3).map((r) => ({ name: r.key, avgPlace: r.avgPlace })),
    topChamps: ranked(champs, 5).map((r) => ({ champId: r.key, avgPlace: r.avgPlace })),
  };
}

/** Which side leads on a stat: 0 = left, 1 = right, null = tie. */
export function leader(a: number, b: number, lowerIsBetter: boolean): 0 | 1 | null {
  if (a === b) return null;
  return (a < b) === lowerIsBetter ? 0 : 1;
}

/** Shareable query: ?vs=A&vs=B (Riot IDs with their # encoded by URLSearchParams). */
export function readCompareIds(search: string): [string, string] | null {
  const ids = new URLSearchParams(search).getAll('vs').map((s) => s.trim());
  return ids.length === 2 && ids[0] && ids[1] ? [ids[0], ids[1]] : null;
}

export function withCompareIds(search: string, ids: [string, string] | null): string {
  const params = new URLSearchParams(search);
  params.delete('vs');
  if (ids) for (const id of ids) params.append('vs', id);
  const out = params.toString();
  return out ? `?${out}` : '';
}
