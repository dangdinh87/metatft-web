import type { Trait } from '../types/tft';

export type TraitKind = 'origin' | 'class' | 'unique';

/** Single-breakpoint (1 unit) traits belong to one champion and are neither origin nor class. */
export function isUniqueTrait(trait: Trait): boolean {
  return trait.effects.length <= 1 && (trait.effects[0]?.minUnits ?? 1) <= 1;
}

/**
 * Origin / class / unique for any set. A one-unit trait (single breakpoint at 1) is always 'unique' —
 * it belongs to one headliner even when the data tags it 'origin' (Set 19: Emo, Country, …). Otherwise
 * the dataset's own `kind` wins (Set 19+ ships it); older datasets fall back to the per-set name lists.
 */
export function traitKind(
  trait: Trait,
  legacy?: { origins: ReadonlySet<string>; classes: ReadonlySet<string> }
): TraitKind {
  if (isUniqueTrait(trait)) return 'unique';
  if (trait.kind) return trait.kind;
  if (legacy?.origins.has(trait.name)) return 'origin';
  if (legacy?.classes.has(trait.name)) return 'class';
  return 'unique';
}
