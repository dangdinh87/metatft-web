/**
 * Where a reroll comp ends up after its roll-down. "Slow Roll 6" says where players roll for their cheap
 * 3-stars, not where the game ends: on 12/12/2026 Ngoại Đạo Qiyana read "Cấp 6" while none of its boards
 * ended below 8 (49% at 9), and the True Damage comp read "Cấp 7" while half its boards reached 9 for the
 * 5-cost units. The badge adds the level most of the comp's boards ended at ("Cấp 6 → 9") when that is
 * higher than the roll level. Pure; no relative imports (tests load it straight from Node).
 */

/** Level boards as the comp carries them (level-boards.ts LevelBoardStat): level and % of boards ending there */
export interface EndLevelShare {
  level: number;
  share: number;
}

/** Most common final level of a "Slow Roll N" comp when it is above N; null otherwise (or no level data) */
export function rerollEndLevel(playstyle: string, levelBoards: readonly EndLevelShare[] | undefined): number | null {
  if (!playstyle.startsWith('Slow Roll ')) return null;
  const rollLevel = Number(playstyle.slice('Slow Roll '.length));
  if (!Number.isFinite(rollLevel) || !levelBoards?.length) return null;
  const top = [...levelBoards].sort((a, b) => b.share - a.share || b.level - a.level)[0];
  return top && top.level > rollLevel ? top.level : null;
}
