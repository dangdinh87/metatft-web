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
 */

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
  seeds: ReadonlyArray<{ id: string; lineup: ReadonlySet<string> }>,
  minOverlap: number = DISCOVERED_INTO_SEED_OVERLAP
): string | undefined {
  let best: string | undefined;
  let bestOverlap = 0;
  for (const s of seeds) {
    const o = lineupOverlap(s.lineup, lineup);
    if (o >= minOverlap && o > bestOverlap) {
      best = s.id;
      bestOverlap = o;
    }
  }
  return best;
}
