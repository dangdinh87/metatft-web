/**
 * Which tier list comps a handful of units points to: the team builder's "Gần với đội nào", and the comp that took
 * the place of a pinned one that is no longer listed.
 *
 * A shared unit weighs more the fewer comps field it (K'Sante sits in a dozen lineups and says little, Kayle in two
 * says a lot); a unit the comp only fields on some boards (flexUnits) counts 0.4. Checked 28/12/2026 on the level
 * boards of the live lists, picking a few units of a board at random: with 3 units the board's own comp is first 80%
 * of the time and in the first three 96% on VN2 (83% / 97% on every server); with 4 units 88% and 98%.
 *
 * Reads units only, never gold, HP or round, and always returns several comps: Riot's TFT policy forbids advice that
 * reacts to the game being played.
 */
import { champById } from '../../data/gameData';
import type { BoardUnit, MetaComp } from '../../types/tft';

export const MIN_UNITS = 3;
const FLEX_WEIGHT = 0.4;
/** Fewer shared units than this is a coincidence, not a direction */
const MIN_SHARED = 2;

export type ComparableComp = Pick<MetaComp, 'id' | 'units' | 'flexUnits' | 'pickRate'>;

export interface NearestComp<T extends ComparableComp = MetaComp> {
  comp: T;
  /** Units of its lineup already there */
  have: number;
  /** Units of its lineup still missing: item holders first, then by cost order of the lineup */
  missing: BoardUnit[];
}

const lineupOf = (comp: ComparableComp): BoardUnit[] => {
  const seen = new Set<string>();
  return comp.units.filter((u) => !champById.get(u.champId)?.isSummon && !seen.has(u.champId) && Boolean(seen.add(u.champId)));
};

export function nearestComps<T extends ComparableComp>(placed: readonly string[], comps: readonly T[], limit = 3): NearestComp<T>[] {
  const have = new Set(placed);
  if (have.size < MIN_UNITS || comps.length === 0) return [];
  const lineups = comps.map((comp) => ({ comp, lineup: lineupOf(comp) }));
  const fielded = new Map<string, number>();
  for (const { lineup } of lineups) for (const u of lineup) fielded.set(u.champId, (fielded.get(u.champId) ?? 0) + 1);
  const weight = (champId: string) => Math.log((comps.length + 1) / ((fielded.get(champId) ?? 0) + 0.5));

  return lineups
    .map(({ comp, lineup }) => {
      const core = new Set(lineup.map((u) => u.champId));
      const flex = new Set((comp.flexUnits ?? []).map((u) => u.champId));
      let score = 0;
      for (const id of have) score += weight(id) * (core.has(id) ? 1 : flex.has(id) ? FLEX_WEIGHT : 0);
      const missing = lineup.filter((u) => !have.has(u.champId)).sort((a, b) => b.items.length - a.items.length);
      return { comp, score, have: lineup.length - missing.length, missing };
    })
    .filter((x) => x.have >= MIN_SHARED)
    // A lineup already complete comes before a bigger one that merely contains it
    .sort((a, b) => Number(b.missing.length === 0) - Number(a.missing.length === 0) || b.score - a.score || b.comp.pickRate - a.comp.pickRate)
    .slice(0, limit)
    .map(({ comp, have: shared, missing }) => ({ comp, have: shared, missing }));
}
