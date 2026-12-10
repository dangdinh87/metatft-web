/**
 * Everything the champion page fetches, in one place. Every source may come back empty (new set, thin
 * region, API down): each field is then null and its panel falls back or hides, never shows a fake number.
 */
import { useEffect, useMemo, useState } from 'react';
import { META_COMPS } from '../../../data/metaComps';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { fetchUnitItems, fetchUnitPatchTrend } from '../../../lib/stats/insights-client';
import type { UnitItemInsight, UnitPatchTrend } from '../../../lib/stats/insights-types';
import type { Champion, EntityStatRow, MetaComp, StatsRegion } from '../../../types/tft';
import { fetchEntityStats, fetchMetaComps, peekMetaComps } from '../../../utils/apiClient';
import { useTrackLiveLoad } from '../detail-live-loading';

export interface ChampionPageData {
  /** The champion's own row of the units table (avg place, top 4, top 1, pick, placement spread, tier). */
  unitRow: EntityStatRow | null;
  liveItems: UnitItemInsight | null;
  /**
   * False until the champion's item request settles. While it is in flight the page shows placeholders, never the
   * static fallback: that list is shared by many champions (23 tanks hold the same three items) and read as real
   * numbers on a slow load (Annie, 10/12/2026).
   */
  liveItemsSettled: boolean;
  trend: UnitPatchTrend | null;
  /** Comps fielding the champion, best first (live numbers when the API has them, else the seeded list). */
  comps: MetaComp[];
}

const COMPS_SHOWN = 8;

function compsWith(list: readonly MetaComp[], champId: string): MetaComp[] {
  return list
    .filter((c) => c.units.some((u) => u.champId === champId))
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, COMPS_SHOWN);
}

export function useChampionPageData(champ: Champion | undefined, region: StatsRegion, rankFilter: string): ChampionPageData {
  const { lang } = useLanguage();
  const trackLive = useTrackLiveLoad();
  const id = champ?.apiName ?? '';

  const [unitRow, setUnitRow] = useState<EntityStatRow | null>(null);
  const [liveItems, setLiveItems] = useState<UnitItemInsight | null>(null);
  const [liveItemsSettled, setLiveItemsSettled] = useState(false);
  const [trend, setTrend] = useState<UnitPatchTrend | null>(null);
  const [liveComps, setLiveComps] = useState<MetaComp[] | null>(
    () => peekMetaComps({ region, tier: rankFilter, lang })?.comps ?? null
  );

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setUnitRow(null);
    setLiveItems(null);
    setLiveItemsSettled(false);
    setTrend(null);
    trackLive(fetchEntityStats({ type: 'units', region, tier: rankFilter, lang })).then(
      (res) => !cancelled && setUnitRow(res.rows.find((r) => r.id === id) ?? null)
    );
    trackLive(fetchUnitItems(id, region, rankFilter)).then((d) => {
      if (cancelled) return;
      setLiveItems(d);
      setLiveItemsSettled(true);
    });
    trackLive(fetchUnitPatchTrend(id, region, rankFilter)).then((d) => !cancelled && setTrend(d));
    fetchMetaComps({ region, tier: rankFilter, lang }).then((res) => !cancelled && setLiveComps(res.comps));
    return () => {
      cancelled = true;
    };
  }, [id, region, rankFilter, lang, trackLive]);

  const comps = useMemo(() => compsWith(liveComps ?? META_COMPS, id), [liveComps, id]);

  return { unitRow, liveItems, liveItemsSettled, trend, comps };
}
