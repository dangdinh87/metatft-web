import React, { useEffect, useMemo, useState } from 'react';
import { EntityJumpSearch } from './detail-game/entity-jump-search';
import { DisabledAugmentNote } from '../common/disabled-augment-note';
import { useTrackLiveLoad } from './detail-live-loading';
import {
  augmentById,
  calculateSynergies,
  champById,
  tftData,
} from '../../data/gameData';
import { META_COMPS } from '../../data/metaComps';
import { findCompOrMergeHome } from '../../lib/comp-merge-home';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  Augment,
  EntityStatRow,
  MetaComp,
  Trait,
} from '../../types/tft';
import { fetchEntityStats, fetchMetaComps } from '../../utils/apiClient';
import { fetchAugmentStages } from '../../lib/stats/insights-client';
import { augmentOwner } from '../../lib/augment-owner';
import type { AugmentStageInsight } from '../../lib/stats/insights-types';
import { UNIQUE_AUGMENTS } from '../database/unique-entities';
import { augmentPickReason } from '../../lib/augment-comps';
import { augmentFit, generalAugmentComps, isGeneralAugment, suitsAnyComp } from '../../lib/augment-fit';
import { augmentPickText } from './augment-pick-text';
import { ChampPortrait } from '../common/ChampPortrait';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { EntityLink } from '../common/EntityLink';
import { ArrowLeftIcon } from '../common/ui-icons';
import { HexCrestLogo } from '../common/TftIcons';
import {
  AugmentTooltipTrigger,
  TraitTooltipTrigger,
  useResilientImg,
} from '../common/TftTooltip';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import type { DetailPageCommonProps } from './detailTypes';
import { placeColor, deltaColor, SectionHead, Stat, PlaceBars, cleanDescLines, HubCrumb } from './detail-ui';
import { Mascot } from '../common/mascot';

/* ---------- Surfaces and small shared pieces (DESIGN.md) ---------- */

const GHOST_BTN =
  'inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';
const GHOST_BTN_SM =
  'inline-flex items-center justify-center gap-1.5 h-7 px-2.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.09] text-[12px] font-semibold text-[#E5E7EB] cursor-pointer transition-colors whitespace-nowrap shrink-0';

/** Trait-style crest colors: silver, gold, prismatic. Used for the tier label only. */
function getTierLevelColor(tierLevel: 1 | 2 | 3): string {
  if (tierLevel === 3) return '#F5D0FE';
  if (tierLevel === 2) return '#F5D388';
  return '#CBD5E1';
}

const STAGE_LIST: readonly ('2-1' | '3-2' | '4-2')[] = ['2-1', '3-2', '4-2'];

type CanonicalAugCategory = 'economy' | 'items' | 'combat' | 'traits';

function resolveAugCategoryKey(aug: Augment): CanonicalAugCategory {
  const raw = (aug.categoryEn || aug.category || '').toLowerCase();
  if (raw.includes('econ') || raw.includes('kinh tế')) return 'economy';
  if (raw.includes('item') || raw.includes('trang bị')) return 'items';
  if (raw.includes('trait') || raw.includes('tộc')) return 'traits';
  return 'combat';
}

function localizeAugCategoryLabel(cat: CanonicalAugCategory, lang: Language): string {
  if (lang === 'en') {
    if (cat === 'economy') return 'Economy';
    if (cat === 'items') return 'Items';
    if (cat === 'traits') return 'Traits';
    return 'Combat';
  }
  if (cat === 'economy') return 'Kinh tế';
  if (cat === 'items') return 'Trang bị';
  if (cat === 'traits') return 'Tộc / Hệ';
  return 'Giao tranh';
}

