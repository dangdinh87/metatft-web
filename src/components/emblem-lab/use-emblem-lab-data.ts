/**
 * Data of the Emblem Lab page: the tier list's comps and the item pick rates of one server × rank.
 *
 * Both go through the site's own fetchers (fetchMetaComps / fetchEntityStats), so the page shares the home page's
 * cached comps request and the region / rank the visitor picked there.
 */
import { useCallback, useEffect, useState } from 'react';
import { META_COMPS } from '../../data/metaComps';
import type { MetaComp, MetaSyncStatus, StatsRegion } from '../../types/tft';
import { fetchEntityStats, fetchMetaComps, peekMetaComps } from '../../utils/apiClient';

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
  return { view: failed ? null : view, loading, failed, retry };
}

/**
 * Pick rate of every item by raw id, for ordering the emblem grid; empty until loaded or when the request fails
 * (the grid then keeps its name order).
 */
export function useItemPickRates(region: StatsRegion, rankFilter: string, lang: 'vi' | 'en'): ReadonlyMap<string, number> {
  const [rates, setRates] = useState<ReadonlyMap<string, number>>(() => new Map());
  useEffect(() => {
    let cancelled = false;
    void fetchEntityStats({ type: 'items', region, tier: rankFilter, lang }).then(({ rows }) => {
      if (!cancelled) setRates(new Map(rows.map((row) => [row.id, row.pickRate])));
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang]);
  return rates;
}
