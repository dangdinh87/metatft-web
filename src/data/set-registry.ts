/**
 * Which TFT sets the app ships data for, and which one is live on Riot's ranked servers.
 *
 * - `live`: the set ranked players are on today. Server-side code (match sync, clustering) always
 *   uses it, because the Riot matches we pull belong to it.
 * - `pbe`: next set, from PBE data. Stats are provisional. It gets the `/pbe` hub and that hub's
 *   SEO (sitemap, llms.txt, FAQ, footer link); with no `pbe` entry in SETS, /pbe redirects to the
 *   tier list (see retiredPbeRedirect in lib/seo/page-seo.ts).
 * - `archive`: a finished set kept reachable (`?set=`, set picker) as a lazy chunk. Static data
 *   only: no live stats and no pages of its own in the sitemap.
 *
 * Changing the live set: docs/set-cutover-runbook.md.
 *
 * The browser picks a set from `/pbe`, `?set=` or the last PBE choice saved in localStorage, falling
 * back to the live set. Switching happens in place (no page reload): `switchActiveSet` loads the
 * set's data chunk if needed (set-datasets.ts), swaps the module-level data, then the React tree
 * remounts under the new set inside a View Transition (cross-fade). Modules that derive module-level caches from the
 * active dataset rebuild them through `onActiveSetChange`.
 */
import { loadSetBundle } from './set-datasets';

export type SetStatus = 'live' | 'pbe' | 'archive';

export interface SetInfo {
  setNumber: number;
  patch: string;
  status: SetStatus;
  nameVi: string;
  nameEn: string;
  /**
   * When ranked games of this set can first exist (UTC, a little before the earliest region's patch).
   * The match crawler asks Riot only for games after this, so pre-launch ticks spend no requests on
   * old-set games it would throw away (dev keys: 100 requests / 2 min).
   */
  rankedStartUtc?: string;
}

export const SETS: readonly SetInfo[] = [
  { setNumber: 19, patch: '19.1', status: 'live', nameVi: 'Nhạc Hội Muôn Màu', nameEn: 'Prismatic Tour', rankedStartUtc: '2026-12-01T12:00:00Z' },
  { setNumber: 18, patch: '18.7', status: 'archive', nameVi: 'Khu Rừng Mê Hoặc', nameEn: 'Enchanted Wilds' },
];

export const LIVE_SET_NUMBER = SETS.find((s) => s.status === 'live')!.setNumber;

/** Epoch ms of the live set's first possible ranked game; 0 when unknown (crawl everything) */
export const LIVE_SET_RANKED_START_MS = Date.parse(SETS.find((s) => s.status === 'live')!.rankedStartUtc ?? '') || 0;

const STORAGE_KEY = 'metatft:set';

function isKnownSet(n: number): boolean {
  return SETS.some((s) => s.setNumber === n);
}

function setInfo(n: number): SetInfo {
  return SETS.find((s) => s.setNumber === n)!;
}

/** /pbe (optionally under a locale prefix, e.g. /ko/pbe) always shows the PBE set. */
const PBE_PATH = /^(\/[a-z]{2}(-[a-z]{2})?)?\/pbe\/?$/;

export const PBE_SET: SetInfo | undefined = SETS.find((s) => s.status === 'pbe');

/** The set a URL names on its own (/pbe or ?set=), or null when it relies on the default. */
function setNumberFromUrl(href: string): number | null {
  const url = new URL(href);
  if (PBE_SET && PBE_PATH.test(url.pathname)) return PBE_SET.setNumber;
  const fromUrl = Number(url.searchParams.get('set'));
  return isKnownSet(fromUrl) ? fromUrl : null;
}

function readActiveSetNumber(): number {
  if (typeof window === 'undefined') return LIVE_SET_NUMBER;
  try {
    const fromUrl = setNumberFromUrl(window.location.href);
    if (fromUrl !== null) return fromUrl;
    // Only a saved PBE choice sticks. A saved live/archive number is stale after a set cutover
    // (someone who picked Set 18 while it was live must land on the new live set, not the archive);
    // an archive set stays reachable through its ?set= URL.
    const fromStorage = Number(window.localStorage.getItem(STORAGE_KEY));
    if (isKnownSet(fromStorage) && setInfo(fromStorage).status === 'pbe') return fromStorage;
  } catch {
    // Private mode / blocked storage: use the live set.
  }
  return LIVE_SET_NUMBER;
}

/**
 * The active set. These are live ES-module bindings: importers always read the current value, so
 * read them at call/render time, never copy them into a module-level constant.
 */
export let ACTIVE_SET_NUMBER = readActiveSetNumber();
export let ACTIVE_SET: SetInfo = setInfo(ACTIVE_SET_NUMBER);

