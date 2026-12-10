/**
 * Sample floors of the top tiers: a comp needs MIN_GAMES_FOR_S boards to rank S and MIN_GAMES_FOR_A to
 * rank A, whatever its average placement. The rebuild applied them on the sampled numbers only; the
 * recency-weighted headline numbers, variant merging and the other sites' nudge then set tiers again
 * without them (Illbeats Rock Draven, Grandmaster+: A on 21 games, audit 10/12/2026 P2-1).
 * getClusteredMetaComps now runs capTiersBySample over the finished list.
 */
import type { MetaComp, TierRank } from '../../types/tft';

export const MIN_GAMES_FOR_S = 100;
export const MIN_GAMES_FOR_A = 40;

/** A thin sample can't hold a top tier: below the S/A floors the comp drops to the next tier down. */
export function capTierBySample(tier: TierRank, games: number): TierRank {
  if (tier === 'S' && games < MIN_GAMES_FOR_S) return games >= MIN_GAMES_FOR_A ? 'A' : 'B';
  if (tier === 'A' && games < MIN_GAMES_FOR_A) return 'B';
  return tier;
}

/**
 * The floors over a whole tier list (by `gamesSampled`, the number shown next to the tier). Left alone:
 * owner-curated comps, S+ (the daily pick has its own sample rule) and comps with no observed games
 * (seeded guides listed on a thin day keep their editorial tier, flagged lowSample).
 */
export function capTiersBySample(comps: MetaComp[]): MetaComp[] {
  let changed = false;
  const out = comps.map((c) => {
    const games = c.gamesSampled ?? 0;
    if (c.curated || c.tier === 'S+' || games <= 0) return c;
    const tier = capTierBySample(c.tier, games);
    if (tier === c.tier) return c;
    changed = true;
    return { ...c, tier };
  });
  return changed ? out : comps;
}
