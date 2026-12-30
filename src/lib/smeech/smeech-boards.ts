/**
 * Every board the Smeech page lists: the tier list comps that open him with at most two units swapped, worked out
 * on the day's list, then the hand-kept boards for lineups the list does not have. All of them counted, none assumed.
 */
import FIXED from '../../data/smeech-boards-set19.json';
import { champById, traitById } from '../../data/gameData';
import type { BoardUnit, MetaComp, Trait } from '../../types/tft';
import { seatUnits, smeechOpener, smeechRule, smeechTraits, starsNeeded, type SmeechOpener, type StarNeed } from './smeech-unlock';

export interface SmeechBoard extends SmeechOpener {
  key: string;
  /** The tier list comp behind it; absent on a hand-kept board, named by `carry` and `trait` */
  comp?: MetaComp;
  carry?: string;
  trait?: Trait;
  /** Units a quest has to unlock first */
  locked: string[];
  /** K/DA short of units: the star levels it needs */
  stars: StarNeed | null;
}

const TIER_ORDER = ['S+', 'S', 'A', 'B', 'C', 'D'];
const LISTED_SWAPS = 2;

const finish = (o: SmeechOpener, rest: Pick<SmeechBoard, 'key' | 'comp' | 'carry' | 'trait'>): SmeechBoard => ({
  ...o,
  ...rest,
  units: seatUnits(o.units),
  locked: o.units.filter((u) => champById.get(u.champId)?.unlockCondition).map((u) => u.champId),
  stars: starsNeeded(o.units),
});

export function boardOfComp(comp: MetaComp): SmeechBoard | null {
  const opener = smeechOpener(comp.units, { maxSwaps: LISTED_SWAPS, owned: comp.earlyUnits });
  return opener ? finish(opener, { key: comp.id, comp }) : null;
}

/** The hand-kept boards; one a data change broke is dropped, never shown wrong */
export function fixedBoards(): SmeechBoard[] {
  const rule = smeechRule();
  if (!rule) return [];
  return FIXED.flatMap(({ carry, trait, units }, i) => {
    const board: BoardUnit[] = units.map((entry) => {
      const [champId, stars] = entry.split(':');
      return { champId, row: 0, col: 0, stars: stars === '2' ? 2 : 1, items: [] };
    });
    if (board.some((u) => !champById.has(u.champId))) return [];
    const traits = smeechTraits(board);
    if (traits.length < rule.traits || board.length > rule.level) return [];
    return [finish({ units: board, added: [], removed: [], traits }, { key: `fixed-${i}`, carry, trait: traitById.get(trait) })];
  });
}

/** Meta order (owner 28/12/2026): strongest tier first, inside a tier the better average place, then the fewer swaps */
const tierRank = (b: SmeechBoard) => (b.comp?.tier ? TIER_ORDER.indexOf(b.comp.tier) : TIER_ORDER.length);
const byMeta = (a: SmeechBoard, b: SmeechBoard) =>
  tierRank(a) - tierRank(b) || (a.comp?.avgPlace ?? 8) - (b.comp?.avgPlace ?? 8) || a.removed.length - b.removed.length;

/** Tier list boards in meta order, then the hand-kept ones that are no near copy of those */
export function mergeBoards(live: readonly SmeechBoard[], fixed: readonly SmeechBoard[]): SmeechBoard[] {
  const listed = [...live].sort(byMeta);
  const twin = (a: SmeechBoard, b: SmeechBoard) => {
    const ids = new Set(b.units.map((u) => u.champId));
    return a.units.filter((u) => ids.has(u.champId)).length >= a.units.length - 1;
  };
  return [...listed, ...fixed.filter((f) => !listed.some((l) => twin(f, l)))];
}
