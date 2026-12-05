// Per-set data bundles (dataset JSON + meta comps + EN coaching), keyed by set number.
//
// The live set (today: Set 19) ships in the initial bundle (static import below), so the tier list
// renders with no extra request. Every other set (none today) is a separate chunk fetched on demand:
// - gameData.ts awaits it at load when the page opens on that set (?set=N, or /pbe for a PBE set),
// - set-registry.ts awaits it before an in-place set switch,
// - the Navbar set menu warms it on hover.
// Keeping the other sets out of the first load cuts ~0.9 MB of JS parse from every live-set visit.
//
// When the live set changes, move its static import here and turn the old one into a loader
// (and point the backdrop preload in index.html at the new set's art). Full steps:
// docs/set-cutover-runbook.md.
import type { MetaComp, TftSetDataset } from '../types/tft';
import liveDataset from './tft-set19.json';
import liveCompsJson from './meta-comps-set19.json';
import liveCoachingEn from './meta-comps-set19-coaching-en.json';
// Comps the site owner adds by hand (tier S+) and generated comps the owner took off the site
// (`hiddenIds`). Kept apart from the generated file so a re-run of scripts/build-set19-provisional.mjs
// never undoes them; curated comps list first.
import curatedSet19 from './curated-comps-set19.json';

/** Comp ids the owner removed: kept out of the bundle, the live clustering output and the stored payload. */
export const HIDDEN_COMP_IDS: ReadonlySet<string> = new Set(curatedSet19.hiddenIds);

// "Bài dị": off-meta comps the owner adds by hand. Kept out of the generated comps file (a re-run of
// scripts/build-set19-provisional.mjs never wipes them) and out of `comps`: they are never ranked.
import offbeatSet19 from './offbeat-comps-set19.json';

export interface CompCoachingEn {
  tags: string[];
  whenToPlay: string[];
  guide: string[];
}

export interface SetBundle {
  data: TftSetDataset;
  comps: MetaComp[];
  /** Hand-picked off-meta comps ("bài dị"), shown above the tier list and never ranked */
  offbeatComps?: MetaComp[];
  coachingEn: Record<string, CompCoachingEn>;
}

const LOADED = new Map<number, SetBundle>([
  [
    19,
    {
      data: liveDataset as unknown as TftSetDataset,
      comps: [
        // An owner-picked comp listed in hiddenIds is off the site too (its definition stays in the file)
        ...(curatedSet19.comps as unknown as MetaComp[]).filter((c) => !HIDDEN_COMP_IDS.has(c.id)),
        ...(liveCompsJson as unknown as MetaComp[]).filter((c) => !HIDDEN_COMP_IDS.has(c.id)),
      ],
      offbeatComps: offbeatSet19.comps as unknown as MetaComp[],
      coachingEn: { ...(liveCoachingEn as Record<string, CompCoachingEn>), ...curatedSet19.coachingEn, ...offbeatSet19.coachingEn },
    },
  ],
]);

// Lazy loaders for sets other than the live one (none today: Set 18 was dropped from the site)
const LOADERS: Record<number, () => Promise<SetBundle>> = {};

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

/**
 * Server/Worker entry point: load these sets before serving. Pass the PBE set(s): the /pbe hub
 * renders them server-side. The live set is already in memory and an archive set is browser-only.
 */
export function loadSetBundles(setNumbers: readonly number[]): Promise<unknown> {
  return Promise.all(setNumbers.map((n) => loadSetBundle(n)));
}
