/**
 * Everything the champion page fetches, in one place. Every source may come back empty (new set, thin
 * region, API down): each field is then null and its panel falls back or hides, never shows a fake number.
 */
import { useEffect, useMemo, useState } from 'react';
import { playableChampions } from '../../../data/gameData';
import { META_COMPS } from '../../../data/metaComps';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { fetchRoleItems, fetchUnitItems, fetchUnitPatchTrend } from '../../../lib/stats/insights-client';
import type { RoleItemInsight, UnitItemInsight, UnitPatchTrend } from '../../../lib/stats/insights-types';
import type { Champion, EntityStatRow, MetaComp, StatsRegion } from '../../../types/tft';
import { fetchEntityStats, fetchMetaComps, peekMetaComps } from '../../../utils/apiClient';
import { useTrackLiveLoad } from '../detail-live-loading';

export interface ChampionPageData {
  /** The champion's own row of the units table (avg place, top 4, top 1, pick, placement spread, tier). */
  unitRow: EntityStatRow | null;
  liveItems: UnitItemInsight | null;
  /** Items pooled over every champion of the same role: the flex list when the champion's own sample is thin. */
  roleItems: RoleItemInsight | null;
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
  const role = champ?.role ?? '';

  // Same-role champions of the set (the server pools their stored item rows)
  const roleUnits = useMemo(
    () => (role ? playableChampions.filter((c) => c.role === role).map((c) => c.apiName) : []),
    [role]
  );

  const [unitRow, setUnitRow] = useState<EntityStatRow | null>(null);
  const [liveItems, setLiveItems] = useState<UnitItemInsight | null>(null);
  const [roleItems, setRoleItems] = useState<RoleItemInsight | null>(null);
  const [trend, setTrend] = useState<UnitPatchTrend | null>(null);
  const [liveComps, setLiveComps] = useState<MetaComp[] | null>(
    () => peekMetaComps({ region, tier: rankFilter, lang })?.comps ?? null
  );

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setUnitRow(null);
    setLiveItems(null);
    setRoleItems(null);
    setTrend(null);
    trackLive(fetchEntityStats({ type: 'units', region, tier: rankFilter, lang })).then(
      (res) => !cancelled && setUnitRow(res.rows.find((r) => r.id === id) ?? null)
    );
    trackLive(fetchUnitItems(id, region, rankFilter)).then((d) => !cancelled && setLiveItems(d));
    if (roleUnits.length > 0) {
      trackLive(fetchRoleItems(roleUnits, region, rankFilter)).then((d) => !cancelled && setRoleItems(d));
    }
    trackLive(fetchUnitPatchTrend(id, region, rankFilter)).then((d) => !cancelled && setTrend(d));
    fetchMetaComps({ region, tier: rankFilter, lang }).then((res) => !cancelled && setLiveComps(res.comps));
    return () => {
      cancelled = true;
    };
  }, [id, region, rankFilter, lang, roleUnits, trackLive]);

  const comps = useMemo(() => compsWith(liveComps ?? META_COMPS, id), [liveComps, id]);

  return { unitRow, liveItems, roleItems, trend, comps };
}
