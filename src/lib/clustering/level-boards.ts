/**
 * "Cấp 8 · 38,8%" + the boards players actually end on at that level, each with its avg place — the part
 * of MetaTFT's comp view that makes it easy to read. Built from a comp's ranked boards at rebuild time.
 *
 * Stored compactly (champion ids + stars only): the client places the units with the comp's own lineup
 * positions and items, so the comps payload grows by a few KB, not by full boards.
 */

export interface LevelBoardVariant {
  /** Champion ids, most played first */
  units: string[];
  /** Stars per unit, same order */
  stars: Array<1 | 2 | 3>;
  games: number;
  avgPlace: number;
  /** % of the comp's analysed boards with exactly this lineup (same sample as `games`; the comp's
   *  gamesSampled is the recency-weighted total of the whole set, a different, larger base) */
  share?: number;
}

export interface LevelBoardStat {
  level: number;
  /** % of the comp's boards that ended at this level */
  share: number;
  games: number;
  avgPlace: number;
  /**
   * Most common exact lineups at this level (≥ MIN_VARIANT_GAMES boards), most played first. (They were
   * re-sorted by avg place, and the UI took the first as the reference board: Pentakill Rock Kayle at
   * Lv 9 showed a 55-game board without Kayle and hid the 180-game one with him; audit 10/12/2026 P2-5.)
   */
  variants: LevelBoardVariant[];
}

export interface LevelBoardInput {
  level: number;
  placement: number;
  units: Array<{ champId: string; stars: number; isSummon?: boolean }>;
}

/** A level is listed once this share of the comp's boards end there */
export const MIN_LEVEL_SHARE = 5;
/**
 * Early levels (5–6): real boards of games that ended there, listed from a smaller share but never on a handful.
 * Owner 15/12/2026 ("bàn cờ thật cấp 5–7"): the guessed "Đầu trận" rows went on 13/12; these are boards players
 * really had. On 19k stored boards reroll comps end at 6 on ~13% (Jax, K/DA Neeko); fast comps almost never do
 * (their early deaths don't look like the comp), so they get no early tab rather than a made-up one.
 */
export const EARLY_MIN_LEVEL = 5;
export const MIN_EARLY_LEVEL_SHARE = 2;
export const MIN_EARLY_LEVEL_GAMES = 10;
/** A lineup needs this many boards before it is shown as a variant with its own avg place */
export const MIN_VARIANT_GAMES = 3;
export const MAX_VARIANTS_PER_LEVEL = 2;

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * `namedUnits`: units the comp is named after. When none of a level's most played lineups has all of them,
 * the most played lineup that does takes the last (or a free) slot, so the level shows a board of this comp.
 */
export function computeLevelBoards(
  boards: ReadonlyArray<LevelBoardInput>,
  namedUnits: ReadonlySet<string> = new Set()
): LevelBoardStat[] {
  if (boards.length === 0) return [];
  const byLevel = new Map<number, LevelBoardInput[]>();
  for (const b of boards) {
    // Below level 5 a board is too thin to tell anything about the comp
    if (b.level < EARLY_MIN_LEVEL) continue;
    const lv = Math.min(10, b.level);
    const arr = byLevel.get(lv) ?? [];
    arr.push(b);
    byLevel.set(lv, arr);
  }

  const out: LevelBoardStat[] = [];
  for (const [level, list] of byLevel) {
    const share = (list.length / boards.length) * 100;
    if (level < 7 ? share < MIN_EARLY_LEVEL_SHARE || list.length < MIN_EARLY_LEVEL_GAMES : share < MIN_LEVEL_SHARE) continue;

    // Unit frequency at this level orders each lineup (most played first) and breaks ties
    const freq = new Map<string, number>();
    for (const b of list) for (const u of b.units) if (!u.isSummon) freq.set(u.champId, (freq.get(u.champId) ?? 0) + 1);

    const lineups = new Map<string, { units: string[]; places: number[]; stars: Map<string, number[]> }>();
    for (const b of list) {
      const ids = [...new Set(b.units.filter((u) => !u.isSummon).map((u) => u.champId))].sort();
      if (ids.length === 0) continue;
      const key = ids.join('+');
      const entry = lineups.get(key) ?? { units: ids, places: [] as number[], stars: new Map<string, number[]>() };
      entry.places.push(b.placement);
      for (const u of b.units) {
        if (u.isSummon) continue;
        const s = entry.stars.get(u.champId) ?? [];
        s.push(u.stars);
        entry.stars.set(u.champId, s);
      }
      lineups.set(key, entry);
    }

    const qualified = [...lineups.values()]
      .filter((l) => l.places.length >= MIN_VARIANT_GAMES)
      .sort((a, b) => b.places.length - a.places.length);
    const picked = qualified.slice(0, MAX_VARIANTS_PER_LEVEL);
    const hasNamed = (l: { units: string[] }) => [...namedUnits].every((id) => l.units.includes(id));
    if (namedUnits.size > 0 && picked.length > 0 && !picked.some(hasNamed)) {
      const named = qualified.find(hasNamed);
      if (named && picked.length < MAX_VARIANTS_PER_LEVEL) picked.push(named);
      else if (named) picked[picked.length - 1] = named;
    }
    const variants = picked
      .map((l) => {
        const units = [...l.units].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || a.localeCompare(b));
        return {
          units,
          stars: units.map((id) => modeStar(l.stars.get(id) ?? [])),
          games: l.places.length,
          avgPlace: round2(avg(l.places)),
          share: round1((l.places.length / boards.length) * 100),
        };
      })
      .sort((a, b) => b.games - a.games);

    out.push({
      level,
      share: round1(share),
      games: list.length,
      avgPlace: round2(avg(list.map((b) => b.placement))),
      variants,
    });
  }
  return out.sort((a, b) => a.level - b.level);
}

function avg(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
}

/** Most common star level (ties → higher) */
function modeStar(stars: number[]): 1 | 2 | 3 {
  const c = [0, 0, 0, 0];
  for (const s of stars) if (s >= 1 && s <= 3) c[s]++;
  if (c[3] >= c[2] && c[3] >= c[1] && c[3] > 0) return 3;
  if (c[2] >= c[1] && c[2] > 0) return 2;
  return c[1] > 0 ? 1 : 2;
}
