/** A "New" badge shows until the end of `until` (UTC day, YYYY-MM-DD), then hides itself so it never goes stale. */
export function isNewBadgeActive(until: string, now: number = Date.now()): boolean {
  return new Date(now).toISOString().slice(0, 10) <= until;
}

/** A feature in the header menus is "Mới" for two weeks (owner 28/12/2026). */
export const NAV_FEATURE_NEW_DAYS = 14;

/** Last UTC day of the badge for a feature that went live on `addedOn` (YYYY-MM-DD). */
export function navNewUntil(addedOn: string): string {
  return new Date(Date.parse(`${addedOn}T00:00:00Z`) + NAV_FEATURE_NEW_DAYS * 86_400_000).toISOString().slice(0, 10);
}
