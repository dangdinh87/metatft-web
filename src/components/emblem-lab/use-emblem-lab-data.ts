/**
 * Data of the Emblem Lab page: the tier list's comps of one server × rank, through the site's own fetcher
 * (fetchMetaComps), so the page shares the home page's cached request and the region / rank the visitor picked there.
 */
import { useCallback, useEffect, useState } from 'react';
import { META_COMPS } from '../../data/metaComps';
import type { MetaComp, MetaSyncStatus, StatsRegion } from '../../types/tft';
import { fetchMetaComps, peekMetaComps, retryWhenOnline } from '../../utils/apiClient';

interface CompsView {
  /** "server:rank:language" the comps belong to */
  key: string;
  comps: MetaComp[];
  sync: MetaSyncStatus;
}

export interface LiveComps {
  /** The comps on screen: this view's, or the previous view's while this one loads (never after it failed) */
  view: CompsView | null;
  loading: boolean;
  /** This view's request failed and no comps of it are on screen */
  failed: boolean;
  retry: () => void;
}

export function useLiveComps(region: StatsRegion, rankFilter: string, lang: 'vi' | 'en'): LiveComps {
  const key = `${region}:${rankFilter}:${lang}`;
  // Comps fetched moments ago (the home page, a previous visit) render at once
  const [view, setView] = useState<CompsView | null>(() => {
    const cached = peekMetaComps({ region, tier: rankFilter, lang });
    return cached ? { key, comps: cached.comps, sync: cached.sync } : null;
  });
  const [loading, setLoading] = useState(view === null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchMetaComps({ region, tier: rankFilter, lang }).then((payload) => {
      if (cancelled) return;
      // A failed request answers with the bundled guides, which carry no ranked numbers and no emblem use
      if (payload.failure || payload.comps === META_COMPS) {
        setFailedKey(key);
      } else {
        setView({ key, comps: payload.comps, sync: payload.sync });
        setFailedKey(null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [key, region, rankFilter, lang, attempt]);

  const retry = useCallback(() => {
    // The skeleton while it asks again, never another server's comps passing for this one's
    setView((shown) => (shown?.key === key ? shown : null));
    setFailedKey(null);
    setAttempt((n) => n + 1);
  }, [key]);
  // Another server's comps stay up while this one loads, but must not pass for this one's once it failed
  const failed = failedKey === key && view?.key !== key;
  useEffect(() => (failed ? retryWhenOnline(retry) : undefined), [failed, retry]);
  return { view: failed ? null : view, loading, failed, retry };
}
