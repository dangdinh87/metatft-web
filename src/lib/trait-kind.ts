import type { Trait } from '../types/tft';

export type TraitKind = 'origin' | 'class' | 'unique';

/** Single-breakpoint (1 unit) traits belong to one champion and are neither origin nor class. */
export function isUniqueTrait(trait: Trait): boolean {
  return trait.effects.length <= 1 && (trait.effects[0]?.minUnits ?? 1) <= 1;
}

/**
 * Origin / class / unique for any set. The dataset's own `kind` wins (Set 19+ ships it for every
 * trait); older datasets without it fall back to the caller's per-set name lists.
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
