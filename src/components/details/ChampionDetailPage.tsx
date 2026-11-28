import React, { useEffect, useMemo, useState } from 'react';
import { splashFallback, splashThumb } from '../../lib/champ-splash';
import { useTrackLiveLoad } from './detail-live-loading';
import { COMP_COACHING_EN, META_COMPS } from '../../data/metaComps';
import {
  calculateSynergies,
  champById,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitByName,
} from '../../data/gameData';
import { resolveMatchUnitId } from '../../lib/cdragon/sync';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  ActiveTrait,
  BoardUnit,
  Champion,
  EntityStatRow,
  HexHeatPoint,
  ItemComboStat,
  MetaComp,
  TftItem,
  TierRank,
} from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { getTftShopRarity, getUnitGoldValue } from '../../utils/tftGold';
import { ChampPortrait, getExactCostPalette } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { HexBoard } from '../common/HexBoard';
import { ItemIcon } from '../common/ItemIcon';
import { ChevronGlyph, HexCrestLogo, TftGoldCoinIcon, TftStatIcon } from '../common/TftIcons';
import { ChampionTooltipTrigger, ItemTooltipTrigger } from '../common/TftTooltip';
import { TraitBadge } from '../common/TraitBadge';
import { getCompCoreRoles } from '../comps/ItemBagOptimizer';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { PlaceSparkline1To8 } from '../primitives/PlaceSparkline1To8';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect, type TftSelectOption } from '../primitives/TftSelect';
import type { DetailPageCommonProps } from './detailTypes';
import { placeColor, deltaColor, Panel, StatBlock } from './detail-ui';

type ItemSortKey = 'delta' | 'avgPlace' | 'top4Rate';
type SiblingMode = 'trait' | 'cost';

interface ConditionalItemLedgerRow {
  item: TftItem;
  tier: TierRank;
  games: number;
  avgPlace: number;
  placeDelta: number;
  top4Rate: number;
  winRate: number;
}

interface TeammatePairingRow {
  champ: Champion;
  games: number;
  avgPlace: number;
  synergyDelta: number;
  sharedTraits: string[];
}

const GHOST_BTN =
  'h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] hover:border-white/[0.22] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55';
const GHOST_BTN_SM =
  'h-7 px-2.5 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] hover:border-white/[0.22] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55';
const PRIMARY_BTN =
  'h-8 px-3.5 rounded-[8px] bg-[#D4A853] hover:bg-[#E5BE6E] text-[#111318] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/55';
const CHIP =
  'inline-flex items-center gap-1 px-2 h-6 rounded-[6px] bg-white/[0.06] text-[11px] font-medium text-[#D1D5DB] whitespace-nowrap shrink-0';

const VI_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function tierFromAvgPlace(avgPlace: number, baseline = 4.5): TierRank {
  const diff = avgPlace - baseline;
  if (diff <= -0.42) return 'S';
  if (diff <= -0.15) return 'A';
  if (diff <= 0.12) return 'B';
  if (diff <= 0.38) return 'C';
  return 'D';
}

/** Observed placement shares (1st..8th, in %). Null when the sample has no histogram. */
function normalizeHistBuckets(hist: number[] | undefined): number[] | null {
  if (Array.isArray(hist) && hist.length === 8) {
    const clean = hist.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
    const total = clean.reduce((a, b) => a + b, 0);
    if (total > 0) {
      return clean.map((v) =>
        total <= 1.05 ? Number((v * 100).toFixed(1)) : Number(v.toFixed(1))
      );
    }
  }
  return null;
}

function mergeStaticAndLiveComps(liveComps: MetaComp[]): MetaComp[] {
  if (!liveComps || liveComps.length === 0) return META_COMPS;
  const staticById = new Map(META_COMPS.map((c) => [c.id, c]));
  const merged = liveComps.map((lc) => {
    const base = staticById.get(lc.id);
    if (!base) return lc;
    return {
      ...base,
      ...lc,
      nameEn: lc.nameEn || base.nameEn,
      subtitleEn: lc.subtitleEn || base.subtitleEn,
      earlyUnits: lc.earlyUnits?.length ? lc.earlyUnits : base.earlyUnits,
      carouselPriority: lc.carouselPriority?.length ? lc.carouselPriority : base.carouselPriority,
      bestAugments: lc.bestAugments?.length ? lc.bestAugments : base.bestAugments,
      whenToPlay: lc.whenToPlay?.length ? lc.whenToPlay : base.whenToPlay,
      guide: lc.guide?.length ? lc.guide : base.guide,
    };
  });
  const seen = new Set(merged.map((c) => c.id));
  for (const sc of META_COMPS) {
    if (!seen.has(sc.id)) merged.push(sc);
  }
  return merged;
}

function resolveCompDisplayText(comp: MetaComp, lang: Language): { name: string; subtitle: string } {
  if (lang === 'vi') {
    return { name: comp.name, subtitle: comp.subtitle };
  }
  const enEntry = COMP_COACHING_EN[comp.id];
  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const { carryChamp, tankChamp } = getCompCoreRoles(comp.units);

  const safeNameEn =
    comp.nameEn && !VI_DIACRITIC_RE.test(comp.nameEn)
      ? comp.nameEn
      : !VI_DIACRITIC_RE.test(comp.name)
        ? comp.name
        : `${synergies
            .slice(0, 2)
            .map((s) => s.trait.nameEn || s.trait.name)
            .join(' ')} ${carryChamp?.nameEn || carryChamp?.name || ''}`.trim();

  const safeSubtitleEn =
    comp.subtitleEn && !VI_DIACRITIC_RE.test(comp.subtitleEn)
      ? comp.subtitleEn
      : !VI_DIACRITIC_RE.test(comp.subtitle)
        ? comp.subtitle
        : `${carryChamp?.nameEn || 'Core'}${
            tankChamp && tankChamp.apiName !== carryChamp?.apiName
              ? ` & ${tankChamp.nameEn || tankChamp.name}`
              : ''
          } • ${enEntry?.tags?.[0] || comp.playstyle}`;

  return { name: safeNameEn, subtitle: safeSubtitleEn };
}

function resolveChampionEntity(rawId: string): Champion | undefined {
  if (!rawId) return undefined;
  const direct = champById.get(rawId);
  if (direct) return direct;
  const canonical = resolveMatchUnitId(rawId);
  if (canonical && champById.has(canonical)) {
    return champById.get(canonical);
  }
  const lower = rawId.trim().toLowerCase();
  return tftData.champions.find(
    (c) =>
      c.apiName.toLowerCase() === lower ||
      c.name.toLowerCase() === lower ||
      (c.nameEn?.toLowerCase() === lower)
  );
}

/** The 9-element Lux picker only exists in sets that ship `luxForms` (Set 18); off otherwise. */
function isLuxFormChampion(apiName: string): boolean {
  return (tftData.luxForms?.length ?? 0) > 0 && /^DA_Lux/i.test(apiName);
}

function buildActiveTraitPreview(traitName: string): ActiveTrait | null {
  const tr = traitByName.get(traitName);
  if (!tr) return null;
  const firstEff = tr.effects[0];
  const nextEff = tr.effects[1];
  return {
    trait: tr,
    count: firstEff?.minUnits ?? 1,
    style: firstEff?.style ?? 1,
    currentMin: firstEff?.minUnits ?? 1,
    nextBreakpoint: nextEff?.minUnits ?? null,
  };
}

