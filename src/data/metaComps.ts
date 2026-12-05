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
/** Active set's hand-picked off-meta comps ("bài dị"): listed apart from the tier list, never ranked. */
export let OFFBEAT_COMPS: MetaComp[] = loadedSetBundle(ACTIVE_SET_NUMBER)?.offbeatComps ?? [];

export let COMP_COACHING_EN: Record<string, CompCoachingEn> =
  loadedSetBundle(ACTIVE_SET_NUMBER)?.coachingEn ?? {};

onActiveSetChange((setNumber) => {
  const bundle = loadedSetBundle(setNumber);
  META_COMPS = bundle?.comps ?? [];
  OFFBEAT_COMPS = bundle?.offbeatComps ?? [];
  COMP_COACHING_EN = bundle?.coachingEn ?? {};
});

/**
 * An owner-picked comp's definition (lineup, items, name, guide, tier) always comes from the bundle; a live or
 * stored payload only adds its numbers. Without this, a payload stored before the owner edited the comp keeps
 * showing the old lineup until the next rebuild. Other comps pass through unchanged.
 */
export function withCuratedDefinition(comp: MetaComp): MetaComp {
  const def = META_COMPS.find((c) => c.curated && c.id === comp.id);
  if (!def) return comp;
  const { name, nameEn, subtitle, subtitleEn, tier, playstyle, difficulty, units, earlyUnits, carouselPriority, bestAugments, whenToPlay, guide } = def;
  return { ...comp, name, nameEn, subtitle, subtitleEn, tier, curated: true, playstyle, difficulty, units, earlyUnits, carouselPriority, bestAugments, whenToPlay, guide };
}
