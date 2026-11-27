import { Fragment, StrictMode, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
// Self-hosted fonts (bundled + hashed for long-term caching; each weight's CSS declares
// latin / latin-ext / vietnamese subsets via unicode-range, so browsers fetch only what they render).
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import '@fontsource/be-vietnam-pro/800.css';
import './index.css';
import App from './App';
import { LanguageProvider } from './lib/i18n/LanguageContext';
import { applyEntityLocale } from './lib/i18n/entity-locale';
import { loadPhrasebook } from './lib/i18n/tx';
import { langFromPathname } from './lib/seo/site-config';
import { setActiveSetCommitRenderer } from './data/set-registry';
import { useActiveSetNumber } from './lib/sets/use-active-set';

// After a deploy the hashed chunks of the previous build are gone: a tab opened before it fails
// to lazy-load a page. Reload once to pick up the new build (the flag stops a reload loop when the
// failure is something else, e.g. the network is down).
window.addEventListener('vite:preloadError', (event) => {
  // One reload per minute (not per session): a later deploy in the same tab must recover too,
  // while a chunk that is truly gone can't trap the tab in a reload loop
  const key = 'metatft:chunk-reload';
  const last = Number(sessionStorage.getItem(key) || 0);
  if (Date.now() - last < 60_000) return;
  sessionStorage.setItem(key, String(Date.now()));
  event.preventDefault();
  window.location.reload();
});
window.setTimeout(() => sessionStorage.removeItem('metatft:chunk-reload'), 10_000);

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

// Fetch the locale's phrasebook (UI copy) and game-data names (ko, ja, …) before the first render so
// the page never flashes English text; vi/en resolve immediately. The SSR HTML stays visible meanwhile.
const initialLocale = langFromPathname(window.location.pathname);
void Promise.all([loadPhrasebook(initialLocale), applyEntityLocale(initialLocale)]).finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ActiveSetScope>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </ActiveSetScope>
    </StrictMode>
  );
  // React has painted: fade the boot splash out (two frames so the first app frame is on screen)
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const splash = document.getElementById('boot-splash');
      if (!splash) return;
      splash.classList.add('is-done');
      window.setTimeout(() => splash.remove(), 320);
    })
  );
});
