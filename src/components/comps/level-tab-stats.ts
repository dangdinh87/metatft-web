/**
 * What the "Cấp độ" tab of a comp shows (08/12/2026, compared with MetaTFT / Blitz / tactics.tools): only the
 * levels players really end on (observed `levelBoards`), each with its share and avg place — Lv 4–7 tabs
 * without numbers read as empty; early boards already live in the "Đầu game" tab. Which lineups are listed
 * under a level is `sameCompVariants` (lib/comp-guide-facts).
 */
import type { LevelBoardStat } from '../../lib/clustering/level-boards';

/** Levels with observed boards, low to high */
export function observedLevels(levelBoards: readonly LevelBoardStat[] | undefined): LevelBoardStat[] {
  return [...(levelBoards ?? [])].filter((l) => l.games > 0).sort((a, b) => a.level - b.level);
}
