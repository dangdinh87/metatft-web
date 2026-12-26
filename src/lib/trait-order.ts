/**
 * The order traits are shown in, everywhere a board's traits are listed.
 *
 * calculateSynergies sorts a colour by how many units a trait counts, which put K/DA (6 units, second of its seven
 * breakpoints) before Renegade (4 units, third of four) on "Ngoại Đạo Qiyana" (owner 27/12/2026). Kept apart from it:
 * naming and clustering read that order, so changing it there would rename comps.
 */
import type { ActiveTrait } from '../types/tft';

/** Breakpoints the board has passed (quest-only tiers are not reached by counting units) */
const breakpointsReached = (s: ActiveTrait) => s.trait.effects.filter((e) => !e.questOnly && s.count >= e.minUnits).length;

/** Where the trait's name stands in the comp's name as whole words, -1 when it is not there */
function placeInName(compName: string, trait: string): number {
  const isLetter = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
  for (let at = compName.indexOf(trait); at >= 0; at = compName.indexOf(trait, at + 1)) {
    if (!isLetter(compName[at - 1]) && !isLetter(compName[at + trait.length])) return at;
  }
  return -1;
}

/**
 * Active traits: the ones the comp is named after first (in the name's order), then by colour, by breakpoints reached and
 * by count. Inactive ones keep their order, after them.
 */
export function orderTraits(traits: readonly ActiveTrait[], compName = ''): ActiveTrait[] {
  const rank = (s: ActiveTrait) => {
    const at = [s.trait.name, s.trait.nameEn].map((n) => (n ? placeInName(compName, n) : -1)).filter((i) => i >= 0);
    return at.length ? Math.min(...at) : Number.MAX_SAFE_INTEGER;
  };
  const active = traits
    .filter((s) => s.style > 0)
    .map((s) => ({ s, rank: rank(s), reached: breakpointsReached(s) }))
    .sort((a, b) => a.rank - b.rank || b.s.style - a.s.style || b.reached - a.reached || b.s.count - a.s.count)
    .map((x) => x.s);
  return [...active, ...traits.filter((s) => s.style <= 0)];
}
