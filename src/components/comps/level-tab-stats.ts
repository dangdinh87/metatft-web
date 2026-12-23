/**
 * What the "Cấp độ" tab of a comp shows (08/12/2026, compared with MetaTFT / Blitz / tactics.tools): only the
 * levels players really end on (observed `levelBoards`), each with its share and avg place — Lv 4–7 tabs
 * without numbers read as empty; early boards already live in the "Đầu game" tab. Which lineups are listed
 * under a level is `sameCompVariants` (lib/comp-guide-facts).
 */
import type { LevelBoardStat } from '../../lib/clustering/level-boards';
import { sameUnits } from '../../lib/clustering/real-board';

/**
 * Levels with observed boards, low to high. A level with games but no lineup of its own (too few boards to list one)
 * gets no tab: the tab then fell back to the comp's main board, so "Cấp 10 · 9% trận" showed an 8-unit board
 * (Phi Thường Malzahar Garen 18/12/2026).
 */
export function observedLevels(levelBoards: readonly LevelBoardStat[] | undefined): LevelBoardStat[] {
  return [...(levelBoards ?? [])].filter((l) => l.games > 0 && (l.variants?.length ?? 0) > 0).sort((a, b) => a.level - b.level);
}

/**
 * The tab a comp opens on: the level most games end on (MetaTFT too), unless none of its lineups is the comp's row
 * and another level has it (Phi Thường Malzahar 23/12/2026: 15 boards at level 7, only 3-game ones at level 8).
 * The row and the first board under it are then always the same lineup.
 */
export function openingLevel(
  levels: readonly LevelBoardStat[],
  row: readonly { champId: string }[]
): number | undefined {
  const byShare = [...levels].sort((a, b) => b.share - a.share || a.level - b.level);
  return (byShare.find((l) => l.variants.some((v) => sameUnits(row, v.units))) ?? byShare[0])?.level;
}
