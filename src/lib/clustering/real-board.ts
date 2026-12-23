/**
 * The row of a comp shows a board players really had (owner 23/12/2026, Ngoại Đạo Qiyana: "sao list trên và dưới
 * khác nhau ?", "cần làm chuẩn thông số, tham khảo các web lớn").
 *
 * The lineup used to be put together unit by unit (template + fillers + presence), so it could be a board nobody
 * played: VN2 Qiyana ended with Alistar (0.2% of MetaTFT's boards of that comp) where the "Cấp 9" tab had K'Sante,
 * and 'Encore Ezreal' (7.8% of boards, the most played row) kept a 3★ Ezreal none of its boards field because the
 * seed is named after him. On MetaTFT the lineup of every comp (68 of 68, 23/12/2026) sits inside the most played
 * board of one of its levels. Same rule here: the main lineup IS the most played board of the level most games end
 * on, i.e. the tab the drawer opens on. Pure: no I/O.
 */
import type { LevelBoardStat, LevelBoardVariant } from './level-boards';

/** Final boards only: below level 7 a board is a comp still being built */
export const REAL_BOARD_MIN_LEVEL = 7;
/** An exact lineup repeated on fewer boards than this is chance, not the comp's board */
export const REAL_BOARD_MIN_GAMES = 10;

/**
 * The comp's reference board, or undefined when no lineup repeats often enough.
 * `namedUnits` (units in the comp's name) must be on it as long as some repeated board fields them; a named unit
 * on none of them is a leftover of the seed's name and holds nothing back. `requiredUnits` always must (the hero
 * of a Hero Augment comp).
 */
export function pickRealBoard(
  levelBoards: readonly LevelBoardStat[] | undefined,
  namedUnits: Iterable<string> = [],
  requiredUnits: Iterable<string> = []
): LevelBoardVariant | undefined {
  const required = [...requiredUnits];
  const levels = (levelBoards ?? [])
    .filter((l) => l.level >= REAL_BOARD_MIN_LEVEL)
    .map((l) => ({
      games: l.games,
      level: l.level,
      variants: (l.variants ?? []).filter(
        (v) => !v.typical && v.games >= REAL_BOARD_MIN_GAMES && required.every((id) => v.units.includes(id))
      ),
    }));
  const all = levels.flatMap((l) => l.variants);
  const named = [...namedUnits].filter((id) => all.some((v) => v.units.includes(id)));
  const fits = (v: LevelBoardVariant) => named.every((id) => v.units.includes(id));
  const mostPlayed = (vs: LevelBoardVariant[]) => [...vs].sort((a, b) => b.games - a.games)[0];

  // The level the drawer opens on first (most games, ties: the lower level), then the most repeated board anywhere
  const main = [...levels].sort((a, b) => b.games - a.games || a.level - b.level)[0];
  return mostPlayed((main?.variants ?? []).filter(fits)) ?? mostPlayed(all.filter(fits));
}

/**
 * A thin comp repeats no lineup often enough, but its drawer still opens on a tab: the row is that tab's lineup
 * (the most seen one, or the level's typical board), so the two never differ. Replayed on the 37 thin rows of
 * VN2 / GLOBAL / KR (23/12/2026) it is also closer to MetaTFT's lineups than the unit-by-unit row: cosine 0.89 vs 0.86.
 */
export function pickOpenTabBoard(
  levelBoards: readonly LevelBoardStat[] | undefined,
  namedUnits: Iterable<string> = [],
  requiredUnits: Iterable<string> = []
): LevelBoardVariant | undefined {
  const main = [...(levelBoards ?? [])]
    .filter((l) => l.games > 0 && (l.variants?.length ?? 0) > 0)
    .sort((a, b) => b.share - a.share || a.level - b.level)[0];
  if (!main || main.level < REAL_BOARD_MIN_LEVEL) return undefined;
  const required = [...requiredUnits];
  const variants = [...main.variants].sort((a, b) => b.games - a.games).filter((v) => required.every((id) => v.units.includes(id)));
  const named = [...namedUnits];
  return variants.find((v) => named.every((id) => v.units.includes(id))) ?? variants[0];
}

/** Same units, any order */
export function sameUnits(a: readonly { champId: string }[], ids: readonly string[]): boolean {
  const set = new Set(ids);
  return a.length === set.size && a.every((u) => set.has(u.champId));
}

/**
 * `units` turned into the board `ids`: units on both keep their hex, stars and items; a new unit takes the hex of
 * one that left (else the first free one, back row first) and what `make` knows about it.
 */
export function toBoard<T extends { champId: string; row: number; col: number }>(
  units: readonly T[],
  ids: readonly string[],
  make: (champId: string, spot: { row: number; col: number }) => T
): T[] {
  const want = new Set(ids);
  const kept = units.filter((u) => want.has(u.champId));
  const have = new Set(kept.map((u) => u.champId));
  const taken = new Set(kept.map((u) => `${u.row}:${u.col}`));
  const spots = units.filter((u) => !want.has(u.champId)).map(({ row, col }) => ({ row, col }));
  for (let row = 3; row >= 0; row--) for (let col = 0; col < 7; col++) spots.push({ row, col });
  const out = [...kept];
  for (const id of want) {
    if (have.has(id)) continue;
    const spot = spots.find((s) => !taken.has(`${s.row}:${s.col}`));
    if (!spot) break;
    taken.add(`${spot.row}:${spot.col}`);
    out.push(make(id, spot));
  }
  return out;
}
