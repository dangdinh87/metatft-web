/**
 * The lineup a comp row and comp page show, built from the comp's ranked boards.
 *
 * Archetype comps start from a hand-written template (positions, which units). Before this, the template's
 * items and stars were shown as-is, so a carry the template left empty (K/DA Neeko: Neeko, 150 of ~740 boards
 * on Jeweled Gauntlet + Power Gauntlet + Shojin) showed no items at all. Now every unit's items and stars come
 * from the boards, template units nobody plays are swapped for the units players actually field, and the
 * template only keeps its say on where units stand.
 */

export interface ObservedUnitStats {
  /** Boards (of this comp) the unit appears on */
  count: number;
  /** stars → boards */
  stars: Partial<Record<1 | 2 | 3, number>>;
  /** completed item id → boards the unit held it on */
  items: Map<string, number>;
  /** sorted full 3-item builds ("a+b+c") → boards; optional (older callers) */
  builds?: Map<string, number>;
  /** boards the unit held 2+ completed items on; optional (defaults to the item-count estimate) */
  itemized?: number;
  /** most common hex first */
  hexes: Array<{ row: number; col: number }>;
}

export interface LineupUnit {
  champId: string;
  row: number;
  col: number;
  stars: 1 | 2 | 3;
  items: string[];
  luxElement?: string;
}

/** A template unit seen on fewer of the comp's boards than this is replaced by a unit players field more */
export const TEMPLATE_KEEP_SHARE = 0.35;
/** An item is listed on a unit when the unit holds it on at least this share of the boards it appears on */
export const ITEM_HOLD_SHARE = 0.25;
/** A unit is an item holder when it holds 2+ completed items on at least this share of its boards */
export const ITEM_HOLDER_SHARE = 0.4;
/** Item holders shown per lineup (the big sites show 3–5) */
export const MAX_ITEM_HOLDERS = 5;
/** A unit is listed at 3★ when it is 3★ on at least this share of its boards */
export const THREE_STAR_SHARE = 0.4;

/**
 * Items a unit carries in this comp: its most common full 3-item build when that build is a real pattern
 * (≥ 10% of the boards it is itemized on), otherwise up to three items each held on ≥ ITEM_HOLD_SHARE of
 * its boards. A unit that is rarely itemized gets none (see isItemHolder).
 */
export function observedUnitItems(stats: ObservedUnitStats): string[] {
  const itemized = stats.itemized ?? stats.count;
  const topBuild = [...(stats.builds ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (topBuild && topBuild[1] >= Math.max(2, Math.ceil(itemized * 0.1))) {
    // most held first inside the build, so the icon order matches the single-item ranking
    return topBuild[0].split('+').sort((a, b) => (stats.items.get(b) ?? 0) - (stats.items.get(a) ?? 0) || a.localeCompare(b));
  }
  const min = Math.max(2, Math.ceil(stats.count * ITEM_HOLD_SHARE));
  return [...stats.items.entries()]
    .filter(([, n]) => n >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([id]) => id);
}

/** Holds 2+ completed items on ≥ ITEM_HOLDER_SHARE of its boards */
export function isItemHolder(stats: ObservedUnitStats): boolean {
  if (stats.itemized === undefined) return true;
  return stats.count > 0 && stats.itemized / stats.count >= ITEM_HOLDER_SHARE;
}

export function observedUnitStars(stats: ObservedUnitStats): 1 | 2 | 3 {
  const n = Math.max(1, stats.count);
  if ((stats.stars[3] ?? 0) / n >= THREE_STAR_SHARE) return 3;
  // 1★ only when most boards really end with it (a 5-cost bought late); otherwise the usual 2★
  if ((stats.stars[1] ?? 0) / n > 0.5) return 1;
  return 2;
}

/** Median number of (non-summon) units on the comp's final boards, clamped to a playable 6–10 */
export function medianBoardSize(sizes: number[]): number {
  if (sizes.length === 0) return 8;
  const s = [...sizes].sort((a, b) => a - b);
  const mid = s[Math.floor(s.length / 2)];
  return Math.min(10, Math.max(6, mid));
}

/**
 * Template positions + observed units, items and stars.
 * - Template units seen on ≥ TEMPLATE_KEEP_SHARE of the boards stay (in template order, at template hexes).
 * - The rest of the slots (up to the median board size) go to the most played other units, at their most
 *   common free hex.
 * - Without boards (`totalBoards` 0) the template comes back unchanged.
 */
export function buildObservedLineup(
  template: ReadonlyArray<LineupUnit>,
  stats: ReadonlyMap<string, ObservedUnitStats>,
  totalBoards: number,
  boardSize: number,
  /** Units the comp is named after ("Pentakill Rock Kayle" → Kayle): always kept while seen at all */
  namedUnits: ReadonlySet<string> = new Set()
): LineupUnit[] {
  if (totalBoards <= 0 || stats.size === 0) return template.map((u) => ({ ...u, items: [...u.items] }));

  const share = (id: string) => (stats.get(id)?.count ?? 0) / totalBoards;
  const kept = template.filter(
    (u) => share(u.champId) >= TEMPLATE_KEEP_SHARE || (namedUnits.has(u.champId) && share(u.champId) > 0)
  );
  const size = Math.max(boardSize, kept.length);
  const chosen = new Set(kept.map((u) => u.champId));
  const extra = [...stats.entries()]
    .filter(([id]) => !chosen.has(id))
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .slice(0, Math.max(0, size - kept.length))
    // a filler must itself be a regular on the comp's boards, not a one-off
    .filter(([, st]) => st.count / totalBoards >= 0.2);

  const used = new Set<string>();
  const out: LineupUnit[] = [];
  for (const u of kept) {
    used.add(`${u.row}:${u.col}`);
    const st = stats.get(u.champId)!;
    out.push({
      champId: u.champId,
      row: u.row,
      col: u.col,
      stars: observedUnitStars(st),
      items: observedUnitItems(st),
      ...(u.luxElement ? { luxElement: u.luxElement } : {}),
    });
  }
  for (const [champId, st] of extra) {
    let spot = st.hexes.find((h) => !used.has(`${h.row}:${h.col}`));
    if (!spot) {
      // every observed hex is taken: first free cell, back row first (carries)
      for (let r = 3; r >= 0 && !spot; r--) {
        for (let c = 0; c < 7 && !spot; c++) if (!used.has(`${r}:${c}`)) spot = { row: r, col: c };
      }
    }
    if (!spot) break;
    used.add(`${spot.row}:${spot.col}`);
    out.push({ champId, row: spot.row, col: spot.col, stars: observedUnitStars(st), items: observedUnitItems(st) });
  }
  // Items only on the real item holders, at most MAX_ITEM_HOLDERS (most itemized first)
  const holders = new Set(
    out
      // a lone spare item is not a build (the big sites never show one either)
      .filter((u) => u.items.length >= 2 && isItemHolder(stats.get(u.champId)!))
      .sort((a, b) => (stats.get(b.champId)!.itemized ?? 0) - (stats.get(a.champId)!.itemized ?? 0))
      .slice(0, MAX_ITEM_HOLDERS)
      .map((u) => u.champId)
  );
  return out.map((u) => (holders.has(u.champId) ? u : { ...u, items: [] }));
}
