/**
 * The site's own count of the same actions Google Analytics gets (src/lib/track.ts), readable within minutes instead
 * of a day or two later. Actions wait a few seconds and leave together; what is still waiting goes out when the page is
 * hidden (sendBeacon outlives the page). Counted by worker/event-counter.ts, described in /legal#privacy.
 *
 * Two names exist only here: `visit` (once per tab session: how many people came) and `page_error` (a page that broke:
 * the kind of error and the page, never what was on it).
 */
import type { TrackEvent } from './track';

export const COUNT_PATH = '/api/e';
export const BEACON_ONLY_EVENTS = ['visit', 'page_error'] as const;
export type CountedEvent = TrackEvent | (typeof BEACON_ONLY_EVENTS)[number];
/** [name, item, place, detail] */
export type CountedRow = [CountedEvent, string, string, string];

export const MAX_ROWS = 20;
const FLUSH_MS = 4_000;
const VISIT_KEY = 'metatft:visit-counted';

const waiting: CountedRow[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

/** metatft.cc only, like GA: local dev, previews and tests count nothing */
const counts = () => typeof window !== 'undefined' && /(^|\.)metatft\.cc$/.test(window.location?.hostname ?? '');

export function flushCounts(): void {
  clearTimeout(timer);
  timer = undefined;
  if (waiting.length === 0) return;
  const body = JSON.stringify({ path: window.location.pathname, ref: document.referrer, rows: waiting.splice(0, MAX_ROWS) });
  if (!navigator.sendBeacon?.(COUNT_PATH, body)) void fetch(COUNT_PATH, { method: 'POST', body, keepalive: true }).catch(() => {});
  if (waiting.length > 0) flushCounts();
}

export function countEvent(name: CountedEvent, params: Record<string, string> = {}): void {
  if (!counts()) return;
  waiting.push([name, params.item ?? '', params.place ?? '', params.action ?? params.by ?? params.shape ?? '']);
  if (waiting.length >= MAX_ROWS) flushCounts();
  else timer ??= setTimeout(flushCounts, FLUSH_MS);
}

/** "Cannot read properties of undefined (reading 'id')": kept short, without numbers or addresses that would split one bug in many */
export function errorLabel(error: unknown): string {
  const e = error instanceof Error ? error : new Error(String(error ?? 'unknown'));
  return `${e.name}: ${e.message}`.replace(/https?:\/\/\S+/g, '<url>').replace(/\d+/g, '#').slice(0, 120);
}

const seenErrors = new Set<string>();
/** `place`: "page" when the reader lost the page (ErrorBoundary), "script" for an error the page survived */
export function countPageError(error: unknown, place: 'page' | 'script'): void {
  const item = errorLabel(error);
  if (seenErrors.has(item) || seenErrors.size >= 5) return;
  seenErrors.add(item);
  countEvent('page_error', { item, place });
}

/** Errors of browser extensions and of scripts from other sites are not ours to fix */
const ours = (e: ErrorEvent) => Boolean(e.error) && (e.filename || '').startsWith(window.location.origin);

export function installEventCounter(): void {
  if (!counts()) return;
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushCounts());
  window.addEventListener('pagehide', flushCounts);
  window.addEventListener('error', (e) => ours(e) && countPageError(e.error, 'script'));
  try {
    if (sessionStorage.getItem(VISIT_KEY)) return;
    sessionStorage.setItem(VISIT_KEY, '1');
  } catch {
    /* storage blocked: counted once per page load instead */
  }
  countEvent('visit');
}
