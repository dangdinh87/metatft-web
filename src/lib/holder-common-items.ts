/**
 * A holder's most held items one by one, for when no single 3-item build is common.
 *
 * "Hay dùng nhất" showed the most played exact build. Tanks and flex carries swap one item game to game, so their
 * most played build can sit on 2% of games (Vệ Sĩ Jax VN2 20/12: Nasus "Hay dùng nhất · 2% số ván" while
 * Redemption, Warmog's and Crownguard each sat on ~35%): 54 holders on GLOBAL read "most played" next to a share
 * under 10%. Below SPREAD_BUILD_SHARE the panel lists the items the holder carries most instead (what MetaTFT's
 * unit item view does), each with the share of the comp's games it is on that unit.
 *
 * Pure (Node tests run it): takes the comp's itemDeltas rows (with per-holder games) and the analysed boards.
 */

/** The most played build is shown as a build only from this share (%) of the comp's games */
export const SPREAD_BUILD_SHARE = 10;
/** An item makes the list from this share (%) of the comp's games on that unit */
export const COMMON_ITEM_MIN_SHARE = 10;
const COMMON_ITEMS_SHOWN = 3;

export interface HolderItemRow {
  itemId: string;
  holders?: ReadonlyArray<{ champId: string; games: number }>;
}

export interface CommonHolderItem {
  itemId: string;
  /** % of the comp's analysed games with this item on the unit */
  pct: number;
}

export function commonHolderItems(
  rows: readonly HolderItemRow[] | undefined,
  champId: string,
  boards: number
): CommonHolderItem[] {
  if (!rows?.length || boards <= 0) return [];
  return rows
    .map((r) => ({ itemId: r.itemId, pct: ((r.holders?.find((h) => h.champId === champId)?.games ?? 0) / boards) * 100 }))
    .filter((x) => x.pct >= COMMON_ITEM_MIN_SHARE)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, COMMON_ITEMS_SHOWN);
}

/** The holder's top build is too rare to call "most played", and its single items say more (≥ 2 of them) */
export function showCommonItemsInstead(popularBuildShare: number, common: readonly CommonHolderItem[]): boolean {
  return popularBuildShare < SPREAD_BUILD_SHARE && common.length >= 2;
}

/** "34–37%" / "37%": the shares of the listed items, rounded, as one range */
export function shareRange(common: readonly CommonHolderItem[]): string {
  const vals = common.map((c) => Math.round(c.pct));
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return lo === hi ? `${hi}` : `${lo}–${hi}`;
}

/** Swap suggestions shown per holder */
export const SWAPS_SHOWN = 4;

/**
 * The swaps worth showing next to a holder's items: none of the items already in its cell, at most SWAPS_SHOWN.
 * The suggestions only knew the lineup's own items, so "Thay được" listed the very items of "Món hay cầm nhất"
 * above it (Gragas, 27/12/2026). `shownIds` are canonical ids; the caller passes more candidates than it shows.
 */
export function swapsNotShown<T extends { apiName: string }>(candidates: readonly T[], shownIds: Iterable<string>): T[] {
  const shown = new Set(shownIds);
  return candidates.filter((it) => !shown.has(it.apiName)).slice(0, SWAPS_SHOWN);
}
