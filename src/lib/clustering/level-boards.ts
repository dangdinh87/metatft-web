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
  /**
   * No lineup repeats MIN_VARIANT_GAMES times at this level (late levels: almost every level-10 board differs), so
   * this is the level's typical board instead: the units most of its boards field, as many as a board there holds.
   * Without it the level had no lineup and its tab showed the comp's 8-unit main board as "Cấp 10" (Phi Thường
   * Malzahar Garen 18/12/2026, owner: "level 10 rồi mà").
   */
  typical?: boolean;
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
/**
 * A lineup listed under a comp's level shares at least this part of the comp's main board (of the shorter of the
 * two). Boards of another comp that matched the archetype's old template sat in its cluster and, repeating more
 * than any of the comp's own lineups, became its level tab: 'Ngoại Đạo Qiyana' Cấp 9 showed Aurora Pyke Locke
 * Alistar Swain Galio Bard Mel (an R&B board, 2 of 9 units shared), 'Ionic Spark Jazz Jinx' Cấp 9 a board with no
 * Jinx (VN2 20/12/2026). The level's share and avg place still count every board: they are the comp's numbers.
 */
export const MIN_LINEUP_OVERLAP = 0.5;

/**
 * A repeated lineup stands for the comp only when its units are the ones the comp's boards field. Counting identical
 * boards alone lets a rigid minority version win over the version most games play with small differences: VN2 Beach Pop
 * Taliyah (30/12/2026) showed Mel, Vi, Annie and Yorick (13–26% of its boards) and left out Renekton (61%) and Graves
 * (53%), because 12 boards of that version were identical. So a lineup is out when it holds a unit under RARE_UNIT_SHARE
 * of the comp's boards while a unit fielded LEFT_OUT_MARGIN more often is left out (Tốc Kích Zeri: Gragas 19%, Rell 43%).
 */
export const RARE_UNIT_SHARE = 0.25;
export const LEFT_OUT_MARGIN = 0.2;

/**
 * `presence`: champion id → share (0..1) of the comp's boards fielding it. `named`: units in the comp's name, which
 * never count as the odd one (a level can be played mostly without them and still has to show the comp's own board).
 */
export function standsForComp(units: readonly string[], presence: ReadonlyMap<string, number>, named: ReadonlySet<string> = new Set()): boolean {
  const rarest = Math.min(1, ...units.filter((id) => !named.has(id)).map((id) => presence.get(id) ?? 0));
  if (rarest >= RARE_UNIT_SHARE) return true;
  const leftOut = Math.max(0, ...[...presence].filter(([id]) => !units.includes(id)).map(([, share]) => share));
  return leftOut - rarest < LEFT_OUT_MARGIN;
}

/** Shares enough units with the comp's main board to be shown as one of its lineups */
export function isOwnLineup(units: readonly string[], main: ReadonlySet<string>): boolean {
  if (main.size === 0 || units.length === 0) return true;
  const shared = units.filter((id) => main.has(id)).length;
  return shared / Math.min(units.length, main.size) >= MIN_LINEUP_OVERLAP;
}

/**
 * Stored level boards without the lineups of another comp (read time: payloads built before the rule). A level left
 * with no lineup keeps its share / games / avg place (the end-level badge "Cấp 6 → 9" and "most games end at" read
 * them: dropping the level turned Qiyana's 6 → 9 into 6 → 8) and gets no tab (level-tab-stats needs a lineup).
 */
export function dropForeignLevelLineups(
  levelBoards: readonly LevelBoardStat[] | undefined,
  mainUnits: readonly { champId: string }[]
): LevelBoardStat[] | undefined {
  if (!levelBoards?.length) return levelBoards as LevelBoardStat[] | undefined;
  const main = new Set(mainUnits.map((u) => u.champId));
  let changed = false;
  const out: LevelBoardStat[] = [];
  for (const lb of levelBoards) {
    const variants = (lb.variants ?? []).filter((v) => isOwnLineup(v.units, main));
    if (variants.length !== (lb.variants ?? []).length) changed = true;
    out.push(variants.length === (lb.variants ?? []).length ? lb : { ...lb, variants });
  }
  return changed ? out : (levelBoards as LevelBoardStat[]);
}

