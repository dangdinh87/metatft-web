/**
 * Which comps may headline the "best at…" cards above the tier list (Top 1 / Top 4 / Reroll).
 *
 * A headline card claims "best of the patch", so it needs a comp people actually play: below
 * HEADLINE_MIN_PICK_RATE a high-roll variant wins it (08/12/2026: "Top 1 nhiều nhất 31.2%" was a
 * 0.34%-pick Malzahar board with Baron Nashor, i.e. boards only finished by players already winning;
 * every big site had Zeri at the top instead). Rates are also shrunk toward the lobby mean by sample,
 * so a few hundred lucky games can't beat tens of thousands. The "strong, rarely played" card keeps
 * low-pick comps on purpose and does not use this pool.
 */
import type { MetaComp } from '../../types/tft';

/** % of players: below this a comp is a variant, not a headline */
export const HEADLINE_MIN_PICK_RATE = 1;
/** Pseudo-games at the lobby mean added before comparing rates */
const PRIOR_GAMES = 200;
/** Lobby means: 1 in 8 wins, 4 in 8 make top 4 */
const MEAN_WIN_RATE = 12.5;
const MEAN_TOP4_RATE = 50;

/** Comps allowed on the headline cards; the full list when none reaches the floor (early patch) */
export function headlinePool(comps: readonly MetaComp[]): MetaComp[] {
  const pool = comps.filter((c) => (c.pickRate ?? 0) >= HEADLINE_MIN_PICK_RATE);
  return pool.length > 0 ? pool : [...comps];
}

/** Rate (%) pulled toward the lobby mean by PRIOR_GAMES pseudo-games */
export function shrunkRate(rate: number, games: number | undefined, mean: number): number {
  const n = Math.max(0, games ?? 0);
  return (rate * n + mean * PRIOR_GAMES) / (n + PRIOR_GAMES);
}

/** Most 1st places first (sample-adjusted), ties on average placement */
export function byWinRate(a: MetaComp, b: MetaComp): number {
  return (
    shrunkRate(b.winRate, b.gamesSampled, MEAN_WIN_RATE) - shrunkRate(a.winRate, a.gamesSampled, MEAN_WIN_RATE) ||
    a.avgPlace - b.avgPlace
  );
}

/** Most top 4s first (sample-adjusted), ties on average placement */
export function byTop4Rate(a: MetaComp, b: MetaComp): number {
  return (
    shrunkRate(b.top4Rate, b.gamesSampled, MEAN_TOP4_RATE) - shrunkRate(a.top4Rate, a.gamesSampled, MEAN_TOP4_RATE) ||
    a.avgPlace - b.avgPlace
  );
}
