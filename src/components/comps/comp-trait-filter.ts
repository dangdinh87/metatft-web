import { calculateSynergies, itemById, resolveCanonicalItemId, traitByName } from '../../data/gameData';
import type { MetaComp, Trait } from '../../types/tft';

/**
 * Trait filter for the comp tier list ("Tộc/Hệ", multi-select).
 *
 * Main use: the game hands you a few emblems (or you lean towards some traits) and you want to know
 * what to play. So picks combine with OR and rank: a comp shows when it plays at least one picked
 * trait, comps playing more of them come first, and at equal count a comp whose build already
 * carries the emblem of a picked trait goes first.
 *
 * A comp "plays" a trait when its final board reaches the trait's first real breakpoint:
 * - normal traits: the lowest breakpoint that needs 2+ units, so a lone Heartsteel unit (whose
 *   1-unit tier is live) does not make every comp with one Heartsteel champion a Heartsteel comp;
 * - unique traits (every breakpoint is 1 unit, e.g. a champion's own trait): simply active.
 * Emblems count (calculateSynergies adds them). Quest-only tiers never count.
 */

function unitBreakpoints(trait: Trait): number[] {
  return trait.effects.filter((e) => !e.questOnly).map((e) => e.minUnits);
}

/** Every breakpoint needs a single unit: the trait belongs to one champion. */
export function isUniqueTrait(trait: Trait): boolean {
  const bps = unitBreakpoints(trait);
  return bps.length > 0 && bps.every((n) => n <= 1);
}

/** Units on board from which the comp counts as playing the trait. */
export function traitPlayThreshold(trait: Trait): number {
  const bps = unitBreakpoints(trait);
  if (bps.length === 0) return Number.POSITIVE_INFINITY;
  const real = bps.filter((n) => n >= 2);
  return real.length > 0 ? Math.min(...real) : Math.min(...bps);
}

export interface CompTraitProfile {
  /** apiNames of the traits the final board plays. */
  played: Set<string>;
  /** apiNames of the traits whose emblem the build puts on a unit. */
  emblems: Set<string>;
}

export function compTraitProfile(comp: MetaComp): CompTraitProfile {
  const played = new Set<string>();
  for (const at of calculateSynergies(comp.units)) {
    if (at.count >= traitPlayThreshold(at.trait)) played.add(at.trait.apiName);
  }
  const emblems = new Set<string>();
  for (const u of comp.units) {
    for (const raw of u.items) {
      const traitName = itemById.get(resolveCanonicalItemId(raw))?.emblemTraitName;
      const apiName = traitName ? traitByName.get(traitName)?.apiName : undefined;
      if (apiName) emblems.add(apiName);
    }
  }
  return { played, emblems };
}

export interface CompTraitFit {
  /** Picked traits the comp plays, in pick order. */
  hits: string[];
  /** Picked traits whose emblem the comp already uses. */
  emblemHits: string[];
  /** Number of picked traits. */
  total: number;
}

/** How well a comp answers the picked traits; null when it plays none of them. */
export function compTraitFit(profile: CompTraitProfile | undefined, picked: ReadonlyArray<string>): CompTraitFit | null {
  if (!profile || picked.length === 0) return null;
  const hits = picked.filter((id) => profile.played.has(id));
  if (hits.length === 0) return null;
  return { hits, emblemHits: hits.filter((id) => profile.emblems.has(id)), total: picked.length };
}

/** Rank key: more picked traits played first, then more of their emblems already in the build. */
export function traitFitScore(fit: CompTraitFit | null | undefined): number {
  return fit ? fit.hits.length * 10 + fit.emblemHits.length : 0;
}

/** For each trait: how many comps of `pool` play it (the number a menu tile shows). */
export function traitPlayCounts(pool: ReadonlyArray<CompTraitProfile>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { played } of pool) for (const id of played) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}