export function computeLevelBoards(
  boards: ReadonlyArray<LevelBoardInput>,
  namedUnits: ReadonlySet<string> = new Set(),
  mainUnits: ReadonlySet<string> = new Set()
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

  // How often the comp fields each unit, over every board of the comp (standsForComp)
  const presence = new Map<string, number>();
  for (const b of boards) {
    for (const id of new Set(b.units.filter((u) => !u.isSummon).map((u) => u.champId))) presence.set(id, (presence.get(id) ?? 0) + 1 / boards.length);
  }

  const typical = (units: readonly string[]) => units.reduce((sum, id) => sum + (presence.get(id) ?? 0), 0) / Math.max(1, units.length);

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
      .filter((l) => l.places.length >= MIN_VARIANT_GAMES && isOwnLineup(l.units, mainUnits) && standsForComp(l.units, presence, namedUnits))
      // Same count: the lineup whose units more boards field comes first (GLOBAL Tốc Kích Zeri 9 vs 9: Rell, not Gragas)
      .sort((a, b) => b.places.length - a.places.length || typical(b.units) - typical(a.units));
    const picked = qualified.slice(0, MAX_VARIANTS_PER_LEVEL);
    const hasNamed = (l: { units: string[] }) => [...namedUnits].every((id) => l.units.includes(id));
    if (namedUnits.size > 0 && picked.length > 0 && !picked.some(hasNamed)) {
      const named = qualified.find(hasNamed);
      if (named && picked.length < MAX_VARIANTS_PER_LEVEL) picked.push(named);
      else if (named) picked[picked.length - 1] = named;
    }
    const variants: LevelBoardVariant[] = picked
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
    // The typical board reads the comp's own boards at this level only (another comp's boards would set its units)
    const own = mainUnits.size > 0 ? list.filter((b) => isOwnLineup(b.units.filter((u) => !u.isSummon).map((u) => u.champId), mainUnits)) : list;
    if (variants.length === 0 && own.length >= MIN_VARIANT_GAMES) {
      const ownFreq = new Map<string, number>();
      for (const b of own) for (const u of b.units) if (!u.isSummon) ownFreq.set(u.champId, (ownFreq.get(u.champId) ?? 0) + 1);
      const typical = typicalBoard(own, ownFreq, namedUnits);
      if (typical.length > 0) {
        const stars = new Map<string, number[]>();
        for (const b of own) for (const u of b.units) if (!u.isSummon) stars.set(u.champId, [...(stars.get(u.champId) ?? []), u.stars]);
        variants.push({
          units: typical,
          stars: typical.map((id) => modeStar(stars.get(id) ?? [])),
          games: own.length,
          avgPlace: round2(avg(own.map((b) => b.placement))),
          share: round1((own.length / boards.length) * 100),
          typical: true,
        });
      }
    }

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

/**
 * A level's typical board when no exact lineup repeats: the median board size at that level, filled with the units
 * fielded most often there (most played first). A named unit seen at this level takes the last slot if it missed.
 */
function typicalBoard(
  list: ReadonlyArray<LevelBoardInput>,
  freq: ReadonlyMap<string, number>,
  namedUnits: ReadonlySet<string>
): string[] {
  const sizes = list.map((b) => new Set(b.units.filter((u) => !u.isSummon).map((u) => u.champId)).size).sort((a, b) => a - b);
  const size = sizes[Math.floor(sizes.length / 2)] ?? 0;
  const ranked = [...freq.keys()].sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || a.localeCompare(b));
  const units = ranked.slice(0, size);
  for (const id of namedUnits) {
    if (units.includes(id) || !freq.has(id) || units.length === 0) continue;
    units[units.length - 1] = id;
  }
  return units;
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
