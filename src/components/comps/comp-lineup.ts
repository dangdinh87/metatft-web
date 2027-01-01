/**
 * A comp's lineup without any UI text: who it is named after and where an observed lineup stands on the board.
 * Kept apart from comp-detail-data.ts, whose tx() strings only load in the browser: the Worker draws the share
 * card (lib/og) from the same board the page shows.
 */
import { champById } from '../../data/gameData';
import { UNIT_MIN_BOARDS } from '../../lib/clustering/comp-signals';
import type { LevelBoardVariant } from '../../lib/clustering/level-boards';
import { sameUnits } from '../../lib/clustering/real-board';
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { spendLevelOfPlaystyle } from '../../lib/comp-level-plan';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import type { BoardUnit, Champion, MetaComp } from '../../types/tft';

const WORD_CHAR = /[\p{L}\p{N}']/u;

/**
 * Whole-word, case-insensitive match of a champion name inside a comp title ("Vi" must not hit "Vladimir").
 * Plain search, one shared pattern: a `\p{L}` RegExp built per call was 40% of the tier list's first render
 * (29/12/2026), thousands of them per page load.
 */
export function titleNamesChampion(title: string, champName: string | undefined): boolean {
  if (!title || !champName) return false;
  const text = title.toLocaleLowerCase();
  const name = champName.toLocaleLowerCase();
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    const end = at + name.length;
    if ((at === 0 || !WORD_CHAR.test(text[at - 1])) && (end === text.length || !WORD_CHAR.test(text[end]))) return true;
  }
  return false;
}

/** Units the comp is named after ("Cổ Điển Jhin Vladimir" → Jhin, Vladimir), in either language's title. */
export function unitsNamedInTitle(comp: Pick<MetaComp, 'name' | 'nameEn'>, units: BoardUnit[]): Set<string> {
  const titles = [comp.name, comp.nameEn ?? ''];
  const named = new Set<string>();
  for (const u of units) {
    const champ = champById.get(u.champId);
    if (titles.some((t) => titleNamesChampion(t, champ?.name) || titleNamesChampion(t, champ?.nameEn))) named.add(u.champId);
  }
  return named;
}

/**
 * The comp's title units among its lineup, for `sameCompVariants(stat.variants, compNamedUnits(comp))`:
 * the level boards then take the most played board that has them as the reference (audit P2-5).
 */
export function compNamedUnits(comp: Pick<MetaComp, 'name' | 'nameEn' | 'units'>): string[] {
  return [...unitsNamedInTitle(comp, comp.units)];
}

/** The first board shown at the level the comp rolls at ("Slow Roll 6" → 6, "Fast 8" → 8), when it has one */
export function rollingBoard(
  comp: Pick<MetaComp, 'name' | 'nameEn' | 'units'> & Partial<Pick<MetaComp, 'playstyle' | 'levelBoards'>>
): LevelBoardVariant | undefined {
  const level = spendLevelOfPlaystyle(comp.playstyle ?? '');
  return sameCompVariants(comp.levelBoards?.find((l) => l.level === level)?.variants ?? [], compNamedUnits(comp))[0];
}

/** Find a free hex for a cap unit: backline for ranged, frontline for melee. */
export function placeExtraUnit(board: BoardUnit[], champ: Champion): BoardUnit | null {
  const taken = new Set(board.map((u) => `${u.row}:${u.col}`));
  const preferredRows = (champ.stats.range ?? 1) >= 3 ? [3, 2, 1, 0] : [0, 1, 2, 3];
  for (const row of preferredRows) {
    for (const col of [3, 2, 4, 1, 5, 0, 6]) {
      if (!taken.has(`${row}:${col}`)) return { champId: champ.apiName, row, col, stars: 2, items: [] };
    }
  }
  return null;
}

/**
 * An observed lineup on the board: units the comp's own lineup has keep their hex and items, the rest
 * go to a free hex next to it. Stars come from the boards.
 */
export function placeVariant(comp: MetaComp, v: LevelBoardVariant): BoardUnit[] {
  const board: BoardUnit[] = [];
  const extra: Array<{ champId: string; stars: 1 | 2 | 3 }> = [];
  // Stars of a lineup seen on a handful of boards are chance (Qiyana Cấp 9: Ekko 3★ on 14 boards, 2★ on 66% of the
  // comp's): the comp's own stars then. Same on the tab that is the row's own lineup: one lineup, one set of stars
  // (owner 23/12/2026: "sao list trên và dưới khác nhau?").
  const ownStars = v.games < UNIT_MIN_BOARDS || sameUnits(comp.units, v.units);
  v.units.forEach((champId, i) => {
    const own = comp.units.find((u) => u.champId === champId);
    if (own) board.push({ ...own, stars: ownStars ? own.stars : v.stars[i] ?? own.stars });
    else extra.push({ champId, stars: v.stars[i] ?? 2 });
  });
  for (const e of extra) {
    const champ = champById.get(e.champId);
    const placed = champ ? placeExtraUnit(board, champ) : null;
    if (placed) board.push({ ...placed, stars: e.stars });
  }
  return keepLoneUnitsApart(board);
}