function buildUnitPositionNote(champ: Champion, bestHex: { row: number; col: number }, lang: Language): {
  headline: string;
  body: string;
} {
  const range = champ.stats.range;
  const name = lang === 'en' ? champ.nameEn || champ.name : champ.name;
  const isCoven = champ.traits.includes('Tiên Hắc Ám');
  const r = bestHex.row + 1;
  const c = bestHex.col + 1;

  if (isCoven && range >= 3) {
    return {
      headline: tx('Row {r}, col {c}: center of the Coven cluster', 'Hàng {r}, ô {c}: giữa cụm Tiên Hắc Ám', { r, c }),
      body: tx(
        'Place {name} at row {r}, col {c} in the middle of your Coven units to get bonus mana from the leader charm. Keep the frontline in front.',
        'Đặt {name} ở hàng {r}, ô {c}, giữa cụm Tiên Hắc Ám để nhận năng lượng từ bùa Thủ Lĩnh. Tuyến đầu đứng chắn phía trước.',
        { name, r, c }
      ),
    };
  }

  if (range === 1 && champ.role === 'Tank') {
    return {
      headline: tx('Row {r}, col {c}: frontline anchor', 'Hàng {r}, ô {c}: chốt tuyến đầu', { r, c }),
      body: tx(
        'Place {name} in row 1 (col {c}) so enemies target it first and Gargoyle Stoneplate triggers early. Melee carries beside it get room to engage.',
        'Đặt {name} ở hàng 1 (ô {c}) để đỡ sát thương đầu giao tranh và kích Thú Tượng Thạch Giáp sớm. Đấu sĩ đứng cạnh có chỗ lao vào.',
        { name, c }
      ),
    };
  }

  if (range <= 2) {
    return {
      headline: tx('Row {r}, col {c}: outer flank', 'Hàng {r}, ô {c}: cánh ngoài', { r, c }),
      body: tx(
        'Place {name} on the outer edge of row {r}, next to your main tank. It avoids early burst and can wrap onto the enemy backline.',
        'Đặt {name} ở rìa hàng {r}, cạnh tướng chống chịu chính. Tránh sát thương dồn đầu trận và vòng được vào hàng sau địch.',
        { name, r }
      ),
    };
  }

  return {
    headline: tx('Row {r}, col {c}: back-row corner', 'Hàng {r}, ô {c}: góc hàng 4', { r, c }),
    body: tx(
      'Keep {name} in the row 4 corner (col {c}), on the same side as your armor or MR shred. From Stage 4, switch corners if you meet diagonal piercing spells.',
      'Giữ {name} ở góc hàng 4 (ô {c}), cùng cánh với tướng cầm Xuyên Giáp hoặc Giảm Kháng Phép. Từ Vòng 4, đổi góc nếu gặp kỹ năng xuyên chéo.',
      { name, c }
    ),
  };
}

