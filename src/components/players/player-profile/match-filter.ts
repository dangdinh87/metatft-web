/**
 * Narrowing and grouping a player's own games (pure). The profile's rail picks a unit, item or trait; the list
 * beside it narrows to those games and says how they went.
 */
import type { ActiveTrait, BoardUnit, MatchParticipant } from '../../../types/tft';

export type PlaceFilter = 'all' | 'top4' | 'bot4';

/** One thing picked in the rail: a champion id, an item id or a trait's api name */
export interface MatchPick {
  kind: 'unit' | 'item' | 'trait';
  id: string;
}

/** A game with its board read once: normalized units and active traits (both empty for another set's game) */
export interface ListedGame {
  match: MatchParticipant;
  set: number;
  otherSet: boolean;
  units: BoardUnit[];
  /** Active traits in display order, one-unit traits last */
  traits: ActiveTrait[];
}

export const samePick = (a: MatchPick | null, b: MatchPick | null): boolean => a?.kind === b?.kind && a?.id === b?.id;

export function gameHasPick(g: ListedGame, pick: MatchPick): boolean {
  switch (pick.kind) {
    case 'unit':
      return g.units.some((u) => u.champId === pick.id);
    case 'item':
      return g.units.some((u) => u.items.includes(pick.id));
    case 'trait':
      return g.traits.some((t) => t.trait.apiName === pick.id);
  }
}

const inPlaces = (place: number, filter: PlaceFilter) => filter === 'all' || (filter === 'top4' ? place <= 4 : place > 4);

export function filterGames(games: readonly ListedGame[], place: PlaceFilter, pick: MatchPick | null): ListedGame[] {
  return games.filter((g) => inPlaces(g.match.placement, place) && (!pick || gameHasPick(g, pick)));
}

export interface GamesSummary {
  games: number;
  avgPlace: number;
  top4: number;
}

export function summarizeGames(games: readonly ListedGame[]): GamesSummary | null {
  if (!games.length) return null;
  const places = games.map((g) => g.match.placement);
  return {
    games: places.length,
    avgPlace: places.reduce((a, b) => a + b, 0) / places.length,
    top4: places.filter((p) => p <= 4).length,
  };
}

/** Whole days since the game, read off the server's relative time; null when it cannot be read. */
export function daysAgo(timeAgo: string): number | null {
  const s = (timeAgo ?? '').trim().toLowerCase();
  if (/^(vừa xong|just now)$/.test(s)) return 0;
  if (/^(hôm qua|yesterday)$/.test(s)) return 1;
  const m = /^(\d+)\s*(phút|giờ|ngày|tuần|min|m|h|d|w)(?=\s|$)/.exec(s.replace(/(\d)([a-z])/, '$1 $2'));
  if (!m) return null;
  const n = Number(m[1]);
  if (m[2] === 'ngày' || m[2] === 'd') return n;
  if (m[2] === 'tuần' || m[2] === 'w') return n * 7;
  return 0;
}

export interface GameGroup {
  /** 0 = the last 24 hours */
  days: number | null;
  /** The server's own words for the group's games ("1 ngày trước"); unused for the last 24 hours */
  timeAgo: string;
  games: ListedGame[];
}

/** Consecutive games played the same number of days ago (the list is newest first). */
export function groupByDay(games: readonly ListedGame[]): GameGroup[] {
  const groups: GameGroup[] = [];
  for (const g of games) {
    const days = daysAgo(g.match.timeAgo);
    const last = groups[groups.length - 1];
    if (last && last.days === days) last.games.push(g);
    else groups.push({ days, timeAgo: g.match.timeAgo, games: [g] });
  }
  return groups;
}

/**
 * Riot's round number → "6-5". Stage 1 has four rounds, every later stage seven (Riot's match-v1 docs: a player out in
 * 2-1 has last_round 5).
 */
export function roundLabel(lastRound: number | undefined): string | null {
  if (!lastRound || !Number.isInteger(lastRound) || lastRound < 1) return null;
  if (lastRound <= 4) return `1-${lastRound}`;
  return `${Math.floor((lastRound - 5) / 7) + 2}-${((lastRound - 5) % 7) + 1}`;
}
