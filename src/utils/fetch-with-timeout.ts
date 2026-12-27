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

const RETRY_STATUS = new Set([500, 502, 503, 504]);
const RETRY_DELAY_MS = 500;

/**
 * A GET of our own read API, asked once more when the server answers 5xx. Those come in short bursts (28/12/2026:
 * 118 of /api/tft/insights in 5 days, the same URLs answering 200 right after), and callers hide a block whose
 * numbers did not load, so one blip took it off the page. A timeout or a dropped connection is not retried here:
 * the reader has waited the whole deadline already, and the pages ask again when the device is back online.
 */
export async function fetchReadWithRetry(url: string, ms = READ_TIMEOUT_MS): Promise<Response> {
  const res = await fetchWithTimeout(url, ms);
  if (!RETRY_STATUS.has(res.status)) return res;
  await new Promise((done) => setTimeout(done, RETRY_DELAY_MS + Math.random() * RETRY_DELAY_MS));
  return fetchWithTimeout(url, ms).catch(() => res);
}
