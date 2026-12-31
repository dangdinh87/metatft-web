import { isThinComp } from '../../lib/consensus/rare-comp';
import type { MetaComp } from '../../types/tft';
import { mergeStaticAndLiveComps } from './merge-live-comps';

/** Emblem Lab's comps for a live `/api/tft/comps` payload's comps (never the bundled guides: those are no pool) */
export function emblemLabPool(liveComps: MetaComp[]): MetaComp[] {
  return mergeStaticAndLiveComps(liveComps).filter((comp) => !isThinComp(comp));
}
