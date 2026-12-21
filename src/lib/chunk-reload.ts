/**
 * Recovery from "the page's JS chunk is gone": after a deploy, a tab opened on the previous build
 * asks for hashed chunks that no longer exist. One guarded reload picks up the new build.
 * Shared by the global `vite:preloadError` handler (main.tsx) and the page ErrorBoundary, because
 * React.lazy caches a rejected import: re-rendering never recovers, only a reload does.
 */
const KEY = 'metatft:chunk-reload';
/** At most one automatic reload per minute: a later deploy in the same tab still recovers, a chunk that
 *  is truly broken can't trap the tab in a reload loop. */
const MIN_GAP_MS = 60_000;

const CHUNK_ERROR_RE =
  /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS|Expected a JavaScript-or-Wasm module script/i;

/** Last reload time: sessionStorage, or window.name when storage is blocked (it survives a reload). */
const NAME_PREFIX = 'metatft-chunk-reload:';
function readLast(): number {
  try {
    const v = sessionStorage.getItem(KEY);
    if (v) return Number(v) || 0;
  } catch {
    // blocked: fall back to window.name
  }
  return window.name.startsWith(NAME_PREFIX) ? Number(window.name.slice(NAME_PREFIX.length)) || 0 : 0;
}
function writeLast(ts: number): boolean {
  try {
    sessionStorage.setItem(KEY, String(ts));
    return true;
  } catch {
    // Only take window.name when nobody else uses it
    if (window.name === '' || window.name.startsWith(NAME_PREFIX)) {
      window.name = NAME_PREFIX + ts;
      return true;
    }
    return false;
  }
}

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return CHUNK_ERROR_RE.test(msg);
}

/** Reload once (guarded). Returns false when it did not reload: offline, or reloaded too recently. */
export function reloadOnceForChunkError(): boolean {
  // Offline: a reload would land on the browser's error page; the next navigation retries instead
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (Date.now() - readLast() < MIN_GAP_MS) return false;
  if (!writeLast(Date.now())) return false; // nowhere to remember the reload: never risk a loop
  window.location.reload();
  return true;
}

/**
 * Chunks warmed ahead of use (idle warm-up, hover, the moment before a tab switch) in flight. While any is, a
 * `vite:preloadError` is theirs to swallow: a warm-up that hits a chunk gone after a deploy used to reload the
 * page the reader was on, then leave an uncaught "Failed to fetch dynamically imported module" (22/12/2026). The
 * page that really renders the chunk still recovers through its ErrorBoundary (one guarded reload).
 */
let warming = 0;

export function isWarmingChunks(): boolean {
  return warming > 0;
}

/** Load a chunk ahead of use: errors are ignored (the real render reports and recovers them). */
export function preloadQuietly(load: () => Promise<unknown>): void {
  warming += 1;
  let pending: Promise<unknown>;
  try {
    pending = load();
  } catch {
    warming -= 1;
    return;
  }
  pending.then(
    () => {
      warming -= 1;
    },
    () => {
      warming -= 1;
    }
  );
}
