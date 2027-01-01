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
import { getLevelSteps } from './comp-detail-data';
import { buildOpenerBoard, buildRerollBoard, rerollLevelOf } from './comp-stage-boards';
import { observedLevels } from './level-tab-stats';
import { alignLineupWithPresence } from '../../lib/clustering/lineup-presence-align';
import { compCoachingLines, compCommitUnits } from './comp-coaching-lines';
import { rollingBoard } from './comp-lineup';
import { buildLevelPlan } from './comp-stage-plan';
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
  if (getLevelSteps(comp).length === 0) missing.push('leveling');

  const hexes = new Set(comp.units.map((u) => `${u.row}-${u.col}`));
  if (comp.units.length < 6 || hexes.size !== comp.units.length) missing.push('board');

  // The main board fields who players field: no unit on half the finished boards left off (True Damage Amumu, 17/12).
  // Same rule as the read-time pass (a near-tie with a board unit, < 10 points, keeps the board — GLOBAL Hát Chính
  // Renekton 20/12: K'Sante 52.2% vs Illaoi 3★ 45.7%): a gap is a board that pass would still change.
  if (alignLineupWithPresence(comp) !== comp) missing.push('board-presence');

  // 'Điều kiện chốt bài' read off the board: a 3★ unit or a 2★ item carry (template lines named absent units, 20/12)
  // ... and, for a comp that commits on 2★ units, ones players do have when it rolls (Smeech 2★ at level 8, 01/01/2027)
  const commit = compCommitUnits(comp);
  const rolling = rollingBoard(comp);
  const tooEarly = commit.some((u) => u.stars < 3 && rolling && !rolling.units.includes(u.champId));
  if (compCoachingLines(comp, [], [], false).whenToPlay.length === 0 || tooEarly) missing.push('commit-conditions');

  // Lên cấp: from stage 2 to stage 5, every level with its advice or its units, the opening units and the units to have
  const plan = buildLevelPlan(comp, 'vi');
  const rounds = plan.flatMap((c) => (c.round ? [Number(c.round[0])] : []));
  if (
    rounds[0] !== 2 ||
    Math.max(...rounds) < 5 ||
    !plan[0].groups.some((g) => g.kind === 'open') ||
    !plan.some((c) => c.groups.some((g) => g.kind === 'need')) ||
    plan.some((c) => c.notes.length === 0 && c.groups.length === 0 && !c.gold)
  ) {
    missing.push('stage-plan');
  }

  // Lõi nên lấy: at least two kinds of augment, each with something to say about this board (01/01/2027)
  const augments = compAugmentGroups(comp);
  if (augments.length < 2 || augments.some((g) => !g.n && g.units.length === 0 && !g.handed?.length)) missing.push('augments');
  return missing;
}
