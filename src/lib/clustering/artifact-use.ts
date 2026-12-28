/**
 * Which comps an artifact belongs on, and who wears it there (MetaComp.artifactUse).
 *
 * An artifact is handed out, not built: each sits on 1–5% of a comp's boards, under the 8% a "Đồ đang có" hit needs and
 * outside the 12 items itemDeltas keeps. On 26/12/2026 76 of the 77 artifacts and radiants could not be picked there and
 * their item pages named no comp. What does tell comps apart is how much more often a comp's boards carry the artifact
 * than the average board does (`lift`): Kiếm Của Tay Bạc is on 18% of Illbeats Draven boards, 6× the average.
 *
 * Never ranked by average place: an artifact arrives late, so boards holding one have already survived.
 *
 * Checked on two separate samples of 16k VN2 boards (25/12/2026): of the comps these floors let through, 94% also carry
 * the artifact more than average in the other sample (81% with no floors). Counted on boards already in memory, no D1.
 */
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import type { ArtifactUse } from '../../types/tft';
import { HOLDER_MAX, HOLDER_MIN_GAMES, HOLDER_MIN_SHARE } from './item-holders';
import { chosenItems } from '../three-slot-items';

/** Fewest boards of the comp in the sample, and of those carrying the artifact */
const MIN_COMP_BOARDS = 100;
const MIN_ITEM_BOARDS = 8;
/** Pulls a small count toward "average": added to both the seen and the expected boards */
const LIFT_PRIOR = 5;
const MIN_LIFT = 1.5;
/** Seen boards must also clear the expected count by this many Poisson standard deviations */
const MIN_SIGMA = 2;

export interface ArtifactBoard {
  /** The listed comp the board belongs to; null still counts toward the average board */
  compId: string | null;
  units: ReadonlyArray<{ champId: string; items: readonly string[]; isSummon?: boolean }>;
}

/** Comp id → the artifacts its boards carry clearly more often than the average board, biggest lift first */
export function artifactUseByComp(boards: readonly ArtifactBoard[]): Map<string, ArtifactUse[]> {
  const boardsOf = new Map<string, number>();
  const overall = new Map<string, number>();
  const seen = new Map<string, Map<string, { boards: number; worn: Map<string, number> }>>();
  for (const b of boards) {
    if (b.compId) boardsOf.set(b.compId, (boardsOf.get(b.compId) ?? 0) + 1);
    const onBoard = new Set<string>();
    for (const u of b.units) {
      if (u.isSummon) continue;
      for (const id of chosenItems(u.items.map(resolveCanonicalItemId))) {
        if (itemById.get(id)?.category !== 'artifact') continue;
        const first = !onBoard.has(id);
        onBoard.add(id);
        if (first) overall.set(id, (overall.get(id) ?? 0) + 1);
        if (!b.compId) continue;
        const byItem = seen.get(b.compId) ?? new Map<string, { boards: number; worn: Map<string, number> }>();
        seen.set(b.compId, byItem);
        const rec = byItem.get(id) ?? { boards: 0, worn: new Map<string, number>() };
        byItem.set(id, rec);
        if (first) rec.boards += 1;
        rec.worn.set(u.champId, (rec.worn.get(u.champId) ?? 0) + 1);
      }
    }
  }

  const out = new Map<string, ArtifactUse[]>();
  for (const [compId, byItem] of seen) {
    const n = boardsOf.get(compId) ?? 0;
    if (n < MIN_COMP_BOARDS) continue;
    const rows: ArtifactUse[] = [];
    for (const [itemId, rec] of byItem) {
      if (rec.boards < MIN_ITEM_BOARDS) continue;
      const expected = (n * (overall.get(itemId) ?? 0)) / boards.length;
      const lift = (rec.boards + LIFT_PRIOR) / (expected + LIFT_PRIOR);
      if (lift < MIN_LIFT || rec.boards - expected < MIN_SIGMA * Math.sqrt(expected)) continue;
      const floor = Math.max(HOLDER_MIN_GAMES, rec.boards * HOLDER_MIN_SHARE);
      rows.push({
        itemId,
        boards: rec.boards,
        share: Math.round((rec.boards / n) * 1000) / 1000,
        lift: Math.round(lift * 100) / 100,
        holders: [...rec.worn]
          .filter(([, games]) => games >= floor)
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .slice(0, HOLDER_MAX)
          .map(([champId, games]) => ({ champId, games })),
      });
    }
    if (rows.length > 0) out.set(compId, rows.sort((a, b) => b.lift - a.lift || a.itemId.localeCompare(b.itemId)));
  }
  return out;
}
