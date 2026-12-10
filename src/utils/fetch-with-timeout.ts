/**
 * fetch() with a deadline, in its own module so light callers (the news hooks) get it without pulling
 * apiClient's comp/game data into their chunk.
 *
 * Without a deadline a stalled request (4G drop, worker stuck on D1) never settled: the page waited
 * forever and any cached promise handed the same hung request to every later caller. The signal also
 * covers reading the body, so a stream that stalls halfway rejects too.
 */

/** Reads (D1 / edge cache) and the quick heuristics. Past this a request counts as failed, so the page can say so and retry. */
export const READ_TIMEOUT_MS = 15_000;

function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal === 'undefined') return undefined;
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  // Safari < 16 has no AbortSignal.timeout
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

export function fetchWithTimeout(url: string, ms = READ_TIMEOUT_MS, init?: RequestInit): Promise<Response> {
  return fetch(url, { ...init, signal: timeoutSignal(ms) });
}
