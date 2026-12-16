/**
 * Tier-list clean-up at read time, from the daily public tier-list snapshot (daily-splus-job):
 *
 * 1. mergeArchetypeVariants — our clustering splits one comp into many variants (11 "Ionic Spark"
 *    rows on 09/12/2026, each a slightly different final board). TFT Academy's comp list (pro-written,
 *    one entry per real archetype) is the frame: comps of ours that map to the same Academy comp AND
 *    have the same real carry AND share ≥ 60% of their lineup AND average placements within
 *    MAX_VARIANT_PLACE_GAP of each other are one comp. The variant with the most
 *    games keeps its id, lineup, items and guide; the headline numbers become the games-weighted
 *    average of all of them (exact: variants are disjoint sets of boards). Academy alone over-merges
 *    (Heartsteel Ahri ↔ Malzahar Braum, Rock Vayne ↔ Illbeats Draven): the carry check stops that.
 *    Only Academy's lineups are used, as a grouping key — none of their text, tiers or boards is shown.
 *
 * 2. capRareTopTiers — a rare comp's average placement is flattering: only players already winning get
 *    to finish its board (Malzahar Leona: S on 0.32% of boards). S / A need ≥ 0.5% of boards; otherwise
 *    the comp drops to B. The tier list also sorts these comps after the played ones (MetaCompsPage), so
 *    one constant decides both. Other sites' votes no longer lift a rare comp: the letter is our numbers
 *    only (owner 14/12/2026, "sếp lung tung khó hiểu").
 *
 * 3. fillTopTier — the S cut (shrunk avg ≤ 4.05) is absolute, and today's S+ picks are taken out of
 *    the S pool, so a server could end with one S comp under two S+ (VN2 09/12: Jhin, Kayle S+ and only
 *    Qiyana S while Vayne sat at 4.23–4.25 with 7% of boards). When S+ and S together hold fewer than
 *    TOP_TIER_RULES.minTop comps, the best A comps move up to S, best first, as long as they have
 *    S-level games and still place clearly above the lobby mean. Rare comps are already B (step 2),
 *    so they never come back up through this.
 *
 * 4. fillSecondTier — step 3 can empty A: on 16/12/2026 (19.2 launch day, a flat meta) no comp reached
 *    4.05, the four A comps all moved up to S and the next one sat at 4.36, so the list read S, then
 *    sixteen B. When A holds fewer than SECOND_TIER_RULES.minA comps, the best B comps with S-level
 *    games that still place clearly above the lobby mean move up to A. Never rare comps (step 2 put
 *    them in B on purpose).
 *
 * Owner-curated comps and today's S+ picks are never touched.
 */
import type { MetaComp, TierRank } from '../../types/tft';
import { rankCarries } from '../clustering/comp-real-carry';
import { namedCarryId } from '../clustering/comp-named-carry';
import { compTokens, lineupOverlap } from './consensus-splus-scoring';
import { isRareComp } from './rare-comp';

/** One external archetype (an Academy comp): its title (debugging only) and champion tokens */
export interface ArchetypeFrame {
  title: string;
  units: string[];
  /** The guide's final board (token → hex index 0–27), see reference-board.ts */
  board?: Record<string, number>;
}

export { RARE_TIER_RULES, isRareComp } from './rare-comp';

/**
 * A variant whose average placement is more than this away from the home comp's (either way) is not folded
 * in: it is another comp, or a pile of half-built boards. Real variants of one comp (the "Ionic Spark" rows)
 * sit within a few tenths of each other. On the stored GLOBAL list of 12/12/2026 (scripts/simulate-variant-
 * merge.ts) the unbounded merge dragged Ngoại Đạo Qiyana 3.63 → 4.27 (live-kda-evelynn, 5.15), Cổ Điển Jhin
 * 3.90 → 4.24 (Jhin Lucian 5.08, Thresh 5.66) and Beach Pop Ashe 4.19 → 4.41, tier B (live-oceansong-ashe,
 * 4,758 boards at 5.87), and lifted True Damage Senna 5.10 → 4.56 with the Yasuo/Akali comp (4.01).
 */
export const MAX_VARIANT_PLACE_GAP = 1;

export const TOP_TIER_RULES = {
  /** S+ and S together should hold at least this many comps (the big sites show ~4–6) */
  minTop: 5,
  /** Games an A comp needs to move up (meta-engine MIN_GAMES_FOR_S) */
  minGames: 100,
  /** …and its ranking placement (sample-shrunk, site-nudged) must be at most this: a solid A, not a borderline one */
  maxPlacement: 4.3,
} as const;

