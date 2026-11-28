import React, { useEffect, useId, useMemo, useState } from 'react';
import { regionName } from '../Navbar';
import { useTrackLiveLoad } from './detail-live-loading';
import {
  calculateSynergies,
  champById,
  getCostColor,
  getTraitStyleBadge,
  itemById,
  playableChampions,
  resolveCanonicalItemId,
  tftData,
  traitById,
  traitByName,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  BoardUnit,
  Champion,
  EntityStatRow,
  MetaComp,
  MetaSyncStatus,
  TftItem,
  TierRank,
  Trait,
} from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon } from '../common/ItemIcon';
import {
  ItemTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { TftSegmented } from '../primitives/TftSegmented';
import { TraitHexBadge } from '../primitives/TraitHexBadge';
import { bundledStatsObserved, hasObservedSample } from '../../lib/observed-stats';
import type { DetailPageCommonProps } from './detailTypes';
import { SECTION, SECTION_FLUSH, ROW_HOVER, placeColor, deltaColor, SectionHead, Stat } from './detail-ui';

/* ---------- Surfaces and small shared pieces (DESIGN.md) ---------- */

const GHOST_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';
const GHOST_BTN_SM =
  'inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[11px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';
const PRIMARY_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] bg-[#D4A853] hover:bg-[#E5BE6E] text-[12px] font-semibold text-[#111318] cursor-pointer transition-colors whitespace-nowrap shrink-0';

/** "2", "2–3" or "6+" from a trait effect range. */
function formatBreakpointRange(minUnits: number, maxUnits: number): string {
  if (maxUnits >= 100) return `${minUnits}+`;
  return minUnits === maxUnits ? `${minUnits}` : `${minUnits}–${maxUnits}`;
}

/**
 * Dataset trait text ships with its numeric variables stripped
 * ("% (SMPT) , +% (SMPT) mỗi lần thi triển"). Keep the intro line, and pair one
 * effect line per breakpoint only when that shape is clean. Otherwise the caller
 * falls back to the unit range ("2–3 tướng").
 */
function parseTraitDesc(
  desc: string,
  effectCount: number
): { intro: string[]; effectTexts: string[] } {
  const cleanLine = (l: string) =>
    l.replace(/(^|\s)%(?=\s|$)/g, '$1').replace(/\s{2,}/g, ' ').trim();
  const lines = desc
    .split(/\n+/)
    .map((l) => l.trim())
    .filter((l) => l && !/[:：]\s*[,;%][,;\s%]*$/.test(l))
    .map(cleanLine)
    .filter(Boolean);
  const tail = lines.slice(1);
  const tailIsTemplateOnly = tail.length > 0 && tail.every((l) => !/\d/.test(l));
  const pairable =
    !tailIsTemplateOnly &&
    effectCount >= 2 &&
    lines.length === effectCount + 1 &&
    tail.every((l) => /\p{L}/u.test(l) && !/^[,;.:)|]/.test(l));
  if (pairable) return { intro: [lines[0]], effectTexts: lines.slice(1) };
  if (tailIsTemplateOnly) return { intro: lines.slice(0, 1), effectTexts: [] };
  // Drop lines whose numbers were stripped ("Yorick: +% Máu", "Zyra: + Đòn Đánh").
  const GARBLED = /(^|[\s(:])[+\-−]\s*%|(^|[\s:])\+\s+\p{L}|\([^)]*\)\s*,/u;
  return { intro: lines.filter((l) => !GARBLED.test(l)), effectTexts: [] };
}

const CORE_ORIGIN_NAMES = new Set<string>([
  'Hoa Linh',
  'Thần Rừng',
  'Quái Rừng',
  'Tiên Hắc Ám',
  'Hỏa Ngục',
  'Tinh Nghịch',
  'Gai Đen',
  'Mặt Trăng',
  'Mặt Trời',
  'Nguyên Sinh',
  'Tiên Linh',
  'Thực Vật',
]);

const CORE_CLASS_NAMES = new Set<string>([
  'Đấu Sĩ',
  'Dũng Sĩ',
  'Vệ Quân',
  'Tiên Phong',
  'Tàn Phá',
  'Đao Phủ',
  'Thợ Săn',
  'Liên Kích',
  'Thuật Sư',
  'Thuật Sĩ',
  'Thích Ứng',
  'Triệu Hồi',
]);

function getTraitKind(trait: Trait): 'origin' | 'class' | 'unique' {
  if (CORE_ORIGIN_NAMES.has(trait.name)) return 'origin';
  if (CORE_CLASS_NAMES.has(trait.name)) return 'class';
  return 'unique';
}

function deriveTierFromAvg(avgPlace: number): TierRank {
  if (avgPlace <= 4.12) return 'S';
  if (avgPlace <= 4.32) return 'A';
  if (avgPlace <= 4.52) return 'B';
  if (avgPlace <= 4.74) return 'C';
  return 'D';
}

const BackArrowGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <path
      d="M9.5 3.5L5 8L9.5 12.5M5.5 8H13.5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
  </svg>
);

