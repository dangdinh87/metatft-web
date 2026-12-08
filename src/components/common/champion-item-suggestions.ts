import { useEffect, useState } from 'react';
import { itemById, resolveCanonicalItemId } from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { fetchUnitItems } from '../../lib/stats/insights-client';
import type { UnitItemInsight } from '../../lib/stats/insights-types';
import type { Champion, StatsRegion } from '../../types/tft';

/** Most item suggestions any surface shows: a full row of icons in the 300px tooltip. */
export const MAX_ITEM_SUGGESTIONS = 8;

/**
 * The champion's standard build from our own Riot match stats: craftable items only, most often held first.
 * The API serves them best average place first, which put emblems, artifacts, radiants and 1–3% picks on top
 * (Smeech showed three emblems, Jinx a Mosher emblem + Gold Collector instead of Guinsoo/IE/Last Whisper;
 * Định 08/12/2026: "đồ gì kì z"). Only ids the active set's item table knows survive.
 */
export function liveItemSuggestions(insight: UnitItemInsight | null | undefined, limit = MAX_ITEM_SUGGESTIONS): string[] {
  return (insight?.items ?? [])
    .filter((i) => itemById.get(i.id)?.category === 'craftable')
    .sort((a, b) => b.pickRate - a.pickRate)
    .map((i) => i.id)
    .slice(0, limit);
}

/**
 * Without match stats: the set data's recommended items, then whatever this champion carries most often across the
 * meta comps. Both come from our own data, never from another site.
 */
export function staticItemSuggestions(champ: Champion, limit = MAX_ITEM_SUGGESTIONS): string[] {
  const counts = new Map<string, number>();
  for (const comp of META_COMPS) {
    for (const unit of comp.units) {
      if (unit.champId !== champ.apiName) continue;
      for (const raw of unit.items) {
        const id = resolveCanonicalItemId(raw);
        counts.set(id, (counts.get(id) ?? 0) + 1);
      }
    }
  }
  const fromComps = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  const ordered = [...(champ.recommendedItems ?? []).map(resolveCanonicalItemId), ...fromComps];
  return [...new Set(ordered)].filter((id) => itemById.has(id)).slice(0, limit);
}

/**
 * Suggested items for one champion: match stats when the server has them, the static list until then (and when it
 * has none). Mount it only where the list is shown: it fetches (the insights client caches per unit).
 */
export function useChampionItemSuggestions(champ: Champion, region?: StatsRegion, tier?: string): string[] {
  const [live, setLive] = useState<string[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    setLive(null);
    fetchUnitItems(champ.apiName, region, tier).then((data) => {
      if (!cancelled) setLive(liveItemSuggestions(data));
    });
    return () => {
      cancelled = true;
    };
  }, [champ.apiName, region, tier]);
  return live && live.length > 0 ? live : staticItemSuggestions(champ);
}
