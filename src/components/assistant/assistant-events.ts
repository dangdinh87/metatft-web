/**
 * Window events that let any part of the page drive the assistant dock without prop drilling
 * (same pattern as OPEN_DETAIL_EVENT). The dock owns the report modal; the footer link fires this.
 */
export const OPEN_SITE_REPORT_EVENT = 'metatft:open-site-report';

/** Opens the "Report a problem" modal (→ Telegram) for the current page. */
export function openSiteReport(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_SITE_REPORT_EVENT));
}
