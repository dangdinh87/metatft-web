/**
 * Profile facts derived only from the player's own games (no site-wide sample data, never estimated).
 * Pure functions: the profile view passes the shown set's games, already normalized.
 */
import { calculateSynergies, itemById } from '../../../data/gameData';
import { isUniqueTrait } from '../../../lib/trait-kind';
import type { ActiveTrait, BoardUnit, MatchParticipant } from '../../../types/tft';

export interface ProfileGame {
  match: MatchParticipant;
  units: BoardUnit[];
}

export interface ChampAgg {
  champId: string;
  games: number;
  avgPlace: number;
  top4Pct: number;
  /** Up to 3 items this player built most often on the unit */
  topItems: string[];
}

export interface ItemAgg {
  itemId: string;
  games: number;
  avgPlace: number;
  top4Pct: number;
  /** Unit this player put it on most often */
  holderId: string | null;
}

export interface TraitAgg {
  sample: ActiveTrait;
  games: number;
  avgPlace: number;
  top4Pct: number;
}

export interface ProfileFacts {
  games: number;
  avgLevel: number | null;
  level9Pct: number | null;
  avgGoldLeft: number | null;
  avgDurationSec: number | null;
  distinctComps: number;
  champs: ChampAgg[];
  items: ItemAgg[];
  traits: TraitAgg[];
}

const pct = (n: number, of: number) => Math.round((n / of) * 100);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** "38:41" → 2321 */
export function durationToSec(d: string): number | null {
  const m = /^(\d+):(\d{1,2})$/.exec(d?.trim() ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

export function formatDuration(sec: number | null): string {
  if (sec === null) return '—';
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
}

export function buildProfileFacts(games: ProfileGame[]): ProfileFacts {
  const champMap = new Map<string, { games: number; sum: number; top4: number; items: Map<string, number> }>();
  const itemMap = new Map<string, { games: number; sum: number; top4: number; holders: Map<string, number> }>();
  const traitMap = new Map<string, { sample: ActiveTrait; games: number; sum: number; top4: number }>();

  for (const { match: m, units } of games) {
    for (const champId of new Set(units.map((u) => u.champId))) {
      const c = champMap.get(champId) ?? { games: 0, sum: 0, top4: 0, items: new Map<string, number>() };
      c.games += 1;
      c.sum += m.placement;
      c.top4 += m.placement <= 4 ? 1 : 0;
      for (const u of units) if (u.champId === champId) for (const it of u.items) c.items.set(it, (c.items.get(it) ?? 0) + 1);
      champMap.set(champId, c);
    }

    // Finished items only: a leftover component says nothing about what the player builds
    const built = units.flatMap((u) => u.items.filter((id) => itemById.get(id)?.category !== 'component').map((id) => [id, u.champId] as const));
    for (const itemId of new Set(built.map(([id]) => id))) {
      const it = itemMap.get(itemId) ?? { games: 0, sum: 0, top4: 0, holders: new Map<string, number>() };
      it.games += 1;
      it.sum += m.placement;
      it.top4 += m.placement <= 4 ? 1 : 0;
      for (const [id, champId] of built) if (id === itemId) it.holders.set(champId, (it.holders.get(champId) ?? 0) + 1);
      itemMap.set(itemId, it);
    }

    for (const s of calculateSynergies(units)) {
      if (s.style <= 0 || isUniqueTrait(s.trait)) continue;
      const tr = traitMap.get(s.trait.apiName) ?? { sample: s, games: 0, sum: 0, top4: 0 };
      tr.games += 1;
      tr.sum += m.placement;
      tr.top4 += m.placement <= 4 ? 1 : 0;
      // Keep the highest tier reached as the badge shown
      if (s.style > tr.sample.style || (s.style === tr.sample.style && s.count > tr.sample.count)) tr.sample = s;
      traitMap.set(s.trait.apiName, tr);
    }
  }

  const champs: ChampAgg[] = [...champMap.entries()]
    .map(([champId, c]) => ({
      champId,
      games: c.games,
      avgPlace: c.sum / c.games,
      top4Pct: pct(c.top4, c.games),
      topItems: [...c.items.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id),
    }))
    .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace);

  const traits: TraitAgg[] = [...traitMap.values()]
    .map((t) => ({ sample: t.sample, games: t.games, avgPlace: t.sum / t.games, top4Pct: pct(t.top4, t.games) }))
    .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace);

  const items: ItemAgg[] = [...itemMap.entries()]
    .map(([itemId, i]) => ({
      itemId,
      games: i.games,
      avgPlace: i.sum / i.games,
      top4Pct: pct(i.top4, i.games),
      holderId: [...i.holders.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
    }))
    .sort((a, b) => b.games - a.games || a.avgPlace - b.avgPlace);

  const ms = games.map((g) => g.match);
  const durations = ms.map((m) => durationToSec(m.duration)).filter((x): x is number => x !== null);
  return {
    games: ms.length,
    avgLevel: mean(ms.map((m) => m.level)),
    level9Pct: ms.length ? Math.round((ms.filter((m) => m.level >= 9).length / ms.length) * 100) : null,
    avgGoldLeft: mean(ms.map((m) => m.goldLeft ?? 0)),
    avgDurationSec: mean(durations),
    distinctComps: new Set(games.map((g) => g.match.compName)).size,
    champs,
    items,
    traits,
  };
}

/**
 * Top-4 streak read off recent placements (newest first). `current` counts from the latest game;
 * when the latest game missed top 4, `previous` is the streak that game ended.
 */
export function top4Streak(recent: number[]): { current: number; previous: number } {
  const run = (from: number) => {
    let n = 0;
    for (let i = from; i < recent.length && recent[i] <= 4; i++) n++;
    return n;
  };
  const current = run(0);
  return { current, previous: current === 0 ? run(1) : 0 };
}