const HeroHexCrest: React.FC<{ icon?: string; alt: string; topStyle: number }> = ({
  icon,
  alt,
  topStyle,
}) => {
  const gradId = useId();
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(icon);
  const isPrismatic = topStyle >= 6;
  const stroke =
    topStyle === 4 ? '#EA580C' : topStyle >= 5 ? '#D4A853' : '#94A3B8';

  return (
    <div className="relative w-14 h-15 flex items-center justify-center shrink-0 select-none">
      <svg viewBox="0 0 56 60" fill="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="52" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="50%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#C084FC" />
          </linearGradient>
        </defs>
        <polygon
          points="28,2 53,16 53,44 28,58 3,44 3,16"
          fill="#111318"
          stroke={isPrismatic ? `url(#${gradId})` : stroke}
          strokeWidth="2.2"
          strokeLinejoin="miter"
        />
        <polygon
          points="28,7 48,18.5 48,41.5 28,53 8,41.5 8,18.5"
          fill="#181B22"
          stroke="#262A34"
          strokeWidth="1"
          strokeLinejoin="miter"
        />
      </svg>
      {resolvedSrc && !err && !retrying ? (
        <img
          key={retryCount}
          src={resolvedSrc}
          alt={alt}
          decoding="async"
          onError={handleError}
          className="relative z-10 w-7 h-7 object-contain brightness-125"
        />
      ) : (
        <span className="relative z-10 text-base font-semibold text-[#E5E7EB]">
          {alt.charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
};

function buildTraitBoardLayout(champions: Champion[], trait: Trait): BoardUnit[] {
  const sorted = [...champions].sort((a, b) => a.cost - b.cost);
  const selected = sorted.slice(0, 9);

  // Identify primary tank & primary carry to equip recommended BiS items
  const bestTank = [...selected]
    .filter((c) => c.stats.range <= 1 || c.role === 'Tank')
    .sort((a, b) => b.cost - a.cost || a.avgPlace - b.avgPlace)[0];
  const bestCarry = [...selected]
    .filter((c) => c.apiName !== bestTank?.apiName)
    .sort((a, b) => b.cost - a.cost || a.avgPlace - b.avgPlace)[0];

  const frontCols = [3, 2, 4, 1, 5, 0, 6];
  const midCols = [3, 4, 2, 5, 1, 6, 0];
  const backCols = [6, 0, 5, 1, 4, 2, 3];
  let fIdx = 0;
  let mIdx = 0;
  let bIdx = 0;

  return selected.map((c) => {
    let row = 0;
    let col = 3;
    if (c.stats.range <= 1) {
      row = 0;
      col = frontCols[fIdx % frontCols.length];
      fIdx += 1;
    } else if (c.stats.range === 2) {
      row = 1;
      col = midCols[mIdx % midCols.length];
      mIdx += 1;
    } else {
      row = 3;
      col = backCols[bIdx % backCols.length];
      bIdx += 1;
    }

    const equipBis =
      c.apiName === bestTank?.apiName || c.apiName === bestCarry?.apiName
        ? c.recommendedItems
            .map((id) => resolveCanonicalItemId(id))
            .filter((id) => itemById.has(id))
            .slice(0, 3)
        : [];

    const unit: BoardUnit = {
      champId: c.apiName,
      row,
      col,
      stars: 2,
      items: equipBis,
    };

    if (c.apiName === 'DA_Lux18_Base' && CORE_ORIGIN_NAMES.has(trait.name)) {
      unit.luxElement = trait.name;
    }

    return unit;
  });
}

interface BreakpointPerfRow {
  minUnits: number;
  maxUnits: number;
  style: number;
  roleTag: string;
  /** Real ranked boards behind the row; 0 when no sampled comp reaches this breakpoint */
  games: number;
  avgPlace: number | null;
  placeDelta: number | null;
  top4Rate: number | null;
  winRate: number | null;
  /** Observed placement shares (%) or null when the sampled comps carry no histogram */
  placeHist: number[] | null;
  isPeak: boolean;
}

type RosterSortMode = 'cost' | 'avgPlace' | 'delta';

export const TraitDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locDesc, locRole } = useLanguage();

  const trait = useMemo<Trait | undefined>(() => {
    return (
      traitById.get(id) ??
      traitByName.get(id) ??
      tftData.traits.find(
        (tr) =>
          tr.apiName.toLowerCase() === id.toLowerCase() ||
          tr.name.toLowerCase() === id.toLowerCase() ||
          (tr.nameEn && tr.nameEn.toLowerCase() === id.toLowerCase())
      )
    );
  }, [id]);

  const [allTraitRows, setAllTraitRows] = useState<EntityStatRow[]>([]);
  const [withTraitUnits, setWithTraitUnits] = useState<EntityStatRow[]>([]);
  const [withTraitCoTraits, setWithTraitCoTraits] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);
  const [syncInfo, setSyncInfo] = useState<MetaSyncStatus | null>(null);
  const [rosterSort, setRosterSort] = useState<RosterSortMode>('cost');

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    if (!trait) return;
    let cancelled = false;
    trackLive(Promise.all([
      fetchEntityStats({ type: 'traits', region, tier: rankFilter, lang }),
      fetchEntityStats({ type: 'units', region, tier: rankFilter, lang, withTrait: trait.apiName }),
      fetchEntityStats({ type: 'traits', region, tier: rankFilter, lang, withTrait: trait.apiName }),
      fetchMetaComps({ region, tier: rankFilter, lang }),
    ])).then(([traitRes, unitCondRes, traitCondRes, compRes]) => {
      if (cancelled) return;
      setAllTraitRows(traitRes.rows);
      setWithTraitUnits(unitCondRes.rows);
      setWithTraitCoTraits(traitCondRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
      setSyncInfo(traitRes.sync);
    });
    return () => {
      cancelled = true;
    };
  }, [trait, region, rankFilter, lang, trackLive]);

  const traitKind = useMemo(
    () => (trait ? getTraitKind(trait) : 'origin'),
    [trait]
  );

  const siblingTraits = useMemo(() => {
    return tftData.traits
      .filter((tr) => getTraitKind(tr) === traitKind)
      .sort((a, b) => locName(a).localeCompare(locName(b), lang));
  }, [traitKind, locName, lang]);

  const traitEmblem = useMemo<TftItem | undefined>(() => {
    if (!trait) return undefined;
    const matches = tftData.items.filter((it) => it.emblemTraitName === trait.name);
    return (
      matches.find((it) => it.composition.length === 2) ?? matches[0]
    );
  }, [trait]);

  const traitChampions = useMemo<Champion[]>(() => {
    if (!trait) return [];
    if (trait.apiName === 'DA_18_Eclipse') {
      return playableChampions
        .filter((c) => c.traits.includes('Mặt Trời') || c.traits.includes('Mặt Trăng'))
        .sort((a, b) => a.cost - b.cost || a.avgPlace - b.avgPlace);
    }
    const native = playableChampions.filter((c) => c.traits.includes(trait.name));
    // Include Avatar Lux if she can channel this elemental origin
    if (
      CORE_ORIGIN_NAMES.has(trait.name) &&
      (tftData.luxForms || []).includes(trait.name) &&
      !native.some((c) => c.apiName === 'DA_Lux18_Base')
    ) {
      const lux = champById.get('DA_Lux18_Base');
      if (lux && !lux.isSummon) native.push(lux);
    }
    return native.sort((a, b) => a.cost - b.cost || a.avgPlace - b.avgPlace);
  }, [trait]);

  const liveTraitRow = useMemo(() => {
    if (!trait) return undefined;
    return allTraitRows.find((r) => r.id === trait.apiName || r.id === trait.name);
  }, [trait, allTraitRows]);

  // Observed trait stats only; null when the trait has no live row yet
  const overallKpi = useMemo(() => {
    if (!trait || !liveTraitRow) return null;
    return {
      tier: liveTraitRow.tier ?? deriveTierFromAvg(liveTraitRow.avgPlace),
      games: liveTraitRow.games,
      avgPlace: liveTraitRow.avgPlace,
      placeDelta: liveTraitRow.placeDelta,
      top4Rate: liveTraitRow.top4Rate,
      winRate: liveTraitRow.winRate,
      pickRate: liveTraitRow.pickRate,
    };
  }, [trait, liveTraitRow]);

  // Comps activating this trait + active count
  const compsWithActiveTrait = useMemo(() => {
    if (!trait) return [];
    const results: Array<{ comp: MetaComp; activeCount: number; activeStyle: number }> = [];
    for (const mc of comps) {
      const syns = calculateSynergies(mc.units);
      const hit = syns.find(
        (s) => s.trait.apiName === trait.apiName && s.style > 0
      );
      if (hit) {
        results.push({ comp: mc, activeCount: hit.count, activeStyle: hit.style });
      }
    }
    return results.sort((a, b) => a.comp.avgPlace - b.comp.avgPlace || b.activeCount - a.activeCount);
  }, [trait, comps]);

  // Breakpoint Tier Performance Table
  const breakpointRows = useMemo<BreakpointPerfRow[]>(() => {
    if (!trait || trait.effects.length === 0) return [];
    const totalEffects = trait.effects.length;

    const rawRows = trait.effects.map((eff, idx): BreakpointPerfRow => {
      // Only comps with real ranked boards count, weighted by those boards
      const matchingComps = compsWithActiveTrait.filter(
        (c) =>
          (c.comp.gamesSampled ?? 0) > 0 &&
          c.activeCount >= eff.minUnits &&
          c.activeCount <= (eff.maxUnits || 99)
      );
      const games = matchingComps.reduce((s, x) => s + (x.comp.gamesSampled ?? 0), 0);
      const wAvg = (pick: (c: MetaComp) => number) =>
        matchingComps.reduce((s, x) => s + pick(x.comp) * (x.comp.gamesSampled ?? 0), 0) / games;

      let avgPlace: number | null = null;
      let top4Rate: number | null = null;
      let winRate: number | null = null;
      let placeHist: number[] | null = null;
      if (games > 0) {
        avgPlace = Number(wAvg((c) => c.avgPlace).toFixed(2));
        top4Rate = Number(wAvg((c) => c.top4Rate).toFixed(1));
        winRate = Number(wAvg((c) => c.winRate).toFixed(1));
        const hists = matchingComps.map((x) => {
          const h = x.comp.placeHist;
          const total = Array.isArray(h) && h.length === 8 ? h.reduce((a, b) => a + b, 0) : 0;
          return total > 0 ? { shares: h!.map((v) => v / total), w: x.comp.gamesSampled ?? 0 } : null;
        });
        if (hists.every(Boolean)) {
          placeHist = Array.from({ length: 8 }, (_, i) =>
            Number(((hists.reduce((s, x) => s + x!.shares[i] * x!.w, 0) / games) * 100).toFixed(1))
          );
        }
      }

      const placeDelta = avgPlace !== null ? Number((avgPlace - 4.5).toFixed(2)) : null;
      let roleTag: string;
      if (totalEffects === 1 || eff.style === 4) {
        roleTag = tx('Unique', 'Độc nhất');
      } else if (eff.style >= 6 || eff.minUnits >= 9) {
        roleTag = tx('Late game, needs emblems', 'Cuối trận, cần ấn');
      } else if (idx === 0 && eff.minUnits <= 3) {
        roleTag = tx('Splash', 'Kẹp phụ');
      } else if (eff.minUnits >= 6 || idx === totalEffects - 1) {
        roleTag = tx('Main trait', 'Mốc chủ lực');
      } else {
        roleTag = tx('Midgame', 'Giữa trận');
      }

      return {
        minUnits: eff.minUnits,
        maxUnits: eff.maxUnits,
        style: eff.style,
        roleTag,
        games,
        avgPlace,
        placeDelta,
        top4Rate,
        winRate,
        placeHist,
        isPeak: false,
      };
    });

    // Identify best practical meta breakpoint (strongest sample-weighted performance)
    let bestIdx = -1;
    let bestScore = Infinity;
    rawRows.forEach((r, idx) => {
      if (r.avgPlace === null) return;
      // Weight slightly against 1% ultra-rare 11-piece prismatics when picking practical meta peak unless it's realistic
      const rarityPenalty = r.minUnits >= 10 ? 0.38 : 0;
      const score = r.avgPlace + rarityPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    if (rawRows[bestIdx]) {
      rawRows[bestIdx].isPeak = true;
    }

    return rawRows;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [trait, compsWithActiveTrait, lang]);

  // Roster rows merged with withTrait stats
  const rosterRows = useMemo(() => {
    const condMap = new Map<string, EntityStatRow>();
    for (const r of withTraitUnits) {
      condMap.set(r.id, r);
    }

    const list = traitChampions.map((champ) => {
      const cond = condMap.get(champ.apiName);
      const avg: number | null = cond?.avgPlace ?? null;
      const traitDelta: number | null = cond?.placeDelta ?? null;
      const games: number | null = cond?.games ?? null;
      const bisItems = (
        cond?.topPairings?.map((p) => resolveCanonicalItemId(p.id)).filter((iid) => itemById.has(iid)) ??
        []
      );
      const finalBis =
        bisItems.length >= 3
          ? bisItems.slice(0, 3)
          : [
              ...bisItems,
              ...champ.recommendedItems
                .map((iid) => resolveCanonicalItemId(iid))
                .filter((iid) => itemById.has(iid) && !bisItems.includes(iid)),
            ].slice(0, 3);

      return {
        champ,
        games,
        avgPlace: avg,
        traitDelta,
        bisItems: finalBis,
        live: Boolean(cond),
      };
    });

    // Rows without observed stats sort after the ones that have them
    const num = (v: number | null) => (v === null ? Infinity : v);
    return list.sort((a, b) => {
      if (rosterSort === 'avgPlace')
        return num(a.avgPlace) - num(b.avgPlace) || a.champ.cost - b.champ.cost;
      if (rosterSort === 'delta')
        return num(a.traitDelta) - num(b.traitDelta) || num(a.avgPlace) - num(b.avgPlace);
      return a.champ.cost - b.champ.cost || num(a.avgPlace) - num(b.avgPlace);
    });
  }, [traitChampions, withTraitUnits, rosterSort]);

  // Best Companion Synergies (co-activated traits)
  const companionTraits = useMemo(() => {
    if (!trait) return [];
    const map = new Map<
      string,
      { trait: Trait; games: number; placeSum: number; liveDelta?: number }
    >();

    for (const r of withTraitCoTraits) {
      const tr = traitById.get(r.id) ?? traitByName.get(r.id);
      if (!tr || tr.apiName === trait.apiName) continue;
      map.set(tr.apiName, {
        trait: tr,
        games: r.games,
        placeSum: r.avgPlace * r.games,
        liveDelta: r.placeDelta,
      });
    }

    // Traits with no live co-activation row: aggregate comps running both, weighted by real games
    for (const { comp } of compsWithActiveTrait) {
      const w = comp.gamesSampled ?? 0;
      if (w <= 0) continue;
      const syns = calculateSynergies(comp.units).filter(
        (s) => s.style > 0 && s.trait.apiName !== trait.apiName
      );
      for (const s of syns) {
        if (map.get(s.trait.apiName)?.liveDelta !== undefined) continue;
        const prev = map.get(s.trait.apiName) ?? {
          trait: s.trait,
          games: 0,
          placeSum: 0,
        };
        prev.games += w;
        prev.placeSum += comp.avgPlace * w;
        map.set(s.trait.apiName, prev);
      }
    }

    return Array.from(map.values())
      .map((entry) => {
        const avg = Number((entry.placeSum / entry.games).toFixed(2));
        const delta =
          entry.liveDelta !== undefined
            ? entry.liveDelta
            : Number((avg - 4.5).toFixed(2));
        return {
          trait: entry.trait,
          games: entry.games,
          avgPlace: avg,
          delta,
          live: entry.liveDelta !== undefined,
        };
      })
      .sort((a, b) => a.avgPlace - b.avgPlace || b.games - a.games)
      .slice(0, 8);
  }, [trait, withTraitCoTraits, compsWithActiveTrait]);
  const en = lang === 'en';

  if (!trait) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={GHOST_BTN}>
          <BackArrowGlyph />
          <span>{tx('Back', 'Quay lại')}</span>
        </button>
        <div className="py-6 text-center text-[13px] font-semibold text-[#F3F4F6]">
          {tx('Trait not found in Set {set}', 'Không tìm thấy tộc/hệ trong Mùa {set}', { set: tftData.setNumber })}
        </div>
      </div>
    );
  }

  const traitName = locName(trait);
  const { intro: introLines, effectTexts } = parseTraitDesc(
    locDesc(trait),
    trait.effects.length
  );
  const unitWord = tx('units', 'tướng');
  const topEffectStyle =
    trait.effects.length > 0 ? Math.max(...trait.effects.map((e) => e.style)) : 5;
  const kindLabel =
    traitKind === 'origin'
      ? t('db.traitOrigin')
      : traitKind === 'class'
        ? t('db.traitClass')
        : t('db.traitUnique');
  const syncLabel = syncInfo
    ? regionName(t(`region.${region}`))
    : '';

  const emblemCompA = traitEmblem?.composition[0]
    ? itemById.get(traitEmblem.composition[0])
    : undefined;
  const emblemCompB = traitEmblem?.composition[1]
    ? itemById.get(traitEmblem.composition[1])
    : undefined;

  const peakBreakpoint = breakpointRows.find((r) => r.isPeak) ?? breakpointRows[0];
  const companionEstimated = companionTraits.some((r) => !r.live);

  const rosterSortOptions = [
    { value: 'cost' as const, label: t('stats.col.cost') },
    { value: 'avgPlace' as const, label: t('comps.metric.avgPlace') },
    { value: 'delta' as const, label: t('stats.col.placeDelta') },
  ];

  const handleLoadTraitCore = () => {
    const units = buildTraitBoardLayout(traitChampions, trait);
    onOpenInBuilder(units, tx('{trait} core', 'Khung {trait}', { trait: traitName }));
  };

  return (
    <div className="space-y-6">
      {/* 1. Breadcrumb, primary action and sibling strip */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2 min-w-0 text-[12px]">
            <button type="button" onClick={onBack} className={GHOST_BTN}>
              <BackArrowGlyph />
              <span>{tx('Back', 'Quay lại')}</span>
            </button>
            <span className="text-[#848B98] select-none">/</span>
            <span className="text-[#9CA3AF] whitespace-nowrap shrink-0">
              {t('stats.entity.traits')}
            </span>
            <span className="text-[#848B98] select-none">/</span>
            <span className="font-semibold text-[#F3F4F6] truncate">{traitName}</span>
          </div>

          <button type="button" onClick={handleLoadTraitCore} className={PRIMARY_BTN}>
            {tx('Open in builder', 'Mở Xếp bài')}
          </button>
        </div>

        <div className="mt-3 flex items-center gap-1.5 scroll-row pr-8">
          {siblingTraits.map((sib) => {
            const isCurrent = sib.apiName === trait.apiName;
            return (
              <TraitTooltipTrigger key={sib.apiName} traitNameOrId={sib.apiName}>
                <EntityLink
                  kind="trait"
                  id={sib.apiName}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[6px] text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-[#2B303C] text-white'
                      : 'text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {sib.icon && (
                    <img
                      src={sib.icon}
                      alt=""
                      className="w-3.5 h-3.5 object-contain brightness-125"
                    />
                  )}
                  <span>{locName(sib)}</span>
                </EntityLink>
              </TraitTooltipTrigger>
            );
          })}
        </div>
      </div>

      {/* 2. Hero: identity, description, breakpoints, emblem and stats */}
      <div className={SECTION}>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 xl:gap-0">
          <div className="xl:col-span-7 xl:pr-6">
            <div className="flex items-start gap-3">
              <HeroHexCrest icon={trait.icon} alt={traitName} topStyle={topEffectStyle} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  {overallKpi && <MetallicTierBadge tier={overallKpi.tier} size="lg" />}
                  <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-tight">
                    {traitName}
                  </h1>
                </div>
                <p className="mt-1 text-[11px] text-[#8B919C]">
                  {kindLabel} · <span className="font-mono-num">{traitChampions.length}</span>{' '}
                  {tx('champions', 'tướng')}
                  {syncLabel ? ` · ${syncLabel}` : ''}
                </p>
              </div>
            </div>

            {introLines.length > 0 && (
              <div className="mt-3 space-y-1.5 text-[13px] leading-relaxed text-[#D1D5DB]">
                {introLines.map((line, idx) => (
                  <p key={idx}>{line}</p>
                ))}
              </div>
            )}

            {trait.effects.length > 0 && (
              <div className="mt-4">
                <div className="text-[11px] text-[#8B919C]">
                  {tx('Breakpoints', 'Mốc kích hoạt')}
                </div>
                <ul className="mt-2 space-y-1.5">
                  {trait.effects.map((eff, idx) => {
                    const badge = getTraitStyleBadge(eff.style);
                    const effText = effectTexts[idx];
                    return (
                      <li
                        key={eff.minUnits}
                        className="flex items-start gap-2.5 text-[12px] leading-snug"
                      >
                        <span
                          style={{ backgroundColor: badge.bg, color: badge.text }}
                          className="shrink-0 min-w-[24px] h-5 px-1 inline-flex items-center justify-center rounded-[4px] font-mono-num text-[11px] font-semibold"
                        >
                          {eff.minUnits}
                        </span>
                        <span className="text-[#D1D5DB]">
                          {effText ?? (
                            <>
                              <span className="font-mono-num">
                                {formatBreakpointRange(eff.minUnits, eff.maxUnits)}
                              </span>{' '}
                              {unitWord}
                            </>
                          )}
                        </span>
                        <span className="text-[#8B919C] whitespace-nowrap">
                          {t(`trait.style.${eff.style}`)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>

          <div className="xl:col-span-5 xl:pl-6 xl:border-l xl:border-white/[0.06] space-y-5">
            {/* Emblem: hidden for traits that have none (uniques), instead of an empty notice */}
            {traitEmblem && (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B919C]">
                <span>{t('tooltip.emblem')}</span>
                {traitEmblem && (
                  <span>
                    {traitEmblem.composition.length === 2
                      ? tx('Craftable', 'Ghép được')
                      : tx('Not craftable', 'Không ghép được')}
                  </span>
                )}
              </div>

              {traitEmblem ? (
                <ItemTooltipTrigger itemId={traitEmblem.apiName}>
                  <EntityLink
                    kind="item"
                    id={traitEmblem.apiName}
                    className={`mt-2 w-full flex items-center justify-between gap-2.5 p-2 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.08] text-left cursor-pointer transition-colors`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <ItemIcon itemId={traitEmblem.apiName} size="md" showTooltip={false} />
                      <span className="min-w-0">
                        <span className="block text-[12px] font-semibold text-[#F3F4F6] truncate">
                          {locName(traitEmblem)}
                        </span>
                        {emblemCompA && emblemCompB ? (
                          <span className="mt-1 flex items-center gap-1 text-[10px] text-[#8B919C]">
                            <img
                              src={emblemCompA.icon}
                              alt={locName(emblemCompA)}
                              className="w-4 h-4 rounded-[3px] object-cover"
                            />
                            <span>+</span>
                            <img
                              src={emblemCompB.icon}
                              alt={locName(emblemCompB)}
                              className="w-4 h-4 rounded-[3px] object-cover"
                            />
                            <span className="truncate">{locName(emblemCompB)}</span>
                          </span>
                        ) : (
                          <span className="mt-0.5 block text-[10px] text-[#8B919C]">
                            {tx('From augments or trait tomes', 'Nhận từ lõi công nghệ hoặc sách chọn ấn')}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="text-right shrink-0 leading-tight">
                      {bundledStatsObserved() && (
                        <span
                          className="block font-mono-num text-[12px] font-semibold"
                          style={{ color: placeColor(traitEmblem.avgPlace) }}
                        >
                          {traitEmblem.avgPlace.toFixed(2)}
                        </span>
                      )}
                      <span className="block text-[10px] text-[#9CA3AF]">
                        {tx('Details', 'Chi tiết')}
                      </span>
                    </span>
                  </EntityLink>
                </ItemTooltipTrigger>
              ) : null}
            </div>
            )}

            {overallKpi && (
            <div>
              <SectionHead
                lang={lang}
                title={tx('Trait stats', 'Chỉ số tộc/hệ')}
              />
                <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3.5">
                  <Stat
                    label={t('comps.metric.avgPlace')}
                    value={overallKpi.avgPlace.toFixed(2)}
                    color={placeColor(overallKpi.avgPlace)}
                  />
                  <Stat
                    label={t('stats.col.placeDelta')}
                    value={<PlaceDelta delta={overallKpi.placeDelta} />}
                    color={deltaColor(overallKpi.placeDelta)}
                  />
                  <Stat label={t('comps.metric.top4')} value={`${overallKpi.top4Rate.toFixed(1)}%`} />
                  <Stat label={t('comps.metric.win')} value={`${overallKpi.winRate.toFixed(1)}%`} />
                  <Stat label={t('comps.metric.pick')} value={`${overallKpi.pickRate.toFixed(1)}%`} />
                </div>
            </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Breakpoint performance */}
      <div className={`${SECTION_FLUSH}`}>
        <div className="px-3 sm:px-4">
          <SectionHead
            lang={lang}
            title={tx('Performance by breakpoint', 'Hiệu suất theo mốc kích hoạt')}
            sub={
              peakBreakpoint && peakBreakpoint.avgPlace !== null && peakBreakpoint.placeDelta !== null ? (
                <>
                  {tx('Breakpoint', 'Mốc')}{' '}
                  <span className="font-mono-num">{peakBreakpoint.minUnits}</span>{' '}
                  {tx('averages', 'có hạng TB')}{' '}
                  <span className="font-mono-num text-[#E5E7EB]">
                    {peakBreakpoint.avgPlace.toFixed(2)}
                  </span>{' '}
                  <span style={{ color: deltaColor(peakBreakpoint.placeDelta) }}>
                    <PlaceDelta delta={peakBreakpoint.placeDelta} />
                  </span>
                </>
              ) : undefined
            }
          />
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-white/[0.06] text-[11px] font-medium text-[#8B919C]">
                <th className="py-2 px-3 sm:px-4">{tx('Breakpoint', 'Mốc kích hoạt')}</th>
                <th className="py-2 px-3 hidden md:table-cell">{tx('Role', 'Vai trò')}</th>
                <th className="py-2 px-3 text-right">{t('comps.metric.avgPlace')}</th>
                <th className="py-2 px-3 text-right">{t('stats.col.placeDelta')}</th>
                <th className="py-2 px-3 text-right hidden sm:table-cell">{t('comps.metric.top4')}</th>
                <th className="py-2 px-3 text-right hidden md:table-cell">{t('comps.metric.win')}</th>
                <th className="py-2 px-3 sm:px-4 text-right hidden md:table-cell">
                  <span className="inline-flex items-center gap-1.5">
                    {tx('Distribution', 'Phân bố')}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-[12px]">
              {breakpointRows.map((row) => (
                <tr key={row.minUnits} className={row.isPeak ? 'bg-white/[0.03]' : ''}>
                  <td className="py-3 px-3 sm:px-4">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span
                        style={{
                          backgroundColor: getTraitStyleBadge(row.style).bg,
                          color: getTraitStyleBadge(row.style).text,
                        }}
                        className="shrink-0 min-w-[24px] h-5 px-1 inline-flex items-center justify-center rounded-[4px] font-mono-num text-[11px] font-semibold"
                      >
                        {row.minUnits}
                      </span>
                      <span className="font-medium text-[#E5E7EB]">
                        {t(`trait.style.${row.style}`)}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#D1D5DB] hidden md:table-cell">{row.roleTag}</td>
                  <td
                    className="py-3 px-3 text-right font-mono-num font-semibold text-[13px]"
                    style={{ color: row.avgPlace !== null ? placeColor(row.avgPlace) : undefined }}
                  >
                    {row.avgPlace !== null ? row.avgPlace.toFixed(2) : <span className="text-[#848B98]">—</span>}
                  </td>
                  <td
                    className="py-3 px-3 text-right"
                    style={{ color: row.placeDelta !== null ? deltaColor(row.placeDelta) : undefined }}
                  >
                    {row.placeDelta !== null ? <PlaceDelta delta={row.placeDelta} /> : <span className="text-[#848B98]">—</span>}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-[#E5E7EB] hidden sm:table-cell">
                    {row.top4Rate !== null ? `${row.top4Rate.toFixed(1)}%` : <span className="text-[#848B98]">—</span>}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-[#E5E7EB] hidden md:table-cell">
                    {row.winRate !== null ? `${row.winRate.toFixed(1)}%` : <span className="text-[#848B98]">—</span>}
                  </td>
                  <td className="py-3 px-3 sm:px-4 hidden md:table-cell">
                    <div className="ml-auto flex items-end justify-end gap-[3px] h-6 w-[76px]">
                      {!row.placeHist && (
                        <span className="ml-auto self-center text-[#848B98]">—</span>
                      )}
                      {row.placeHist?.map((pct, i) => (
                        <span
                          key={i}
                          className="flex-1 rounded-t-[1px]"
                          title={`${i + 1}: ${pct.toFixed(1)}%`}
                          style={{
                            height: `${Math.max(10, Math.min(100, pct * 3.4))}%`,
                            backgroundColor: i < 4 ? '#38BDF8' : '#64748B',
                            opacity: i === 0 ? 1 : 0.8,
                          }}
                        />
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Champion roster */}
      <div className={SECTION}>
        <SectionHead
          lang={lang}
          title={tx('{trait} champions ({n})', 'Tướng {trait} ({n})', {
            trait: traitName,
            n: rosterRows.length,
          })}
          sub={tx('Stats from boards with this trait active', 'Số liệu từ các bàn có kích hoạt tộc/hệ này')}
          right={
            <TftSegmented
              size="xs"
              ariaLabel={tx('Sort champions', 'Sắp xếp tướng')}
              value={rosterSort}
              onChange={setRosterSort}
              options={rosterSortOptions}
            />
          }
        />

        {/* Roster as rows (two columns on wide screens), not one card per champion */}
        <div className="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-x-8">
          {rosterRows.map(({ champ, avgPlace, traitDelta, bisItems }) => {
            const cc = getCostColor(champ.cost);
            const otherTraits = champ.traits.filter((tn) => tn !== trait.name);
            return (
              <div
                key={champ.apiName}
                onClick={() => onNavigateDetail({ kind: 'unit', id: champ.apiName })}
                className="-mx-2 px-2 py-2.5 flex items-center gap-3 rounded-[8px] border-b border-white/[0.04] hover:bg-white/[0.03] cursor-pointer transition-colors"
              >
                <ChampPortrait champId={champ.apiName} size="md" showCost />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <EntityLink
                      kind="unit"
                      id={champ.apiName}
                      className="text-[13px] font-semibold text-[#F3F4F6] truncate"
                    >
                      {locName(champ)}
                    </EntityLink>
                    {bundledStatsObserved() && <MetallicTierBadge tier={champ.tier} size="sm" />}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#8B919C] truncate">
                    <span style={{ color: cc.text }}>
                      <span className="font-mono-num">{champ.cost}</span> {tx('cost', 'vàng')}
                    </span>
                    {' · '}
                    {locRole(champ)}
                    {otherTraits.map((ot) => {
                      const trObj = traitByName.get(ot);
                      return (
                        <React.Fragment key={ot}>
                          {' · '}
                          {trObj ? (
                            <EntityLink
                              kind="trait"
                              id={trObj.apiName}
                              className="inline-block text-[#C9CDD4] hover:text-white hover:underline underline-offset-2 cursor-pointer"
                            >
                              {locName(trObj)}
                            </EntityLink>
                          ) : (
                            <span className="inline-block text-[#C9CDD4]">{ot}</span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                <div className="hidden sm:flex items-center gap-1 shrink-0">
                  {bisItems.map((iid) => (
                    <EntityLink key={iid} kind="item" id={iid} className="block">
                      <ItemIcon itemId={iid} size="sm" />
                    </EntityLink>
                  ))}
                </div>

                <div className="w-[72px] text-right leading-tight shrink-0">
                  {avgPlace !== null ? (
                    <>
                      <div className="flex items-center justify-end gap-1.5">
                        <span className="font-mono-num text-[13px] font-semibold" style={{ color: placeColor(avgPlace) }}>
                          {avgPlace.toFixed(2)}
                        </span>
                        {traitDelta !== null && (
                          <span className="text-[10px]" style={{ color: deltaColor(traitDelta) }}>
                            <PlaceDelta delta={traitDelta} />
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <span className="font-mono-num text-[13px] text-[#848B98]">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Companion traits */}
      {companionTraits.length > 0 && (
        <div className={SECTION}>
          <SectionHead
            lang={lang}
            title={tx('Common companion traits', 'Tộc/hệ hay đi cùng')}
            sub={tx(
              'Active together with {trait} in meta comps, sorted by avg place',
              'Kích hoạt cùng {trait} trong đội hình meta, xếp theo hạng TB',
              { trait: traitName }
            )}
            estimated={companionEstimated}
          />

          <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-6">
            {companionTraits.map((co) => {
              const firstMin = co.trait.effects[0]?.minUnits ?? 2;
              const firstStyle = co.trait.effects[0]?.style ?? 1;
              return (
                <EntityLink
                  key={co.trait.apiName}
                  kind="trait"
                  id={co.trait.apiName}
                  className={`py-2.5 flex items-center justify-between gap-2 border-b border-white/[0.06] ${ROW_HOVER}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <TraitHexBadge
                      traitNameOrId={co.trait.apiName}
                      count={firstMin}
                      style={firstStyle}
                      compact
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="font-mono-num text-[12px] font-semibold"
                      style={{ color: placeColor(co.avgPlace) }}
                    >
                      {co.avgPlace.toFixed(2)}
                    </span>
                    <span className="text-[11px]" style={{ color: deltaColor(co.delta) }}>
                      <PlaceDelta delta={co.delta} />
                    </span>
                  </div>
                </EntityLink>
              );
            })}
          </div>
        </div>
      )}

      {/* 6. Meta comps running this trait */}
      <div className={SECTION}>
        <SectionHead
          lang={lang}
          title={tx('Meta comps running {trait}', 'Đội hình meta dùng {trait}', { trait: traitName })}
          sub={tx('Open the guide or load the board in the builder', 'Mở hướng dẫn hoặc đưa đội hình vào Xếp bài')}
        />

        {compsWithActiveTrait.length > 0 ? (
          <div className="mt-2 grid grid-cols-1 xl:grid-cols-2 gap-x-8">
            {compsWithActiveTrait.slice(0, 6).map(({ comp, activeCount, activeStyle }) => {
              const compTitle = locName(comp);
              const compSub = en ? comp.subtitleEn || comp.subtitle : comp.subtitle;
              return (
                <div key={comp.id} className="py-3 border-t border-white/[0.06] space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <EntityLink
                      kind="comp"
                      id={comp.id}
                      className="flex items-start gap-2 min-w-0 cursor-pointer group"
                    >
                      <MetallicTierBadge tier={comp.tier} size="sm" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[12px] font-semibold text-[#F3F4F6] group-hover:underline">
                            {compTitle}
                          </span>
                          <TraitHexBadge
                            traitNameOrId={trait.apiName}
                            count={activeCount}
                            style={activeStyle}
                            compact
                          />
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
                    {comp.units.map((u) => {
                      const inTrait =
                        champById.get(u.champId)?.traits.includes(trait.name) ||
                        u.items.some(
                          (iid) =>
                            itemById.get(resolveCanonicalItemId(iid))?.emblemTraitName ===
                            trait.name
                        );
                      return (
                        <div
                          key={`${comp.id}-${u.champId}-${u.row}-${u.col}`}
                          onClick={() => onNavigateDetail({ kind: 'unit', id: u.champId })}
                          className={`rounded-[6px] p-0.5 cursor-pointer shrink-0 ${
                            inTrait ? 'bg-white/[0.12]' : ''
                          }`}
                        >
                          <ChampPortrait
                            champId={u.champId}
                            stars={u.stars}
                            items={u.items}
                            size="xs"
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#8B919C]">
                      {comp.playstyle}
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
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[12px] text-[#9CA3AF]">
              {tx(
                'Usually a splash trait. Pick a champion above to start a board around it.',
                'Tộc/hệ thường được kẹp thêm. Chọn một tướng ở trên để xếp bàn cờ quanh nó.'
              )}
            </p>
            <button type="button" onClick={handleLoadTraitCore} className={GHOST_BTN}>
              {tx('Open in builder', 'Mở Xếp bài')}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
