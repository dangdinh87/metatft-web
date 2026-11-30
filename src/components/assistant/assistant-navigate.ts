/**
 * Turns the assistant's unprefixed links ("/champions/ahri") into the reader's locale path and
 * navigates in-app (pushState + popstate, which App.tsx already listens to) — no page reload.
 */
import { langFromPathname } from '../../lib/seo/site-config';
import { buildSitePath, parseSitePath } from '../../lib/seo/site-routes';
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
  window.history.pushState(isDetail ? { tftDetail: true } : null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: scrollBehavior() });
}

/**
 * Models sometimes write absolute links despite the prompt — "https://MetaTFT.cc/comps/x", even a
 * hallucinated "https://www.metatft.com/champions/ahri". The model is never allowed to link out, so
 * any absolute markdown link whose PATH is a real route of this site is rewritten to that path
 * (stays clickable, still yields comp cards). Anything else is left as is and renders as text.
 */
export function normalizeAssistantLinks(text: string): string {
  return text.replace(/\]\(\s*https?:\/\/\s*[^/\s)]*(\/[^)\s]*)?\s*\)/gi, (match, path: string | undefined) => {
    const target = path || '/';
    return parseSitePath(target.split('?')[0]) ? `](${target})` : match;
  });
}

