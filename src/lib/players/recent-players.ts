/**
 * Players this browser looked up, newest first (owner 28/12/2026: "cần lưu lịch sử"): kept in localStorage,
 * never sent anywhere. Pure list rules here; the React store is components/players/use-recent-players.ts.
 */
import type { PlayerProfile, RegionCode } from '../../types/tft';
import { foldSearch } from '../search/fold-search';

export interface RecentPlayer {
  riotId: string;
  region: RegionCode;
  /** Riot profile icon id, when the profile had one */
  iconId?: number;
  /** Standing at the last look ("CHALLENGER", "Thách Đấu", 1653); absent = unranked */
  tierKey?: string;
  tierName?: string;
  lp?: number;
  /** When it was last opened (ms) */
  at: number;
}

export const RECENT_PLAYERS_KEY = 'metatft:recent-players';
export const RECENT_PLAYERS_MAX = 10;

const REGIONS: readonly string[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

export const recentPlayerKey = (p: Pick<RecentPlayer, 'region' | 'riotId'>): string =>
  `${p.region}:${p.riotId.trim().toLowerCase()}`;

/** ".../profile-icon/3150.jpg" → 3150 */
function iconIdOf(url: string | undefined): number | undefined {
  const id = Number(/\/(\d+)\.(?:jpe?g|png|webp)(?:\?|$)/i.exec(url ?? '')?.[1]);
  return Number.isInteger(id) && id >= 0 ? id : undefined;
}

/** What to remember of a loaded profile; null for sample data or a name without its #TAG. */
export function recentFromProfile(profile: PlayerProfile, now = Date.now()): RecentPlayer | null {
  if (profile.source === 'demo' || !/^[^#]+#[^#]+$/.test(profile.riotId ?? '')) return null;
  const iconId = iconIdOf(profile.profileIconUrl);
  // The server names an unranked player's tier "Provisional", with 0 LP
  const ranked = Boolean(profile.tierKey) && !/^(unranked|provisional)$/i.test(profile.tierKey!);
  return {
    riotId: profile.riotId,
    region: profile.region,
    ...(iconId !== undefined ? { iconId } : {}),
    ...(ranked ? { tierKey: profile.tierKey, tierName: profile.tierName, lp: profile.lp } : {}),
    at: now,
  };
}

/** Puts a player on top; the same player further down goes, the oldest falls off the end. */
export function addRecent(list: readonly RecentPlayer[], player: RecentPlayer): RecentPlayer[] {
  const key = recentPlayerKey(player);
  return [player, ...list.filter((p) => recentPlayerKey(p) !== key)].slice(0, RECENT_PLAYERS_MAX);
}

export function removeRecent(list: readonly RecentPlayer[], player: RecentPlayer): RecentPlayer[] {
  const key = recentPlayerKey(player);
  return list.filter((p) => recentPlayerKey(p) !== key);
}

/** Players whose name holds what is typed so far, accents ignored; everything for an empty box. */
export function matchRecent(list: readonly RecentPlayer[], typed: string): RecentPlayer[] {
  const q = foldSearch(typed);
  return q ? list.filter((p) => foldSearch(p.riotId).includes(q)) : [...list];
}

/** Reads the stored list; anything unreadable or out of shape is dropped, never thrown. */
export function parseRecent(raw: string | null): RecentPlayer[] {
  let data: unknown;
  try {
    data = JSON.parse(raw || '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: RecentPlayer[] = [];
  for (const v of data as Array<Partial<RecentPlayer> | null>) {
    if (!v || typeof v.riotId !== 'string' || !v.riotId.includes('#')) continue;
    if (typeof v.region !== 'string' || !REGIONS.includes(v.region)) continue;
    if (typeof v.at !== 'number' || !Number.isFinite(v.at)) continue;
    out.push({
      riotId: v.riotId,
      region: v.region,
      ...(Number.isInteger(v.iconId) ? { iconId: v.iconId } : {}),
      ...(typeof v.tierKey === 'string' && typeof v.tierName === 'string' && typeof v.lp === 'number'
        ? { tierKey: v.tierKey, tierName: v.tierName, lp: v.lp }
        : {}),
      at: v.at,
    });
  }
  return out.slice(0, RECENT_PLAYERS_MAX);
}
