import { ChampionImage } from '../common/ChampionImage';
import { CompsLiftedByItem } from '../comps/comp-item-boosts-ui';
import React, { useEffect, useMemo, useState } from 'react';
import { regionName } from '../Navbar';
import { useTrackLiveLoad } from './detail-live-loading';
import {
  baseComponents,
  champById,
  getCostColor,
  itemById,
  lookupRecipe,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitByName,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { playstyleLabel } from '../comps/comp-badges';
import type {
  Champion,
  EntityStatRow,
  ItemCategory,
  MetaComp,
  MetaSyncStatus,
  TftItem,
  TierRank,
} from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon } from '../common/ItemIcon';
import { ArrowLeftIcon } from '../common/ui-icons';
import { TftStatIcon, type TftStatKey } from '../common/TftIcons';
import {
  ChampionTooltipTrigger,
  ItemTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { TftSegmented } from '../primitives/TftSegmented';
import type { DetailPageCommonProps } from './detailTypes';
import { SECTION, SECTION_FLUSH, ROW_HOVER, placeColor, deltaColor, EstimatedTag, SectionHead, Stat, PlaceBars, cleanDescLines } from './detail-ui';
import { bundledStatsObserved, hasObservedSample } from '../../lib/observed-stats';
import { Mascot } from '../common/mascot';

const CATEGORY_ORDER: readonly ItemCategory[] = [
  'craftable',
  'emblem',
  'artifact',
  'radiant',
  'component',
];

/* ---------- Surfaces and small shared pieces (DESIGN.md) ---------- */

const GHOST_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';
const GHOST_BTN_SM =
  'inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[11px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';

function hasSampledHist(hist: number[] | undefined): hist is number[] {
  return (
    Array.isArray(hist) &&
    hist.length === 8 &&
    hist.reduce((a, b) => a + (Number.isFinite(b) && b >= 0 ? b : 0), 0) > 0
  );
}

/** Observed placement shares (%); null when no sampled histogram exists. */
function normalizeHist(hist: number[] | undefined): number[] | null {
  if (hasSampledHist(hist)) {
    const clean = hist.map((x) => (Number.isFinite(x) && x >= 0 ? x : 0));
    const total = clean.reduce((a, b) => a + b, 0);
    return clean.map((v) =>
      total <= 1.05 ? Number((v * 100).toFixed(1)) : Number(((v / total) * 100).toFixed(1))
    );
  }
  return null;
}

function deriveTierFromAvg(avgPlace: number, fallback: TierRank): TierRank {
  if (!Number.isFinite(avgPlace) || avgPlace <= 0) return fallback;
  if (avgPlace <= 4.12) return 'S';
  if (avgPlace <= 4.32) return 'A';
  if (avgPlace <= 4.52) return 'B';
  if (avgPlace <= 4.74) return 'C';
  return 'D';
}

interface ParsedStatPill {
  key: string;
  valueLabel: string;
  statLabel: string;
  stat: TftStatKey;
}

function toPct(v: number, scaleMax: number): number {
  return v <= scaleMax ? Math.round(v * 100) : Math.round(v);
}

function parseItemStatPills(effects: Record<string, number> | undefined): ParsedStatPill[] {
  if (!effects) return [];
  const pills: ParsedStatPill[] = [];
  const has = (v: unknown): v is number => typeof v === 'number' && v !== 0;

  if (has(effects.AD)) {
    pills.push({ key: 'AD', valueLabel: `+${toPct(effects.AD, 3)}%`, statLabel: tx('AD', 'SMCK'), stat: 'ad' });
  }
  if (has(effects.AP)) {
    pills.push({ key: 'AP', valueLabel: `+${toPct(effects.AP, 2)}`, statLabel: tx('AP', 'SMPT'), stat: 'ap' });
  }
  if (has(effects.AS)) {
    pills.push({ key: 'AS', valueLabel: `+${toPct(effects.AS, 2)}%`, statLabel: tx('AS', 'Tốc đánh'), stat: 'as' });
  }

  const mana = effects.CombatStartMana ?? effects.Mana;
  if (has(mana)) {
    pills.push({ key: 'Mana', valueLabel: `+${Math.round(mana)}`, statLabel: tx('Mana', 'Năng lượng'), stat: 'mana' });
  } else if (has(effects.ManaRegen)) {
    pills.push({
      key: 'ManaRegen',
      valueLabel: `+${Math.round(effects.ManaRegen)}`,
      statLabel: tx('Mana/s', 'Hồi NL'),
      stat: 'mana',
    });
  }

  if (has(effects.Armor)) {
    pills.push({ key: 'Armor', valueLabel: `+${Math.round(effects.Armor)}`, statLabel: tx('Armor', 'Giáp'), stat: 'armor' });
  }
  if (has(effects.MagicResist)) {
    pills.push({
      key: 'MR',
      valueLabel: `+${Math.round(effects.MagicResist)}`,
      statLabel: tx('MR', 'Kháng phép'),
      stat: 'mr',
    });
  }
  if (has(effects.Health)) {
    pills.push({ key: 'HP', valueLabel: `+${Math.round(effects.Health)}`, statLabel: tx('HP', 'Máu'), stat: 'hp' });
  }
  if (has(effects.CritChance)) {
    pills.push({
      key: 'Crit',
      valueLabel: `+${toPct(effects.CritChance, 1)}%`,
      statLabel: tx('Crit', 'Chí mạng'),
      stat: 'crit',
    });
  }
  if (has(effects.StatOmnivamp)) {
    pills.push({
      key: 'Omnivamp',
      valueLabel: `+${toPct(effects.StatOmnivamp, 1)}%`,
      statLabel: tx('Omnivamp', 'Hút máu toàn phần'),
      stat: 'omnivamp',
    });
  }

  const dmgAmp =
    effects.BonusDamage ??
    (typeof effects.DamageAmp === 'number' && effects.DamageAmp < 1 ? effects.DamageAmp : undefined);
  if (typeof dmgAmp === 'number' && dmgAmp > 0) {
    pills.push({
      key: 'DmgAmp',
      valueLabel: `+${toPct(dmgAmp, 1)}%`,
      statLabel: tx('Damage amp', 'Khuếch đại ST'),
      stat: 'dmgamp',
    });
  }

  return pills;
}

const ResilientSquareIcon: React.FC<{
  src?: string;
  alt: string;
  className?: string;
}> = ({ src, alt, className = 'w-full h-full object-cover' }) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return (
      <span className="w-full h-full inline-flex items-center justify-center bg-[#14161C] text-xs font-semibold text-[#9CA3AF] select-none">
        {alt.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      key={retryCount}
      src={resolvedSrc}
      alt={alt}
      decoding="async"
      onError={handleError}
      className={className}
    />
  );
};

interface HolderRow {
  champ: Champion;
  /** Real games behind the row; 0 for guide-only holders */
  games: number;
  avgPlace: number | null;
  holderDelta: number | null;
  compCount: number;
  isRecommendedBis: boolean;
  /** True when the delta comes from sampled pairings, not the heuristic fallback. */
  live: boolean;
}

interface CoItemRow {
  item: TftItem;
  games: number;
  avgPlace: number;
  comboDelta: number;
  sampleHolderId?: string;
}

type HolderSortMode = 'delta' | 'avgPlace';

export const ItemDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locDesc, locRole } = useLanguage();

  const item = useMemo<TftItem | undefined>(() => {
    const canonical = resolveCanonicalItemId(id);
    return (
      itemById.get(canonical) ??
      itemById.get(id) ??
      tftData.items.find(
        (it) =>
          it.apiName.toLowerCase() === id.toLowerCase() ||
          it.name.toLowerCase() === id.toLowerCase() ||
          (it.nameEn && it.nameEn.toLowerCase() === id.toLowerCase())
      )
    );
  }, [id]);

  const [itemStatsRows, setItemStatsRows] = useState<EntityStatRow[]>([]);
  const [unitStatsRows, setUnitStatsRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const [syncInfo, setSyncInfo] = useState<MetaSyncStatus | null>(null);
  const [switcherCategory, setSwitcherCategory] = useState<ItemCategory>(
    item?.category ?? 'craftable'
  );
  const [inspectedCompId, setInspectedCompId] = useState<string | null>(
    item?.composition[0] ?? null
  );
  const [holderSort, setHolderSort] = useState<HolderSortMode>('delta');

  useEffect(() => {
    if (item) {
      setSwitcherCategory(item.category);
      setInspectedCompId(item.composition[0] ?? null);
    }
  }, [item]);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(Promise.all([
      fetchEntityStats({ type: 'items', region, tier: rankFilter, lang }),
      fetchEntityStats({ type: 'units', region, tier: rankFilter, lang }),
      fetchMetaComps({ region, tier: rankFilter, lang }),
    ])).then(([itemRes, unitRes, compRes]) => {
      if (cancelled) return;
      setItemStatsRows(itemRes.rows);
      setUnitStatsRows(unitRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
      setSyncInfo(itemRes.sync);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  const itemStatsMap = useMemo(() => {
    const map = new Map<string, EntityStatRow>();
    for (const r of itemStatsRows) {
      map.set(resolveCanonicalItemId(r.id), r);
      map.set(r.id, r);
    }
    return map;
  }, [itemStatsRows]);

  const unitStatsMap = useMemo(() => {
    const map = new Map<string, EntityStatRow>();
    for (const r of unitStatsRows) {
      map.set(r.id, r);
    }
    return map;
  }, [unitStatsRows]);

  const liveRow = useMemo(() => {
    if (!item) return undefined;
    return itemStatsMap.get(item.apiName);
  }, [item, itemStatsMap]);

  const categorySiblings = useMemo(() => {
    return tftData.items
      .filter((it) => it.category === switcherCategory)
      .sort((a, b) => {
        const avgA = itemStatsMap.get(a.apiName)?.avgPlace ?? a.avgPlace;
        const avgB = itemStatsMap.get(b.apiName)?.avgPlace ?? b.avgPlace;
        return avgA - avgB || locName(a).localeCompare(locName(b), lang);
      });
  }, [switcherCategory, itemStatsMap, locName, lang]);

  const statPills = useMemo(
    () => parseItemStatPills(item?.effects),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [item, lang]
  );

  const emblemTrait = useMemo(() => {
    if (!item?.emblemTraitName) return undefined;
    return traitByName.get(item.emblemTraitName);
  }, [item]);

  // Component recipe tree for 2-piece items
  const compA = useMemo(
    () => (item?.composition[0] ? itemById.get(item.composition[0]) : undefined),
    [item]
  );
  const compB = useMemo(
    () => (item?.composition[1] ? itemById.get(item.composition[1]) : undefined),
    [item]
  );

  const inspectedComponent = useMemo(
    () => (inspectedCompId ? itemById.get(inspectedCompId) : undefined),
    [inspectedCompId]
  );

  const recipesFromInspectedComponent = useMemo(() => {
    if (!inspectedComponent) return [];
    const out: Array<{
      partner: TftItem;
      result: TftItem;
      avgPlace: number;
      delta: number;
      live: boolean;
    }> = [];
    const seen = new Set<string>();

    for (const partner of baseComponents) {
      const built = lookupRecipe(inspectedComponent.apiName, partner.apiName);
      if (built && !seen.has(built.apiName)) {
        seen.add(built.apiName);
        const st = itemStatsMap.get(built.apiName);
        const avg = st?.avgPlace ?? built.avgPlace;
        const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
        out.push({ partner, result: built, avgPlace: avg, delta, live: Boolean(st) });
      }
    }

    for (const cand of tftData.items) {
      if (
        cand.composition.length === 2 &&
        cand.composition.includes(inspectedComponent.apiName) &&
        !seen.has(cand.apiName)
      ) {
        const partnerId =
          cand.composition[0] === inspectedComponent.apiName
            ? cand.composition[1]
            : cand.composition[0];
        const partner = itemById.get(partnerId);
        if (partner) {
          seen.add(cand.apiName);
          const st = itemStatsMap.get(cand.apiName);
          const avg = st?.avgPlace ?? cand.avgPlace;
          const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
          out.push({ partner, result: cand, avgPlace: avg, delta, live: Boolean(st) });
        }
      }
    }

    return out.sort((a, b) => a.avgPlace - b.avgPlace);
  }, [inspectedComponent, itemStatsMap]);

  // Alternative slams sharing either component
  const alternativeSlams = useMemo(() => {
    if (!item || item.composition.length !== 2) return [];
    const [c1, c2] = item.composition;
    return tftData.items
      .filter(
        (cand) =>
          cand.apiName !== item.apiName &&
          cand.composition.length === 2 &&
          (cand.composition.includes(c1) || cand.composition.includes(c2))
      )
      .map((cand) => {
        const st = itemStatsMap.get(cand.apiName);
        const avg = st?.avgPlace ?? cand.avgPlace;
        const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
        const sharedId = cand.composition.includes(c1) ? c1 : c2;
        const otherId =
          cand.composition[0] === sharedId ? cand.composition[1] : cand.composition[0];
        return {
          item: cand,
          sharedComp: itemById.get(sharedId),
          otherComp: itemById.get(otherId),
          avgPlace: avg,
          delta,
          games: st?.games ?? null,
          live: Boolean(st),
        };
      })
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, 12);
  }, [item, itemStatsMap]);

  // Full 10-Recipe Builds-Into Table when viewing a base component
  const componentBuildsIntoTable = useMemo(() => {
    if (!item || item.category !== 'component') return [];
    const rows: Array<{
      partner: TftItem;
      result: TftItem;
      games: number | null;
      avgPlace: number;
      delta: number;
      top4Rate: number | null;
      winRate: number;
      tier: TierRank;
      live: boolean;
    }> = [];
    const seen = new Set<string>();

    for (const partner of baseComponents) {
      const res = lookupRecipe(item.apiName, partner.apiName);
      if (res && !seen.has(res.apiName)) {
        seen.add(res.apiName);
        const st = itemStatsMap.get(res.apiName);
        const avg = st?.avgPlace ?? res.avgPlace;
        const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
        const top4 = st?.top4Rate ?? null;
        const win = st?.winRate ?? res.winRate;
        const games = st?.games ?? null;
        const tier = st?.tier ?? deriveTierFromAvg(avg, res.tier);
        rows.push({
          partner,
          result: res,
          games,
          avgPlace: avg,
          delta,
          top4Rate: top4,
          winRate: win,
          tier,
          live: Boolean(st),
        });
      }
    }

    for (const cand of tftData.items) {
      if (
        cand.composition.length === 2 &&
        cand.composition.includes(item.apiName) &&
        !seen.has(cand.apiName)
      ) {
        const partnerId =
          cand.composition[0] === item.apiName ? cand.composition[1] : cand.composition[0];
        const partner = itemById.get(partnerId);
        if (partner) {
          seen.add(cand.apiName);
          const st = itemStatsMap.get(cand.apiName);
          const avg = st?.avgPlace ?? cand.avgPlace;
          const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
          rows.push({
            partner,
            result: cand,
            games: st?.games ?? null,
            avgPlace: avg,
            delta,
            top4Rate: st?.top4Rate ?? null,
            winRate: st?.winRate ?? cand.winRate,
            tier: st?.tier ?? deriveTierFromAvg(avg, cand.tier),
            live: Boolean(st),
          });
        }
      }
    }

    return rows.sort((a, b) => a.avgPlace - b.avgPlace || a.delta - b.delta);
  }, [item, itemStatsMap]);

  // KPI metrics for current item (observed where available; never formula-generated)
  const kpi = useMemo((): {
    tier: TierRank;
    games: number | null;
    avgPlace: number;
    placeDelta: number;
    top4Rate: number | null;
    winRate: number;
    pickRate: number | null;
    placeHist: number[] | null;
    estimated: boolean;
    /** Real numbers behind it (live row or live builds), not the bundled baseline */
    observed: boolean;
  } => {
    if (!item) {
      return {
        tier: 'B',
        games: null,
        avgPlace: 4.5,
        placeDelta: 0,
        top4Rate: null,
        winRate: 0,
        pickRate: null,
        placeHist: null,
        estimated: true,
        observed: false,
      };
    }

    // Component: aggregate the sampled builds it makes, weighted by their real games
    const liveBuilds =
      item.category === 'component'
        ? componentBuildsIntoTable.filter(
            (r): r is typeof r & { games: number; top4Rate: number } =>
              r.live && r.games !== null && r.games > 0 && r.top4Rate !== null
          )
        : [];
    if (liveBuilds.length > 0) {
      const totalGames = liveBuilds.reduce((s, r) => s + r.games, 0);
      const wAvg = (pick: (r: (typeof liveBuilds)[number]) => number) =>
        liveBuilds.reduce((s, r) => s + pick(r) * r.games, 0) / totalGames;
      const avg = Number(wAvg((r) => r.avgPlace).toFixed(2));
      return {
        tier: deriveTierFromAvg(avg, item.tier),
        games: totalGames,
        avgPlace: avg,
        placeDelta: Number((avg - 4.5).toFixed(2)),
        top4Rate: Number(wAvg((r) => r.top4Rate).toFixed(1)),
        winRate: Number(wAvg((r) => r.winRate).toFixed(1)),
        pickRate: liveRow?.pickRate ?? null,
        placeHist: normalizeHist(liveRow?.placeHist),
        estimated: true,
        observed: true,
      };
    }

    const avg = liveRow?.avgPlace ?? item.avgPlace;
    const delta = liveRow?.placeDelta ?? Number((avg - 4.5).toFixed(2));

    return {
      tier: liveRow?.tier ?? deriveTierFromAvg(avg, item.tier),
      games: liveRow?.games ?? null,
      avgPlace: avg,
      placeDelta: delta,
      top4Rate: liveRow?.top4Rate ?? null,
      winRate: liveRow?.winRate ?? item.winRate,
      pickRate: liveRow?.pickRate ?? item.pickRate,
      placeHist: normalizeHist(liveRow?.placeHist),
      estimated: !liveRow,
      observed: Boolean(liveRow),
    };
  }, [item, liveRow, componentBuildsIntoTable]);

  // Best holders: up to 12 champions
  const holders = useMemo<HolderRow[]>(() => {
    if (!item) return [];
    const targetBuiltIds = new Set<string>([item.apiName]);
    if (item.category === 'component') {
      for (const r of componentBuildsIntoTable.slice(0, 5)) {
        targetBuiltIds.add(r.result.apiName);
      }
    }

    const map = new Map<
      string,
      {
        champ: Champion;
        liveGames: number;
        weightedPlaces: number;
        liveDeltaSum: number;
        liveDeltaCount: number;
        compCount: number;
        isRecommendedBis: boolean;
      }
    >();

    const ensureEntry = (champ: Champion) => {
      let rec = map.get(champ.apiName);
      if (!rec) {
        rec = {
          champ,
          liveGames: 0,
          weightedPlaces: 0,
          liveDeltaSum: 0,
          liveDeltaCount: 0,
          compCount: 0,
          isRecommendedBis: champ.recommendedItems.some((rid) =>
            targetBuiltIds.has(resolveCanonicalItemId(rid))
          ),
        };
        map.set(champ.apiName, rec);
      }
      return rec;
    };

    // 1. Live SQLite pairings on item row
    if (liveRow?.topPairings) {
      for (const p of liveRow.topPairings) {
        const ch = champById.get(p.id);
        if (ch && !ch.isSummon) {
          const rec = ensureEntry(ch);
          rec.liveGames += p.games;
          rec.weightedPlaces += p.avgPlace * p.games;
          rec.liveDeltaSum += p.delta;
          rec.liveDeltaCount += 1;
        }
      }
    }

    // 2. Unit stats rows referencing this item in topPairings
    for (const uRow of unitStatsRows) {
      const ch = champById.get(uRow.id);
      if (!ch || ch.isSummon) continue;
      for (const p of uRow.topPairings || []) {
        if (targetBuiltIds.has(resolveCanonicalItemId(p.id))) {
          const rec = ensureEntry(ch);
          rec.liveGames += p.games;
          rec.weightedPlaces += p.avgPlace * p.games;
          rec.liveDeltaSum += p.delta;
          rec.liveDeltaCount += 1;
        }
      }
    }

    // 3. Meta Comps equipping this item (or its top slams if component), weighted by real games
    for (const mc of comps) {
      const compGames = mc.gamesSampled ?? 0;
      for (const u of mc.units) {
        const ch = champById.get(u.champId);
        if (!ch || ch.isSummon) continue;
        const equippedMatch = u.items.some((iid) =>
          targetBuiltIds.has(resolveCanonicalItemId(iid))
        );
        if (equippedMatch) {
          const rec = ensureEntry(ch);
          rec.compCount += 1;
          if (compGames > 0) {
            rec.liveGames += compGames;
            rec.weightedPlaces += mc.avgPlace * compGames;
          }
        }
      }
    }

    // 4. Playable champions recommending this item in BiS (guide only, no numbers)
    for (const ch of playableChampions) {
      if (ch.recommendedItems.some((rid) => targetBuiltIds.has(resolveCanonicalItemId(rid)))) {
        ensureEntry(ch);
      }
    }

    // 5. Emblem holders: non-native units in comps running emblemTraitName (guide only)
    if (item.emblemTraitName && map.size < 12) {
      const traitName = item.emblemTraitName;
      const candidates = playableChampions
        .filter((ch) => !ch.traits.includes(traitName))
        .sort((a, b) => b.cost - a.cost || a.avgPlace - b.avgPlace);
      for (const ch of candidates) {
        if (map.size >= 14) break;
        const inTraitComp = comps.some(
          (mc) =>
            mc.units.some((u) => u.champId === ch.apiName) &&
            mc.units.some((u) => champById.get(u.champId)?.traits.includes(traitName))
        );
        if (inTraitComp) ensureEntry(ch);
      }
    }

    const rows: HolderRow[] = Array.from(map.values()).map((rec) => {
      const unitBaseAvg = unitStatsMap.get(rec.champ.apiName)?.avgPlace ?? rec.champ.avgPlace;
      const computedAvg =
        rec.liveGames > 0 ? Number((rec.weightedPlaces / rec.liveGames).toFixed(2)) : null;

      let holderDelta: number | null = null;
      if (rec.liveDeltaCount > 0) {
        holderDelta = Number((rec.liveDeltaSum / rec.liveDeltaCount).toFixed(2));
      } else if (computedAvg !== null) {
        holderDelta = Number((computedAvg - unitBaseAvg).toFixed(2));
      }

      return {
        champ: rec.champ,
        games: rec.liveGames,
        avgPlace: computedAvg,
        holderDelta,
        compCount: rec.compCount,
        isRecommendedBis: rec.isRecommendedBis,
        live: rec.liveDeltaCount > 0,
      };
    });

    // Guide-only rows (no observed games) sort after the measured ones
    const num = (v: number | null) => (v === null ? Infinity : v);
    rows.sort((a, b) => {
      if (holderSort === 'avgPlace')
        return num(a.avgPlace) - num(b.avgPlace) || num(a.holderDelta) - num(b.holderDelta);
      return num(a.holderDelta) - num(b.holderDelta) || num(a.avgPlace) - num(b.avgPlace);
    });

    return rows.slice(0, 12);
  }, [item, liveRow, unitStatsRows, unitStatsMap, comps, componentBuildsIntoTable, holderSort]);

  // Co-Equipped 2nd / 3rd Companion Items
  const coEquippedItems = useMemo<CoItemRow[]>(() => {
    if (!item) return [];
    const targetId = item.apiName;
    const coMap = new Map<
      string,
      { item: TftItem; games: number; placeSum: number; holderId?: string }
    >();

    for (const mc of comps) {
      for (const u of mc.units) {
        const canonList = u.items.map((x) => resolveCanonicalItemId(x));
        const matchesSelf =
          canonList.includes(targetId) ||
          (item.category === 'component' &&
            canonList.some((cid) => itemById.get(cid)?.composition.includes(targetId)));
        if (!matchesSelf) continue;

        const w = mc.gamesSampled ?? 0;
        if (w <= 0) continue;
        for (const cid of canonList) {
          if (cid === targetId) continue;
          const coIt = itemById.get(cid);
          if (!coIt || coIt.category === 'component') continue;
          const prev = coMap.get(coIt.apiName) ?? {
            item: coIt,
            games: 0,
            placeSum: 0,
            holderId: u.champId,
          };
          prev.games += w;
          prev.placeSum += mc.avgPlace * w;
          if (!prev.holderId) prev.holderId = u.champId;
          coMap.set(coIt.apiName, prev);
        }
      }

      if (mc.bisDeltas && (mc.gamesSampled ?? 0) > 0) {
        for (const [champId, combos] of Object.entries(mc.bisDeltas)) {
          for (const cb of combos) {
            const canonCombo = cb.items.map((x) => resolveCanonicalItemId(x));
            if (!canonCombo.includes(targetId)) continue;
            for (const cid of canonCombo) {
              if (cid === targetId) continue;
              const coIt = itemById.get(cid);
              if (!coIt || coIt.category === 'component') continue;
              const prev = coMap.get(coIt.apiName) ?? {
                item: coIt,
                games: 0,
                placeSum: 0,
                holderId: champId,
              };
              prev.games += cb.games;
              prev.placeSum += cb.avgPlace * cb.games;
              coMap.set(coIt.apiName, prev);
            }
          }
        }
      }
    }

    return Array.from(coMap.values())
      .map((entry) => {
        const avg = Number((entry.placeSum / entry.games).toFixed(2));
        return {
          item: entry.item,
          games: entry.games,
          avgPlace: avg,
          comboDelta: Number((avg - kpi.avgPlace).toFixed(2)),
          sampleHolderId: entry.holderId,
        };
      })
      .sort((a, b) => a.comboDelta - b.comboDelta || b.games - a.games)
      .slice(0, 6);
  }, [item, comps, kpi.avgPlace]);

  // Top Meta Comps Using This Item
  const topCompsUsingItem = useMemo(() => {
    if (!item) return [];
    const targetId = item.apiName;
    const scored: Array<{
      comp: MetaComp;
      holders: string[];
      matchReason: 'direct' | 'component';
    }> = [];

    for (const mc of comps) {
      const directHolders: string[] = [];
      const componentHolders: string[] = [];

      for (const u of mc.units) {
        const canonItems = u.items.map((x) => resolveCanonicalItemId(x));
        if (canonItems.includes(targetId)) {
          directHolders.push(u.champId);
        } else if (
          item.category === 'component' &&
          canonItems.some((cid) => itemById.get(cid)?.composition.includes(targetId))
        ) {
          componentHolders.push(u.champId);
        }
      }

      const inItemDeltas = mc.itemDeltas?.some(
        (d) => resolveCanonicalItemId(d.itemId) === targetId
      );
      const inCarousel =
        item.category === 'component' &&
        mc.carouselPriority.some((cid) => resolveCanonicalItemId(cid) === targetId);

      if (directHolders.length > 0 || inItemDeltas) {
        scored.push({
          comp: mc,
          holders: directHolders,
          matchReason: 'direct',
        });
      } else if (componentHolders.length > 0 || inCarousel) {
        scored.push({
          comp: mc,
          holders: componentHolders,
          matchReason: 'component',
        });
      }
    }

    if (scored.length === 0 && holders.length > 0) {
      const topHolderIds = new Set(holders.slice(0, 4).map((h) => h.champ.apiName));
      for (const mc of comps) {
        const matched = mc.units
          .filter((u) => topHolderIds.has(u.champId))
          .map((u) => u.champId);
        if (matched.length > 0) {
          scored.push({ comp: mc, holders: matched, matchReason: 'direct' });
        }
      }
    }

    return scored
      .sort((a, b) => {
        if (a.matchReason !== b.matchReason) return a.matchReason === 'direct' ? -1 : 1;
        return a.comp.avgPlace - b.comp.avgPlace;
      })
      .slice(0, 6);
  }, [item, comps, holders]);

  const en = lang === 'en';

  if (!item) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button type="button" onClick={onBack} className={GHOST_BTN}>
            <ArrowLeftIcon className="w-3.5 h-3.5" />
            <span>{tx('Back', 'Quay lại')}</span>
          </button>
          <span className="text-[11px] text-[#848B98] truncate">{id}</span>
        </div>
        <div className="py-6 text-center space-y-1.5">
          <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
          <div className="text-[13px] font-semibold text-[#F3F4F6]">
            {tx('Item not found in Set {set}', 'Không tìm thấy trang bị trong dữ liệu Mùa {set}', { set: tftData.setNumber })}
          </div>
          <p className="text-[12px] text-[#9CA3AF]">
            {tx(
              'Pick an item below to see its recipe and best holders.',
              'Chọn một trang bị bên dưới để xem công thức và tướng hợp cầm.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {tftData.items
            .filter((it) => it.category === 'craftable')
            .slice(0, 10)
            .map((it) => (
              <EntityLink
                key={it.apiName}
                kind="item"
                id={it.apiName}
                className="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2.5 rounded-[6px] bg-white/[0.04] hover:bg-white/[0.08] text-[12px] font-medium text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap"
              >
                <ItemIcon itemId={it.apiName} size="xs" showTooltip={false} />
                <span>{locName(it)}</span>
              </EntityLink>
            ))}
        </div>
      </div>
    );
  }

  const itemName = locName(item);
  const itemDescLines = cleanDescLines(locDesc(item));
  const categoryLabel = t(`item.cat.${item.category}`);
  const syncLabel = syncInfo
    ? regionName(t(`region.${region}`))
    : '';
  const top4Share = kpi.placeHist ? kpi.placeHist.slice(0, 4).reduce((a, b) => a + b, 0) : null;
  // A provisional dataset's bundled numbers are a neutral baseline: only observed rows show numbers
  const baselineOk = bundledStatsObserved();
  const kpiShown = kpi.observed || baselineOk;

  const recipesEstimated = recipesFromInspectedComponent.some((r) => !r.live);
  const slamsEstimated = alternativeSlams.some((r) => !r.live);
  const tableEstimated = componentBuildsIntoTable.some((r) => !r.live);
  const holdersEstimated = holders.some((r) => !r.live);
  const poolSiblings = categorySiblings.filter((s) => s.apiName !== item.apiName).slice(0, 8);
  const poolEstimated = poolSiblings.some((s) => !itemStatsMap.has(s.apiName));

  const holderSortOptions = [
    { value: 'delta' as const, label: t('stats.col.placeDelta') },
    { value: 'avgPlace' as const, label: t('comps.metric.avgPlace') },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Breadcrumb, category switch and sibling strip */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 min-w-0 text-[12px]">
            <button type="button" onClick={onBack} className={GHOST_BTN}>
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              <span>{tx('Back', 'Quay lại')}</span>
            </button>
            <span className="text-[#848B98] select-none">/</span>
            <span className="text-[#9CA3AF] whitespace-nowrap shrink-0">
              {t('stats.entity.items')}
            </span>
            <span className="text-[#848B98] select-none">/</span>
            <span className="font-semibold text-[#F3F4F6] truncate">{itemName}</span>
          </div>

          <div className="max-w-full overflow-x-auto">
            <TftSegmented
              size="xs"
              ariaLabel={tx('Item category', 'Nhóm trang bị')}
              value={switcherCategory}
              onChange={setSwitcherCategory}
              options={CATEGORY_ORDER.map((cat) => ({ value: cat, label: t(`item.cat.${cat}`) }))}
            />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-1.5 scroll-row pr-8">
          {categorySiblings.map((sib) => {
            const isCurrent = sib.apiName === item.apiName;
            const sibName = locName(sib);
            return (
              <ItemTooltipTrigger key={sib.apiName} itemId={sib.apiName}>
                <EntityLink
                  kind="item"
                  id={sib.apiName}
                  className={`inline-flex items-center gap-1.5 h-8 pl-1.5 pr-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-[#2B303C] text-white'
                      : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span data-tooltip-hotspot className="w-5 h-5 rounded-[4px] overflow-hidden shrink-0">
                    <ResilientSquareIcon src={sib.icon} alt={sibName} />
                  </span>
                  <span className="max-w-[116px] truncate">{sibName}</span>
                </EntityLink>
              </ItemTooltipTrigger>
            );
          })}
        </div>
      </div>

      {/* 2. Hero: identity, passive, stats and placement distribution */}
      <div className={SECTION}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-14 h-14 rounded-[10px] overflow-hidden bg-[#111318] shrink-0">
              <ResilientSquareIcon src={item.icon} alt={itemName} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                {kpiShown && <MetallicTierBadge tier={kpi.tier} size="lg" />}
                <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-tight">
                  {itemName}
                </h1>
              </div>
              <p className="mt-1 text-[11px] text-[#8B919C]">
                {categoryLabel}
                {syncLabel ? ` · ${syncLabel}` : ''}
              </p>

              {statPills.length > 0 && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  {statPills.map((sp) => (
                    <span
                      key={sp.key}
                      className="inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap"
                    >
                      <TftStatIcon stat={sp.stat} className="w-4 h-4" />
                      <span className="font-mono-num font-semibold text-[#F3F4F6]">
                        {sp.valueLabel}
                      </span>
                      <span className="text-[#9CA3AF]">{sp.statLabel}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {emblemTrait && (
            <TraitTooltipTrigger traitNameOrId={emblemTrait.apiName}>
              <EntityLink kind="trait" id={emblemTrait.apiName} className={GHOST_BTN}>
                {emblemTrait.icon && (
                  <img
                    data-tooltip-hotspot
                    src={emblemTrait.icon}
                    alt=""
                    className="w-4 h-4 object-contain brightness-125"
                  />
                )}
                <span>
                  {tx('{trait} trait', 'Tộc/hệ {trait}', { trait: locName(emblemTrait) })}
                </span>
              </EntityLink>
            </TraitTooltipTrigger>
          )}
        </div>

        {itemDescLines.length > 0 && (
          <div className="mt-3 space-y-1.5 text-[13px] leading-relaxed text-[#D1D5DB]">
            {itemDescLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        )}

        <div className="h-6" aria-hidden="true" />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-5">
          <div>
            <SectionHead
              lang={lang}
              title={tx('Item stats', 'Chỉ số trang bị')}
              estimated={kpi.estimated && kpiShown}
            />
            <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3.5">
              <Stat
                label={t('comps.metric.avgPlace')}
                value={kpiShown ? kpi.avgPlace.toFixed(2) : '—'}
                color={kpiShown ? placeColor(kpi.avgPlace) : undefined}
              />
              <Stat
                label={t('stats.col.placeDelta')}
                value={kpiShown ? <PlaceDelta delta={kpi.placeDelta} /> : '—'}
                color={kpiShown ? deltaColor(kpi.placeDelta) : undefined}
              />
              <Stat
                label={t('comps.metric.top4')}
                value={kpi.top4Rate !== null ? `${kpi.top4Rate.toFixed(1)}%` : '—'}
              />
              <Stat label={t('comps.metric.win')} value={kpiShown ? `${kpi.winRate.toFixed(1)}%` : '—'} />
              <Stat
                label={t('comps.metric.pick')}
                value={kpiShown && kpi.pickRate !== null ? `${kpi.pickRate.toFixed(1)}%` : '—'}
              />
            </div>
          </div>

          {kpi.placeHist && (
          <div>
            <SectionHead
              lang={lang}
              title={tx('Placement distribution', 'Phân bố hạng')}
              right={
                top4Share !== null ? (
                  <span className="text-[11px] text-[#8B919C]">
                    Top 4 <span className="font-mono-num text-[#E5E7EB]">{top4Share.toFixed(1)}%</span>
                  </span>
                ) : undefined
              }
            />
            <div className="mt-3">
              <PlaceBars hist={kpi.placeHist} />
            </div>
          </div>
          )}
        </div>
      </div>

      {/* 3. Recipe, builds-into table or special pool */}
      {item.composition.length === 2 && compA && compB ? (
        <div className={SECTION}>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-0">
            <div className="xl:col-span-5 xl:pr-6">
              <SectionHead
                lang={lang}
                title={tx('Recipe', 'Công thức')}
                sub={tx('Pick a component to see what else it builds', 'Chọn một mảnh để xem các đồ ghép từ mảnh đó')}
              />

              <div className="mt-3 flex items-stretch gap-2">
                {[compA, compB].map((comp, idx) => {
                  const isSelected = inspectedCompId === comp.apiName;
                  return (
                    <React.Fragment key={`${comp.apiName}-${idx}`}>
                      {idx === 1 && <span className="self-center text-[#848B98]">+</span>}
                      <button
                        type="button"
                        onClick={() => setInspectedCompId(comp.apiName)}
                        className={`flex-1 min-w-0 flex items-center gap-2 p-2 rounded-[8px] text-left cursor-pointer transition-colors ${
                          isSelected ? 'bg-[#2B303C]' : 'bg-white/[0.04] hover:bg-white/[0.08]'
                        }`}
                      >
                        <span className="w-8 h-8 rounded-[6px] overflow-hidden bg-[#111318] shrink-0">
                          <ResilientSquareIcon src={comp.icon} alt={locName(comp)} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[12px] font-semibold text-[#F3F4F6] truncate">
                            {locName(comp)}
                          </span>
                          <span className="block text-[10px] text-[#8B919C] truncate">
                            {locDesc(comp)}
                          </span>
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>

              {inspectedComponent && (
                <div className="mt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-semibold text-[#E5E7EB]">
                        {tx('Built from {component}', 'Đồ ghép từ {component}', {
                          component: locName(inspectedComponent),
                        })}{' '}
                        <span className="font-mono-num font-normal text-[#8B919C]">
                          ({recipesFromInspectedComponent.length})
                        </span>
                      </span>
                      {recipesEstimated && <EstimatedTag lang={lang} />}
                    </div>
                    <EntityLink
                      kind="item"
                      id={inspectedComponent.apiName}
                      className="inline-block text-[11px] text-[#9CA3AF] hover:text-white cursor-pointer transition-colors whitespace-nowrap"
                    >
                      {tx('Open component', 'Chi tiết mảnh')}
                    </EntityLink>
                  </div>

                  <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-0.5 max-h-[232px] overflow-y-auto">
                    {recipesFromInspectedComponent.map(({ partner, result, avgPlace, delta, live }) => {
                      const isSelf = result.apiName === item.apiName;
                      return (
                        <EntityLink
                          key={result.apiName}
                          kind="item"
                          id={result.apiName}
                          className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] text-left cursor-pointer transition-colors ${
                            isSelf ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <ItemIcon itemId={result.apiName} size="sm" showTooltip={false} />
                            <span className="min-w-0">
                              <span className="block text-[12px] font-medium text-[#E5E7EB] truncate">
                                {locName(result)}
                              </span>
                              <span className="block text-[10px] text-[#8B919C] truncate">
                                + {locName(partner)}
                              </span>
                            </span>
                          </span>
                          <span className="text-right shrink-0 leading-tight">
                            {(live || baselineOk) && (
                              <>
                                <span
                                  className="block font-mono-num text-[12px] font-semibold"
                                  style={{ color: placeColor(avgPlace) }}
                                >
                                  {avgPlace.toFixed(2)}
                                </span>
                                <span
                                  className="block text-[10px]"
                                  style={{ color: deltaColor(delta) }}
                                >
                                  <PlaceDelta delta={delta} />
                                </span>
                              </>
                            )}
                          </span>
                        </EntityLink>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="xl:col-span-7 xl:pl-6">
              <SectionHead
                lang={lang}
                title={tx('Items sharing a component', 'Đồ ghép chung mảnh')}
                sub={tx(
                  'Built from {a} or {b}, sorted by avg place',
                  'Ghép từ {a} hoặc {b}, xếp theo hạng TB',
                  { a: locName(compA), b: locName(compB) }
                )}
                estimated={slamsEstimated}
                right={
                  <span className="text-[11px] text-[#8B919C]">
                    <span className="font-mono-num">{alternativeSlams.length}</span>{' '}
                    {tx('options', 'lựa chọn')}
                  </span>
                }
              />

              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-2 gap-y-1">
                {alternativeSlams.map((alt) => (
                  <ItemTooltipTrigger key={alt.item.apiName} itemId={alt.item.apiName}>
                    <EntityLink
                      kind="item"
                      id={alt.item.apiName}
                      className="w-full flex items-center gap-2 p-2 rounded-[8px] text-left cursor-pointer transition-colors hover:bg-white/[0.04]"
                    >
                      <span data-tooltip-hotspot className="contents">
                        <ItemIcon itemId={alt.item.apiName} size="sm" showTooltip={false} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[12px] font-semibold text-[#F3F4F6] truncate">
                          {locName(alt.item)}
                        </span>
                        <span className="flex items-center gap-1 text-[10px] text-[#8B919C]">
                          {alt.sharedComp && alt.otherComp && (
                            <>
                              <img
                                src={alt.sharedComp.icon}
                                alt={locName(alt.sharedComp)}
                                className="w-3.5 h-3.5 rounded-[3px] object-cover"
                              />
                              <span>+</span>
                              <img
                                src={alt.otherComp.icon}
                                alt={locName(alt.otherComp)}
                                className="w-3.5 h-3.5 rounded-[3px] object-cover"
                              />
                            </>
                          )}
                        </span>
                      </span>
                      <span className="text-right shrink-0 leading-tight">
                        {(alt.live || baselineOk) && (
                          <>
                            <span
                              className="block font-mono-num text-[12px] font-semibold"
                              style={{ color: placeColor(alt.avgPlace) }}
                            >
                              {alt.avgPlace.toFixed(2)}
                            </span>
                            <span className="block text-[10px]" style={{ color: deltaColor(alt.delta) }}>
                              <PlaceDelta delta={alt.delta} />
                            </span>
                          </>
                        )}
                      </span>
                    </EntityLink>
                  </ItemTooltipTrigger>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : item.category === 'component' ? (
        <div className={`${SECTION_FLUSH}`}>
          <div className="px-3 sm:px-4">
            <SectionHead
              lang={lang}
              title={tx('{item} builds into ({n})', '{item} ghép được ({n})', {
                item: itemName,
                n: componentBuildsIntoTable.length,
              })}
              sub={tx('Sorted by average placement', 'Xếp theo hạng TB')}
              estimated={tableEstimated}
              right={
                <div className="flex flex-wrap items-center gap-1">
                  {baseComponents.map((bc) => (
                    <EntityLink
                      key={bc.apiName}
                      kind="item"
                      id={bc.apiName}
                      title={locName(bc)}
                      className={`inline-block p-0.5 rounded-[6px] cursor-pointer transition-colors ${
                        bc.apiName === item.apiName ? 'bg-[#2B303C]' : 'hover:bg-white/[0.08]'
                      }`}
                    >
                      <ItemIcon itemId={bc.apiName} size="xs" showTooltip={false} />
                    </EntityLink>
                  ))}
                </div>
              }
            />
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] font-medium text-[#8B919C]">
                  <th className="py-2 px-3 hidden sm:table-cell w-8">#</th>
                  <th className="py-2 px-3">{tx('Combine with', 'Ghép với')}</th>
                  <th className="py-2 px-3">{tx('Item', 'Trang bị')}</th>
                  <th className="py-2 px-3 text-center hidden md:table-cell">{t('stats.col.tier')}</th>
                  <th className="py-2 px-3 text-right">{t('comps.metric.avgPlace')}</th>
                  <th className="py-2 px-3 text-right">{t('stats.col.placeDelta')}</th>
                  <th className="py-2 px-3 text-right hidden sm:table-cell">{t('comps.metric.top4')}</th>
                  <th className="py-2 px-3 text-right hidden md:table-cell">{t('comps.metric.win')}</th>
                </tr>
              </thead>
              <tbody className="text-[12px]">
                {componentBuildsIntoTable.map((row, idx) => (
                  <tr
                    key={row.result.apiName}
                    onClick={() => onNavigateDetail({ kind: 'item', id: row.result.apiName })}
                    className="cursor-pointer transition-colors hover:bg-white/[0.04]"
                  >
                    <td className="py-2.5 px-3 hidden sm:table-cell font-mono-num text-[#8B919C]">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="inline-flex items-center gap-2">
                        <ItemIcon itemId={row.partner.apiName} size="sm" showTooltip={false} />
                        <span className="hidden sm:inline text-[#D1D5DB]">
                          {locName(row.partner)}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <ItemTooltipTrigger itemId={row.result.apiName}>
                        <span className="inline-flex items-center gap-2">
                          <span data-tooltip-hotspot className="contents">
                            <ItemIcon itemId={row.result.apiName} size="sm" showTooltip={false} />
                          </span>
                          <span>
                            <span className="block font-semibold text-[#F3F4F6]">
                              <EntityLink kind="item" id={row.result.apiName}>
                                {locName(row.result)}
                              </EntityLink>
                            </span>
                            <span className="block text-[10px] text-[#8B919C]">
                              {t(`item.cat.${row.result.category}`)}
                            </span>
                          </span>
                        </span>
                      </ItemTooltipTrigger>
                    </td>
                    <td className="py-2.5 px-3 text-center hidden md:table-cell">
                      {row.live || baselineOk ? (
                        <MetallicTierBadge tier={row.tier} size="sm" />
                      ) : (
                        <span className="text-[#848B98]">—</span>
                      )}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right font-mono-num font-semibold"
                      style={{ color: row.live || baselineOk ? placeColor(row.avgPlace) : '#848B98' }}
                    >
                      {row.live || baselineOk ? row.avgPlace.toFixed(2) : '—'}
                    </td>
                    <td
                      className="py-2.5 px-3 text-right"
                      style={{ color: row.live || baselineOk ? deltaColor(row.delta) : '#848B98' }}
                    >
                      {row.live || baselineOk ? <PlaceDelta delta={row.delta} /> : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#E5E7EB] hidden sm:table-cell">
                      {row.top4Rate !== null ? `${row.top4Rate.toFixed(1)}%` : <span className="text-[#848B98]">—</span>}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-[#E5E7EB] hidden md:table-cell">
                      {row.live || baselineOk ? `${row.winRate.toFixed(1)}%` : <span className="text-[#848B98]">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={SECTION}>
          <SectionHead
            lang={lang}
            title={tx('Compare with other {category}', 'So sánh với nhóm {category}', { category: categoryLabel })}
            sub={tx(
              'Special item from Armories, Anvils or augments.',
              'Trang bị đặc biệt từ Kho vũ khí, Đe rèn hoặc lõi công nghệ.'
            )}
            estimated={poolEstimated}
          />
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-2 gap-y-1">
            {poolSiblings.map((sib) => {
              const st = itemStatsMap.get(sib.apiName);
              const avg = st?.avgPlace ?? sib.avgPlace;
              const delta = st?.placeDelta ?? Number((avg - 4.5).toFixed(2));
              return (
                <EntityLink
                  key={sib.apiName}
                  kind="item"
                  id={sib.apiName}
                  className="flex items-center justify-between gap-2 p-2 rounded-[8px] text-left cursor-pointer transition-colors hover:bg-white/[0.04]"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <ItemIcon itemId={sib.apiName} size="sm" showTooltip={false} />
                    <span className="text-[12px] font-semibold text-[#F3F4F6] truncate">
                      {locName(sib)}
                    </span>
                  </span>
                  {(st || baselineOk) && (
                    <span className="text-right shrink-0 leading-tight">
                      <span
                        className="block font-mono-num text-[12px] font-semibold"
                        style={{ color: placeColor(avg) }}
                      >
                        {avg.toFixed(2)}
                      </span>
                      <span className="block text-[10px]" style={{ color: deltaColor(delta) }}>
                        <PlaceDelta delta={delta} />
                      </span>
                    </span>
                  )}
                </EntityLink>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Holders, pairings and comps */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
        <div className={`xl:col-span-7 ${SECTION_FLUSH}`}>
          <div className="px-3 sm:px-4">
            <SectionHead
              lang={lang}
              title={tx('Best holders ({n})', 'Tướng hợp cầm ({n})', { n: holders.length })}
              sub={tx(
                'Ranked by placement change vs the same unit without this item',
                'Xếp theo mức đổi hạng so với cùng tướng khi không cầm đồ này'
              )}
              estimated={holdersEstimated}
              right={
                <TftSegmented
                  size="xs"
                  ariaLabel={tx('Sort holders', 'Sắp xếp tướng')}
                  value={holderSort}
                  onChange={setHolderSort}
                  options={holderSortOptions}
                />
              }
            />
          </div>

          <div className="mt-2">
            {holders.map((row, idx) => {
              const cc = getCostColor(row.champ.cost);
              const absRatio =
                row.holderDelta === null
                  ? 0
                  : Math.min(100, Math.max(10, Math.round((Math.abs(row.holderDelta) / 0.6) * 100)));

              return (
                <div
                  key={row.champ.apiName}
                  onClick={() => onNavigateDetail({ kind: 'unit', id: row.champ.apiName })}
                  className={`px-3 sm:px-4 py-2.5 grid grid-cols-12 gap-2 items-center ${ROW_HOVER}`}
                >
                  <div className="col-span-7 flex items-center gap-2.5 min-w-0">
                    <span className="w-4 text-[11px] font-mono-num text-[#8B919C] shrink-0">
                      {idx + 1}
                    </span>
                    <ChampPortrait champId={row.champ.apiName} size="sm" showCost />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <EntityLink
                          kind="unit"
                          id={row.champ.apiName}
                          className="text-[12px] font-semibold text-[#F3F4F6] truncate"
                        >
                          {locName(row.champ)}
                        </EntityLink>
                        {row.isRecommendedBis && (
                          <span className="text-[10px] font-semibold text-[#8B919C] whitespace-nowrap shrink-0">
                            BiS
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10px]">
                        <span style={{ color: cc.text }}>
                          <span className="font-mono-num">{row.champ.cost}</span>{' '}
                          {tx('cost', 'Vàng')}
                        </span>
                        <span className="text-[#8B919C] truncate">{locRole(row.champ)}</span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2">
                        {row.champ.traits.map((trName) => {
                          const tr = traitByName.get(trName);
                          const traitCls =
                            'text-[11px] text-[#9CA3AF] hover:text-white hover:underline underline-offset-2 cursor-pointer whitespace-nowrap shrink-0';
                          return tr ? (
                            <EntityLink key={trName} kind="trait" id={tr.apiName} className={`inline-block ${traitCls}`}>
                              {locName(tr)}
                            </EntityLink>
                          ) : (
                            <button
                              key={trName}
                              type="button"
                              onClick={(e) => e.stopPropagation()}
                              className={traitCls}
                            >
                              {trName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {row.avgPlace === null ? (
                    <div className="col-span-5 text-right text-[11px] text-[#848B98]">
                      {tx('Guide', 'Gợi ý')}
                    </div>
                  ) : (
                    <div className="col-span-5 flex items-center justify-end gap-3 sm:gap-5">
                      <div className="text-right leading-tight">
                        <div
                          className="font-mono-num text-[13px] font-semibold"
                          style={{ color: placeColor(row.avgPlace) }}
                        >
                          {row.avgPlace.toFixed(2)}
                        </div>
                      </div>
                      <div className="w-[64px] sm:w-[96px]">
                        {row.holderDelta !== null && (
                          <>
                            <div
                              className="text-right text-[12px] font-semibold"
                              style={{ color: deltaColor(row.holderDelta) }}
                            >
                              <PlaceDelta delta={row.holderDelta} />
                            </div>
                            <div className="mt-1 h-1 w-full rounded-full bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${absRatio}%`,
                                  backgroundColor: deltaColor(row.holderDelta),
                                }}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-5 space-y-6">
          {coEquippedItems.length > 0 && (
            <div className={SECTION}>
              <SectionHead
                lang={lang}
                title={tx('Common pairings', 'Trang bị đi kèm')}
                sub={tx('2nd and 3rd items often built with {item}', 'Món 2 và món 3 hay đi cùng {item}', {
                  item: itemName,
                })}
                estimated
              />

              <div className="mt-2">
                {coEquippedItems.map((co) => {
                  const holderChamp = co.sampleHolderId ? champById.get(co.sampleHolderId) : undefined;
                  return (
                    <div
                      key={co.item.apiName}
                      onClick={() => onNavigateDetail({ kind: 'item', id: co.item.apiName })}
                      className={`py-2.5 flex items-center justify-between gap-2.5 ${ROW_HOVER}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <ItemIcon itemId={item.apiName} size="xs" showTooltip={false} />
                          <span className="text-[11px] text-[#848B98]">+</span>
                          <ItemIcon itemId={co.item.apiName} size="sm" showTooltip={false} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#F3F4F6] truncate">
                            <EntityLink kind="item" id={co.item.apiName}>
                              {locName(co.item)}
                            </EntityLink>
                          </div>
                          {holderChamp && (
                            <div className="text-[10px] text-[#8B919C] truncate">
                              {locName(holderChamp)}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        {holderChamp && (
                          <ChampionTooltipTrigger champId={holderChamp.apiName}>
                            <EntityLink
                              kind="unit"
                              id={holderChamp.apiName}
                              className="block w-6 h-6 rounded-[4px] overflow-hidden bg-[#111318] cursor-pointer shrink-0"
                            >
                              <ChampionImage
                                championId={holderChamp.apiName}
                                kind="portrait"
                                alt={locName(holderChamp)}
                                className="w-full h-full object-cover"
                              />
                            </EntityLink>
                          </ChampionTooltipTrigger>
                        )}
                        <div className="text-right leading-tight">
                          <div
                            className="font-mono-num text-[12px] font-semibold"
                            style={{ color: placeColor(co.avgPlace) }}
                          >
                            {co.avgPlace.toFixed(2)}
                          </div>
                          <div className="text-[10px]" style={{ color: deltaColor(co.comboDelta) }}>
                            <PlaceDelta delta={co.comboDelta} />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <CompsLiftedByItem
            itemId={item.apiName}
            comps={comps}
            className={SECTION}
            title={
              <SectionHead
                lang={lang}
                title={tx('Comps this item lifts', 'Đội hình mạnh lên khi có món này')}
                sub={tx('Average placement of ranked boards holding it vs the comp overall', 'Thứ hạng trung bình khi đội hình có món này so với bình thường, theo trận rank')}
              />
            }
          />

          <div className={SECTION}>
            <SectionHead
              lang={lang}
              title={tx('Comps using this item', 'Đội hình dùng trang bị này')}
              sub={tx('Open the guide or load the board in the builder', 'Mở hướng dẫn hoặc đưa đội hình vào Xếp bài')}
            />

            <div className="mt-1">
              {topCompsUsingItem.slice(0, 5).map(({ comp, holders }) => {
                const compTitle = locName(comp);
                const compSub = en ? comp.subtitleEn || comp.subtitle : comp.subtitle;
                const holderSet = new Set(holders);
                return (
                  <div key={comp.id} className="py-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <EntityLink
                        kind="comp"
                        id={comp.id}
                        className="flex items-start gap-2 min-w-0 cursor-pointer group"
                      >
                        <MetallicTierBadge tier={comp.tier} size="sm" />
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[#F3F4F6] group-hover:underline truncate">
                            {compTitle}
                          </div>
                          <div className="text-[10px] text-[#8B919C] truncate">{compSub}</div>
                        </div>
                      </EntityLink>

                      {hasObservedSample(comp) && (
                        <div className="text-right shrink-0 leading-tight">
                          <div
                            className="font-mono-num text-[12px] font-semibold"
                            style={{ color: placeColor(comp.avgPlace) }}
                          >
                            {comp.avgPlace.toFixed(2)}
                          </div>
                          <div className="text-[10px] text-[#8B919C]">
                            <span className="font-mono-num">{comp.top4Rate.toFixed(1)}%</span> Top 4
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                      {comp.units.map((u) => (
                        <EntityLink
                          key={`${comp.id}-${u.champId}-${u.row}-${u.col}`}
                          kind="unit"
                          id={u.champId}
                          className={`block rounded-[6px] p-0.5 cursor-pointer shrink-0 ${
                            holderSet.has(u.champId) ? 'bg-white/[0.12]' : ''
                          }`}
                        >
                          <ChampPortrait
                            champId={u.champId}
                            stars={u.stars}
                            items={u.items}
                            size="xs"
                            link={false}
                          />
                        </EntityLink>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8B919C]">
                        {playstyleLabel(comp.playstyle)}
                        {hasObservedSample(comp) && (
                          <>
                            {' · '}{tx('Win', 'Top 1')}:{' '}
                            <span className="font-mono-num">{comp.winRate.toFixed(1)}%</span>
                          </>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <EntityLink kind="comp" id={comp.id} className={GHOST_BTN_SM}>
                          {tx('Comp guide', 'Chi tiết bài')}
                        </EntityLink>
                        <button
                          type="button"
                          onClick={() => onOpenInBuilder(comp.units, compTitle)}
                          className={GHOST_BTN_SM}
                        >
                          {t('comps.action.openBuilder')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
