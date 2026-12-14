import { useEffect, useState } from 'react';

/** How long typing must pause before a search re-filters a big list (owner 14/12/2026: "search debounce 1 tý"). */
export const SEARCH_DEBOUNCE_MS = 150;

/**
 * The search text a list should filter by: it follows `value` once typing has paused for `delayMs`, so a
 * fast typist re-filters (and re-renders rows) once instead of on every letter. The field itself keeps
 * the live value. Clearing (✕, Escape, "reset filters") applies at once: an emptied box must not keep
 * showing the old matches for a beat.
 *
 * Every search here is local (filters data already loaded); this saves rendering work, not requests.
 */
export function useDebouncedSearch(value: string, delayMs = SEARCH_DEBOUNCE_MS): string {
  const [settled, setSettled] = useState(value);
  const clearing = value.trim() === '';
  useEffect(() => {
    // A cleared box is returned straight away below; the 0 ms update only keeps `settled` in step, so the
    // next word does not flash the matches of the old one
    const timer = window.setTimeout(() => setSettled(value), clearing ? 0 : delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs, clearing]);
  return clearing ? value : settled;
}