export const SECOND_TIER_RULES = {
  /** A should hold at least this many comps once S is filled */
  minA: 4,
  /** Games a B comp needs to move up (meta-engine MIN_GAMES_FOR_S) */
  minGames: 100,
  /** …and its ranking placement must be at most this: clearly better than the lobby mean of 4.5 */
  maxPlacement: 4.45,
} as const;

/** Same as MIN_RELIABLE_GAMES in meta-engine (not imported: meta-engine imports this module) */
const MIN_TRUSTED_GAMES = 20;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Index of the frame a comp maps to (most overlap, ties: first frame), or -1 */
function bestFrame(tokens: string[], frames: readonly ArchetypeFrame[]): number {
  let best = -1;
  let bestOverlap = 0;
  frames.forEach((f, i) => {
    const o = lineupOverlap(tokens, f.units);
    if (o > bestOverlap) {
      best = i;
      bestOverlap = o;
    }
  });
  return best;
}

function weighted(members: readonly MetaComp[], pick: (c: MetaComp) => number, games: number): number {
  return members.reduce((s, c) => s + pick(c) * (c.gamesSampled ?? 0), 0) / games;
}

/** Placement histogram (8 buckets, % or fraction — same format for every member) weighted by games */
function weightedHist(members: readonly MetaComp[], games: number): number[] | undefined {
  if (!members.every((c) => Array.isArray(c.placeHist) && c.placeHist.length === 8)) return undefined;
  return Array.from({ length: 8 }, (_, i) =>
    round2(members.reduce((s, c) => s + (c.placeHist as number[])[i] * (c.gamesSampled ?? 0), 0) / games)
  );
}

/** The home comp with every folded variant's boards counted in its headline numbers */
function foldInto(
  home: MetaComp,
  variants: readonly MetaComp[],
  rankTier: (avgPlace: number, games: number) => TierRank
): MetaComp {
  const members = [home, ...variants];
  const games = members.reduce((s, c) => s + (c.gamesSampled ?? 0), 0);
  const avgPlace = round2(weighted(members, (c) => c.avgPlace, games));
  const pickRate = round2(members.reduce((s, c) => s + (c.pickRate ?? 0), 0));
  const placeHist = weightedHist(members, games);
  // The merged row is named after its real carry: when the biggest row's name leads with someone else, a member
  // named after the carry lends its name (VN2 14/12/2026: "Heartsteel Aphelios" was the Ahri-carry Heartsteel
  // comp, 11.3% of boards over three rows; owner: "sao đội này tỉ lệ cao nhất")
  const carry = rankCarries(home)[0]?.champId;
  const namer =
    carry && namedCarryId(home) !== carry
      ? [...variants].filter((v) => namedCarryId(v) === carry).sort((a, b) => (b.gamesSampled ?? 0) - (a.gamesSampled ?? 0))[0]
      : undefined;
  return {
    ...home,
    ...(namer ? { name: namer.name, nameEn: namer.nameEn } : {}),
    avgPlace,
    top4Rate: round1(weighted(members, (c) => c.top4Rate, games)),
    winRate: round1(weighted(members, (c) => c.winRate, games)),
    pickRate,
    gamesSampled: games,
    ...(placeHist ? { placeHist } : {}),
    lowSample: games < MIN_TRUSTED_GAMES,
    contested: pickRate >= 6.5 ? 'Cao' : pickRate >= 3.0 ? 'Trung bình' : 'Thấp',
    tier: rankTier(avgPlace, games),
    mergedIds: [...(home.mergedIds ?? []), ...variants.flatMap((v) => [v.id, ...(v.mergedIds ?? [])])],
  };
}

