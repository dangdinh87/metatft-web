/**
 * Window events that let any part of the page drive the assistant dock without prop drilling
 * (same pattern as OPEN_DETAIL_EVENT). The dock owns the report modal; the footer link fires this.
 */
import { preloadQuietly } from '../../lib/chunk-reload';
export const OPEN_SITE_REPORT_EVENT = 'metatft:open-site-report';

/** Opens the "Report a problem" modal (→ Telegram) for the current page. */
export function openSiteReport(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_SITE_REPORT_EVENT));
}

/** Opens the assistant panel, optionally with a question typed into the composer (not sent). */
export const OPEN_ASSISTANT_EVENT = 'metatft:open-assistant';

export function openAssistant(draft?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<{ draft?: string }>(OPEN_ASSISTANT_EVENT, { detail: { draft } }));
}

/** Warms the assistant panel chunk (palette hover/focus), so opening it has no wait. */
export function preloadAssistantPanel(): void {
  preloadQuietly(() => import('./AssistantChatPanel'));
}
