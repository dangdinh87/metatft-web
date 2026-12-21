/**
 * Helpers shared by the champion page panels (the old top band became champion-identity-card.tsx and the
 * performance panel on 21/12/2026, Blitz layout).
 */
import type { Trait } from '../../../types/tft';

/** Health ×1.8 and attack damage ×1.5 per star (Riot's scaling); 0 = no value in the source data. */
export function statAtStar(base: number, mult: number, star: number): string {
  if (!(base > 0)) return '—';
  return String(Math.round(base * mult ** (star - 1)));
}

/** The trait's top tier style, so a crest looks the same wherever it appears on the page. */
export function traitTopStyle(trait: Trait): number {
  return trait.effects.reduce((best, e) => Math.max(best, e.style), 1);
}