/** Observed placement shares (%); null when no sampled histogram exists. */
function normalizeHist(hist: number[] | undefined): number[] | null {
  if (Array.isArray(hist) && hist.length === 8) {
    const clean = hist.map((x) => (Number.isFinite(x) && x >= 0 ? x : 0));
    const total = clean.reduce((a, b) => a + b, 0);
    if (total > 0) {
      return clean.map((v) =>
        total <= 1.05 ? Number((v * 100).toFixed(1)) : Number(((v / total) * 100).toFixed(1))
      );
    }
  }
  return null;
}

const ResilientAugIcon: React.FC<{ src?: string; alt: string; className?: string }> = ({
  src,
  alt,
  className = 'w-full h-full object-cover',
}) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return (
      <span className="w-full h-full inline-flex items-center justify-center bg-[#14161C]">
        <HexCrestLogo className="w-6 h-6" />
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

function detectLinkedTrait(aug: Augment): Trait | undefined {
  const textVi = `${aug.name} ${aug.desc}`.toLowerCase();
  const textEn = `${aug.nameEn || ''} ${aug.descEn || ''}`.toLowerCase();
  // Sort longer names first to avoid substring collisions (e.g. Thuật Sư vs Thuật Sĩ)
  const sortedTraits = [...tftData.traits].sort(
    (a, b) => b.name.length - a.name.length
  );
  for (const tr of sortedTraits) {
    const vnHit = tr.name.length >= 4 && textVi.includes(tr.name.toLowerCase());
    const enHit =
      Boolean(tr.nameEn) &&
      (tr.nameEn as string).length >= 4 &&
      textEn.includes((tr.nameEn as string).toLowerCase());
    if (vnHit || enHit) {
      return tr;
    }
  }
  return undefined;
}


/* ---------- Page surfaces: cards like the big sites' augment cards (Blitz, Mobalytics) ---------- */

const CARD = 'rounded-[10px] bg-[#181B22] p-4 sm:p-5';
const PILL = 'inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[6px] bg-[#111318] text-[12px] text-[#C9CDD4] whitespace-nowrap';

/** Name without its strength suffix: "Blind Box++" / "Tons of Stats II" → the same augment family */
const familyName = (aug: Augment) =>
  (aug.nameEn || aug.name)
    .replace(/\+*$/, '')
    .replace(/\s+(I|II|III)$/, '')
    .trim()
    .toLowerCase();

/** One augment as a compact card: icon, name, tier and stages, two lines of description */
const AugmentCard: React.FC<{ aug: Augment; row?: EntityStatRow }> = ({ aug, row }) => {
  const { t, locName, locDesc } = useLanguage();
  const name = locName(aug);
  return (
    <AugmentTooltipTrigger augmentId={aug.apiName}>
      <EntityLink
        kind="augment"
        id={aug.apiName}
        className="flex h-full cursor-pointer gap-3 rounded-[8px] bg-[#111318] p-3 transition-colors hover:bg-[#151820]"
      >
        <span data-tooltip-hotspot className="h-10 w-10 shrink-0 overflow-hidden rounded-[6px] bg-[#0B0C10]">
          <ResilientAugIcon src={aug.icon} alt={name} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[13px] font-semibold text-[#F3F4F6]">{name}</span>
            {row && (
              <span className="shrink-0 font-mono-num text-[12px] font-semibold" style={{ color: placeColor(row.avgPlace) }}>
                {row.avgPlace.toFixed(2)}
              </span>
            )}
          </span>
          <span className="block text-[12px] text-[#8B919C]">
            <span style={{ color: getTierLevelColor(aug.tierLevel) }}>{t(`aug.level.${aug.tierLevel}`)}</span>
            {aug.stages && aug.stages.length > 0 && <span className="font-mono-num"> · {aug.stages.join(' / ')}</span>}
          </span>
          <span className="mt-1 text-[12px] leading-snug text-[#9CA3AF] line-clamp-2">
            {cleanDescLines(locDesc(aug)).join(' ')}
          </span>
        </span>
      </EntityLink>
    </AugmentTooltipTrigger>
  );
};

export const AugmentDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, locale, t, locName, locDesc } = useLanguage();

  const aug = useMemo<Augment | undefined>(() => {
    return (
      augmentById.get(id) ??
      tftData.augments.find(
        (a) =>
          a.apiName.toLowerCase() === id.toLowerCase() ||
          a.name.toLowerCase() === id.toLowerCase() ||
          (a.nameEn && a.nameEn.toLowerCase() === id.toLowerCase())
      )
    );
  }, [id]);

  const [augRows, setAugRows] = useState<EntityStatRow[]>([]);
  const [comps, setComps] = useState<MetaComp[]>(META_COMPS);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(Promise.all([
      fetchEntityStats({ type: 'augments', region, tier: rankFilter, lang }),
      fetchMetaComps({ region, tier: rankFilter, lang }),
    ])).then(([augRes, compRes]) => {
      if (cancelled) return;
      setAugRows(augRes.rows);
      if (compRes.comps.length > 0) setComps(compRes.comps);
    });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  // Real placement by pick stage, when ranked games report augments (none today: Riot's match data has
  // no augments, so the stage block stays hidden instead of showing guessed advice)
  const [stageStats, setStageStats] = useState<AugmentStageInsight | null>(null);
  const augApiName = aug?.apiName;
  useEffect(() => {
    let cancelled = false;
    setStageStats(null);
    if (!augApiName) return;
    trackLive(fetchAugmentStages(augApiName, region, rankFilter)).then((d) => !cancelled && setStageStats(d));
    return () => {
      cancelled = true;
    };
  }, [augApiName, region, rankFilter, trackLive]);

  const augStatsMap = useMemo(() => new Map(augRows.map((r) => [r.id, r])), [augRows]);
  const liveRow = aug ? augStatsMap.get(aug.apiName) : undefined;
  const catKey = useMemo(() => (aug ? resolveAugCategoryKey(aug) : 'combat'), [aug]);

  // Set 19 trait and hero augments name their owner in the id (DA_KDA19_…, DA_19_KDACirclet, DA_Elise19_…);
  // older ids fall back to finding a trait name in the text
  const owner = useMemo(() => (aug ? augmentOwner(aug.apiName) : null), [aug]);
  const linkedTrait = useMemo(() => {
    if (!aug) return undefined;
    if (owner?.kind === 'trait') return tftData.traits.find((tr) => tr.apiName === owner.id);
    // A trait merely named in a general augment's text ("Rock", "Jazz") does not own it
    return owner || isGeneralAugment(aug.apiName) ? undefined : detectLinkedTrait(aug);
  }, [aug, owner]);
  const linkedUnit = owner?.kind === 'unit' ? champById.get(owner.id) : undefined;

  // Observed stats only. The bundled baseline values are never displayed.
  const kpi = useMemo(() => {
    if (!liveRow) return null;
    return {
      tier: liveRow.tier,
      avgPlace: liveRow.avgPlace,
      placeDelta: liveRow.placeDelta,
      top4Rate: liveRow.top4Rate,
      winRate: liveRow.winRate,
      pickRate: liveRow.pickRate,
      placeHist: normalizeHist(liveRow.placeHist),
    };
  }, [liveRow]);

  // The same family: augments of the same trait / champion, or the +/II/III versions of this one
  const family = useMemo(() => {
    if (!aug) return [];
    const self = familyName(aug);
    return UNIQUE_AUGMENTS.filter((cand) => {
      if (cand.apiName === aug.apiName) return false;
      if (owner) {
        const o = augmentOwner(cand.apiName);
        return o?.kind === owner.kind && o.id === owner.id;
      }
      return familyName(cand) === self;
    }).sort((a, b) => a.tierLevel - b.tierLevel);
  }, [aug, owner]);

  // Same tier and category: what else fills that slot
  const alternatives = useMemo(() => {
    if (!aug) return [];
    const inFamily = new Set(family.map((f) => f.apiName));
    const self = familyName(aug);
    return UNIQUE_AUGMENTS.filter(
      (cand) =>
        cand.apiName !== aug.apiName &&
        !inFamily.has(cand.apiName) &&
        familyName(cand) !== self &&
        cand.tierLevel === aug.tierLevel &&
        resolveAugCategoryKey(cand) === catKey
    )
      .map((cand) => ({ aug: cand, row: augStatsMap.get(cand.apiName) }))
      // Observed ones first, best average place on top; the rest keep the catalogue order
      .sort((a, b) => (a.row?.avgPlace ?? Infinity) - (b.row?.avgPlace ?? Infinity) || 0)
      .slice(0, 8);
  }, [aug, family, catKey, augStatsMap]);

  // Comps tied to this augment: the guide picks it, it belongs to one of the comp's active traits, or to
  // one of its units. No padding with unrelated top comps.
  const bestCompsForAugment = useMemo(() => {
    if (!aug) return [];
    const results: Array<{ comp: MetaComp; reason: 'pick' | 'trait' | 'unit' | 'fit'; traitCount?: number }> = [];
    const seen = new Set<string>();
    const byPlace = [...comps].sort((a, b) => a.avgPlace - b.avgPlace);
    const add = (mc: MetaComp, reason: 'pick' | 'trait' | 'unit' | 'fit', traitCount?: number) => {
      if (seen.has(mc.id)) return;
      seen.add(mc.id);
      results.push({ comp: mc, reason, traitCount });
    };
    if (isGeneralAugment(aug.apiName)) {
      for (const mc of generalAugmentComps(aug.apiName, comps)) add(mc, augmentPickReason(aug.apiName, mc) ? 'pick' : 'fit');
      if (results.length > 0) return results;
    }
    for (const mc of byPlace) if (mc.bestAugments?.includes(aug.apiName)) add(mc, 'pick');
    // Guide picks live in the bundled guides (bestAugments). The live list carries them only for the comps
    // it still lists, so a guide it dropped vanished once live numbers landed; it now stays (without
    // numbers), and a guide folded into a live comp counts for that comp. Same list as the server render.
    for (const guide of META_COMPS) {
      if (guide.bestAugments?.includes(aug.apiName)) add(findCompOrMergeHome(comps, guide.id) ?? guide, 'pick');
    }
    if (linkedTrait) {
      // Comps with the trait active, most of it first: a trait augment (emblem, unit) pushes them to the next
      // breakpoint. On 08/12 no comp ran Arcanist past 2, so "past the first breakpoint" left the list empty
      // while two S+ comps already held 2 Arcanists.
      byPlace
        .map((mc) => ({ mc, s: calculateSynergies(mc.units).find((x) => x.trait.apiName === linkedTrait.apiName && x.style > 0) }))
        .filter((x): x is { mc: MetaComp; s: NonNullable<typeof x.s> } => Boolean(x.s))
        .sort((a, b) => b.s.count - a.s.count || a.mc.avgPlace - b.mc.avgPlace)
        .forEach(({ mc, s }) => add(mc, 'trait', s.count));
    }
    if (linkedUnit) {
      for (const mc of byPlace) if (mc.units.some((u) => u.champId === linkedUnit.apiName)) add(mc, 'unit');
    }
    return results.slice(0, 6);
  }, [aug, comps, linkedTrait, linkedUnit]);

  if (!aug) {
    return (
      <div className="space-y-4">
        <button type="button" onClick={onBack} className={GHOST_BTN}>
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          <span>{tx('Back', 'Quay lại')}</span>
        </button>
        <div className="py-6 text-center text-[13px] font-semibold text-[#F3F4F6]">
          <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
          {tx('Augment not found in Set {set}', 'Không tìm thấy lõi nâng cấp trong Mùa {set}', { set: tftData.setNumber })}
        </div>
      </div>
    );
  }

  const en = lang === 'en';
  const augName = locName(aug);
  const augDescLines = cleanDescLines(locDesc(aug));
  const tierLevelLabel = t(`aug.level.${aug.tierLevel}`);
  const catLabel = localizeAugCategoryLabel(catKey, lang);
  const stages = STAGE_LIST.filter((st) => !aug.stages || aug.stages.length === 0 || aug.stages.includes(st));
  const top4Share = kpi?.placeHist ? kpi.placeHist.slice(0, 4).reduce((a, b) => a + b, 0) : null;
  const liveStages = (stageStats?.stages ?? []).filter((st) => stages.includes(st.stage as (typeof STAGE_LIST)[number]));
  const ownerName = linkedTrait ? locName(linkedTrait) : linkedUnit ? locName(linkedUnit) : null;

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2 text-[12px]">
        <button type="button" onClick={onBack} className={GHOST_BTN}>
          <ArrowLeftIcon className="w-3.5 h-3.5" />
          <span>{tx('Back', 'Quay lại')}</span>
        </button>
        <span className="text-[#848B98] select-none">/</span>
        <HubCrumb hub="augments" label={t('stats.entity.augments')} />
        <span className="text-[#848B98] select-none">/</span>
        <span className="font-semibold text-[#F3F4F6] truncate">{augName}</span>
        <div className="ml-auto hidden sm:block">
          <EntityJumpSearch kind="augment" currentId={aug.apiName} />
        </div>
      </div>

      {/* Hero: the augment card — icon, name, tier / type / stages / owner, then what it does */}
      <section className={CARD}>
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[10px] bg-[#111318]">
            <ResilientAugIcon src={aug.icon} alt={augName} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {kpi && <MetallicTierBadge tier={kpi.tier} size="lg" />}
              <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-tight">{augName}</h1>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className={PILL}>
                <span className="font-semibold" style={{ color: getTierLevelColor(aug.tierLevel) }}>
                  {tierLevelLabel}
                </span>
              </span>
              <span className={PILL}>{catLabel}</span>
              <span className={PILL}>
                {t('tooltip.stages')}
                <span className="font-mono-num font-semibold text-[#F3F4F6]">{stages.join(' · ')}</span>
              </span>
              {linkedTrait && (
                <TraitTooltipTrigger traitNameOrId={linkedTrait.apiName}>
                  <EntityLink kind="trait" id={linkedTrait.apiName} className={`${PILL} cursor-pointer hover:text-white`}>
                    {linkedTrait.icon && (
                      <img data-tooltip-hotspot src={linkedTrait.icon} alt="" className="h-4 w-4 object-contain brightness-125" />
                    )}
                    {tx('{trait} trait', 'Tộc/hệ {trait}', { trait: locName(linkedTrait) })}
                  </EntityLink>
                </TraitTooltipTrigger>
              )}
              {linkedUnit && (
                <EntityLink kind="unit" id={linkedUnit.apiName} className={`${PILL} cursor-pointer hover:text-white`}>
                  {tx('{name} augment', 'Lõi của {name}', { name: locName(linkedUnit) })}
                </EntityLink>
              )}
            </div>
          </div>
        </div>

        <DisabledAugmentNote apiName={aug.apiName} withLink className="mt-3 max-w-[640px]" />

        {augDescLines.length > 0 && (
          <div className="mt-4 space-y-1.5 rounded-[8px] bg-[#111318] px-4 py-3 text-[14px] leading-relaxed text-[#E5E7EB]">
            {augDescLines.map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
          </div>
        )}

        {kpi ? (
          <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-5 lg:grid-cols-2">
            <div>
              <SectionHead lang={lang} title={tx('Augment stats', 'Chỉ số lõi')} />
              <div className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3.5">
                <Stat label={t('comps.metric.avgPlace')} value={kpi.avgPlace.toFixed(2)} color={placeColor(kpi.avgPlace)} />
                <Stat label={t('stats.col.placeDelta')} value={<PlaceDelta delta={kpi.placeDelta} />} color={deltaColor(kpi.placeDelta)} />
                <Stat label={t('comps.metric.top4')} value={`${kpi.top4Rate.toFixed(1)}%`} />
                <Stat label={t('comps.metric.win')} value={`${kpi.winRate.toFixed(1)}%`} />
                <Stat label={t('comps.metric.pick')} value={`${kpi.pickRate.toFixed(1)}%`} />
              </div>
            </div>
            {kpi.placeHist && (
              <div>
                <SectionHead
                  lang={lang}
                  title={tx('Placement distribution', 'Phân bố hạng')}
                  right={
                    top4Share !== null ? (
                      <span className="text-[12px] text-[#8B919C]">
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
        ) : (
          <p className="mt-3 text-[12px] text-[#8B919C]">
            {tx(
              'No avg place for this augment yet.',
              'Lõi này chưa có Hạng TB.'
            )}
          </p>
        )}
      </section>

      {/* By stage: only with real numbers (no guessed advice) */}
      {liveStages.length > 0 && (
        <section className={CARD}>
          <SectionHead
            lang={lang}
            title={tx('By stage', 'Theo vòng chọn')}
            sub={tx('Average place of ranked games that took it at each stage', 'Hạng TB của các trận rank chọn lõi này ở từng vòng')}
          />
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {liveStages.map((st) => (
              <div key={st.stage} className="rounded-[8px] bg-[#111318] px-3 py-2.5">
                <div className="text-[12px] font-semibold text-[#F3F4F6]">
                  {tx('Stage', 'Vòng')} <span className="font-mono-num">{st.stage}</span>
                </div>
                <div className="mt-2 flex items-end gap-5">
                  <Stat label={t('comps.metric.avgPlace')} value={st.avgPlace.toFixed(2)} color={placeColor(st.avgPlace)} />
                  <Stat label="Top 4" value={st.top4Rate.toFixed(0)} unit="%" />
                  <Stat label={tx('Pick', 'TL chọn')} value={st.pickRate.toFixed(0)} unit="%" />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Comps tied to it (guide pick, trait, unit). A general augment has none: no section. */}
      {(bestCompsForAugment.length > 0 || ownerName) && (
        <section className={CARD}>
          <SectionHead
            lang={lang}
            title={tx('Comps that use this augment', 'Đội hình dùng lõi này')}
            sub={
              bestCompsForAugment.length > 0
                ? suitsAnyComp(aug.apiName)
                  ? tx('Any comp can use this augment. These are the strongest right now', 'Đội nào cũng dùng được Lõi này. Đây là các đội đang mạnh nhất')
                  : isGeneralAugment(aug.apiName)
                    ? tx("Picked from the units and items on each comp's board", 'Chọn theo tướng và trang bị của từng đội')
                    : tx('Open the guide or load the board in the builder', 'Mở hướng dẫn hoặc đưa đội hình vào Xếp bài')
                : linkedTrait
                  ? tx('No comp on the current tier list has {name} active.', 'Chưa đội hình nào trên bảng xếp hạng hiện tại kích hoạt {name}.', {
                      name: locName(linkedTrait),
                    })
                  : tx('No comp on the current tier list plays {name}.', 'Chưa đội hình nào trên bảng xếp hạng hiện tại có {name}.', {
                      name: ownerName ?? '',
                    })
            }
          />
          {bestCompsForAugment.length > 0 && (
            <ul className="mt-3 grid grid-cols-1 gap-2 xl:grid-cols-2">
              {bestCompsForAugment.map(({ comp, reason, traitCount }) => {
                const compTitle = locName(comp);
                const compSub = en ? comp.subtitleEn || comp.subtitle : comp.subtitle;
                const picked = (reason === 'pick' && augmentPickReason(aug.apiName, comp)) || augmentFit(aug.apiName, comp);
                const why = picked && augmentPickText(picked, locName, locale);
                return (
                  <li key={comp.id} className="rounded-[8px] bg-[#111318] p-3">
                    <div className="flex items-start justify-between gap-2">
                      <EntityLink kind="comp" id={comp.id} className="group flex min-w-0 cursor-pointer items-start gap-2">
                        <MetallicTierBadge tier={comp.tier} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-semibold text-[#F3F4F6] group-hover:underline">
                            {compTitle}
                          </span>
                          <span className={`block text-[12px] ${why ? 'mt-0.5 leading-snug text-[#C9CDD4]' : 'truncate text-[#8B919C]'}`}>
                            {why ? why : reason === 'pick'
                              ? tx('Guide pick', 'Theo hướng dẫn')
                              : reason === 'trait' && linkedTrait
                                ? tx('Runs {n} {name}', 'Đang có {n} {name}', { n: traitCount ?? 0, name: locName(linkedTrait) })
                                : linkedUnit
                                  ? tx('Has {name}', 'Có {name}', { name: locName(linkedUnit) })
                                  : compSub}
                          </span>
                        </span>
                      </EntityLink>
                      {(comp.gamesSampled ?? 0) > 0 && (
                        <span className="shrink-0 text-right leading-tight">
                          <span className="block font-mono-num text-[13px] font-semibold" style={{ color: placeColor(comp.avgPlace) }}>
                            {comp.avgPlace.toFixed(2)}
                          </span>
                          <span className="block text-[12px] text-[#8B919C]">
                            <span className="font-mono-num">{comp.top4Rate.toFixed(1)}%</span> Top 4
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="mt-2">
                    <div className="flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                      {comp.units.map((u) => (
                        <div
                          key={`${comp.id}-${u.champId}-${u.row}-${u.col}`}
                          onClick={() => onNavigateDetail({ kind: 'unit', id: u.champId })}
                          className="shrink-0 cursor-pointer"
                        >
                          <ChampPortrait champId={u.champId} stars={u.stars} items={u.items} size="xs" />
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <CopyTeamCodeButton units={comp.units} place="augment" compId={comp.id} showIcon={false} className={GHOST_BTN_SM} />
                      <EntityLink kind="comp" id={comp.id} className={GHOST_BTN_SM}>
                        {tx('Comp guide', 'Chi tiết đội hình')}
                      </EntityLink>
                      <button type="button" onClick={() => onOpenInBuilder(comp.units, compTitle)} className={GHOST_BTN_SM}>
                        {t('comps.action.openBuilder')}
                      </button>
                    </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* The rest of its family: the trait's / champion's other augments, or its +/II/III versions */}
      {family.length > 0 && (
        <section className={CARD}>
          <SectionHead
            lang={lang}
            title={
              linkedTrait && owner
                ? tx('Other {name} augments', 'Lõi khác của tộc {name}', { name: locName(linkedTrait) })
                : linkedUnit
                  ? tx('Other {name} augments', 'Lõi khác của {name}', { name: locName(linkedUnit) })
                  : tx('Other versions', 'Các bản khác của lõi này')
            }
          />
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {family.slice(0, 9).map((f) => (
              <AugmentCard key={f.apiName} aug={f} row={augStatsMap.get(f.apiName)} />
            ))}
          </div>
        </section>
      )}

      {/* Same tier and type: what else can fill this slot */}
      {alternatives.length > 0 && (
        <section className={CARD}>
          <SectionHead
            lang={lang}
            title={tx('Other {tier} {category} augments', 'Lõi {tier} khác nhóm {category}', {
              tier: tierLevelLabel,
              category: catLabel,
            })}
          />
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {alternatives.map((alt) => (
              <AugmentCard key={alt.aug.apiName} aug={alt.aug} row={alt.row} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
