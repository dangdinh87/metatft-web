/**
 * Turns the assistant's unprefixed links ("/champions/ahri") into the reader's locale path and
 * navigates in-app (pushState + popstate, which App.tsx already listens to) — no page reload.
 */
import { langFromPathname } from '../../lib/seo/site-config';
import { buildSitePath, parseSitePath } from '../../lib/seo/site-routes';
import { entitySlugFromId } from '../../lib/seo/entity-slugs';
import { tftData } from '../../data/gameData';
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

/** Champion / item / trait name (lowercased) → its unprefixed page path, built once on first use. */
let namePaths: Map<string, string> | null = null;
function pathForName(label: string): string | null {
  if (!namePaths) {
    namePaths = new Map();
    const add = (names: Array<string | undefined>, segment: string, slug: string | undefined) => {
      if (!slug) return;
      for (const n of names) if (n && !namePaths!.has(n.toLowerCase())) namePaths!.set(n.toLowerCase(), `/${segment}/${slug}`);
    };
    for (const c of tftData.champions) add([c.name, c.nameEn], 'champions', entitySlugFromId('unit', c.apiName, 'en'));
    for (const i of tftData.items) add([i.name, i.nameEn], 'items', entitySlugFromId('item', i.apiName, 'en'));
    for (const t of tftData.traits) add([t.name, t.nameEn], 'traits', entitySlugFromId('trait', t.apiName, 'en'));
  }
  return namePaths.get(label.trim().toLowerCase()) ?? null;
}

const isRoute = (target: string) => Boolean(parseSitePath(target.split('?')[0]));

/**
 * Repairs the assistant's markdown links before rendering. Models break them three ways despite the
 * prompt (Choncc test 08/12/2026):
 * - absolute links: "https://MetaTFT.cc/comps/x", "https://metaftf.cc/items/x", even metatft.com;
 * - relative links without the leading slash: "items/infinity-edge" (dead on a detail page);
 * - guessed slugs: "/items/bf-sword" for Kiếm B.F., "/items/gauntlet" for Găng Đấu Tập.
 * The path is kept when it is a real route of this site; otherwise the link label is looked up as a
 * champion / item / trait name. Anything still unknown is left as is and renders as plain text.
 */
export function normalizeAssistantLinks(text: string): string {
  return text.replace(/\[([^\]]+)\]\(\s*([^)\s]*)\s*\)/g, (match, label: string, raw: string) => {
    const abs = raw.match(/^https?:\/\/[^/\s]*(\/.*)?$/i);
    if (!abs && /^[a-z][a-z0-9+.-]*:/i.test(raw)) return match; // mailto:, javascript:… stay text
    let target = abs ? abs[1] || '/' : raw.startsWith('/') ? raw : `/${raw}`;
    if (target.startsWith('//')) target = '';
    if (target && isRoute(target)) return `[${label}](${target})`;
    const byName = pathForName(label);
    return byName ? `[${label}](${byName})` : match;
  });
}
