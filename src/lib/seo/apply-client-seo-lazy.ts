/**
 * applyClientSeo without its weight on first load: the head builder (page-seo + seo-copy, ~40 KB
 * gzip) is the same code the Worker runs, and the Worker already sent the right <head> for the
 * landing URL. So the module is fetched the first time the head actually has to change on the
 * client (a route change, a newly observed patch), not with the app bundle.
 */
import type { SiteLang } from './site-config';

type ApplyClientSeoModule = typeof import('./apply-client-seo');
type ArticleMeta = Parameters<ApplyClientSeoModule['registerLocalizedArticleMeta']>[1];

let loading: Promise<ApplyClientSeoModule> | null = null;
/** Translated article titles seen before the builder loaded; handed over when it does. */
const pendingArticleMeta: [SiteLang, ArticleMeta][] = [];

export function loadClientSeo(): Promise<ApplyClientSeoModule> {
  loading ??= import('./apply-client-seo').then((m) => {
    for (const [lang, meta] of pendingArticleMeta.splice(0)) m.registerLocalizedArticleMeta(lang, meta);
    return m;
  });
  return loading;
}

export function applyClientSeoLazy(pathname: string): void {
  void loadClientSeo().then((m) => {
    // A later navigation wins: its own call applies its head
    if (window.location.pathname === pathname) m.applyClientSeo(pathname);
  });
}

/** Queue translated article titles for the head builder without loading it. */
export function registerLocalizedArticleMetaLazy(lang: SiteLang, meta: ArticleMeta): void {
  if (loading) void loading.then((m) => m.registerLocalizedArticleMeta(lang, meta));
  else pendingArticleMeta.push([lang, meta]);
}
