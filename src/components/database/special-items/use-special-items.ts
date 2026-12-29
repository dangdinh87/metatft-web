/** Data of the artifact / radiant tier list for the page: the ranking, one champion's best items, the stand-in holders */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { champById, tftData } from '../../../data/gameData';
import { radiantBaseId } from '../../../lib/radiant-base';
import { loadBaseHolders, loadChampionPicks, loadSpecialItems, type SpecialItemsData } from '../../../lib/stats/special-items-client';
import {
  TIER_ORDER, rankSpecialItems, rankableItems,
  type BaseHolder, type ChampionPick, type SpecialItemKind, type SpecialItemStat, type SpecialItemTiers,
} from '../../../lib/stats/special-item-tiers';
import { retryWhenOnline } from '../../../utils/apiClient';

/** A summon is not handed items by the player */
const isChampion = (id: string): boolean => {
  const champ = champById.get(id);
  return !!champ && !champ.isSummon;
};

export const rankableIds = (kind: SpecialItemKind): string[] => rankableItems(tftData.items, kind).map((i) => i.apiName);

export interface SpecialItemsState {
  data: SpecialItemsData | null;
  tiers: SpecialItemTiers | null;
  byId: ReadonlyMap<string, SpecialItemStat>;
  failed: boolean;
  retry: () => void;
}

export function useSpecialItems(kind: SpecialItemKind): SpecialItemsState {
  const [data, setData] = useState<SpecialItemsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    setFailed(false);
    void loadSpecialItems().then((loaded) => {
      if (!live) return;
      if (loaded) setData(loaded);
      else setFailed(true);
    });
    return () => { live = false; };
  }, [attempt]);
  useEffect(() => (failed ? retryWhenOnline(retry) : undefined), [failed, retry]);

  const tiers = useMemo(() => (data ? rankSpecialItems(data.answers, rankableIds(kind), kind, isChampion) : null), [data, kind]);
  const byId = useMemo(() => {
    const all = tiers ? [...TIER_ORDER.flatMap((t) => tiers.graded[t]), ...tiers.thin] : [];
    return new Map(all.map((s) => [s.id, s]));
  }, [tiers]);
  return { data, tiers, byId, failed, retry };
}

/** Holders of the normal version for the radiants that have none of their own (small stored answers, edge cached) */
export function useBaseHolders(stats: ReadonlyMap<string, SpecialItemStat>): ReadonlyMap<string, BaseHolder[]> {
  const [found, setFound] = useState<ReadonlyMap<string, BaseHolder[]>>(new Map());
  useEffect(() => {
    const missing = [...stats.values()].flatMap((s) => {
      const base = s.holders.length === 0 ? radiantBaseId(s.id) : undefined;
      return base ? [{ id: s.id, base }] : [];
    });
    if (missing.length === 0) return;
    let live = true;
    void Promise.all(missing.map(async ({ id, base }) => [id, (await loadBaseHolders(base, isChampion)) ?? []] as const)).then((all) => {
      if (live) setFound(new Map(all));
    });
    return () => { live = false; };
  }, [stats]);
  return found;
}

export type PicksState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; picks: ChampionPick[] };

/** The items of this group that suit one champion; null while no champion is picked */
export function useChampionPicks(championId: string | null, kind: SpecialItemKind): PicksState | null {
  const [state, setState] = useState<{ key: string; value: PicksState } | null>(null);
  const key = championId ? `${championId}:${kind}` : '';
  useEffect(() => {
    if (!championId) return;
    let live = true;
    void loadChampionPicks(championId, rankableIds(kind)).then((picks) => {
      if (live) setState({ key, value: picks ? { status: 'ready', picks } : { status: 'failed' } });
    });
    return () => { live = false; };
  }, [championId, kind, key]);
  if (!championId) return null;
  return state?.key === key ? state.value : { status: 'loading' };
}
