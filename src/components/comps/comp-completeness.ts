/**
 * What every comp must carry before it is listed (owner 17/12/2026: "khi tạo ra 1 comp thì phải đầy đủ các thông
 * tin chứ, ko phải mỗi lần gửi vô rồi fix"). Each check runs the SAME builder the drawer and the comp page render
 * from, so "complete" here means a reader sees the section. A missing section used to vanish silently (Qiyana with no
 * Cấp 6, Ashe's comp page with no Cấp 6, no Đầu game), and the owner found each one by hand.
 *
 * Used by scripts/audit-comp-completeness.ts (every live comp, VN2 + GLOBAL) and scripts/test-comp-completeness.ts.
 */
import type { MetaComp } from '../../types/tft';
import { buildCompItemHolders } from './comp-item-holders';
import { buildCarouselSlots } from './comp-carousel-priority';
import { getLevelTimings } from './comp-detail-data';
import { buildOpenerBoard, buildRerollBoard, rerollLevelOf } from './comp-stage-boards';
import { observedLevels } from './level-tab-stats';
import { alignLineupWithPresence } from '../../lib/clustering/lineup-presence-align';
import { compCoachingLines } from './comp-coaching-lines';
import { buildStagePlan } from './comp-stage-plan';
import { compAugmentGroups } from '../../lib/comp-augment-groups';

export type CompSection =
  | 'early-game'
  | 'reroll-level'
  | 'target-level'
  | 'item-holders'
  | 'carousel'
  | 'leveling'
  | 'board'
  | 'board-presence'
  | 'commit-conditions'
  | 'stage-plan'
  | 'augments';

/** The level a comp aims for: Fast 9 → 9, everything else levels to 8 at least (its final board otherwise). */
export function targetLevelOf(comp: MetaComp): number {
  if (/^Fast 9$/.test(comp.playstyle)) return 9;
  return 8;
}

/** Sections a reader of this comp would not see. Empty = complete. Bài dị are hand-made guides: never checked. */
export function missingCompSections(comp: MetaComp): CompSection[] {
  if (comp.offbeat) return [];
  const missing: CompSection[] = [];
  const levels = observedLevels(comp.levelBoards).map((l) => l.level);

  // Đầu game: real level 5–6 boards, or the suggested opener (≥ 3 cheap units)
  if (!levels.some((l) => l <= 6) && buildOpenerBoard(comp).length < 3) missing.push('early-game');

  // Reroll level: real boards at it, or the suggested reroll board (≥ 3 units)
  const reroll = rerollLevelOf(comp);
  if (reroll !== null && !levels.includes(reroll) && buildRerollBoard(comp, reroll).length < 3) missing.push('reroll-level');

  // The level it aims for: a real tab there, or (no real levels at all) the comp's own final board
  const target = targetLevelOf(comp);
  if (levels.length > 0 && !levels.some((l) => l >= target)) missing.push('target-level');

  if (buildCompItemHolders(comp).every((h) => h.combos.length === 0 && h.guideItems.length === 0)) missing.push('item-holders');
  if (buildCarouselSlots(comp).length === 0) missing.push('carousel');
  if (getLevelTimings(comp).length === 0) missing.push('leveling');

  const hexes = new Set(comp.units.map((u) => `${u.row}-${u.col}`));
  if (comp.units.length < 6 || hexes.size !== comp.units.length) missing.push('board');

  // The main board fields who players field: no unit on half the finished boards left off (True Damage Amumu, 17/12).
  // Same rule as the read-time pass (a near-tie with a board unit, < 10 points, keeps the board — GLOBAL Hát Chính
  // Renekton 20/12: K'Sante 52.2% vs Illaoi 3★ 45.7%): a gap is a board that pass would still change.
  if (alignLineupWithPresence(comp) !== comp) missing.push('board-presence');

  // 'Điều kiện chốt bài' read off the board: a 3★ unit or a 2★ item carry (template lines named absent units, 20/12)
  if (compCoachingLines(comp, [], [], false).whenToPlay.length === 0) missing.push('commit-conditions');

  // Cách chơi từng giai đoạn: stages 2 to 5, the opening units and the units to have, all named (31/12/2026)
  const plan = buildStagePlan(comp, 'vi');
  const named = plan.flatMap((s) => s.lines).filter((l) => l.units);
  if ([2, 3, 4, 5].some((n) => !plan.some((s) => s.stage === n)) || !plan[0]?.lines[0]?.units || !named.some((l) => l.units?.some((u) => u.stars))) {
    missing.push('stage-plan');
  }

  // Lõi nên lấy: at least two kinds of augment, each with something to say about this board (01/01/2027)
  const augments = compAugmentGroups(comp);
  if (augments.length < 2 || augments.some((g) => !g.n && g.units.length === 0 && !g.handed?.length)) missing.push('augments');
  return missing;
}
