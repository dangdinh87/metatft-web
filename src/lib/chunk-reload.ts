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

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return CHUNK_ERROR_RE.test(msg);
}

/** Reload once (guarded). Returns false when it did not reload: offline, or reloaded too recently. */
export function reloadOnceForChunkError(): boolean {
  // Offline: a reload would land on the browser's error page; the next navigation retries instead
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < MIN_GAP_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage blocked (privacy mode, sandboxed iframe): still recover, the browser stops real loops
  }
  window.location.reload();
  return true;
}
