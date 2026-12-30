/**
 * Tier-list clean-up at read time, from the daily public tier-list snapshot (daily-splus-job):
 *
 * 1. mergeArchetypeVariants — our clustering splits one comp into many variants (11 "Ionic Spark"
 *    rows on 09/12/2026, each a slightly different final board). TFT Academy's comp list (pro-written,
 *    one entry per real archetype) is the frame: comps of ours that map to the same Academy comp AND
 *    have the same real carry AND share ≥ 60% of their lineup are one comp, however far apart their
 *    average placements sit (see mergeArchetypeVariants). The variant with the most games keeps its id,
 *    lineup, items and guide; the headline numbers become the games-weighted average of all of them
 *    (exact: variants are disjoint sets of boards). Academy alone over-merges (Heartsteel Ahri ↔ Malzahar
 *    Braum, Rock Vayne ↔ Illbeats Draven): the carry check stops that.
 *    Only Academy's lineups are used, as a grouping key — none of their text, tiers or boards is shown.
 *    mergeSameLineupComps then folds rows that show the same units, or the same units at the same rates
 *    with the same carry, whatever the frames say.
 *
 * 2. capRareTopTiers — a thin comp's average placement is flattering: only players already winning get
 *    to finish its board (Malzahar Leona: S on 0.32% of boards). S / A need ≥ RARE_TIER_RULES.minPickTop
 *    (1%) of boards; otherwise the comp drops to B. The tier list lists comps from minPick (0.5%) and
 *    sorts the rest after the played ones (MetaCompsPage). Other sites' votes no longer lift a rare comp:
 *    the letter is our numbers only (owner 14/12/2026, "sếp lung tung khó hiểu").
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
import { slotsTaken } from '../three-slot-items';
import type { MetaComp, TierRank } from '../../types/tft';
import { rankCarries } from '../clustering/comp-real-carry';
import { namedCarryId } from '../clustering/comp-named-carry';
import { compTokens, lineupOverlap } from './consensus-splus-scoring';
import { presenceCosine, presenceVector } from '../clustering/discovered-seed-fold';
import { isRareComp, RARE_TIER_RULES } from './rare-comp';
import { heroFoldKey } from '../hero-comp-id';
import { keptApart } from '../clustering/comps-kept-apart';

/** One external archetype (an Academy comp): its title (debugging only) and champion tokens */
export interface ArchetypeFrame {
  title: string;
  units: string[];
  /** The guide's final board (token → hex index 0–27), see reference-board.ts */
  board?: Record<string, number>;
}

export { RARE_TIER_RULES, isRareComp } from './rare-comp';

/**
 * No placement-gap bound on folding variants of one comp (same frame or lineup, same real carry). From 12/12
 * to 19/12/2026 a variant more than 1 place away was kept apart as "another comp or a pile of half-built boards";
 * that is exactly the winners / losers split this merge exists to undo. The boards of one comp that finished
 * (Baron on board, three items on the carry) match the seed and read 3.7–3.9; the ones rolled short land in a
 * row of their own at 4.9–5.9, and the bound listed them as two comps: GLOBAL 19/12 "Phi Thường Malzahar Ahri"
 * S 3.74 / 62% top 4 (0.76% of boards) next to "Heartsteel Ahri" D 4.93 (1.9%), the same units MetaTFT counts
 * as one cluster at 4.42; together 4.60. VN2 the same day: True Damage Senna 4.16 S with its 5.17 and 5.95 rows
 * apart (MetaTFT 4.46 / 5.18), together 4.34. Replaying both stored lists against MetaTFT's clusters
 * (scripts/audit-merge-vs-metatft.ts) the bound changed the games-weighted gap by ≤ 0.002 either way — the
 * rest of that gap is data, not grouping — while it alone kept an S row above 60% top 4 that MetaTFT puts at
 * 51%. The 12/12 counter-examples (Qiyana 3.63 → 4.27, Jhin 3.90 → 4.24, Senna 5.10 → 4.56) all moved toward
 * MetaTFT's numbers too; Beach Pop Ashe 4.19 → 4.41 (MetaTFT 4.12) is the one that did not.
 * The bound stays a parameter (maxPlaceGap / corePlaceGap) so the audit script can replay the old rule.
 */
