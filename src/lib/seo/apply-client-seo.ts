/**
 * Keeps <head> in sync with the current route after client-side navigation, using the exact
 * same builder as the server so the rendered DOM Googlebot sees matches the SSR head.
 * Unknown/live-only entities (404 on the static dataset) leave the server head untouched.
 */
import { buildPageSeo, setEntityDataProbe, xDefaultPath } from './page-seo';
// Translated article titles (loaded lazily by the /news pages) feed the same builder
export { registerLocalizedArticleMeta } from './page-seo';
import { hasEntityLocaleData } from '../i18n/entity-locale';
import { announce } from '../ui/announce';

// Same index/noindex answer as the Worker: a locale is indexable on entity pages only with its data
setEntityDataProbe(hasEntityLocaleData);
import { parseSitePath } from './site-routes';
import { LOCALES } from './site-config';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function upsertLink(selector: string, attrs: Record<string, string>): void {
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
}

export function applyClientSeo(pathname: string): void {
  if (typeof document === 'undefined') return;
  const canonicalEl = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  // Prefer the server-chosen canonical origin (SITE_URL) over the current host
  const origin = canonicalEl ? new URL(canonicalEl.href).origin : window.location.origin;
  const seo = buildPageSeo({ pathname, origin });
  if (seo.status !== 200) return;

  // A page change inside the app loads no document, so a screen reader says nothing about it: read the new title out
  if (document.title !== seo.title) announce(seo.title);
  document.title = seo.title;
  upsertLink('link[rel="canonical"]', { rel: 'canonical', href: seo.canonical });
  upsertMeta('property', 'og:url', seo.canonical);
  // Player pages: indexability, description and hreflang depend on DB stats only the server has.
  // Recomputing them here (without stats) would flip robots to noindex in Googlebot's rendered DOM.
  if (parseSitePath(pathname)?.player) return;
  upsertMeta('name', 'description', seo.description);
  upsertMeta('name', 'robots', seo.robots);
  upsertMeta('property', 'og:title', seo.title);
  upsertMeta('property', 'og:description', seo.description);
  // Mirror the server: hreflang only between indexable locales, none on noindex locales
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  if (seo.alternates && seo.hreflangLangs.length > 1) {
    for (const l of seo.hreflangLangs) {
      upsertLink(`link[rel="alternate"][hreflang="${LOCALES[l].hreflang}"]`, {
        rel: 'alternate',
        hreflang: LOCALES[l].hreflang,
        href: `${origin}${seo.alternates[l]}`,
      });
    }
    upsertLink('link[rel="alternate"][hreflang="x-default"]', {
      rel: 'alternate',
      hreflang: 'x-default',
      href: `${origin}${xDefaultPath(seo.alternates, seo.hreflangLangs)}`,
    });
  }
}
