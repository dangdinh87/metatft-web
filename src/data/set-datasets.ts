// Per-set data bundles (dataset JSON + meta comps + EN coaching), keyed by set number.
//
// The live set ships in the initial bundle (static import below), so the tier list renders with no
// extra request. Every other set (today: Set 19 on PBE) is a separate chunk fetched on demand:
// - gameData.ts awaits it at load when the page opens on that set (/pbe or ?set=19),
// - set-registry.ts awaits it before an in-place set switch,
// - the Navbar set menu warms it on hover.
// Keeping the PBE set out of the first load cuts ~0.75 MB of JS parse from every live-set visit.
//
// When the live set changes, move its static import here and turn the old one into a loader
// (and point the backdrop preload in index.html at the new set's art).
import type { MetaComp, TftSetDataset } from '../types/tft';
import liveDataset from './tft-set18.json';
import { COMP_COACHING_EN as liveCoachingEn, META_COMPS as liveComps } from './meta-comps-set18';

export interface CompCoachingEn {
  tags: string[];
  whenToPlay: string[];
  guide: string[];
}

export interface SetBundle {
  data: TftSetDataset;
  comps: MetaComp[];
  coachingEn: Record<string, CompCoachingEn>;
}

const LOADED = new Map<number, SetBundle>([
  [18, { data: liveDataset as unknown as TftSetDataset, comps: liveComps, coachingEn: liveCoachingEn }],
]);

const LOADERS: Record<number, () => Promise<SetBundle>> = {
  19: async () => {
    const [data, comps, coaching] = await Promise.all([
      import('./tft-set19.json'),
      import('./meta-comps-set19.json'),
      import('./meta-comps-set19-coaching-en.json'),
    ]);
    return {
      data: data.default as unknown as TftSetDataset,
      comps: comps.default as unknown as MetaComp[],
      coachingEn: coaching.default as Record<string, CompCoachingEn>,
    };
  },
};

// In-flight loads in this tab, so a hover warm-up and the switch itself share one fetch
const PENDING = new Map<number, Promise<SetBundle | undefined>>();

/** The bundle of a set that is already in memory, or undefined. */
export function loadedSetBundle(setNumber: number): SetBundle | undefined {
  return LOADED.get(setNumber);
}

/** Loads a set's bundle (no-op when it is in memory). Resolves undefined for an unknown set. */
export function loadSetBundle(setNumber: number): Promise<SetBundle | undefined> {
  const ready = LOADED.get(setNumber);
  if (ready) return Promise.resolve(ready);
  const loader = LOADERS[setNumber];
  if (!loader) return Promise.resolve(undefined);
  let pending = PENDING.get(setNumber);
  if (!pending) {
    pending = loader()
      .then((bundle) => {
        LOADED.set(setNumber, bundle);
        return bundle;
      })
      .finally(() => PENDING.delete(setNumber));
    PENDING.set(setNumber, pending);
  }
  return pending;
}

/** Server/Worker entry points: load every set before serving (the /pbe hub reads the PBE set). */
export function loadAllSetBundles(): Promise<unknown> {
  return Promise.all(Object.keys(LOADERS).map((n) => loadSetBundle(Number(n))));
}
