/**
 * Hero Augment units that turn ranged, kept in the back row.
 *
 * Riot's match data has no board positions: every board is placed by a heuristic that reads the unit's base
 * attack range (range ≥ 3 → back row, melee → front). Olaf is a melee tank in his base kit, but his Hero Augment
 * "Axe Crescendo" (Rìu Khúc Tột Đỉnh) makes the strongest Olaf "a ranged Attack Marksman". The heuristic put that
 * marksman Olaf in the front row of `live-hero-olaf` (owner 27/12/2026: "Olaf xạ thủ sao đứng trước ?").
 *
 * The match data has no augments either, so the augment is read off the items, the same way as
 * hero-augment.ts: the unit at 2★ or more holding two damage items is played off its Hero Augment.
 *
 * Pure (no imports) so the worker, the clustering code, the client and the node tests share it.
 */

/**
 * Units whose Hero Augment makes them ranged (`<unit>_HeroAugment` descEn says "becomes a ranged …").
 * Set 19: only Olaf. scripts/test-ranged-hero-positioning.ts checks this list against tft-set19.json.
 */
export const RANGED_HERO_UNIT_IDS: ReadonlySet<string> = new Set(['DA_Olaf19']);

/** The back row of the site's board (the heuristic puts range ≥ 3 units on row 3) */
export const BACK_ROW = 3;
const COLS = 7;

/** Attack range a ranged unit gets in the placement heuristic */
export const RANGED_HERO_RANGE = 4;

export interface RangedHeroUnit {
  champId: string;
  row: number;
  col: number;
  stars?: number;
  items?: readonly string[];
}

/**
 * True when this unit is played as its ranged Hero Augment form: a listed unit holding two or more damage items
 * (`isDamage` = hero-augment.ts isDamageItem; passed in to keep this file import-free), not a 1★ placeholder.
 */
export function isRangedHero(
  u: Pick<RangedHeroUnit, 'champId' | 'stars' | 'items'>,
  isDamage: (itemId: string) => boolean
): boolean {
  if (!RANGED_HERO_UNIT_IDS.has(u.champId)) return false;
  if (u.stars != null && u.stars < 2) return false;
  return (u.items ?? []).filter(isDamage).length >= 2;
}

/**
 * Move every ranged hero standing in front of the back row onto it, changing as little as possible:
 * 1. the nearest free back-row hex, corners first (a carry sits in a corner);
 * 2. else (full back row) swap places with the back-row unit holding the fewest items.
 * A board that is already fine comes back unchanged (same objects, same order).
 */
export function keepRangedHeroesBack<T extends RangedHeroUnit>(
  units: ReadonlyArray<T>,
  isDamage: (itemId: string) => boolean
): T[] {
  const out = [...units];
  for (let i = 0; i < out.length; i++) {
    const hero = out[i];
    if (hero.row >= BACK_ROW || !isRangedHero(hero, isDamage)) continue;
    const taken = new Set(out.filter((_, j) => j !== i).map((u) => `${u.row}:${u.col}`));
    // Corners first, then the hex nearest the hero's column
    const cols = Array.from({ length: COLS }, (_, c) => c).sort((a, b) => {
      const corner = (c: number) => (c === 0 || c === COLS - 1 ? 0 : 1);
      return corner(a) - corner(b) || Math.abs(a - hero.col) - Math.abs(b - hero.col) || b - a;
    });
    const free = cols.find((c) => !taken.has(`${BACK_ROW}:${c}`));
    if (free != null) {
      out[i] = { ...hero, row: BACK_ROW, col: free };
      continue;
    }
    // Full back row: trade places with the back-row unit that matters least (fewest items, never another ranged hero)
    let swap = -1;
    for (let j = 0; j < out.length; j++) {
      const o = out[j];
      if (j === i || o.row !== BACK_ROW || isRangedHero(o, isDamage)) continue;
      if (swap < 0 || (o.items?.length ?? 0) < (out[swap].items?.length ?? 0)) swap = j;
    }
    if (swap < 0) continue;
    const other = out[swap];
    out[swap] = { ...other, row: hero.row, col: hero.col };
    out[i] = { ...hero, row: other.row, col: other.col };
  }
  return out;
}
