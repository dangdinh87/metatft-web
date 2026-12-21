/**
 * Playstyle / difficulty / tags of a seeded comp, corrected by its ranked boards.
 *
 * A seeded comp (meta-comps-set19.json, built from PBE data before launch) carries a hand-set playstyle. Once
 * enough boards exist, meta-engine swaps its units for the ones actually played (observed-lineup.ts), but the
 * playstyle stayed the seed's: "Ngoại Đạo Qiyana" (11/12) showed Qiyana 2★→3★, Evelynn 3★, Gragas 3★ (2-3 costs,
 * a reroll comp) under a "Fast 9 · Khó" badge left from the PBE board that had Pyke/Vi.
 *
 * Only a contradiction is corrected, the editorial label wins otherwise:
 * - the boards are a reroll (comp-signals `reroll`, or a 1-3 cost unit shown 3-star) but the seed says
 *   Fast/Standard → "Slow Roll N", N from the cheapest 3-star cost on the shown lineup (1 → 5, 2 → 6, 3 → 7);
 * - the seed says Slow Roll but the boards are not a reroll and mostly end at level 8/9 → "Fast 8" / "Fast 9".
 * Difficulty then follows the same rule as the seed builder (scripts/build-set19-provisional.mjs compDifficulty).
 * Pure: no data imports, the caller passes the unit costs.
 */
import type { DerivedTagKey } from '../comp-derived-tags';
import type { PlaystyleTag } from '../../types/tft';

type Difficulty = 'Dễ' | 'Trung bình' | 'Khó';

export interface PlaystyleSeed {
  id: string;
  playstyle: PlaystyleTag;
  difficulty: Difficulty;
  tags: string[];
}

export interface PlaystyleUnit {
  champId: string;
  stars: number;
  items: readonly string[];
}

/** Where players roll for a cheap 3-star: 1 cost at level 5, 2 at 6, 3 at 7 (also used by comps found from boards) */
export const SLOW_ROLL_BY_COST: Record<number, PlaystyleTag> = { 1: 'Slow Roll 5', 2: 'Slow Roll 6', 3: 'Slow Roll 7' };

const isSlowRoll = (p: string) => /^slow\s*roll/i.test(p);

export function observedPlaystyle(
  seed: PlaystyleSeed,
  derived: readonly DerivedTagKey[],
  units: readonly PlaystyleUnit[],
  costOf: (champId: string) => number | undefined
): Pick<PlaystyleSeed, 'playstyle' | 'difficulty' | 'tags'> {
  let playstyle: PlaystyleTag = seed.playstyle;

  // A 1-3 cost unit shown at 3 stars (observed-lineup: 3-star on ≥ 40% of the boards) is a reroll comp, even when
  // it then levels to 9 late (Qiyana 11/12: 3★ on 85% of the boards, 52% of them ended at level 9)
  const cheapest3Star = Math.min(
    ...units.filter((u) => u.stars === 3).map((u) => costOf(u.champId) ?? 99).filter((c) => c <= 3)
  );
  const reroll = derived.includes('reroll') || Number.isFinite(cheapest3Star);
  if (reroll && !isSlowRoll(seed.playstyle)) {
    // the boards say reroll but the shown lineup has no cheap 3-star: nothing to name the level after
    if (Number.isFinite(cheapest3Star)) playstyle = SLOW_ROLL_BY_COST[cheapest3Star];
  } else if (!reroll) {
    // Fast 8 vs Fast 9 from the boards too, not only Slow Roll → Fast: the hand-set "Fast 9" of 4-cost comps
    // stayed whatever the boards said (VN2 14/12/2026: Malzahar Braum, Heartsteel Ahri, Jhin, Kayle)
    if (derived.includes('level9')) playstyle = 'Fast 9';
    else if (derived.includes('level8')) playstyle = 'Fast 8';
  }

  if (playstyle === seed.playstyle) return { playstyle, difficulty: seed.difficulty, tags: seed.tags };

  // carries = units holding items; difficulty as in the seed builder
  const carryCosts = units.filter((u) => u.items.length > 0).map((u) => costOf(u.champId) ?? 1);
  const topCarry = Math.max(1, ...carryCosts);
  const difficulty: Difficulty = /emblem/i.test(seed.id) || (playstyle === 'Fast 9' && topCarry >= 5)
    ? 'Khó'
    : isSlowRoll(playstyle) && topCarry <= 3
      ? 'Dễ'
      : 'Trung bình';

  // the seed's playstyle tag ("Fast 9") is replaced, every other editorial tag stays
  const tags = seed.tags.map((t) => (t === seed.playstyle ? playstyle : t));
  return { playstyle, difficulty, tags };
}
