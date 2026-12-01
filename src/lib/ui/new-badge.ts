/** A "New" badge shows until the end of `until` (UTC day, YYYY-MM-DD), then hides itself so it never goes stale. */
export function isNewBadgeActive(until: string, now: number = Date.now()): boolean {
  return new Date(now).toISOString().slice(0, 10) <= until;
}