export function mergeArchetypeVariants(
  comps: MetaComp[],
  frames: readonly ArchetypeFrame[] | undefined,
  rankTier: (avgPlace: number, games: number) => TierRank,
  maxPlaceGap: number = MAX_VARIANT_PLACE_GAP
): MetaComp[] {
  if (!frames || frames.length === 0) return comps;
  // (frame, carry) → candidate comps, biggest sample first
  const groups = new Map<string, MetaComp[]>();
  for (const c of comps) {
    if (c.curated || c.consensusPick || !((c.gamesSampled ?? 0) > 0)) continue;
    const frame = bestFrame(compTokens(c), frames);
    const carry = rankCarries(c)[0]?.champId;
    if (frame < 0 || !carry) continue;
    const key = `${frame}|${carry}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  const foldedAway = new Set<string>();
  const replaced = new Map<string, MetaComp>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    members.sort((a, b) => (b.gamesSampled ?? 0) - (a.gamesSampled ?? 0));
    const [home, ...rest] = members;
    const homeTokens = compTokens(home);
    const variants = rest.filter(
      (m) => lineupOverlap(homeTokens, compTokens(m)) > 0 && Math.abs(m.avgPlace - home.avgPlace) <= maxPlaceGap
    );
    if (variants.length === 0) continue;
    for (const v of variants) foldedAway.add(v.id);
    replaced.set(home.id, foldInto(home, variants, rankTier));
  }
  if (foldedAway.size === 0) return comps;
  return comps.filter((c) => !foldedAway.has(c.id)).map((c) => replaced.get(c.id) ?? c);
}

/**
 * Two listed rows are one comp when the lineups they show are this alike: cosine of the two unit sets,
 * shared / sqrt(|a| × |b|). 7 of 9 shared ≈ 0.78; 6 of a 9 and an 8 ≈ 0.71; 6 of 9 and 9 = 0.67 stays apart.
 *
 * Owner 14/12/2026 ("sửa hết", after Qiyana 74% top 4): a comp is its units, the way MetaTFT clusters boards
 * (units, not who holds the items). Our seeds split one lineup by carry/items, so the losing boards of a comp
 * were listed apart and its own row read winners only. Re-assigning one day of our boards to MetaTFT's
 * clusters by units alone gave Beach Pop Ashe 4.24, Jhin Vladimir 4.33 (rows shown 3.85, 4.06); merging the
 * rows at this cosine gives 4.36 / 4.37 (GLOBAL), True Damage Senna MF 3.77 → 4.46 (MetaTFT 4.70–4.84).
 * 0.62–0.69 pairs on 14/12 were real other comps (Pentakill Rock Kayle ~ Pentakill Kayle, Senna ~ Amumu).
 *
 * Only 6 units shared (cosine below SAME_LINEUP_SURE_COSINE) is the same comp only with the same main carry:
 * the first version merged on 6 alone and chained Heartsteel Aphelios + Heartsteel Alune + Prodigy Malzahar
 * Braum into one VN2 row at 11.3% of boards (owner 14/12/2026: "sao đội này tỉ lệ cao nhất"); MetaTFT keeps
 * Heartsteel Ahri and Malzahar Braum apart. Senna MF ~ Senna Leona (both Senna) still merge.
 */
export const SAME_LINEUP_MIN_COSINE = 0.7;
/** 7 of 9 shared (≈ 0.78) and up: the same comp whoever carries */
export const SAME_LINEUP_SURE_COSINE = 0.75;

/**
 * Same main carry and the same item holders (units with ≥ 2 items) is one comp even when the itemless
 * frontline differs: the two "Cổ Phong Xayah" rows (VN2 15/12/2026) shared Xayah, Ngộ Không, Janna and
 * Lee Sin with their items and differed only in Leona/K'Sante vs Galio/Illaoi tanks (cosine 0.56), so the
 * Galio one was listed as "Cổ Phong Xayah Galio", named after a tank with no items (owner: "thấy giống thì
 * gộp đi"). Needs ≥ SAME_CORE_MIN_SHARED holders shared and a holder Jaccard ≥ SAME_CORE_MIN_JACCARD:
 * Jazz Jinx ~ Ionic Spark Jinx (2 of 5) and Ionic Spark Xayah ~ Cổ Phong Xayah (2 of 6) stay apart.
 */
export const SAME_CORE_MIN_SHARED = 3;
export const SAME_CORE_MIN_JACCARD = 0.75;

export function itemHolders(c: Pick<MetaComp, 'units'>): Set<string> {
  return new Set((c.units ?? []).filter((u) => (u.items?.length ?? 0) >= 2).map((u) => u.champId));
}

export function sameCoreHolders(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  let shared = 0;
  for (const id of a) if (b.has(id)) shared += 1;
  const union = a.size + b.size - shared;
  return shared >= SAME_CORE_MIN_SHARED && union > 0 && shared / union >= SAME_CORE_MIN_JACCARD;
}

export function lineupCosine(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const id of a) if (b.has(id)) shared += 1;
  return shared / Math.sqrt(a.size * b.size);
}

/**
 * Rows with the same lineup (SAME_LINEUP_MIN_COSINE) become one: the row with the most games keeps its id,
 * lineup and details, the numbers are the games-weighted total (boards of different rows are disjoint), the
 * others' ids go to mergedIds (old links still open the comp). No placement-gap limit: the gap between rows
 * of one lineup IS the winners/losers split this undoes. Owner-picked comps are left as they are.
 */
export function mergeSameLineupComps(
  comps: MetaComp[],
  rankTier: (avgPlace: number, games: number) => TierRank,
  minCosine: number = SAME_LINEUP_MIN_COSINE
): MetaComp[] {
  const lineup = (c: MetaComp) => new Set((c.units ?? []).map((u) => u.champId));
  const candidates = comps
    .filter((c) => !c.curated && (c.gamesSampled ?? 0) > 0 && (c.units?.length ?? 0) > 0)
    .sort((a, b) => (b.gamesSampled ?? 0) - (a.gamesSampled ?? 0));
  const homes: Array<{
    comp: MetaComp;
    units: Set<string>;
    holders: Set<string>;
    carry: string | undefined;
    variants: MetaComp[];
  }> = [];
  for (const c of candidates) {
    const units = lineup(c);
    const holders = itemHolders(c);
    const carry = rankCarries(c)[0]?.champId;
    let best: (typeof homes)[number] | undefined;
    let bestScore = 0;
    for (const h of homes) {
      const cos = lineupCosine(units, h.units);
      const sameCarry = !!carry && carry === h.carry;
      const sameLineup = cos >= minCosine && (cos >= SAME_LINEUP_SURE_COSINE || sameCarry);
      // Same item holders and carries: one comp with another frontline; a far placement is another comp.
      // The carry ranking may lead with a different holder of the same core (VN2 Đồ Tể Viego: Viego in the
      // Yasuo row, Briar in the Garen row, both holding 3 items in each): each carry holding items in the other is enough
      const carriesMatch = sameCarry || (!!carry && !!h.carry && h.holders.has(carry) && holders.has(h.carry));
      const sameCore =
        carriesMatch && sameCoreHolders(holders, h.holders) && Math.abs(c.avgPlace - h.comp.avgPlace) <= MAX_VARIANT_PLACE_GAP;
      if (!sameLineup && !sameCore) continue;
      // Lineup matches rank first, then core matches by how much of the lineup they still share
      const score = (sameLineup ? 1 : 0) + cos;
      if (score > bestScore) {
        best = h;
        bestScore = score;
      }
    }
    if (best) best.variants.push(c);
    else homes.push({ comp: c, units, holders, carry, variants: [] });
  }
  const replaced = new Map<string, MetaComp>();
  const foldedAway = new Set<string>();
  for (const h of homes) {
    if (h.variants.length === 0) continue;
    for (const v of h.variants) foldedAway.add(v.id);
    replaced.set(h.comp.id, foldInto(h.comp, h.variants, rankTier));
  }
  if (foldedAway.size === 0) return comps;
  return comps.filter((c) => !foldedAway.has(c.id)).map((c) => replaced.get(c.id) ?? c);
}

export function capRareTopTiers(comps: MetaComp[]): MetaComp[] {
  return comps.map((c) => {
    if ((c.tier !== 'S' && c.tier !== 'A') || c.consensusPick || !isRareComp(c)) return c;
    return { ...c, tier: 'B' as const };
  });
}

/**
 * Step 3 above. `placement` is the number the tier was cut on (meta-engine: shrunk average, blended with
 * the other sites where they list the comp); lower is better.
 */
export function fillTopTier(comps: MetaComp[], placement: (c: MetaComp) => number): MetaComp[] {
  const R = TOP_TIER_RULES;
  const top = comps.filter((c) => c.tier === 'S+' || c.tier === 'S').length;
  if (top >= R.minTop) return comps;
  const lift = new Set(
    comps
      .filter((c) => c.tier === 'A' && !c.curated && !c.lowSample && (c.gamesSampled ?? 0) >= R.minGames)
      .map((c) => ({ id: c.id, p: placement(c) }))
      .filter((x) => Number.isFinite(x.p) && x.p <= R.maxPlacement)
      .sort((a, b) => a.p - b.p)
      .slice(0, R.minTop - top)
      .map((x) => x.id)
  );
  if (lift.size === 0) return comps;
  return comps.map((c) => (lift.has(c.id) ? { ...c, tier: 'S' as const } : c));
}

/**
 * Step 4 above: after fillTopTier, refill A from the best B comps when it holds fewer than minA.
 * `placement` is the same number the tiers were cut on; lower is better.
 */
export function fillSecondTier(comps: MetaComp[], placement: (c: MetaComp) => number): MetaComp[] {
  const R = SECOND_TIER_RULES;
  const have = comps.filter((c) => c.tier === 'A').length;
  if (have >= R.minA) return comps;
  const lift = new Set(
    comps
      .filter((c) => c.tier === 'B' && !c.curated && !c.lowSample && (c.gamesSampled ?? 0) >= R.minGames && !isRareComp(c))
      .map((c) => ({ id: c.id, p: placement(c) }))
      .filter((x) => Number.isFinite(x.p) && x.p <= R.maxPlacement)
      .sort((a, b) => a.p - b.p)
      .slice(0, R.minA - have)
      .map((x) => x.id)
  );
  if (lift.size === 0) return comps;
  return comps.map((c) => (lift.has(c.id) ? { ...c, tier: 'A' as const } : c));
}
