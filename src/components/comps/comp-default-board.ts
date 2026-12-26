/**
 * The board a comp opens on: its row in the tier list and the level tab the drawer starts at.
 *
 * A reroll comp opens on its level 7–8 board, never the level 9 one (owner 23/12/2026: "với các bài roll sớm tôi
 * thấy ít khi metatft.com show full lên cấp 9 default"). Checked that day: of MetaTFT's 36 "lvl 5/6/7" comps none is
 * listed with 9 units (14 with 7, 22 with 8), while 15 of our 27 were. Level 9 stays one tab away.
 */
import { sameCompVariants } from '../../lib/comp-guide-facts';
import { rollLevelOfPlaystyle } from '../../lib/comp-level-plan';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { champById } from '../../data/gameData';
import { compNamedUnits, placeVariant } from './comp-detail-data';
import { observedLevels, openingLevel } from './level-tab-stats';

/** Highest level (and most units) a reroll comp opens on */
export const REROLL_OPEN_MAX = 8;

const opensLow = (comp: MetaComp) => rollLevelOfPlaystyle(comp.playstyle) !== null && !comp.offbeat;

/**
 * The level tab a comp opens on: where most games end, capped for reroll comps; a level that has the comp's own board
 * goes first (openingLevel). Undefined without level data.
 */
export function defaultLevelOf(comp: MetaComp): number | undefined {
  const levels = observedLevels(comp.levelBoards);
  // From level 7 up: 5–6 are where a comp rolls or the players out early, not its board (buildLevelTabs)
  const tabs = levels.filter((l) => l.level >= 7);
  const low = opensLow(comp) ? tabs.filter((l) => l.level <= REROLL_OPEN_MAX) : [];
  return openingLevel(low.length > 0 ? low : tabs.length > 0 ? tabs : levels, comp.units);
}

/**
 * Units of the row. The comp's main board is already a board players had (real-board.ts); a reroll comp shows the
 * lineup of its level 7–8 tab, so the row and the first board under it are the same one.
 */
export function defaultBoardUnits(comp: MetaComp): BoardUnit[] {
  if (!opensLow(comp)) return comp.units;
  const level = defaultLevelOf(comp);
  const stat = level !== undefined && level <= REROLL_OPEN_MAX ? comp.levelBoards?.find((l) => l.level === level) : undefined;
  const lineup = stat ? sameCompVariants(stat.variants, compNamedUnits(comp))[0] : undefined;
  if (lineup && lineup.units.length <= REROLL_OPEN_MAX) return placeVariant(comp, lineup);
  if (comp.units.length <= REROLL_OPEN_MAX) return comp.units;

  // No real board to show: the main board without its last additions (no 3★, no items, least played, dearest)
  const named = new Set(compNamedUnits(comp));
  const share = new Map([...(comp.coreUnits ?? []), ...(comp.flexUnits ?? [])].map((u) => [u.champId, u.share] as const));
  const keepFirst = [...comp.units].sort(
    (a, b) =>
      Number(named.has(b.champId)) - Number(named.has(a.champId)) ||
      Number(b.stars === 3) - Number(a.stars === 3) ||
      Number(b.items.length > 0) - Number(a.items.length > 0) ||
      (share.get(b.champId) ?? 0) - (share.get(a.champId) ?? 0) ||
      (champById.get(a.champId)?.cost ?? 5) - (champById.get(b.champId)?.cost ?? 5)
  );
  const kept = new Set(keepFirst.slice(0, REROLL_OPEN_MAX));
  return comp.units.filter((u) => kept.has(u));
}
