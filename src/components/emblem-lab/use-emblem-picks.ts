/**
 * The picked emblems and the page's tab, as the address bar has them (`?emblem=a,b`, `?view=build`). Picking replaces
 * the entry (it is not navigation); a link to this page followed while it is open (⌘K, the footer) and Back / Forward
 * between two such entries are read again.
 */
import { useCallback, useEffect, useState } from 'react';
import type { EmblemRules } from '../../lib/emblem-lab/emblem-rules';
import { readEmblemSelection, readEmblemView, writeEmblemSelection, writeEmblemView, type EmblemLabView } from '../../lib/emblem-lab/url-state';
import { parseSitePath } from '../../lib/seo/site-routes';

const replaceUrl = (url: URL) => window.history.replaceState(window.history.state, '', url);

export function useEmblemPicks(rules: EmblemRules) {
  const [selection, setSelection] = useState<string[]>(() => readEmblemSelection(window.location.search, rules));
  const [view, setView] = useState<EmblemLabView>(() => readEmblemView(window.location.search));
  /** The answer on screen is no longer the one the page opened with */
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    const read = () => {
      // Leaving the page: App swaps it out, its last answer stays as it is until then
      if (parseSitePath(window.location.pathname)?.tab !== 'emblemLab') return;
      const next = readEmblemSelection(window.location.search, rules);
      setChanged(true);
      setSelection((shown) => (shown.join() === next.join() ? shown : next));
      setView(readEmblemView(window.location.search));
    };
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, [rules]);

  const changeSelection = useCallback((next: string[]) => {
    setSelection(next);
    setChanged(true);
    replaceUrl(writeEmblemSelection(new URL(window.location.href), next));
  }, []);
  const changeView = useCallback((next: EmblemLabView) => {
    setView(next);
    setChanged(true);
    replaceUrl(writeEmblemView(new URL(window.location.href), next));
  }, []);
  return { selection, changeSelection, view, changeView, changed };
}
