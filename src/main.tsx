import { Fragment, StrictMode, startTransition, useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts (bundled + hashed for long-term caching). Only the latin and vietnamese subsets:
// they cover Vietnamese, English, Spanish and Portuguese; latin-ext overlapped both and added four
// more font downloads per page. Thai/CJK copy uses the system font either way.
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-700.css';
import '@fontsource/be-vietnam-pro/vietnamese-700.css';
// Display face for page headings and big numbers (.font-tft-display / .font-display-num)
import '@fontsource/oswald/latin-500.css';
import '@fontsource/oswald/vietnamese-500.css';
import '@fontsource/oswald/latin-600.css';
import '@fontsource/oswald/vietnamese-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/oswald/vietnamese-700.css';
import './index.css';
import './styles/flat-ui.css';
import App from './App';
// After App's imports so gameData / metaComps rebind first on a set switch
import './lib/sets/redirect-missing-detail';
// Press ripple for every .btn-primary (one delegated listener)
import './lib/ui/btn-primary-ripple';
// Every title="…" shows in the site's hint bubble, not the browser's (one delegated listener)
import { installNativeTitleHints } from './components/primitives/native-title-hints';
import { LanguageProvider } from './lib/i18n/LanguageContext';
import { applyEntityLocale } from './lib/i18n/entity-locale';
import { loadPhrasebook } from './lib/i18n/tx';
import { loadExtraDictionary } from './lib/i18n/dictionaries';
import { langFromPathname } from './lib/seo/site-config';
import { readVisitorCountry } from './lib/geo/visitor-geo';
import { ipLocaleRedirectUrl } from './lib/geo/ip-locale-redirect';
import { setActiveSetCommitRenderer } from './data/set-registry';
import { useActiveSetNumber } from './lib/sets/use-active-set';
import { isWarmingChunks, reloadOnceForChunkError } from './lib/chunk-reload';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { installEventCounter } from './lib/track-beacon';

installNativeTitleHints();
installEventCounter();

// The "Đang chơi" strip is gone (27/12/2026): the comp it had saved leaves the device too
try {
  window.localStorage.removeItem('metatft:playing-comp');
} catch {
  /* storage blocked */
}

// After a deploy the hashed chunks of the previous build are gone: a tab opened before it fails
// to lazy-load a page. Reload once (guarded, see lib/chunk-reload.ts) to pick up the new build.
window.addEventListener('vite:preloadError', (event) => {
  // A warm-up's failure (preloadQuietly) must not reload the page being read; the page that renders the
  // chunk recovers through its ErrorBoundary
  if (isWarmingChunks()) return;
  if (reloadOnceForChunkError()) event.preventDefault();
});

// A set switch commits React synchronously inside the View Transition callback, so the browser
// snapshots the fully rendered new set (see switchActiveSet in set-registry.ts).
setActiveSetCommitRenderer((notify) => flushSync(notify));

/**
 * Remounts the whole app when the active set changes: every page, memo and local state starts
 * fresh from the URL under the new dataset, exactly like a page load, but without one.
 */
function ActiveSetScope({ children }: { children: ReactNode }) {
  const setNumber = useActiveSetNumber();
  return <Fragment key={setNumber}>{children}</Fragment>;
}

/**
 * First visit with no language choice yet, landing on an unprefixed (Vietnamese) URL: move to the
 * visitor's language by IP country before anything renders. An explicit choice (switcher, saved in
 * localStorage), a prefixed URL, or a browser / Zalo webview that reads Vietnamese always wins (a
 * Vietnamese reader abroad keeps the page they were sent); crawlers carry no country cookie and are
 * never moved. Rule: lib/geo/ip-locale-redirect.ts.
 */
function ipLocaleRedirect(): string | null {
  const { pathname, search, href } = window.location;
  let savedLang: string | null | undefined;
  try {
    savedLang = window.localStorage.getItem('metatft_lang');
  } catch {
    savedLang = undefined;
  }
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language || ''];
  return ipLocaleRedirectUrl(href, {
    pathname,
    search,
    savedLang,
    country: readVisitorCountry(),
    languages,
    userAgent: navigator.userAgent || '',
  });
}

const ipRedirect = ipLocaleRedirect();
if (ipRedirect) {
  // Analytics loads after the page's load event, so the page being left is never counted and the next one
  // would name us as its own referrer: the search or link that brought the visitor is handed over (index.html)
  try {
    if (document.referrer) window.sessionStorage.setItem('metatft:referrer', document.referrer);
  } catch {
    // storage blocked: the visit counts as direct
  }
  window.location.replace(ipRedirect);
}

// Fetch the locale's phrasebook (UI copy) and game-data names (ko, ja, …) before the first render so
// the page never flashes English text; vi/en resolve immediately. The SSR HTML stays visible meanwhile.
const initialLocale = langFromPathname(window.location.pathname);

/** Resolves once the app stylesheet applies (index.html loads it without blocking first paint). */
function appStylesReady(): Promise<void> {
  const link = document.querySelector<HTMLLinkElement>('link[data-app-css]');
  if (!link || (link.rel === 'stylesheet' && link.sheet)) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    link.addEventListener('load', () => requestAnimationFrame(done), { once: true });
    link.addEventListener('error', done, { once: true });
    window.setTimeout(done, 8000); // never hold the app forever
  });
}

/** The boot splash runs its logo progress to 100%, then fades (index.html). The fallback covers a cached HTML without it. */
function finishBoot(): void {
  const w = window as Window & { __bootDone?: () => void };
  if (w.__bootDone) return w.__bootDone();
  document.documentElement.classList.add('app-ready'); // reveals #root (hidden in index.html)
  const splash = document.getElementById('boot-splash');
  if (!splash) return;
  splash.classList.add('is-done');
  window.setTimeout(() => splash.remove(), 320);
}

/** Ends the boot splash once the app is really in the page: two frames after its first commit, so it is painted. */
function BootEnd(): null {
  useEffect(() => {
    requestAnimationFrame(() => requestAnimationFrame(finishBoot));
  }, []);
  return null;
}

if (!ipRedirect) void Promise.all([loadPhrasebook(initialLocale), loadExtraDictionary(initialLocale), applyEntityLocale(initialLocale), appStylesReady()]).finally(() => {
  // A transition: React builds the first page in short slices. In one go it froze a slow PC for ~400 ms (29/12/2026)
  startTransition(() => createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <BootEnd />
      {/* framer-motion follows the OS "reduce motion" setting everywhere (transforms off, fades kept) */}
      <MotionConfig reducedMotion="user">
        <ActiveSetScope>
          <LanguageProvider>
            {/* Last line of defence: a render error in the shell (navbar, search, footer) shows a reload
                card instead of a blank page; each page also has its own boundary inside App */}
            <ErrorBoundary lang="vi">
              <App />
            </ErrorBoundary>
          </LanguageProvider>
        </ActiveSetScope>
      </MotionConfig>
    </StrictMode>
  ));
});
