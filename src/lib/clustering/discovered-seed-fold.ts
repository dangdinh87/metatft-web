/**
 * Discovered clusters that are a seeded comp in all but name (meta-engine discovery loop).
 *
 * Boards that match no seeded comp (META_COMPS) get a "live-<top trait>-<carry>" cluster; clusters with nearly the
 * same typical lineup are grouped and, when big enough, listed as a comp of their own. A group whose shown lineup
 * (a full board, built from its boards) is a seeded comp's shown lineup but for at most one unit IS that comp, played with the items elsewhere or rolled
 * short: its boards count in the seeded comp's numbers and it is not listed apart.
 *
 * Why it is needed: a seed signature matches finished boards best (full items on the carries, level 9), so
 * the losing boards of the same comp miss it and land in "live-…" clusters. The seed's numbers then read
 * winners only (D1 14/12: Qiyana boards in the seed cluster 2.96, the same units outside it 4.61).
 *
 * Owner 14/12/2026 ("tỉ lệ 75% là quá sai"): Ngoại Đạo Qiyana Graves showed 3.44 / 72% top 4 (S+) because the
 * boards of the same nine units that missed its seed signature were listed apart as "Renegade Qiyana Evelynn"
 * (5.05, D). Together: 4.26 / 55% top 4; MetaTFT, same units: 4.39 / 52%.
 * Threshold 7 of 9, not 8 of 9: the last two slots of a shown lineup are flex picks that change between rebuilds
 * (prod 14/12 18:16: Qiyana seed showed Pyke + Zac, the Evelynn group K'Sante + Samira, 7 of 9 shared, so 0.85
 * folded nothing and the seed kept 3.35 / 74%). Same bar as two discovered groups merging (DISCOVERED_MERGE_OVERLAP).
 * Three units apart (6 of 9) is another comp and stays listed.
 *
 * Or: the same units at the same rates, whatever the last shown slots (presence cosine ≥ 0.9). Owner 15/12/2026
 * ("số này sai quá", Qiyana VN2 3.40 / 73.8%): the shown lineups had drifted to 6 of 9 (seed Pyke + Zac + Alistar,
 * the Evelynn group Kennen + K'Sante + Samira), while every unit sat on the same share of both comps' boards
 * (Qiyana, Evelynn, Gragas, Ekko ~100%, Kennen ~80%, K'Sante ~60%): presence cosine 0.95. Any two different comps
 * on prod 15/12 stayed ≤ 0.83 (Heartsteel Ahri / Phi Thường Malzahar), so 0.9 keeps them apart.
 */

import type { UnitPresence } from '../../types/tft';

type PresenceOf = { coreUnits?: UnitPresence[]; flexUnits?: UnitPresence[]; optionUnits?: UnitPresence[] };

/** Share of boards (0–1) each unit sits on, from a comp's core / flex / option lists */
export function presenceVector(c: PresenceOf): Map<string, number> {
  const v = new Map<string, number>();
  for (const list of [c.coreUnits, c.flexUnits, c.optionUnits]) {
    for (const u of list ?? []) v.set(u.champId, Math.max(v.get(u.champId) ?? 0, u.share / 100));
  }
  return v;
}

/** Cosine of two presence vectors (1 = the same units on the same share of boards, 0 = none or no data) */
export function presenceCosine(a: ReadonlyMap<string, number>, b: ReadonlyMap<string, number>): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [id, x] of a) {
    na += x * x;
    const y = b.get(id);
    if (y !== undefined) dot += x * y;
  }
  for (const y of b.values()) nb += y * y;
  return na > 0 && nb > 0 ? dot / Math.sqrt(na * nb) : 0;
}

/** Same units on the same share of boards: the same comp even when the shown lineups drifted apart */
export const SAME_PRESENCE_COSINE = 0.9;

/** Share of the larger lineup two lineups have in common (1 = same units) */
export function lineupOverlap(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  let shared = 0;
  for (const id of a) if (b.has(id)) shared += 1;
  return shared / Math.max(1, a.size, b.size);
}

/** 7 of 9 units (or 6 of 8) in common */
export const DISCOVERED_INTO_SEED_OVERLAP = 0.75;

/** The seeded comp a discovered group's typical lineup belongs to (closest one), or undefined */
export function seedOfDiscoveredLineup(
  lineup: ReadonlySet<string>,
  seeds: ReadonlyArray<{ id: string; lineup: ReadonlySet<string>; presence?: ReadonlyMap<string, number> }>,
  minOverlap: number = DISCOVERED_INTO_SEED_OVERLAP,
  presence?: ReadonlyMap<string, number>
): string | undefined {
  let best: string | undefined;
  let bestOverlap = 0;
  for (const s of seeds) {
    const shown = lineupOverlap(s.lineup, lineup);
    const samePresence = !!presence && !!s.presence && presenceCosine(s.presence, presence) >= SAME_PRESENCE_COSINE;
    // A presence match ranks as a full lineup match, so it wins over a looser 7-of-9 seed
    const o = samePresence ? Math.max(shown, 1) : shown;
    if (o >= minOverlap && o > bestOverlap) {
      best = s.id;
      bestOverlap = o;
    }
  }
  return best;
}
