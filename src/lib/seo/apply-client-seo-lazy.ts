/**
 * applyClientSeo without its weight on first load: the head builder (page-seo + seo-copy, ~40 KB
 * gzip) is the same code the Worker runs, and the Worker already sent the right <head> for the
 * landing URL. So the module is fetched the first time the head actually has to change on the
 * client (a route change, a newly observed patch), not with the app bundle.
 *
 * A failed fetch is forgotten (retryableOnce): the next route change tries again instead of leaving
 * the title stuck for the whole session.
 */
import type { SiteLang } from './site-config';
import { retryableOnce } from '../retryable-once';

type ApplyClientSeoModule = typeof import('./apply-client-seo');
type ArticleMeta = Parameters<ApplyClientSeoModule['registerLocalizedArticleMeta']>[1];

/** Set once the builder has loaded. */
let loaded: ApplyClientSeoModule | null = null;
/** Translated article titles seen before the builder loaded; handed over when it does. */
const pendingArticleMeta: [SiteLang, ArticleMeta][] = [];

export const loadClientSeo: () => Promise<ApplyClientSeoModule> = retryableOnce(() =>
  import('./apply-client-seo').then((m) => {
    loaded = m;
    for (const [lang, meta] of pendingArticleMeta.splice(0)) m.registerLocalizedArticleMeta(lang, meta);
    return m;
  })
);

export function applyClientSeoLazy(pathname: string): void {
  loadClientSeo().then(
    (m) => {
      // A later navigation wins: its own call applies its head
      if (window.location.pathname === pathname) m.applyClientSeo(pathname);
    },
    () => {
      // Chunk failed to load: the server-rendered head stays; the next navigation retries
    }
  );
}

/** Queue translated article titles for the head builder without loading it. */
export function registerLocalizedArticleMetaLazy(lang: SiteLang, meta: ArticleMeta): void {
  // Until it has loaded (or while a failed load waits for its retry) the queue keeps them
  if (loaded) loaded.registerLocalizedArticleMeta(lang, meta);
  else pendingArticleMeta.push([lang, meta]);
}
