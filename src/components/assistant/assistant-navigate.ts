/**
 * Turns the assistant's unprefixed links ("/champions/ahri") into the reader's locale path and
 * navigates in-app (pushState + popstate, which App.tsx already listens to) — no page reload.
 */
import { langFromPathname } from '../../lib/seo/site-config';
import { buildSitePath, parseSitePath } from '../../lib/seo/site-routes';
import { keepViewFilters } from '../../lib/ui/keep-view-filters';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';

/** Locale-prefixed in-app href, or null when the path is not a real site route. */
export function resolveAssistantHref(raw: string): string | null {
  if (!raw.startsWith('/') || raw.startsWith('//')) return null;
  const [pathname, query = ''] = raw.split('?');
  const route = parseSitePath(pathname);
  if (!route) return null;
  const lang = langFromPathname(window.location.pathname);
  const built = buildSitePath({ ...route, lang });
  const qs = built.fallbackDetail && route.detail
    ? `?detail=${route.detail.kind}&id=${encodeURIComponent(route.detail.id)}`
    : query
      ? `?${query}`
      : '';
  return `${built.pathname}${qs}`;
}

export function navigateInApp(href: string): void {
  const isDetail = Boolean(parseSitePath(href.split('?')[0])?.detail);
  window.history.pushState(isDetail ? { tftDetail: true } : null, '', keepViewFilters(href, window.location.search));
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: scrollBehavior() });
}