// ---------------------------------------------------------------------------
// Data-layer hooks: run synchronously, in module-evaluation order (gameData first, then the
// modules that derive caches from it), before React re-renders under the new set.
// ---------------------------------------------------------------------------

type SetChangeHook = (setNumber: number) => void;
const dataHooks: SetChangeHook[] = [];

/** Rebuild a module-level cache whenever the active set changes. */
export function onActiveSetChange(hook: SetChangeHook): void {
  dataHooks.push(hook);
}

type SetPreparer = (setNumber: number) => Promise<void>;
const preparers: SetPreparer[] = [];

/** Async work that must finish after the data swap and before the first render of the new set. */
export function onPrepareActiveSet(prepare: SetPreparer): void {
  preparers.push(prepare);
}

// React subscription (useActiveSet)
const subscribers = new Set<() => void>();

export function subscribeActiveSet(listener: () => void): () => void {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

export function getActiveSetNumber(): number {
  return ACTIVE_SET_NUMBER;
}

/** True while the PBE set is the one shown (via /pbe or ?set=). */
export function isPbeActive(): boolean {
  return Boolean(PBE_SET && ACTIVE_SET_NUMBER === PBE_SET.setNumber);
}

/** Lets the UI host (main.tsx) commit React's update synchronously inside a View Transition. */
let commitRenderer: (notify: () => void) => void = (notify) => notify();
export function setActiveSetCommitRenderer(fn: (notify: () => void) => void): void {
  commitRenderer = fn;
}

function notifySubscribers(): void {
  for (const listener of subscribers) listener();
}

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

let switchSeq = 0;

async function applyActiveSet(setNumber: number, updateUrl: (() => void) | null): Promise<void> {
  const seq = ++switchSeq;
  // The target set's data chunk must be in memory before the data hooks rebind to it
  try {
    await loadSetBundle(setNumber);
  } catch {
    return; // offline or chunk gone: stay on the current set
  }
  if (seq !== switchSeq) return;
  const swapData = () => {
    // Push the new URL BEFORE the data hooks run: redirect-missing-detail rewrites the *current* entry
    // (missing detail → hub). Pushing after them rewrote the old entry instead, then pushed the missing
    // detail page (+?set=) on top: the switch landed on 'not found' and Back went to the hub.
    updateUrl?.();
    ACTIVE_SET_NUMBER = setNumber;
    ACTIVE_SET = setInfo(setNumber);
    for (const hook of dataHooks) hook(setNumber);
  };
  // Swap first so async preparers (localized entity names) patch the new dataset
  swapData();
  await Promise.all(preparers.map((p) => p(setNumber).catch(() => undefined)));
  if (seq !== switchSeq) return; // a newer switch won

  const commit = () => {
    commitRenderer(notifySubscribers);
  };

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };
  if (doc.startViewTransition && !prefersReducedMotion()) {
    document.documentElement.dataset.setSwitch = '1';
    const vt = doc.startViewTransition(commit);
    void vt.finished.finally(() => {
      delete document.documentElement.dataset.setSwitch;
    });
  } else {
    commit();
  }
}

/**
 * Switches the shown set in place: saves the choice, rewrites the URL (`?set=` / leaves /pbe),
 * swaps the data and re-renders the app under a cross-fade. Back undoes the switch.
 */
export function switchActiveSet(setNumber: number): void {
  if (!isKnownSet(setNumber) || setNumber === ACTIVE_SET_NUMBER) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(setNumber));
  } catch {
    // ignore
  }
  const url = new URL(window.location.href);
  // Leaving the /pbe hub for another set: go to that locale's tier list instead
  if (PBE_PATH.test(url.pathname) && setNumber !== PBE_SET?.setNumber) {
    url.pathname = url.pathname.replace(/\/pbe\/?$/, '') || '/';
  }
  if (setNumber === LIVE_SET_NUMBER) url.searchParams.delete('set');
  else url.searchParams.set('set', String(setNumber));
  url.searchParams.delete('comp');
  // Query-based champion details carry an exact ID for the current set.
  if (url.searchParams.get('detail') === 'unit') {
    url.searchParams.delete('detail');
    url.searchParams.delete('id');
  }
  const next = `${url.pathname}${url.search}${url.hash}`;
  void applyActiveSet(setNumber, () => window.history.pushState(null, '', next));
}

// Back/forward across a set switch: every in-app URL under a non-live set carries /pbe or ?set=,
// so the URL alone says which set that history entry showed.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const fromUrl = setNumberFromUrl(window.location.href) ?? LIVE_SET_NUMBER;
    if (fromUrl === ACTIVE_SET_NUMBER) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(fromUrl));
    } catch {
      // ignore
    }
    void applyActiveSet(fromUrl, null);
  });
}
