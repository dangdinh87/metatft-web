import type { MetaComp } from '../types/tft';
import { ACTIVE_SET_NUMBER, onActiveSetChange } from './set-registry';
import { loadedSetBundle, type CompCoachingEn } from './set-datasets';
export { HIDDEN_COMP_IDS } from './set-datasets';
// gameData.ts awaits the active set's bundle at load; importing it first keeps that order here.
import './gameData';

export type { CompCoachingEn };

// Set 18: hand-written comps. Set 19 (PROVISIONAL): generated from PBE comps by
// scripts/build-set19-provisional.mjs. Bundles load per set (set-datasets.ts).

/** Active set's comps (live binding: follows in-place set switches). */
export let META_COMPS: MetaComp[] = loadedSetBundle(ACTIVE_SET_NUMBER)?.comps ?? [];

/** Comps of a loaded set (the /pbe hub renders the PBE set's comps server-side). */
export function compsForSet(setNumber: number): MetaComp[] | undefined {
  return loadedSetBundle(setNumber)?.comps;
}
export let COMP_COACHING_EN: Record<string, CompCoachingEn> =
  loadedSetBundle(ACTIVE_SET_NUMBER)?.coachingEn ?? {};

onActiveSetChange((setNumber) => {
  const bundle = loadedSetBundle(setNumber);
  META_COMPS = bundle?.comps ?? [];
  COMP_COACHING_EN = bundle?.coachingEn ?? {};
});