export const ChampionDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locAbilityName, locAbilityDesc, locRole } = useLanguage();

  const champ = useMemo(() => resolveChampionEntity(id), [id]);

  const [siblingMode, setSiblingMode] = useState<SiblingMode>('trait');
  const [selectedLuxForm, setSelectedLuxForm] = useState<string>(
    () => tftData.luxForms?.[0] || ''
  );
  const [highlightStar, setHighlightStar] = useState<1 | 2 | 3>(2);
  const [itemSort, setItemSort] = useState<ItemSortKey>('delta');
  const [splashErr, setSplashErr] = useState(false);
  const [portraitErr, setPortraitErr] = useState(false);

  const [unitRows, setUnitRows] = useState<EntityStatRow[]>([]);
  const [condItemRows, setCondItemRows] = useState<EntityStatRow[]>([]);
  const [condUnitRows, setCondUnitRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(() => META_COMPS);

  useEffect(() => {
    setSplashErr(false);
    setPortraitErr(false);
    if (champ) {
      setHighlightStar(champ.cost <= 2 ? 3 : 2);
    }
  }, [champ]);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    if (!champ) return;
    let cancelled = false;

    trackLive(fetchEntityStats({ type: 'units', region, tier: rankFilter, lang }))
      .then((res) => {
        if (!cancelled && Array.isArray(res.rows)) {
          setUnitRows(res.rows);
        }
      })
      .catch(() => undefined);

    trackLive(fetchEntityStats({ type: 'items', region, tier: rankFilter, lang, withUnit: champ.apiName }))
      .then((res) => {
        if (!cancelled && Array.isArray(res.rows)) {
          setCondItemRows(res.rows);
        }
      })
      .catch(() => undefined);

    trackLive(fetchEntityStats({ type: 'units', region, tier: rankFilter, lang, withUnit: champ.apiName }))
      .then((res) => {
        if (!cancelled && Array.isArray(res.rows)) {
          setCondUnitRows(res.rows);
        }
      })
      .catch(() => undefined);

    trackLive(fetchMetaComps({ region, tier: rankFilter, lang }))
      .then((res) => {
        if (!cancelled && Array.isArray(res.comps) && res.comps.length > 0) {
          setComps(mergeStaticAndLiveComps(res.comps));
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [champ, region, rankFilter, lang, trackLive]);

  const liveUnitStat = useMemo(
    () =>
      champ
        ? unitRows.find((r) => r.id === champ.apiName || resolveMatchUnitId(r.id) === champ.apiName)
        : undefined,
    [unitRows, champ]
  );

  const effectiveAvgPlace = liveUnitStat?.avgPlace ?? champ?.avgPlace ?? 4.35;
  const effectivePlaceDelta =
    liveUnitStat?.placeDelta ?? Number((effectiveAvgPlace - 4.5).toFixed(2));
  const effectiveTop4 = liveUnitStat?.top4Rate ?? champ?.top4Rate ?? 52.0;
  const effectiveWin = liveUnitStat?.winRate ?? champ?.winRate ?? 12.5;
  const effectivePick = liveUnitStat?.pickRate ?? champ?.pickRate ?? 5.0;
  const effectiveTier: TierRank =
    liveUnitStat?.tier ?? champ?.tier ?? tierFromAvgPlace(effectiveAvgPlace);

  const placeBuckets = useMemo(
    () => normalizeHistBuckets(liveUnitStat?.placeHist),
    [liveUnitStat?.placeHist]
  );

  // Sibling quick switcher: Primary Trait siblings (default) or Same-Cost siblings
  const primaryTraitName = champ?.traits[0] || '';
  const primaryTraitObj = primaryTraitName ? traitByName.get(primaryTraitName) : undefined;
  const primaryTraitLabel = primaryTraitObj
    ? locName(primaryTraitObj)
    : lang === 'en'
      ? champ?.traitsEn?.[0] || primaryTraitName
      : primaryTraitName;

  const siblingChamps = useMemo(() => {
    if (!champ) return [];
    if (siblingMode === 'trait' && primaryTraitName) {
      const matches = playableChampions
        .filter((c) => c.traits.includes(primaryTraitName))
        .sort((a, b) => a.cost - b.cost || a.avgPlace - b.avgPlace);
      if (matches.length > 1) return matches;
    }
    return playableChampions
      .filter((c) => c.cost === champ.cost)
      .sort((a, b) => a.avgPlace - b.avgPlace);
  }, [siblingMode, primaryTraitName, champ]);

  // Comps featuring this champion
  const featuredComps = useMemo(() => {
    if (!champ) return [];
    const exact = comps
      .filter((c) => c.units.some((u) => u.champId === champ.apiName))
      .sort((a, b) => a.avgPlace - b.avgPlace);
    if (exact.length > 0) return exact.slice(0, 5);
    if (!primaryTraitName) return [];
    return comps
      .filter((c) =>
        c.units.some((u) => champById.get(u.champId)?.traits.includes(primaryTraitName))
      )
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, 3);
  }, [comps, champ, primaryTraitName]);

  // 4x7 Hex Heatmap for this champion: observed hex frequencies across comps, weighted by real games
  const { unitHexHeatmap, optimalBoardUnit, topHexCells } = useMemo(() => {
    if (!champ) {
      return {
        unitHexHeatmap: [] as HexHeatPoint[],
        optimalBoardUnit: { champId: '', row: 0, col: 3, stars: 2 as const, items: [] },
        topHexCells: [] as HexHeatPoint[],
      };
    }
    const cellStats = new Map<
      string,
      { row: number; col: number; weight: number; weightedPlace: number }
    >();

    for (const comp of comps) {
      const games = comp.gamesSampled ?? 0;
      if (games <= 0 || !comp.hexHeatmap) continue;
      for (const pt of comp.hexHeatmap) {
        if (pt.champId !== champ.apiName) continue;
        const k = `${pt.row}-${pt.col}`;
        const share = pt.frequency <= 1 ? pt.frequency : pt.frequency / 100;
        const w = share * games;
        if (w <= 0) continue;
        const cur = cellStats.get(k);
        if (cur) {
          cur.weight += w;
          cur.weightedPlace += pt.avgPlace * w;
        } else {
          cellStats.set(k, {
            row: pt.row,
            col: pt.col,
            weight: w,
            weightedPlace: pt.avgPlace * w,
          });
        }
      }
    }

    const totalWeight = Array.from(cellStats.values()).reduce((acc, c) => acc + c.weight, 0) || 1;
    const points: HexHeatPoint[] = Array.from(cellStats.values())
      .map((c) => ({
        row: c.row,
        col: c.col,
        champId: champ.apiName,
        frequency: Math.round((c.weight / totalWeight) * 100),
        avgPlace: Number((c.weightedPlace / c.weight).toFixed(2)),
      }))
      .sort((a, b) => b.frequency - a.frequency || a.avgPlace - b.avgPlace);

    // No observed hexes: place the unit on its role's usual hex as a guide only (no numbers)
    const defRow = champ.stats.range >= 3 ? 3 : champ.stats.range === 2 ? 1 : 0;
    const defCol = champ.stats.range >= 3 ? 6 : champ.role === 'Tank' ? 3 : 1;
    const best = points[0] ?? { row: defRow, col: defCol };
    const bisEquipped = (champ.recommendedItems || [])
      .map(resolveCanonicalItemId)
      .filter((iid) => itemById.has(iid))
      .slice(0, 3);

    const placed: BoardUnit = {
      champId: champ.apiName,
      row: best.row,
      col: best.col,
      stars: champ.cost <= 2 ? 3 : 2,
      items: bisEquipped,
      ...(isLuxFormChampion(champ.apiName) ? { luxElement: selectedLuxForm } : {}),
    };

    return {
      unitHexHeatmap: points,
      optimalBoardUnit: placed,
      topHexCells: points.slice(0, 3),
    };
  }, [comps, champ, selectedLuxForm]);

  const positioningGuide = useMemo(
    () =>
      champ
        ? buildUnitPositionNote(
            champ,
            { row: optimalBoardUnit.row, col: optimalBoardUnit.col },
            lang
          )
        : { headline: '', body: '' },
    [champ, optimalBoardUnit.row, optimalBoardUnit.col, lang]
  );

  // 1★ vs 2★ vs 3★ Star-Level Payoff Breakdown (observed only, weighted by real comp games)
  const starBreakdown = useMemo((): Array<{
    stars: 1 | 2 | 3;
    rate: number;
    avgPlace: number | null;
    upgradeDelta: number | null;
  }> => {
    if (!champ) return [];
    const accum: Record<1 | 2 | 3, { weight: number; placeSum: number }> = {
      1: { weight: 0, placeSum: 0 },
      2: { weight: 0, placeSum: 0 },
      3: { weight: 0, placeSum: 0 },
    };

    for (const comp of comps) {
      const games = comp.gamesSampled ?? 0;
      if (games <= 0) continue;
      const sr = comp.starRates?.[champ.apiName];
      if (!sr || sr.length === 0) continue;
      for (const entry of sr) {
        if (entry.rate > 0 && (entry.stars === 1 || entry.stars === 2 || entry.stars === 3)) {
          const w = (games * entry.rate) / 100;
          accum[entry.stars].weight += w;
          accum[entry.stars].placeSum += entry.avgPlace * w;
        }
      }
    }

    const total = accum[1].weight + accum[2].weight + accum[3].weight;
    if (total <= 0) return [];

    const placeOf = (st: 1 | 2 | 3) =>
      accum[st].weight > 0 ? Number((accum[st].placeSum / accum[st].weight).toFixed(2)) : null;
    const p1 = placeOf(1);
    const p2 = placeOf(2);
    const p3 = placeOf(3);
    const diff = (hi: number | null, lo: number | null) =>
      hi !== null && lo !== null ? Number((hi - lo).toFixed(2)) : null;

    return [
      { stars: 1, rate: (accum[1].weight / total) * 100, avgPlace: p1, upgradeDelta: null },
      { stars: 2, rate: (accum[2].weight / total) * 100, avgPlace: p2, upgradeDelta: diff(p2, p1) },
      { stars: 3, rate: (accum[3].weight / total) * 100, avgPlace: p3, upgradeDelta: diff(p3, p2) },
    ];
  }, [comps, champ]);

  // Conditional Single-Item Delta Ledger (Top 12 Items on this champion, observed only)
  const top12ItemRows = useMemo((): ConditionalItemLedgerRow[] => {
    if (!champ) return [];
    const map = new Map<string, ConditionalItemLedgerRow>();

    for (const row of condItemRows) {
      const canonical = resolveCanonicalItemId(row.id);
      const item = itemById.get(canonical) ?? itemById.get(row.id);
      if (!item || item.category === 'component') continue;
      if (map.has(item.apiName)) continue;
      const delta = Number((row.avgPlace - effectiveAvgPlace).toFixed(2));
      map.set(item.apiName, {
        item,
        tier: row.tier || tierFromAvgPlace(row.avgPlace, effectiveAvgPlace),
        games: row.games,
        avgPlace: row.avgPlace,
        placeDelta: delta,
        top4Rate: row.top4Rate,
        winRate: row.winRate,
      });
    }

    const list = Array.from(map.values());
    list.sort((a, b) => {
      if (itemSort === 'avgPlace') return a.avgPlace - b.avgPlace || b.games - a.games;
      if (itemSort === 'top4Rate') return b.top4Rate - a.top4Rate || a.avgPlace - b.avgPlace;
      return a.placeDelta - b.placeDelta || b.games - a.games;
    });
    return list.slice(0, 12);
  }, [condItemRows, champ, effectiveAvgPlace, itemSort]);

  // Best-in-Slot (BiS) Top 3 3-Item Builds (observed in featured comps; guide build when none)
  const { builds: bisBuilds, guideItems: bisGuideItems } = useMemo((): {
    builds: ItemComboStat[];
    guideItems: string[];
  } => {
    if (!champ) return { builds: [], guideItems: [] };
    const known = (ids: string[]) =>
      ids.map(resolveCanonicalItemId).filter((id) => itemById.has(id));
    const usedKeys = new Set<string>();
    const out: ItemComboStat[] = [];

    for (const comp of featuredComps) {
      if ((comp.gamesSampled ?? 0) <= 0) continue;
      const liveBis = comp.bisDeltas?.[champ.apiName];
      if (!liveBis) continue;
      for (const combo of liveBis) {
        const clean = known(combo.items).slice(0, 3);
        if (clean.length < 3) continue;
        const key = [...clean].sort().join('+');
        if (usedKeys.has(key)) continue;
        usedKeys.add(key);
        out.push({
          items: clean,
          games: combo.games,
          avgPlace: combo.avgPlace,
          placeDelta: Number((combo.avgPlace - effectiveAvgPlace).toFixed(2)),
        });
        if (out.length >= 3) return { builds: out, guideItems: [] };
      }
    }
    if (out.length > 0) return { builds: out, guideItems: [] };

    const compUnit = featuredComps
      .flatMap((c) => c.units)
      .find((u) => u.champId === champ.apiName && known(u.items).length > 0);
    const guideItems = compUnit
      ? known(compUnit.items)
      : known(champ.recommendedItems || []).slice(0, 3);
    return { builds: [], guideItems };
  }, [featuredComps, champ, effectiveAvgPlace]);

  // Best co-unit teammates (top 8 by placement change when fielded together)
  const topTeammates = useMemo((): TeammatePairingRow[] => {
    if (!champ) return [];
    const map = new Map<string, TeammatePairingRow>();

    const getSharedTraits = (other: Champion): string[] => {
      const shared: string[] = [];
      champ.traits.forEach((trName, idx) => {
        if (other.traits.includes(trName)) {
          const trObj = traitByName.get(trName);
          shared.push(
            trObj
              ? locName(trObj)
              : lang === 'en'
                ? champ.traitsEn?.[idx] || trName
                : trName
          );
        }
      });
      return shared;
    };

    for (const row of condUnitRows) {
      const cid = resolveMatchUnitId(row.id);
      const other = champById.get(cid);
      if (!other || other.isSummon || other.apiName === champ.apiName || map.has(other.apiName)) {
        continue;
      }
      const synDelta = Number((row.avgPlace - effectiveAvgPlace).toFixed(2));
      if (synDelta > 0.15 && map.size >= 8) continue;
      map.set(other.apiName, {
        champ: other,
        games: row.games,
        avgPlace: row.avgPlace,
        synergyDelta: synDelta,
        sharedTraits: getSharedTraits(other),
      });
    }

    if (liveUnitStat?.topPairings) {
      for (const pair of liveUnitStat.topPairings) {
        const cid = resolveMatchUnitId(pair.id);
        const other = champById.get(cid);
        if (!other || other.isSummon || other.apiName === champ.apiName || map.has(other.apiName)) {
          continue;
        }
        map.set(other.apiName, {
          champ: other,
          games: pair.games,
          avgPlace: pair.avgPlace,
          synergyDelta: Number(pair.delta.toFixed(2)),
          sharedTraits: getSharedTraits(other),
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => a.synergyDelta - b.synergyDelta || b.games - a.games)
      .slice(0, 8);
  }, [condUnitRows, liveUnitStat?.topPairings, champ, effectiveAvgPlace, lang, locName]);

  if (!champ) {
    return (
      <TacticalStateView
        variant="empty-search"
        title={tx(
          'Champion "{id}" was not found in Set {set}',
          'Không tìm thấy tướng "{id}" trong dữ liệu Mùa {set}',
          { id, set: tftData.setNumber }
        )}
        subtitle={tx(
          'Go back or pick another Set {set} unit.',
          'Quay lại trang trước hoặc chọn tướng khác.',
          { set: tftData.setNumber }
        )}
        actionLabel={tx('Back', 'Quay lại')}
        onAction={onBack}
      />
    );
  }

  // Scaling stats
  const hpScale: [number, number, number] = [
    champ.stats.hp,
    Math.round(champ.stats.hp * 1.8),
    Math.round(champ.stats.hp * 3.24),
  ];
  const adScale: [number, number, number] = [
    champ.stats.damage,
    Math.round(champ.stats.damage * 1.5),
    Math.round(champ.stats.damage * 2.25),
  ];
  const dpsScale: [string, string, string] = [
    (hpScale[0] >= 0 ? adScale[0] * champ.stats.attackSpeed : 0).toFixed(1),
    (adScale[1] * champ.stats.attackSpeed).toFixed(1),
    (adScale[2] * champ.stats.attackSpeed).toFixed(1),
  ];

  const abilityName = locAbilityName(champ);
  const abilityDesc = locAbilityDesc(champ);
  const abilityParagraphs = abilityDesc
    ? abilityDesc
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const shopRarity = getTftShopRarity(champ.cost);
  const goldScale: [number, number, number] = [
    getUnitGoldValue(champ.cost, 1),
    getUnitGoldValue(champ.cost, 2),
    getUnitGoldValue(champ.cost, 3),
  ];
  const champDisplayName = locName(champ);
  const roleDisplayName = locRole(champ);
  const critPct = Math.round((champ.stats.critChance || 0.25) * 100);
  const critMultPct = Math.round((champ.stats.critMultiplier || 1.4) * 100);
  const goldWord = tx('gold', 'vàng');
  const hasLuxForms = isLuxFormChampion(champ.apiName);
  const unlockText =
    lang === 'en' ? champ.unlockConditionEn || champ.unlockCondition : champ.unlockCondition;
  const luxOptions: TftSelectOption<string>[] = hasLuxForms
    ? tftData.luxForms.map((formVi, idx) => {
        const tr = traitByName.get(formVi);
        const label = tr
          ? locName(tr)
          : lang === 'en'
            ? tftData.luxFormsEn?.[idx] || formVi
            : formVi;
        return {
          value: formVi,
          label,
          textLabel: label,
          icon: tr?.icon ? (
            <img src={tr.icon} alt="" className="w-4 h-4 object-contain brightness-125" />
          ) : undefined,
        };
      })
    : [];
  const selectedLuxTrait = traitByName.get(selectedLuxForm);

  const scaleRows: Array<{
    key: string;
    icon: React.ReactNode;
    label: string;
    values: Array<string | number>;
    unit?: string;
    gold?: boolean;
  }> = [
    {
      key: 'hp',
      icon: <TftStatIcon stat="hp" className="w-3.5 h-3.5" />,
      label: t('tooltip.hp'),
      values: hpScale.map((v) => v.toLocaleString('en-US')),
    },
    {
      key: 'ad',
      icon: <TftStatIcon stat="ad" className="w-3.5 h-3.5" />,
      label: t('tooltip.ad'),
      values: adScale,
    },
    {
      key: 'dps',
      icon: <TftStatIcon stat="as" className="w-3.5 h-3.5" />,
      label: tx('Base DPS', 'DPS cơ bản'),
      values: dpsScale,
    },
    {
      key: 'gold',
      icon: <TftGoldCoinIcon className="w-3.5 h-3.5" />,
      label: tx('Gold value', 'Tổng giá vàng'),
      values: goldScale,
      unit: goldWord,
      gold: true,
    },
  ];

  const starTip =
    champ.cost <= 2
      ? tx(
          '3★ {name} lowers avg place a lot. Slow roll only above 50 gold and when uncontested.',
          '{name} 3★ kéo hạng TB xuống rõ rệt. Chỉ slow roll khi có trên 50 vàng và ít người tranh.',
          { name: champDisplayName }
        )
      : champ.cost >= 4
        ? tx(
            '2★ {name} is the stable target in Stage 4–5. Reach level 9 first and chase 3★ only with 6+ copies.',
            '{name} 2★ là mốc ổn định ở Vòng 4–5. Lên cấp 9 trước, chỉ đuổi 3★ khi đã có 6 bản sao.',
            { name: champDisplayName }
          )
        : tx(
            'Stabilize on 2★ {name} first. Go for 3★ at level 7/8 only when copies come naturally.',
            'Ưu tiên {name} 2★ để giữ máu. Chỉ roll 3★ ở cấp 7/8 khi cửa hàng ra nhiều bản sao.',
            { name: champDisplayName }
          );

  return (
    <div className="space-y-3">
      {/* Top row: back, breadcrumb, sibling switcher, primary action */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-3 min-w-0">
          <button type="button" onClick={onBack} className={GHOST_BTN}>
            <ChevronGlyph direction="right" className="w-3.5 h-3.5 rotate-180" />
            <span>{tx('Back', 'Quay lại')}</span>
          </button>
          <nav
            aria-label="breadcrumb"
            className="hidden sm:flex items-center gap-1.5 text-xs text-[#8B919C] min-w-0"
          >
            <span className="whitespace-nowrap">{tx('Set {set} units', 'Tướng Mùa {set}', { set: tftData.setNumber })}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[#F3F4F6] truncate">{champDisplayName}</span>
          </nav>
        </div>

        <div className="order-last w-full lg:order-none lg:w-auto flex items-center gap-3 overflow-x-auto py-1 -my-1">
          <TftSegmented<SiblingMode>
            size="sm"
            ariaLabel={tx('Related champions', 'Tướng liên quan')}
            value={siblingMode}
            onChange={setSiblingMode}
            options={[
              { value: 'trait', label: primaryTraitLabel || tx('Same trait', 'Cùng tộc') },
              {
                value: 'cost',
                label: (
                  <>
                    <span className="font-mono-num">{champ.cost}</span>
                    <span>{goldWord}</span>
                  </>
                ),
              },
            ]}
          />
          <div className="flex items-center gap-1 shrink-0">
            {siblingChamps.map((sib) => {
              const isCurrent = sib.apiName === champ.apiName;
              const sibPalette = getExactCostPalette(sib.cost);
              const sibName = locName(sib);
              const sibClassName = `inline-block w-8 h-8 rounded-[6px] overflow-hidden relative shrink-0 transition-opacity cursor-pointer ${
                isCurrent
                  ? 'ring-2 ring-white/70 ring-offset-1 ring-offset-[#111318]'
                  : 'opacity-70 hover:opacity-100'
              }`;
              const sibImg = (
                <img
                  src={sib.tileIcon}
                  alt=""
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              );
              return (
                <ChampionTooltipTrigger key={sib.apiName} champId={sib.apiName}>
                  {isCurrent ? (
                    <button
                      type="button"
                      title={sibName}
                      aria-label={sibName}
                      aria-current="true"
                      className={sibClassName}
                      style={{ border: `1.5px solid ${sibPalette.border}` }}
                    >
                      {sibImg}
                    </button>
                  ) : (
                    <EntityLink
                      kind="unit"
                      id={sib.apiName}
                      title={sibName}
                      aria-label={sibName}
                      className={sibClassName}
                      style={{ border: `1.5px solid ${sibPalette.border}` }}
                    >
                      {sibImg}
                    </EntityLink>
                  )}
                </ChampionTooltipTrigger>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenInBuilder([optimalBoardUnit], champDisplayName)}
          className={PRIMARY_BTN}
        >
          {tx('Open builder', 'Mở Xếp bài')}
        </button>
      </div>

      {/* Hero */}
      <div className="relative overflow-hidden bg-[#181B22] border border-white/[0.08] rounded-[10px]">
        {!splashErr && champ.splashIcon && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-[58%] select-none"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
            }}
          >
            <img
              src={splashThumb(champ)}
              alt=""
              onError={splashFallback(champ.splashIcon, () => setSplashErr(true))}
              className="w-full h-full object-cover object-top opacity-20"
            />
          </div>
        )}

        <div className="relative z-10 p-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-[10px] overflow-hidden bg-[#111318] relative shrink-0"
              style={{ border: `2px solid ${shopRarity.border}` }}
            >
              <img
                src={(!portraitErr && (champ.squareIcon || champ.tileIcon)) || champ.tileIcon}
                alt={champDisplayName}
                onError={() => setPortraitErr(true)}
                className="w-full h-full object-cover"
              />
              <span
                className="absolute bottom-0 right-0 px-1.5 py-0.5 text-[10px] font-mono-num font-semibold leading-none rounded-tl-[4px] inline-flex items-center gap-0.5 text-[#FDE047]"
                style={{ backgroundColor: shopRarity.barBg }}
              >
                <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
                <span>{champ.cost}</span>
              </span>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-none">
                  {champDisplayName}
                </h1>
                <span
                  className={`${CHIP} !text-[#F5A623] !bg-[#F5A623]/10`}
                  title={tx(
                    'Shop gold cost: 1★ {g1}, 2★ {g2}, 3★ {g3}',
                    'Giá vàng theo sao: 1★ {g1}, 2★ {g2}, 3★ {g3}',
                    { g1: goldScale[0], g2: goldScale[1], g3: goldScale[2] }
                  )}
                >
                  <TftGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="font-mono-num">
                    1★ {goldScale[0]} · 2★ {goldScale[1]} · 3★ {goldScale[2]}
                  </span>
                </span>
                <span className={CHIP}>{roleDisplayName}</span>
                {champ.slots === 2 && (
                  <span className={CHIP}>
                    <span className="font-mono-num">2</span>
                    <span>{tx('item slots', 'ô trang bị')}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {champ.traits.map((tName, idx) => {
                  const activePreview = buildActiveTraitPreview(tName);
                  if (activePreview) {
                    return (
                      <EntityLink
                        key={activePreview.trait.apiName}
                        kind="trait"
                        id={activePreview.trait.apiName}
                        className="flex"
                      >
                        <TraitBadge
                          activeTrait={activePreview}
                          compact
                          className="cursor-pointer hover:text-white"
                        />
                      </EntityLink>
                    );
                  }
                  return (
                    <span key={tName} className={CHIP}>
                      {lang === 'en' ? champ.traitsEn?.[idx] || tName : tName}
                    </span>
                  );
                })}
              </div>

              {unlockText && (
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-[11px] text-[#8B919C]">
                  <span className="font-medium text-[#D1D5DB]">
                    {tx('Unlock condition:', 'Điều kiện mở khóa:')}
                  </span>
                  <span>{unlockText}</span>
                </div>
              )}

              {hasLuxForms && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
                  <span className="text-[11px] text-[#8B919C]">
                    {tx(
                      'Avatar Lux: pick 1 of 9 elements (+2 trait count)',
                      'Lux Thế Thần: chọn 1 trong 9 nguyên tố (+2 mốc tộc/hệ)'
                    )}
                  </span>
                  <TftSelect
                    size="sm"
                    value={selectedLuxForm}
                    options={luxOptions}
                    onChange={setSelectedLuxForm}
                    ariaLabel={tx('Lux element', 'Nguyên tố Lux')}
                    leadingIcon={
                      selectedLuxTrait?.icon ? (
                        <img
                          src={selectedLuxTrait.icon}
                          alt=""
                          className="w-4 h-4 object-contain brightness-125"
                        />
                      ) : undefined
                    }
                  />
                  {selectedLuxTrait && (
                    <EntityLink
                      kind="trait"
                      id={selectedLuxTrait.apiName}
                      className="inline-block text-[11px] text-[#9CA3AF] hover:text-[#F3F4F6] underline underline-offset-2 cursor-pointer"
                    >
                      {tx('Trait details', 'Xem tộc/hệ')}
                    </EntityLink>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Stat strip: label above value, no boxes */}
          <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-x-8 gap-y-4 items-end">
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-4">
              <StatBlock label={t('stats.col.tier')}>
                <MetallicTierBadge tier={effectiveTier} size="md" />
              </StatBlock>
              <StatBlock label={t('comps.metric.avgPlace')}>
                <span className="font-mono-num" style={{ color: placeColor(effectiveAvgPlace) }}>
                  {effectiveAvgPlace.toFixed(2)}
                </span>
              </StatBlock>
              <StatBlock label={tx('Place vs 4.5', 'Chênh lệch')}>
                <span style={{ color: deltaColor(effectivePlaceDelta) }}>
                  <PlaceDelta delta={effectivePlaceDelta} />
                </span>
              </StatBlock>
              <StatBlock label={t('comps.metric.top4')}>
                <span className="font-mono-num">{effectiveTop4.toFixed(1)}%</span>
              </StatBlock>
              <StatBlock label={t('comps.metric.win')}>
                <span className="font-mono-num">{effectiveWin.toFixed(1)}%</span>
              </StatBlock>
              <StatBlock label={t('comps.metric.pick')}>
                <span className="font-mono-num">{effectivePick.toFixed(1)}%</span>
              </StatBlock>
            </div>

            {placeBuckets && (
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-[11px] text-[#8B919C]">
                    {tx('Placement spread', 'Phân bố hạng')}
                  </span>
                  <PlaceSparkline1To8
                    hist={placeBuckets}
                    avgPlace={effectiveAvgPlace}
                    width={112}
                    height={28}
                  />
                </div>
                <div className="mt-2 grid grid-cols-8 text-center font-mono-num">
                  {placeBuckets.map((pct, idx) => (
                    <div key={idx}>
                      <div className="text-[10px] leading-none text-[#8B919C]">{idx + 1}</div>
                      <div className="mt-1 text-[11px] leading-none text-[#D1D5DB]">
                        {pct.toFixed(0)}%
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* ==================== LEFT ==================== */}
        <div className="xl:col-span-7 min-w-0 space-y-3">
          {/* Ability and star scaling */}
          <Panel
            lang={lang}
            title={tx('Ability and star scaling', 'Kỹ năng và chỉ số theo sao')}
            right={
              <TftSegmented
                size="xs"
                ariaLabel={tx('Highlight star level', 'Đánh dấu mức sao')}
                value={String(highlightStar)}
                onChange={(v) => setHighlightStar(Number(v) as 1 | 2 | 3)}
                options={[
                  { value: '1', label: '★' },
                  { value: '2', label: '★★' },
                  { value: '3', label: '★★★' },
                ]}
              />
            }
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-[8px] bg-[#111318] flex items-center justify-center shrink-0 overflow-hidden">
                {champ.ability.icon ? (
                  <img
                    src={champ.ability.icon}
                    alt={abilityName}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <HexCrestLogo className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] text-[#8B919C]">{tx('Ability', 'Kỹ năng')}</div>
                <div className="text-sm font-semibold text-[#F3F4F6] truncate">{abilityName}</div>
              </div>
            </div>

            {abilityParagraphs.length > 0 && (
              <div className="mt-3 space-y-1.5 text-xs text-[#D1D5DB] leading-relaxed">
                {abilityParagraphs.map((para, idx) => (
                  <p key={idx} className="whitespace-pre-line">
                    {para}
                  </p>
                ))}
              </div>
            )}

            <div className="mt-4 text-xs">
              <div className="grid grid-cols-4 pb-2 text-[11px] border-b border-white/[0.06]">
                <span className="text-[#8B919C]">{tx('Stat', 'Chỉ số')}</span>
                {([1, 2, 3] as const).map((st) => (
                  <span
                    key={st}
                    className={`text-right ${
                      highlightStar === st ? 'font-semibold text-[#F3F4F6]' : 'text-[#8B919C]'
                    }`}
                  >
                    {st}★
                  </span>
                ))}
              </div>
              <div className="divide-y divide-white/[0.06]">
                {scaleRows.map((row) => (
                  <div key={row.key} className="grid grid-cols-4 items-center py-2">
                    <span className="inline-flex items-center gap-1.5 text-[#D1D5DB]">
                      {row.icon}
                      <span>{row.label}</span>
                    </span>
                    {row.values.map((val, idx) => (
                      <span
                        key={idx}
                        className={`text-right ${
                          highlightStar === idx + 1
                            ? `font-semibold ${row.gold ? 'text-[#F5A623]' : 'text-[#F3F4F6]'}`
                            : 'text-[#9CA3AF]'
                        }`}
                      >
                        <span className="font-mono-num">{val}</span>
                        {row.unit ? <span className="font-normal"> {row.unit}</span> : null}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-3 sm:grid-cols-6 gap-x-4 gap-y-3">
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="mana" className="w-3 h-3" />
                    {t('tooltip.mana')}
                  </span>
                }
              >
                <span className="font-mono-num">
                  {champ.stats.initialMana} / {champ.stats.mana}
                </span>
              </StatBlock>
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="armor" className="w-3 h-3" />
                    {t('tooltip.armor')}
                  </span>
                }
              >
                <span className="font-mono-num">{champ.stats.armor}</span>
              </StatBlock>
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="mr" className="w-3 h-3" />
                    {t('tooltip.mr')}
                  </span>
                }
              >
                <span className="font-mono-num">{champ.stats.magicResist}</span>
              </StatBlock>
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="as" className="w-3 h-3" />
                    {t('tooltip.as')}
                  </span>
                }
              >
                <span className="font-mono-num">{champ.stats.attackSpeed.toFixed(2)}</span>
              </StatBlock>
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="crit" className="w-3 h-3" />
                    {tx('Crit', 'Chí mạng')}
                  </span>
                }
              >
                <span className="font-mono-num">{critPct}%</span>
                <span
                  className="ml-1 text-[11px] font-normal text-[#8B919C] font-mono-num"
                  title={tx('Crit damage', 'Sát thương chí mạng')}
                >
                  {critMultPct}%
                </span>
              </StatBlock>
              <StatBlock
                label={
                  <span className="inline-flex items-center gap-1">
                    <TftStatIcon stat="range" className="w-3 h-3" />
                    {t('tooltip.range')}
                  </span>
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono-num">{champ.stats.range}</span>
                  <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((hexStep) => (
                      <span
                        key={hexStep}
                        className={`w-2 h-2.5 hex-clip inline-block ${
                          hexStep <= champ.stats.range ? 'bg-[#9CA3AF]' : 'bg-[#2B303C]'
                        }`}
                      />
                    ))}
                  </span>
                </span>
              </StatBlock>
            </div>
          </Panel>

          {/* Best 3-item builds */}
          {(bisBuilds.length > 0 || bisGuideItems.length > 0) && (
            <Panel
              lang={lang}
              title={tx('Best 3-item builds', 'Bộ 3 trang bị tốt nhất')}
              subtitle={tx(
                'Avg place and change vs the unit average when it holds all 3 items.',
                'Hạng TB và chênh lệch so với hạng TB của tướng khi cầm đủ 3 món.'
              )}
            >
              {bisBuilds.length === 0 && bisGuideItems.length > 0 && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {bisGuideItems.map((iid, slotIdx) => (
                      <EntityLink key={`${iid}-${slotIdx}`} kind="item" id={iid} className="block">
                        <ItemIcon
                          itemId={iid}
                          size="md"
                          className="cursor-pointer hover:border-[#D4A853] transition-colors"
                        />
                      </EntityLink>
                    ))}
                  </div>
                  <span className="ml-auto text-[11px] text-[#848B98]">
                    {tx('Guide', 'Gợi ý')}
                  </span>
                </div>
              )}
              <ul className="divide-y divide-white/[0.06]">
                {bisBuilds.map((combo, idx) => (
                  <li key={idx} className="py-2.5 first:pt-0 last:pb-0 flex items-center gap-3">
                    <span className="w-3 text-[11px] font-mono-num text-[#8B919C]">{idx + 1}</span>
                    <div className="flex items-center gap-1.5 min-w-0">
                      {combo.items.map((iid, slotIdx) => (
                        <EntityLink key={`${iid}-${slotIdx}`} kind="item" id={iid} className="block">
                          <ItemIcon
                            itemId={iid}
                            size="md"
                            className="cursor-pointer hover:border-[#D4A853] transition-colors"
                          />
                        </EntityLink>
                      ))}
                    </div>
                    <div className="ml-auto flex items-center gap-4 text-xs">
                      <span
                        className="w-10 text-right font-mono-num font-semibold"
                        style={{ color: placeColor(combo.avgPlace) }}
                      >
                        {combo.avgPlace.toFixed(2)}
                      </span>
                      <span
                        className="w-14 text-right font-semibold"
                        style={{ color: deltaColor(combo.placeDelta) }}
                      >
                        <PlaceDelta delta={combo.placeDelta} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          {/* Single items */}
          {top12ItemRows.length > 0 && (
            <Panel
              lang={lang}
              title={tx('Single items', 'Trang bị theo từng món')}
              subtitle={tx(
                'Top 12 items on {name}. Change is vs the unit average.',
                'Top 12 món trên {name}. Chênh lệch tính so với hạng TB của tướng.',
                { name: champDisplayName }
              )}
              right={
                <TftSegmented<ItemSortKey>
                  size="xs"
                  ariaLabel={tx('Sort items', 'Sắp xếp trang bị')}
                  value={itemSort}
                  onChange={setItemSort}
                  options={[
                    { value: 'delta', label: tx('Change', 'Chênh lệch') },
                    { value: 'avgPlace', label: t('comps.metric.avgPlace') },
                    { value: 'top4Rate', label: 'Top 4%' },
                  ]}
                />
              }
            >
              <div className="grid grid-cols-[20px_28px_minmax(0,1fr)_46px_56px] sm:grid-cols-[24px_32px_minmax(0,1fr)_52px_56px_64px] items-center gap-2 pb-2 text-[11px] text-[#8B919C] border-b border-white/[0.06]">
                <span />
                <span>{t('stats.col.tier')}</span>
                <span>{t('stats.entity.items')}</span>
                <span className="text-right">{tx('Avg', 'Hạng')}</span>
                <span className="hidden sm:block text-right">Top 4%</span>
                <span className="text-right">{tx('Change', 'Chênh')}</span>
              </div>

              <div className="divide-y divide-white/[0.06]">
                {top12ItemRows.map((row, idx) => {
                  const cA = row.item.composition[0] ? itemById.get(row.item.composition[0]) : undefined;
                  const cB = row.item.composition[1] ? itemById.get(row.item.composition[1]) : undefined;
                  return (
                    <EntityLink
                      key={row.item.apiName}
                      kind="item"
                      id={row.item.apiName}
                      className="grid grid-cols-[20px_28px_minmax(0,1fr)_46px_56px] sm:grid-cols-[24px_32px_minmax(0,1fr)_52px_56px_64px] items-center gap-2 py-2 text-xs cursor-pointer group"
                    >
                      <span className="font-mono-num text-[11px] text-[#8B919C]">{idx + 1}</span>
                      <MetallicTierBadge tier={row.tier} size="sm" />
                      <div className="flex items-center gap-2 min-w-0">
                        <ItemIcon itemId={row.item.apiName} size="sm" />
                        <div className="min-w-0">
                          <div className="font-semibold leading-tight text-[#F3F4F6] group-hover:text-white line-clamp-2 sm:line-clamp-1">
                            {locName(row.item)}
                          </div>
                          {cA && cB && (
                            <div className="flex items-center gap-1 mt-0.5">
                              <ItemTooltipTrigger itemId={cA.apiName}>
                                <img
                                  src={cA.icon}
                                  alt={locName(cA)}
                                  className="w-3.5 h-3.5 rounded-[2px] object-cover"
                                />
                              </ItemTooltipTrigger>
                              <span className="text-[10px] text-[#848B98]">+</span>
                              <ItemTooltipTrigger itemId={cB.apiName}>
                                <img
                                  src={cB.icon}
                                  alt={locName(cB)}
                                  className="w-3.5 h-3.5 rounded-[2px] object-cover"
                                />
                              </ItemTooltipTrigger>
                            </div>
                          )}
                        </div>
                      </div>
                      <span
                        className="text-right font-mono-num font-semibold"
                        style={{ color: placeColor(row.avgPlace) }}
                      >
                        {row.avgPlace.toFixed(2)}
                      </span>
                      <span className="hidden sm:block text-right font-mono-num text-[11px] text-[#D1D5DB]">
                        {row.top4Rate.toFixed(1)}%
                      </span>
                      <span
                        className="text-right font-semibold"
                        style={{ color: deltaColor(row.placeDelta) }}
                      >
                        <PlaceDelta delta={row.placeDelta} />
                      </span>
                    </EntityLink>
                  );
                })}
              </div>
            </Panel>
          )}

          {/* Comps using this champion */}
          <Panel
            lang={lang}
            title={tx('Comps using {name}', 'Đội hình dùng {name}', { name: champDisplayName })}
            subtitle={`${featuredComps.length} ${tx('comps', 'đội hình')}`}
          >
            <ul className="divide-y divide-white/[0.06]">
              {featuredComps.map((comp) => {
                const compText = resolveCompDisplayText(comp, lang);
                return (
                  <li key={comp.id} className="py-3 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MetallicTierBadge tier={comp.tier} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <EntityLink
                              kind="comp"
                              id={comp.id}
                              className="inline-block text-[13px] font-semibold text-[#F5C451] hover:text-[#FFD978] truncate transition-colors cursor-pointer"
                            >
                              {compText.name}
                            </EntityLink>
                            <span className={CHIP}>{comp.playstyle}</span>
                          </div>
                          <div className="text-[11px] text-[#8B919C] truncate">{compText.subtitle}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div>
                          <div className="text-[10px] leading-none text-[#8B919C]">
                            {t('comps.metric.avgPlace')}
                          </div>
                          <div
                            className="mt-1 text-xs font-mono-num font-semibold"
                            style={{ color: placeColor(comp.avgPlace) }}
                          >
                            {comp.avgPlace.toFixed(2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] leading-none text-[#8B919C]">Top 4%</div>
                          <div className="mt-1 text-xs font-mono-num font-semibold text-[#E5E7EB]">
                            {comp.top4Rate.toFixed(1)}%
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end justify-between gap-3">
                      <div className="flex flex-wrap items-start gap-1.5">
                        {comp.units.map((u, uIdx) => (
                          <ChampPortrait
                            key={`${u.champId}-${uIdx}`}
                            champId={u.champId}
                            stars={u.stars}
                            items={u.items}
                            luxElement={u.luxElement}
                            size="sm9"
                            className={
                              u.champId === champ.apiName
                                ? 'px-0.5 pb-0.5 rounded-[6px] bg-white/[0.08] ring-1 ring-white/40'
                                : ''
                            }
                          />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <EntityLink kind="comp" id={comp.id} className={GHOST_BTN_SM}>
                          {tx('Details', 'Chi tiết')}
                        </EntityLink>
                        <button
                          type="button"
                          onClick={() => onOpenInBuilder(comp.units, compText.name)}
                          className={GHOST_BTN_SM}
                        >
                          {tx('Builder', 'Xếp bài')}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
        </div>

        {/* ==================== RIGHT ==================== */}
        <div className="xl:col-span-5 min-w-0 space-y-3">
          {/* Star payoff */}
          {starBreakdown.length > 0 && (
            <Panel
              lang={lang}
              title={tx('Performance by star level', 'Hiệu quả theo số sao')}
              subtitle={tx(
                'Share of games finishing at each star level, with avg place and change from the level below.',
                'Tỷ lệ kết thúc ở mỗi mức sao, hạng TB và chênh lệch so với mức sao thấp hơn.'
              )}
            >
              <ul className="divide-y divide-white/[0.06]">
                {starBreakdown.map((row) => (
                  <li key={row.stars} className="py-2.5 first:pt-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm tracking-wider text-[#E5E7EB]">{'★'.repeat(row.stars)}</span>
                        <span className="text-xs text-[#D1D5DB]">
                          {tx('Finish at {stars}-star', 'Kết thúc ở {stars} sao', { stars: row.stars })}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        {row.avgPlace !== null ? (
                          <span
                            className="font-mono-num font-semibold"
                            style={{ color: placeColor(row.avgPlace) }}
                          >
                            {row.avgPlace.toFixed(2)}
                          </span>
                        ) : (
                          <span className="font-mono-num text-[#848B98]">—</span>
                        )}
                        {row.upgradeDelta !== null ? (
                          <span
                            className="w-14 text-right font-semibold"
                            style={{ color: deltaColor(row.upgradeDelta) }}
                          >
                            <PlaceDelta delta={row.upgradeDelta} />
                          </span>
                        ) : (
                          <span className="w-14 text-right text-[11px] text-[#8B919C]">
                            {row.stars === 1 ? tx('Base', 'Gốc') : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="mt-2 flex items-center gap-2.5">
                      <div className="flex-1 h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#9CA3AF]"
                          style={{ width: `${Math.min(100, row.rate)}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-[11px] font-mono-num text-[#D1D5DB]">
                        {row.rate.toFixed(0)}%
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 pt-3 border-t border-white/[0.06] text-[11px] leading-relaxed text-[#9CA3AF]">
                {starTip}
              </p>
            </Panel>
          )}

          {/* Positioning */}
          <Panel
            lang={lang}
            title={tx('Positioning', 'Vị trí đứng')}
            subtitle={tx(
              'How often each hex is used and its avg place, from meta comp boards.',
              'Tần suất dùng mỗi ô và hạng TB, theo vị trí trong các đội hình meta.'
            )}
          >
            <div className="bg-[#111318] rounded-[8px] p-2.5 overflow-x-auto flex justify-center">
              <HexBoard
                units={[optimalBoardUnit]}
                heatmap={unitHexHeatmap}
                showHeatmap={unitHexHeatmap.length > 0}
                compact
              />
            </div>

            {topHexCells.length === 0 && (
              <div className="mt-3 text-[11px] text-[#848B98]">
                {tx('Guide position', 'Vị trí gợi ý')}
              </div>
            )}

            <div className="mt-3 grid grid-cols-3 gap-x-4">
              {topHexCells.map((cell) => (
                <StatBlock
                  key={`${cell.row}-${cell.col}`}
                  label={tx('Row {row}, col {col}', 'Hàng {row}, ô {col}', {
                    row: cell.row + 1,
                    col: cell.col + 1,
                  })}
                >
                  <span className="font-mono-num">{cell.frequency}%</span>
                  <span
                    className="ml-2 text-xs font-mono-num"
                    style={{ color: placeColor(cell.avgPlace) }}
                  >
                    {cell.avgPlace.toFixed(2)}
                  </span>
                </StatBlock>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-white/[0.06] space-y-1">
              <div className="text-xs font-semibold text-[#F3F4F6]">{positioningGuide.headline}</div>
              <p className="text-xs leading-relaxed text-[#D1D5DB]">{positioningGuide.body}</p>
            </div>
          </Panel>

          {/* Teammates */}
          {topTeammates.length > 0 && (
            <Panel
              lang={lang}
              title={tx('Teammates for {name}', 'Đồng đội hợp với {name}', { name: champDisplayName })}
              subtitle={tx(
                'Avg place when fielded together, and change vs the unit average.',
                'Hạng TB khi đi cùng nhau và chênh lệch so với hạng TB của tướng.'
              )}
            >
              <ul className="divide-y divide-white/[0.06]">
                {topTeammates.map((mate) => (
                  <li
                    key={mate.champ.apiName}
                    onClick={() => onNavigateDetail({ kind: 'unit', id: mate.champ.apiName })}
                    className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5 cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ChampPortrait champId={mate.champ.apiName} size="xs" showCost />
                      <div className="min-w-0">
                        <EntityLink
                          kind="unit"
                          id={mate.champ.apiName}
                          className="block text-xs font-semibold text-[#F3F4F6] truncate"
                        >
                          {locName(mate.champ)}
                        </EntityLink>
                        <div className="text-[11px] text-[#8B919C] truncate">
                          {mate.sharedTraits.length > 0
                            ? mate.sharedTraits.join(' · ')
                            : locRole(mate.champ)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0 text-xs">
                      <span
                        className="w-10 text-right font-mono-num font-semibold"
                        style={{ color: placeColor(mate.avgPlace) }}
                      >
                        {mate.avgPlace.toFixed(2)}
                      </span>
                      <span
                        className="w-14 text-right font-semibold"
                        style={{ color: deltaColor(mate.synergyDelta) }}
                      >
                        <PlaceDelta delta={mate.synergyDelta} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
};
