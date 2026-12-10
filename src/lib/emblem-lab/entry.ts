import { canonicalEmblemLabItemId, makeEmblemRules } from './catalog';

/** Returns the canonical prefill ID only if the current verified planner can select it. */
export function getEmblemLabEntryId(setNumber: number, itemId: string): string | undefined {
  const id = canonicalEmblemLabItemId(setNumber, itemId);
  return makeEmblemRules(setNumber)?.emblems.find((emblem) => emblem.id === id)?.id;
}
