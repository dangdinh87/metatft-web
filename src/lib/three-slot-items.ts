/**
 * Thief's Gloves fill all three slots of a unit and hand it two random items each round. Riot's match data lists
 * those two next to the gloves, so a unit wearing them reads "gloves + 2 items": a build nobody can make. 28/12/2026:
 * 13 of 31 VN2 comps showed one (Pentakill Kayle's Locke with Blue Buff + Runaan's), and the random items counted as
 * items players chose for the champion.
 *
 * One rule for every item count: a unit wearing them holds the gloves and nothing else, and that is a full build.
 */
export const THREE_SLOT_ITEM_IDS: ReadonlySet<string> = new Set(['TFT_Item_ThiefsGloves', 'DA_ThiefsGloves', 'DA_ThiefsGlovesRadiant']);

/** The items a player chose for the unit: just the gloves when it wears them, otherwise the items as they are */
export function chosenItems(items: readonly string[]): string[] {
  const gloves = items.find((id) => THREE_SLOT_ITEM_IDS.has(id));
  return gloves ? [gloves] : [...items];
}

/** Every slot taken: three items, or the gloves */
export function isFullBuild(items: readonly string[]): boolean {
  return items.length >= 3 || items.some((id) => THREE_SLOT_ITEM_IDS.has(id));
}

/** Slots the items take (0–3) */
export function slotsTaken(items: readonly string[]): number {
  return isFullBuild(items) ? 3 : items.length;
}

/**
 * A unit's most played builds, `max` of them, plus Thief's Gloves when it wears them. The gloves are kept on top of
 * the others: the main carry is ranked on the games of these builds, and a gloves row taking one of the places made
 * Yasuo lose his own comp to Senna (GLOBAL True Damage Yasuo, 28/12/2026). `builds` is sorted, most played first.
 */
export function topBuilds<T extends { items: readonly string[] }>(builds: readonly T[], max: number): T[] {
  const isGloves = (b: T) => b.items.some((id) => THREE_SLOT_ITEM_IDS.has(id));
  const gloves = builds.find(isGloves);
  const kept = new Set(builds.filter((b) => !isGloves(b)).slice(0, max));
  return builds.filter((b) => b === gloves || kept.has(b));
}