const NO_PLACE_GAP = Number.POSITIVE_INFINITY;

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
  maxPlaceGap: number = NO_PLACE_GAP
): MetaComp[] {
  if (!frames || frames.length === 0) return comps;
  // (frame, carry) → candidate comps, biggest sample first
  const groups = new Map<string, MetaComp[]>();
  for (const c of comps) {
    if (c.curated || c.consensusPick || !((c.gamesSampled ?? 0) > 0)) continue;
    const frame = bestFrame(compTokens(c), frames);
    const carry = rankCarries(c)[0]?.champId;
    if (frame < 0 || !carry) continue;
    // A Hero Augment comp is never a variant of a trait comp with the same carry (Ionic Spark Annie)
    const key = `${frame}|${carry}|${heroFoldKey(c)}`;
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
      (m) => !keptApart(home.id, m.id) && lineupOverlap(homeTokens, compTokens(m)) > 0 && Math.abs(m.avgPlace - home.avgPlace) <= maxPlaceGap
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
 * Same main carry and the same item holders (units with ≥ 2 items, or Thief's Gloves) is one comp even when the itemless
 * frontline differs: the two "Cổ Phong Xayah" rows (VN2 15/12/2026) shared Xayah, Ngộ Không, Janna and
 * Lee Sin with their items and differed only in Leona/K'Sante vs Galio/Illaoi tanks (cosine 0.56), so the
 * Galio one was listed as "Cổ Phong Xayah Galio", named after a tank with no items (owner: "thấy giống thì
 * gộp đi"). Needs ≥ SAME_CORE_MIN_SHARED holders shared and a holder Jaccard ≥ SAME_CORE_MIN_JACCARD:
 * Jazz Jinx ~ Ionic Spark Jinx (2 of 5) and Ionic Spark Xayah ~ Cổ Phong Xayah (2 of 6) stay apart.
 * Rows of different comps with the same carry sit lower on the presence cosine too (19/12/2026: Cổ Điển Jhin
 * ~ Cổ Điển Jhin Thresh 0.74, Dũng Sĩ Vayne ~ Rock Vayne 0.81–0.85, the Vayne pair already one row on lineup).
 */
/**
 * Same real carry and the same units on the same share of boards (presence cosine, discovered-seed-fold.ts) is one
 * comp even when the shown lineups drifted apart: the shown board's last slots are flex picks that change between
 * rebuilds, so a lineup cosine alone merged VN2's Phi Thường Malzahar Leona (3.93) into Phi Thường Malzahar (4.83)
 * at the 11:17 rebuild of 19/12/2026 (cosine exactly 0.75) and listed them apart (S 3.75 / C 4.90) at the one
 * before. Pairs of different comps with the same carry sit lower (VN2/GLOBAL 19/12: Jhin ~ Jhin Thresh 0.74,
 * Dũng Sĩ Vayne ~ Rock Vayne 0.81–0.85 — those already merge on lineup); 1.01 turns the rule off.
 */
export const SAME_CARRY_PRESENCE_COSINE = 0.85;
export const SAME_CORE_MIN_SHARED = 3;
export const SAME_CORE_MIN_JACCARD = 0.75;

export function itemHolders(c: Pick<MetaComp, 'units'>): Set<string> {
  return new Set((c.units ?? []).filter((u) => slotsTaken(u.items ?? []) >= 2).map((u) => u.champId));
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
 * Rows with the same lineup (SAME_LINEUP_MIN_COSINE), the same units at the same rates with the same carry
 * (SAME_CARRY_PRESENCE_COSINE) or the same carry and item holders become one: the row with the most games keeps
 * its id, lineup and details, the numbers are the games-weighted total (boards of different rows are disjoint),
 * the others' ids go to mergedIds (old links still open the comp). No placement-gap limit on any path: the gap
 * between rows of one comp IS the winners/losers split this undoes. Owner-picked comps are left as they are.
 */
export function mergeSameLineupComps(
  comps: MetaComp[],
  rankTier: (avgPlace: number, games: number) => TierRank,
  minCosine: number = SAME_LINEUP_MIN_COSINE,
  corePlaceGap: number = NO_PLACE_GAP,
  minPresence: number = SAME_CARRY_PRESENCE_COSINE
): MetaComp[] {
  const lineup = (c: MetaComp) => new Set((c.units ?? []).map((u) => u.champId));
  const candidates = comps
    .filter((c) => !c.curated && (c.gamesSampled ?? 0) > 0 && (c.units?.length ?? 0) > 0)
    .sort((a, b) => (b.gamesSampled ?? 0) - (a.gamesSampled ?? 0));
  const homes: Array<{
    comp: MetaComp;
    units: Set<string>;
    holders: Set<string>;
    presence: Map<string, number>;
    carry: string | undefined;
    variants: MetaComp[];
  }> = [];
  for (const c of candidates) {
    const units = lineup(c);
    const holders = itemHolders(c);
    const presence = presenceVector(c);
    const carry = rankCarries(c)[0]?.champId;
    let best: (typeof homes)[number] | undefined;
    let bestScore = 0;
    for (const h of homes) {
      if (heroFoldKey(c) !== heroFoldKey(h.comp)) continue;
      if ([h.comp, ...h.variants].some((m) => [m.id, ...(m.mergedIds ?? [])].some((id) => keptApart(id, c.id)))) continue;
      const cos = lineupCosine(units, h.units);
      const sameCarry = !!carry && carry === h.carry;
      // Or the same units on the same share of boards, whatever the last shown slots (they drift between rebuilds)
      const sameLineup =
        (cos >= minCosine && (cos >= SAME_LINEUP_SURE_COSINE || sameCarry)) ||
        (sameCarry && presenceCosine(presence, h.presence) >= minPresence);
      // Same item holders and carries: one comp with another frontline (any placement: see NO_PLACE_GAP).
      // The carry ranking may lead with a different holder of the same core (VN2 Đồ Tể Viego: Viego in the
      // Yasuo row, Briar in the Garen row, both holding 3 items in each): each carry holding items in the other is enough
      const carriesMatch = sameCarry || (!!carry && !!h.carry && h.holders.has(carry) && holders.has(h.carry));
      const sameCore =
        carriesMatch && sameCoreHolders(holders, h.holders) && Math.abs(c.avgPlace - h.comp.avgPlace) <= corePlaceGap;
      if (!sameLineup && !sameCore) continue;
      // Lineup matches rank first, then core matches by how much of the lineup they still share
      const score = (sameLineup ? 1 : 0) + cos;
      if (score > bestScore) {
        best = h;
        bestScore = score;
      }
    }
    if (best) best.variants.push(c);
    else homes.push({ comp: c, units, holders, presence, carry, variants: [] });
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

export function capRareTopTiers(comps: MetaComp[], minPick: number = RARE_TIER_RULES.minPickTop): MetaComp[] {
  return comps.map((c) => {
    if ((c.tier !== 'S' && c.tier !== 'A') || c.consensusPick || !isRareComp(c, minPick)) return c;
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
 * Step 4 above: after fillTopTier, refill A from the best B comps when it holds fewer than minA — never a comp
 * under the S / A pick floor (step 2 put it in B on purpose). `placement` is the same number the tiers were
 * cut on; lower is better.
 */
export function fillSecondTier(
  comps: MetaComp[],
  placement: (c: MetaComp) => number,
  rareMinPick: number = RARE_TIER_RULES.minPickTop
): MetaComp[] {
  const R = SECOND_TIER_RULES;
  const have = comps.filter((c) => c.tier === 'A').length;
  if (have >= R.minA) return comps;
  const lift = new Set(
    comps
      .filter((c) => c.tier === 'B' && !c.curated && !c.lowSample && (c.gamesSampled ?? 0) >= R.minGames && !isRareComp(c, rareMinPick))
      .map((c) => ({ id: c.id, p: placement(c) }))
      .filter((x) => Number.isFinite(x.p) && x.p <= R.maxPlacement)
      .sort((a, b) => a.p - b.p)
      .slice(0, R.minA - have)
      .map((x) => x.id)
  );
  if (lift.size === 0) return comps;
  return comps.map((c) => (lift.has(c.id) ? { ...c, tier: 'A' as const } : c));
}
