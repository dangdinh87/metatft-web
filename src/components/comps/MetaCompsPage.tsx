import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { splashFallback, splashThumb } from '../../lib/champ-splash';
import { AnimatePresence, motion } from 'framer-motion';
import { COMP_COACHING_EN, META_COMPS } from '../../data/metaComps';
import {
  augmentById,
  calculateSynergies,
  champById,
  getCostColor,
  getDeltaTextColor,
  getPlaceTextColor,
  itemById,
  mirrorBoardUnits,
  adoptObservedPatch,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { applyClientSeo } from '../../lib/seo/apply-client-seo';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  ActiveTrait,
  Augment,
  BoardUnit,
  Champion,
  HexHeatPoint,
  ItemComboStat,
  MetaComp,
  MetaSyncStatus,
  PlaystyleTag,
  StatsRegion,
  TftWisp,
  TierRank,
  UnitStarStat,
} from '../../types/tft';
import { buildOgImageUrl, fetchMetaComps, peekMetaComps } from '../../utils/apiClient';
import { encodeRiotTeamCode } from '../../utils/boardCodec';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { HexBoard } from '../common/HexBoard';
import { CompQuickStartPanel } from './CompQuickStartPanel';
import { ItemIcon } from '../common/ItemIcon';
import {
  CheckGlyph,
  ChevronGlyph,
  ExternalBoardGlyph,
  MirrorHorizGlyph,
  TftGoldCoinIcon,
  TftGoldStackIcon,
  TftStatRangeIcon,
  TftWispIcon,
} from '../common/TftIcons';
import {
  AugmentTooltipTrigger,
  ChampionTooltipTrigger,
} from '../common/TftTooltip';
import { TraitBadge } from '../common/TraitBadge';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { HintTooltip } from '../primitives/HintTooltip';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { FrameProgressBar } from '../primitives/loading-states';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect } from '../primitives/TftSelect';
import {
  AP_CORE_ITEM_IDS,
  evaluateCompItemBagFit,
  getCompCoreRoles,
  ItemBagOptimizer,
  MAX_BAG_SLOTS,
  suggestCarryAltItems,
  suggestTankAltItems,
  type CompBagFit,
} from './ItemBagOptimizer';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { formatTimeAgo } from '../../utils/timeAgo';
import { ACTIVE_SET, LIVE_SET_NUMBER, onActiveSetChange } from '../../data/set-registry';
import { buildSearchHaystack, countMatchingTerms, matchesAllTerms, parseSearchTerms } from './comp-search';
import { aliasesOf } from '../../lib/tft-aliases';

export interface MetaCompsPageProps {
  region?: StatsRegion;
  rankFilter?: string;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

type SortKey = 'bagFit' | 'avgPlace' | 'tier' | 'top4Rate' | 'winRate' | 'pickRate';
type ArchetypeFilter = 'ALL' | 'FAST' | 'REROLL' | 'EMBLEM' | 'EASY';
type DrawerTab = 'quickstart' | 'board' | 'bis' | 'economy' | 'augments';

const fiveCostChamps = (): Champion[] => tftData.champions.filter((c) => c.cost === 5 && !c.isSummon);
let FIVE_COST_CHAMPS = fiveCostChamps();
onActiveSetChange(() => {
  FIVE_COST_CHAMPS = fiveCostChamps();
});

/*
 * Row action icons: one set on a 24px grid, 1.75 stroke, round caps/joins, currentColor.
 * Two sheets = copy the in-game team code, chain = copy link, pushpin = pin to top.
 */
const ACTION_ICON_PROPS = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

/** Plain copy icon (two sheets), for "copy the in-game team code". */
const CopyCodeGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg {...ACTION_ICON_PROPS} className={className}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="2.2" />
    <path d="M15.5 8.5V5.7a2.2 2.2 0 0 0-2.2-2.2H5.7a2.2 2.2 0 0 0-2.2 2.2v7.6a2.2 2.2 0 0 0 2.2 2.2h2.8" />
  </svg>
);

const LinkGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg {...ACTION_ICON_PROPS} className={className}>
    <path d="M10 13.5a4.5 4.5 0 0 0 6.8.5l2.7-2.7a4.5 4.5 0 0 0-6.4-6.4l-1.5 1.5" />
    <path d="M14 10.5a4.5 4.5 0 0 0-6.8-.5l-2.7 2.7a4.5 4.5 0 0 0 6.4 6.4l1.5-1.5" />
  </svg>
);

/** Push pin; solid when the comp is pinned. */
const PinGlyph: React.FC<{ className?: string; filled?: boolean }> = ({ className = 'w-4 h-4', filled = false }) => (
  <svg {...ACTION_ICON_PROPS} className={className}>
    <path d="M12 17v4.5" />
    <path
      d="M9 4h6l-.8 5.6 2.9 2.6c.6.5.9 1.2.9 2V15H6v-.8c0-.8.3-1.5.9-2l2.9-2.6Z"
      fill={filled ? 'currentColor' : 'none'}
    />
  </svg>
);

const CompGuideGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="2" width="11" height="12" stroke="currentColor" strokeWidth="1.4" />
    <path d="M5 5.5H11M5 8H11M5 10.5H8.5" stroke="currentColor" strokeWidth="1.35" />
  </svg>
);

const HeatmapGridGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
    <polygon points="5,1.5 8,3.2 8,6.8 5,8.5 2,6.8 2,3.2" stroke="currentColor" strokeWidth="1.3" />
    <polygon
      points="11,1.5 14,3.2 14,6.8 11,8.5 8,6.8 8,3.2"
      fill="currentColor"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.3"
    />
    <polygon
      points="8,7.5 11,9.2 11,12.8 8,14.5 5,12.8 5,9.2"
      fill="#10B981"
      fillOpacity="0.32"
      stroke="currentColor"
      strokeWidth="1.3"
    />
  </svg>
);

function compRequiresEmblem(comp: MetaComp): boolean {
  return comp.units.some((u) =>
    u.items.some((id) => resolveCanonicalItemId(id).includes('Emblem') || id.includes('Emblem'))
  );
}

function getInitialExpandedCompId(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('comp')?.trim();
  return raw || null;
}


function getCompText(comp: MetaComp, lang: Language): {
  name: string;
  subtitle: string;
  whenToPlay: string[];
  guide: string[];
  tags: string[];
} {
  if (lang === 'vi') {
    return {
      name: comp.name,
      subtitle: comp.subtitle,
      whenToPlay: comp.whenToPlay ?? [],
      guide: comp.guide,
      tags: comp.tags,
    };
  }

  const enEntry = COMP_COACHING_EN[comp.id];
  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const { carryChamp, tankChamp } = getCompCoreRoles(comp.units);

  const fallbackNameEn =
    comp.nameEn ||
    `${synergies
      .slice(0, 2)
      .map((s) => s.trait.nameEn || s.trait.name)
      .join(' ')} ${carryChamp?.nameEn || carryChamp?.name || ''}`.trim() ||
    comp.name;

  const fallbackSubtitleEn =
    comp.subtitleEn ||
    `${carryChamp?.nameEn || carryChamp?.name || 'Core'}${
      tankChamp && tankChamp.apiName !== carryChamp?.apiName
        ? ` & ${tankChamp.nameEn || tankChamp.name}`
        : ''
    } • ${comp.playstyle}`;

  return {
    name: fallbackNameEn,
    subtitle: fallbackSubtitleEn,
    whenToPlay: enEntry?.whenToPlay ?? [
      `Open with strong components for ${carryChamp?.nameEn || carryChamp?.name || 'your carry'} and stable Stage 2 upgrades.`,
      `Low lobby contention on ${carryChamp?.nameEn || carryChamp?.name || 'key 4-cost units'} and ${tankChamp?.nameEn || tankChamp?.name || 'frontline tanks'}.`,
    ],
    guide: enEntry?.guide ?? [
      'Preserve HP in Stage 2-3 using upgraded 2-star item holders while building toward 50g interest.',
      `Execute your ${comp.playstyle} power spike to stabilize around ${carryChamp?.nameEn || carryChamp?.name || 'your primary carry'} and ${tankChamp?.nameEn || tankChamp?.name || 'primary tank'}.`,
      'Scout opponent corners on Stage 4+ and mirror positioning to dodge enemy crowd control and shroud.',
    ],
    tags:
      enEntry?.tags ??
      synergies.slice(0, 3).map((s) => s.trait.nameEn || s.trait.name),
  };
}

function localizeDifficulty(diff: MetaComp['difficulty'], lang: Language): string {
  if (lang === 'vi') return diff;
  if (diff === 'Dễ') return 'Easy';
  if (diff === 'Khó') return 'Hard';
  return 'Medium';
}

function localizeContested(contested: MetaComp['contested'], lang: Language): string {
  if (!contested) return tx('Low', 'Thấp');
  if (lang === 'vi') return contested;
  if (contested === 'Cao') return 'High';
  if (contested === 'Trung bình') return 'Medium';
  return 'Low';
}

function suggestLv9CapUnits(
  comp: MetaComp,
  synergies: ActiveTrait[],
  lang: Language
): { champ: Champion; sharedTrait?: string }[] {
  const placedIds = new Set(comp.units.map((u) => u.champId));
  const synergyByTrait = new Map<string, ActiveTrait>(
    synergies.map((s) => [s.trait.name, s])
  );

  const utilityBonus: Record<string, number> = {
    DA_18_Ivern: 18,
    DA_Taric18: 16,
    DA_Lux18_Base: 14,
    DA_18_Maokai: 13,
    DA_18_Alune: 12,
    DA_18_GnarSmall: 10,
    DA_18_Kennen: 10,
    DA_18_Ashe: 10,
    DA_Draven18: 8,
  };

  const hasRiftbeast = synergyByTrait.has('Quái Rừng');

  const scored = FIVE_COST_CHAMPS.filter((c) => !placedIds.has(c.apiName)).map((c) => {
    let score = utilityBonus[c.apiName] ?? 6;
    let bestTrait: string | undefined;

    if (c.apiName === 'DA_18_ElderDragon') {
      score += hasRiftbeast ? 52 : -30;
      if (hasRiftbeast) bestTrait = lang === 'en' ? 'Riftbeast' : 'Quái Rừng';
    }

    for (let idx = 0; idx < c.traits.length; idx++) {
      const tName = c.traits[idx];
      const tDisplay = lang === 'en' ? c.traitsEn?.[idx] || tName : tName;
      const syn = synergyByTrait.get(tName);
      if (!syn) continue;
      if (syn.nextBreakpoint !== null && syn.count + 1 >= syn.nextBreakpoint) {
        score += 40;
        bestTrait = `${tDisplay} (${syn.nextBreakpoint})`;
      } else {
        score += 22;
        if (!bestTrait) bestTrait = tDisplay;
      }
    }

    if (!bestTrait && c.traits.length > 0) {
      bestTrait = lang === 'en' ? c.traitsEn?.[0] || c.traits[0] : c.traits[0];
    }

    return { champ: c, score, sharedTrait: bestTrait };
  });

  scored.sort((a, b) => b.score - a.score || a.champ.avgPlace - b.champ.avgPlace);
  return scored.slice(0, 3).map(({ champ, sharedTrait }) => ({ champ, sharedTrait }));
}

function buildPositioningTip(
  comp: MetaComp,
  carryUnit: BoardUnit,
  lang: Language,
  carryChamp?: Champion,
  tankChamp?: Champion
): { badge: string; text: string } {
  const carryName =
    lang === 'en'
      ? carryChamp?.nameEn || carryChamp?.name || 'Carry'
      : carryChamp?.name || 'Chủ lực';
  const tankName =
    lang === 'en'
      ? tankChamp?.nameEn || tankChamp?.name || 'Frontline'
      : tankChamp?.name || 'tuyến đầu';
  const range = carryChamp?.stats.range ?? 1;

  const isCovenCenter =
    carryUnit.row === 2 &&
    comp.units.some((u) => champById.get(u.champId)?.traits.includes('Tiên Hắc Ám'));

  if (isCovenCenter) {
    return {
      badge: tx('Range {range} · Row 3 Coven Pocket', 'Tầm {range} ô · Trục Giữa Hàng 3', { range }),
      text: tx(
        'Keep {carry} centered in the Coven triangle to absorb Leader mana surges and maximize spell coverage; anchor {tank} directly ahead to soak initial aggro.',
        'Đặt {carry} ở ô trung tâm giữa khung Tiên Hắc Ám để nhận bùa Thủ Lĩnh hồi năng lượng và phủ kỹ năng diện rộng; giữ {tank} chắn trực diện ngay phía trước để hút mục tiêu đầu giao tranh.',
        { carry: carryName, tank: tankName }
      ),
    };
  }

  if (range >= 3) {
    const isSpellSniper =
      carryChamp?.apiName === 'DA_Lux18_Base' ||
      carryChamp?.role === 'APCaster' ||
      carryUnit.items.some((id) => AP_CORE_ITEM_IDS.has(resolveCanonicalItemId(id)));

    if (isSpellSniper) {
      return {
        badge: tx('Range {range} · Row 4 Diagonal Snipe', 'Tầm {range} ô · góc hàng 4', { range }),
        text: tx(
          'Corner {carry} in Row 4 diagonal from the enemy carry to maximize piercing spell angles; place a bait unit adjacent against assassins and stack {tank} on the weak side.',
          'Xếp {carry} ở góc hàng 4, chéo với chủ lực đối thủ để kỹ năng bắn xuyên hàng. Đặt 1 tướng phụ cạnh bên để chặn sát thủ, cho {tank} đứng cùng cánh.',
          { carry: carryName, tank: tankName }
        ),
      };
    }

    return {
      badge: tx('Range {range} · Same-Side Focus Fire', 'Tầm {range} ô · Góc Hàng 4 Cùng Cánh Tank', { range }),
      text: tx(
        'Position {carry} in the Row 4 corner on the same side as {tank} to focus targets affected by Armor/MR shred; use Mirror to flip corners against Lux or Ezreal snipes.',
        'Giữ {carry} ở góc hàng 4 cùng bên với {tank} để bắn xuyên mục tiêu đã bị bào giáp/kháng phép; dùng nút Lật góc đảo sang cánh đối diện nếu do thám thấy sát thủ hoặc kỹ năng chéo góc (Lux, Ezreal).',
        { carry: carryName, tank: tankName }
      ),
    };
  }

  return {
    badge: tx('Range {range} · Row 1–2 Flank Wrap', 'Tầm {range} ô · rìa cánh hàng 1–2', { range }),
    text: tx(
      'Place {carry} on the outer edge of Row 1–2 beside {tank} so {tank} takes initial target lock, allowing {carry} to wrap onto the enemy backline safely.',
      'Xếp {carry} ở rìa cánh hàng 1–2 ngay sát {tank} để né đợt khóa mục tiêu đầu tiên, tạo góc vòng cánh luồn thẳng vào tuyến sau địch ngay khi hàng thủ đối phương bị kéo nhịp.',
      { carry: carryName, tank: tankName }
    ),
  };
}

interface EconomyTimingStep {
  stage: string;
  lv: string;
  gold: string;
  note: string;
}

function getLevelTimings(playstyle: PlaystyleTag): EconomyTimingStep[] {
  if (playstyle === 'Fast 9') {
    return [
      { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Play strongest board / Win streak', 'Giữ máu / Đánh chuỗi thắng') },
      { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Push tempo & Slam carry items', 'Kích hệ sớm & Ghép đồ luôn') },
      { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Hold max 50g interest floor', 'Giữ mốc 50v tối đa lợi tức') },
      { stage: '4-2', lv: 'Lv 8', gold: tx('30g+', '30v+'), note: tx('Light stabilize roll if low HP', 'Roll nhẹ giữ máu nếu thấp HP') },
      { stage: '5-2', lv: 'Lv 9', gold: tx('Roll → 0g', 'Xả → 0v'), note: tx('Cap board with 2★ 5-costs', 'Xoay dàn chủ lực 5v 2★') },
    ];
  }
  if (playstyle === 'Slow Roll 5') {
    return [
      { stage: '2-1', lv: 'Lv 3', gold: tx('10g+', '10v+'), note: tx('Never buy XP; hold pairs', 'Không mua XP, bắt cặp 1 vàng') },
      { stage: '2-5', lv: 'Lv 4', gold: tx('30g+', '30v+'), note: tx('Loss streak cleanly for carousel', 'Tích lợi tức & ưu tiên đi chợ') },
      { stage: '3-1', lv: 'Lv 5', gold: tx('>50g Roll', 'Roll >50v'), note: tx('Slow Roll above 50g for 1g 3★', 'Slow Roll >50v dát vàng 1v 3★') },
      { stage: '4-1', lv: 'Lv 6–7', gold: tx('20g+', '20v+'), note: tx('Finish 3★ then push levels', 'Chốt 3★ rồi đẩy cấp kẹp hệ') },
      { stage: '5-1', lv: 'Lv 8', gold: tx('Cap', 'Hoàn thiện'), note: tx('Add high-cost trait synergies', 'Kẹp thêm tướng 4–5v cuối trận') },
    ];
  }
  if (playstyle.startsWith('Slow Roll')) {
    const targetLv = playstyle.replace('Slow Roll ', '');
    const rollStage = targetLv === '6' ? '3-2' : targetLv === '7' ? '3-5 / 4-1' : '4-2';
    return [
      { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Build econ & Slam core BiS', 'Tích kinh tế & Ghép đồ chuẩn') },
      { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Field 2★ frontline holders', 'Đưa khung chắn 2★ giữ máu') },
      { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Stabilize mid-game synergies', 'Ổn định khung Tộc/Hệ giữa trận') },
      { stage: rollStage, lv: `Lv ${targetLv}`, gold: tx('>50g Roll', 'Roll >50v'), note: tx('Slow Roll >50g to hit 3★ carry', 'Slow Roll >50v kiếm chủ lực 3★') },
      { stage: '5-1', lv: 'Lv 8–9', gold: tx('Cap', 'Đẩy cấp'), note: tx('Push levels once 3★ is online', 'Lên cấp kẹp tướng 5v khóa bài') },
    ];
  }

  return [
    { stage: '2-1', lv: 'Lv 4', gold: tx('10g+', '10v+'), note: tx('Itemize early 2★ carry holder', 'Lắp đồ sớm trên tướng giữ hộ') },
    { stage: '2-5', lv: 'Lv 5', gold: tx('20g+', '20v+'), note: tx('Upgrade frontline & Scout lobby', 'Ổn định tuyến đầu & Check lobby') },
    { stage: '3-2', lv: 'Lv 6', gold: tx('50g', '50v'), note: tx('Level to 6 while holding 50g', 'Lên cấp 6 giữ lợi tức 50 vàng') },
    { stage: '4-1 / 4-2', lv: 'Lv 8', gold: tx('Roll → 10g', 'Roll → 10v'), note: tx('Roll deep for 2★ 4-cost core', 'Xả tiền kiếm bộ đôi 4v 2★') },
    { stage: '5-2', lv: 'Lv 9', gold: tx('50g → Cap', '50v → Cap'), note: tx('Rebuild econ & Cap with 5-cost', 'Hồi tiền lên 9 kẹp tướng 5 vàng') },
  ];
}

/**
 * Per-comp sample stats (combos, deltas, star rates, heatmap) only count as observed when the comp
 * has real ranked boards; seeded comps (gamesSampled 0) may carry placeholder values.
 */
function hasObservedSample(comp: MetaComp): boolean {
  return (comp.gamesSampled ?? 0) > 0;
}

function resolveKnownItemIds(rawItems: string[]): string[] {
  const out: string[] = [];
  for (const rawId of rawItems) {
    const cid = resolveCanonicalItemId(rawId);
    const resolved = itemById.has(cid) ? cid : itemById.has(rawId) ? rawId : '';
    if (resolved) out.push(resolved);
  }
  return out;
}

/** Hand-authored item build shown without numbers when no combos were observed. */
const GuideComboRow: React.FC<{ items: string[] }> = ({ items }) => {
  const known = resolveKnownItemIds(items);
  if (known.length === 0) return null;
  return (
    <div className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] bg-[#181B22] border border-white/[0.08]">
      <div className="flex items-center gap-1">
        {known.map((iid, i) => (
          <ItemIcon key={`${iid}-${i}`} itemId={iid} size="xs" />
        ))}
      </div>
      <span className="text-[10px] text-[#848B98] text-right">
        {tx('Guide', 'Gợi ý')}
      </span>
    </div>
  );
};

/** Observed item combos for a unit, exactly as sampled. Empty when the sample has none. */
function buildUnitBisCombos(comp: MetaComp, unit: BoardUnit): ItemComboStat[] {
  const live = hasObservedSample(comp) ? comp.bisDeltas?.[unit.champId] ?? [] : [];
  const out: ItemComboStat[] = [];
  for (const entry of live) {
    const items = resolveKnownItemIds(entry.items);
    if (items.length === 0) continue;
    out.push({ ...entry, items });
    if (out.length >= 3) break;
  }
  return out;
}

/** Observed per-item placement deltas for the comp. Empty when the sample has none. */
function buildCompItemDeltas(
  comp: MetaComp
): Array<{ itemId: string; games: number; avgPlace: number; placeDelta: number }> {
  return hasObservedSample(comp) ? (comp.itemDeltas ?? []).slice(0, 8) : [];
}

/** Observed star-level rates for a unit. Empty when the sample has none. */
function buildUnitStarRates(comp: MetaComp, unit: BoardUnit): UnitStarStat[] {
  return hasObservedSample(comp) ? comp.starRates?.[unit.champId] ?? [] : [];
}

function getRecommendedAugmentsByTier(comp: MetaComp): Augment[] {
  const result: Augment[] = [];
  const seen = new Set<string>();

  for (const id of comp.bestAugments) {
    const aug = augmentById.get(id);
    if (aug && !seen.has(aug.apiName)) {
      seen.add(aug.apiName);
      result.push(aug);
    }
  }

  // Ensure all 3 augment tiers (Silver=1, Gold=2, Prismatic=3) are represented
  const wantEcon = comp.playstyle === 'Fast 9' || comp.playstyle.startsWith('Slow Roll');
  for (const tierLevel of [1, 2, 3] as const) {
    if (result.some((a) => a.tierLevel === tierLevel)) continue;
    const match = tftData.augments.find(
      (a) =>
        a.tierLevel === tierLevel &&
        !seen.has(a.apiName) &&
        (a.tierRank === 'S' || a.tierRank === 'A') &&
        (wantEcon ? a.category === 'Kinh tế' || a.category === 'Trang bị' : a.category === 'Giao tranh')
    );
    const fallback =
      match ??
      tftData.augments.find(
        (a) => a.tierLevel === tierLevel && !seen.has(a.apiName) && a.tierRank === 'S'
      );
    if (fallback) {
      seen.add(fallback.apiName);
      result.push(fallback);
    }
  }

  return result.sort((a, b) => a.tierLevel - b.tierLevel || a.avgPlace - b.avgPlace);
}

function getRecommendedWisps(comp: MetaComp): TftWisp[] {
  const wisps = tftData.wisps || [];
  if (wisps.length === 0) return [];

  const isFast9 = comp.playstyle === 'Fast 9';
  const hasSummon = comp.tags.some((t) => t.includes('Triệu Hồi') || t.includes('Tinh Nghịch'));
  const preferredCats: Array<TftWisp['category']> = isFast9
    ? ['economy', 'combat']
    : hasSummon
      ? ['summon', 'combat']
      : ['combat', 'economy'];

  const pool = wisps
    .filter((w) => w.tier === 'S' || w.tier === 'A')
    .sort((a, b) => {
      const catScoreA = preferredCats.indexOf(a.category) === 0 ? 0 : 1;
      const catScoreB = preferredCats.indexOf(b.category) === 0 ? 0 : 1;
      if (catScoreA !== catScoreB) return catScoreA - catScoreB;
      return (a.tier === 'S' ? 0 : 1) - (b.tier === 'S' ? 0 : 1);
    });

  // Deterministic offset per comp so comps showcase varied set wisps/instruments
  const hash = comp.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const picked: TftWisp[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < pool.length && picked.length < 3; i++) {
    const candidate = pool[(hash + i * 3) % pool.length];
    if (candidate && !seen.has(candidate.apiName)) {
      seen.add(candidate.apiName);
      picked.push(candidate);
    }
  }
  return picked;
}

/** Ids + avg places: equal signatures sort the same, so the list can keep its nodes. */
function compsSignature(list: MetaComp[]): string {
  return list.map((c) => `${c.id}:${c.avgPlace}`).join('|');
}

function mergeStaticAndLiveComps(liveComps: MetaComp[]): MetaComp[] {
  if (!liveComps || liveComps.length === 0) return META_COMPS;
  const staticById = new Map(META_COMPS.map((c) => [c.id, c]));

  return liveComps.map((lc) => {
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
}

export const MetaCompsPage: React.FC<MetaCompsPageProps> = ({
  region = 'GLOBAL',
  rankFilter = 'AUTO',
  onOpenInBuilder,
}) => {
  const { lang, t, locName } = useLanguage();

  // Live comps fetched moments ago (e.g. switching back from the PBE set) render at once, no re-sort
  const [cachedLive] = useState(() => peekMetaComps({ region, tier: rankFilter, lang }));
  const [comps, setComps] = useState<MetaComp[]>(() =>
    cachedLive ? mergeStaticAndLiveComps(cachedLive.comps) : META_COMPS
  );
  const [syncStatus, setSyncStatus] = useState<MetaSyncStatus | null>(() => cachedLive?.sync ?? null);
  // True while live numbers are on their way; the static baseline stays on screen meanwhile
  const [liveLoading, setLiveLoading] = useState(() => !cachedLive);
  const [listVersion, setListVersion] = useState(0);
  const compsRef = useRef(comps);
  compsRef.current = comps;
  const [search, setSearch] = useState('');
  const [archetype, setArchetype] = useState<ArchetypeFilter>('ALL');
  const [tierFilter, setTierFilter] = useState<TierRank | 'ALL'>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('avgPlace');
  const [bag, setBag] = useState<string[]>([]);
  // Item bag tray opens from its trigger in the filter row; it stays open while the bag filters the list
  const [bagTrayOpen, setBagTrayOpen] = useState(false);
  const bagTrayVisible = bagTrayOpen || bag.length > 0;
  const [expandedId, setExpandedId] = useState<string | null>(() => getInitialExpandedCompId());
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedShareId, setCopiedShareId] = useState<string | null>(null);
  // Pinned comps stay at the top of the list; kept in localStorage so they survive reloads
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('metatft:pinned-comps') : null;
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const togglePin = useCallback((id: string) => {
    setPinnedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        window.localStorage.setItem('metatft:pinned-comps', JSON.stringify(next));
      } catch {
        // storage unavailable (private mode): pins last for this visit only
      }
      return next;
    });
  }, []);

  // Instant 0ms render with META_COMPS, seamlessly upgrading with live SQLite clustered metrics
  useEffect(() => {
    let cancelled = false;
    setLiveLoading(true);
    fetchMetaComps({ region, tier: rankFilter, lang })
      .then((payload) => {
        if (cancelled) return;
        if (payload?.comps && payload.comps.length > 0) {
          const next = mergeStaticAndLiveComps(payload.comps);
          // Different numbers → new list nodes: the re-sorted list fades in fresh instead of rows
          // jumping to new positions (which also counted as layout shift). Same data: keep nodes.
          if (compsSignature(next) !== compsSignature(compsRef.current)) setListVersion((v) => v + 1);
          setComps(next);
        }
        if (payload?.sync) {
          setSyncStatus(payload.sync);
          // The server saw a newer live patch than this bundle's label: retitle the page to match SSR
          const livePatch = payload.sync.setNumber === LIVE_SET_NUMBER ? /\d+\.\d+/.exec(payload.sync.patchLabel || '')?.[0] : null;
          if (adoptObservedPatch(livePatch)) applyClientSeo(window.location.pathname);
        }
      })
      .catch(() => {
        // Keep instant baseline META_COMPS seamlessly if offline
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang]);

  // Auto-expand & scroll if ?comp=<id> is in URL on mount or browser navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncUrlComp = () => {
      const urlCompId = new URLSearchParams(window.location.search).get('comp')?.trim();
      if (urlCompId) {
        setExpandedId(urlCompId);
        window.requestAnimationFrame(() => {
          const el = document.getElementById(`comp-row-${urlCompId}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      }
    };
    syncUrlComp();
    window.addEventListener('popstate', syncUrlComp);
    return () => window.removeEventListener('popstate', syncUrlComp);
  }, []);

  const handleAddComponent = useCallback((componentId: string) => {
    setBag((prev) => {
      if (prev.length >= MAX_BAG_SLOTS) return prev;
      const next = [...prev, componentId];
      if (next.length >= 2) {
        setSortBy('bagFit');
      }
      return next;
    });
  }, []);

  const handleRemoveBagSlot = useCallback((index: number) => {
    setBag((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (next.length < 2) {
        setSortBy((s) => (s === 'bagFit' ? 'avgPlace' : s));
      }
      return next;
    });
  }, []);

  const handleClearBag = useCallback(() => {
    setBag([]);
    setSortBy((s) => (s === 'bagFit' ? 'avgPlace' : s));
  }, []);

  // Precompute Greedy Item Bag Fit across all comps
  const bagFitMap = useMemo(() => {
    const map = new Map<string, CompBagFit>();
    if (bag.length < 2) return map;
    for (const comp of comps) {
      map.set(comp.id, evaluateCompItemBagFit(comp, bag));
    }
    return map;
  }, [comps, bag]);

  const positiveBagFitCount = useMemo(() => {
    let count = 0;
    for (const fit of bagFitMap.values()) {
      if (fit.fitScore > 0) count++;
    }
    return count;
  }, [bagFitMap]);

  // Top 4 Standout Comps for Tactical Hex Pulse Strip
  const metaPulseItems = useMemo(() => {
    const source = comps.length > 0 ? comps : META_COMPS;
    const usedIds = new Set<string>();

    const topWinComp =
      [...source].sort((a, b) => b.winRate - a.winRate || a.avgPlace - b.avgPlace)[0] ?? source[0];
    usedIds.add(topWinComp.id);

    const top4Comp =
      [...source]
        .filter((c) => !usedIds.has(c.id) && !compRequiresEmblem(c) && c.playstyle !== 'Fast 9')
        .sort((a, b) => b.top4Rate - a.top4Rate || a.avgPlace - b.avgPlace)[0] ??
      [...source].filter((c) => !usedIds.has(c.id)).sort((a, b) => b.top4Rate - a.top4Rate)[0] ??
      source[0];
    usedIds.add(top4Comp.id);

    const bestRerollComp =
      [...source]
        .filter((c) => c.playstyle.startsWith('Slow Roll') && !usedIds.has(c.id))
        .sort((a, b) => a.avgPlace - b.avgPlace || b.top4Rate - a.top4Rate)[0] ?? source[0];
    usedIds.add(bestRerollComp.id);

    const lowContestedComp =
      [...source]
        .filter(
          (c) =>
            (c.tier === 'S' || c.tier === 'A') &&
            c.contested === 'Thấp' &&
            !compRequiresEmblem(c) &&
            !usedIds.has(c.id)
        )
        .sort((a, b) => a.pickRate - b.pickRate || a.avgPlace - b.avgPlace)[0] ??
      [...source]
        .filter((c) => (c.tier === 'S' || c.tier === 'A') && !usedIds.has(c.id))
        .sort((a, b) => a.pickRate - b.pickRate)[0] ??
      source[0];

    return [
      {
        key: 'win',
        label: tx('Most 1st places', 'Top 1 nhiều nhất'),
        metric: `${topWinComp.winRate.toFixed(1)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${topWinComp.avgPlace.toFixed(2)} · ${topWinComp.playstyle}`,
        comp: topWinComp,
      },
      {
        key: 'top4',
        label: tx('Most top 4s', 'Top 4 ổn định nhất'),
        metric: `${top4Comp.top4Rate.toFixed(1)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${top4Comp.avgPlace.toFixed(2)} · ${top4Comp.playstyle}`,
        comp: top4Comp,
      },
      {
        key: 'reroll',
        label: tx('Best reroll', 'Reroll tốt nhất'),
        metric: bestRerollComp.avgPlace.toFixed(2),
        metricCls: 'text-[#2DD4BF]',
        sub: `${bestRerollComp.top4Rate.toFixed(1)}% Top 4 · ${bestRerollComp.playstyle}`,
        comp: bestRerollComp,
      },
      {
        key: 'uncontested',
        label: tx('Strong, rarely played', 'Mạnh mà ít người chơi'),
        metric: `${lowContestedComp.pickRate.toFixed(2)}%`,
        metricCls: 'text-[#F3F4F6]',
        sub: `${tx('Avg', 'TB')} ${lowContestedComp.avgPlace.toFixed(2)} · ${localizeContested(
          lowContestedComp.contested,
          lang
        )}`,
        comp: lowContestedComp,
      },
    ];
  }, [comps, lang]);

  const effectiveSort: SortKey = bag.length >= 2 ? sortBy : sortBy === 'bagFit' ? 'avgPlace' : sortBy;

  // Normalized search text per comp, built once per data change (not per keystroke).
  // `name` holds only the comp's own names so name hits can rank above trait/item hits.
  const searchIndex = useMemo(() => {
    const index = new Map<string, { all: string; name: string }>();
    for (const comp of comps) {
      const vi = getCompText(comp, 'vi');
      const en = getCompText(comp, 'en');
      const parts: Array<string | undefined> = [
        vi.name, en.name, vi.subtitle, en.subtitle, ...vi.tags, ...en.tags,
        comp.playstyle, `tier ${comp.tier} bac ${comp.tier}`,
      ];
      for (const u of comp.units) {
        const ch = champById.get(u.champId);
        // Names, traits and player slang ("guinsoo", "ie", "bua xanh") so short forms find comps too
        if (ch) parts.push(ch.name, ch.nameEn, ...ch.traits, ...(ch.traitsEn ?? []), ...aliasesOf(ch));
        for (const raw of u.items) {
          const it = itemById.get(resolveCanonicalItemId(raw));
          if (it) {
            parts.push(it.name, it.nameEn, ...aliasesOf(it));
            // Components too, so "đai lưng" finds comps whose items are built from Giant's Belt
            for (const cid of it.composition ?? []) {
              const comp = itemById.get(cid);
              if (comp) parts.push(comp.name, comp.nameEn);
            }
          }
        }
      }
      for (const augId of comp.bestAugments) {
        const aug = augmentById.get(augId);
        if (aug) parts.push(aug.name, aug.nameEn);
      }
      index.set(comp.id, { all: buildSearchHaystack(parts), name: buildSearchHaystack([vi.name, en.name]) });
    }
    return index;
  }, [comps]);

  // Typing stays instant; the list re-filters at lower priority.
  const deferredSearch = useDeferredValue(search);
  const isFiltering = deferredSearch !== search;

  const filteredComps = useMemo(() => {
    const terms = parseSearchTerms(deferredSearch);
    return comps
      .filter((comp) => {
        if (archetype === 'FAST' && comp.playstyle !== 'Fast 8' && comp.playstyle !== 'Fast 9') {
          return false;
        }
        if (archetype === 'REROLL' && !comp.playstyle.startsWith('Slow Roll')) {
          return false;
        }
        if (archetype === 'EMBLEM' && !compRequiresEmblem(comp)) {
          return false;
        }
        if (archetype === 'EASY' && comp.difficulty !== 'Dễ') {
          return false;
        }
        if (tierFilter !== 'ALL' && comp.tier !== tierFilter) {
          return false;
        }
        if (terms.length === 0) return true;
        return matchesAllTerms(searchIndex.get(comp.id)?.all ?? '', terms);
      })
      .sort((a, b) => {
        const pinDiff = (pinnedIds.includes(b.id) ? 1 : 0) - (pinnedIds.includes(a.id) ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;
        if (terms.length > 0) {
          const nameHits = (id: string) => countMatchingTerms(searchIndex.get(id)?.name ?? '', terms);
          const nameDiff = nameHits(b.id) - nameHits(a.id);
          if (nameDiff !== 0) return nameDiff;
        }
        // Comps without enough ranked games never outrank trusted ones, whatever the sort column
        const lowDiff = (a.lowSample ? 1 : 0) - (b.lowSample ? 1 : 0);
        if (lowDiff !== 0) return lowDiff;
        if (effectiveSort === 'bagFit' && bag.length >= 2) {
          const fitA = bagFitMap.get(a.id);
          const fitB = bagFitMap.get(b.id);
          const scoreDiff = (fitB?.fitScore ?? 0) - (fitA?.fitScore ?? 0);
          if (Math.abs(scoreDiff) > 0.001) return scoreDiff;
          const bisDiff = (fitB?.bisHits ?? 0) - (fitA?.bisHits ?? 0);
          if (bisDiff !== 0) return bisDiff;
          return a.avgPlace - b.avgPlace;
        }
        if (effectiveSort === 'avgPlace') return a.avgPlace - b.avgPlace;
        if (effectiveSort === 'winRate') return b.winRate - a.winRate;
        if (effectiveSort === 'top4Rate') return b.top4Rate - a.top4Rate;
        if (effectiveSort === 'pickRate') return b.pickRate - a.pickRate;
        const tierOrder: Record<TierRank, number> = { S: 0, A: 1, B: 2, C: 3, D: 4 };
        return tierOrder[a.tier] - tierOrder[b.tier] || a.avgPlace - b.avgPlace;
      });
  }, [comps, deferredSearch, searchIndex, archetype, tierFilter, effectiveSort, bag.length, bagFitMap, pinnedIds]);

  const resetAllFilters = useCallback(() => {
    setSearch('');
    setArchetype('ALL');
    setTierFilter('ALL');
  }, []);

  const toggleExpand = useCallback((id: string) => {
    setExpandedId((prev) => {
      const next = prev === id ? null : id;
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        if (next) {
          url.searchParams.set('comp', next);
        } else {
          url.searchParams.delete('comp');
        }
        window.history.replaceState(
          window.history.state,
          '',
          `${url.pathname}${url.search}${url.hash}`
        );
      }
      return next;
    });
  }, []);

  const handleSelectPulseComp = useCallback(
    (compId: string) => {
      const isVisible = filteredComps.some((c) => c.id === compId);
      if (!isVisible) {
        resetAllFilters();
      }
      setExpandedId(compId);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const el = document.getElementById(`comp-row-${compId}`);
          el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        });
      });
    },
    [filteredComps, resetAllFilters]
  );

  const handleCopyRiotCode = useCallback(async (comp: MetaComp) => {
    const code = encodeRiotTeamCode(comp.units);
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Clipboard fallback ignored if blocked
    }
    setCopiedCodeId(comp.id);
    window.setTimeout(() => {
      setCopiedCodeId((prev) => (prev === comp.id ? null : prev));
    }, 1800);
  }, []);

  const handleShareCompLink = useCallback(
    async (comp: MetaComp) => {
      if (typeof window === 'undefined') return;
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'comps');
      url.searchParams.set('comp', comp.id);
      if (region && region !== 'VN2') {
        url.searchParams.set('region', region);
      }
      if (lang === 'en') {
        url.searchParams.set('lang', 'en');
      }
      const shareUrl = url.toString();
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
      try {
        await navigator.clipboard.writeText(shareUrl);
      } catch {
        // Ignore clipboard errors
      }
      setCopiedShareId(comp.id);
      window.setTimeout(() => {
        setCopiedShareId((prev) => (prev === comp.id ? null : prev));
      }, 2000);
    },
    [region, lang]
  );

  const openBuilderRef = React.useRef(onOpenInBuilder);
  openBuilderRef.current = onOpenInBuilder;
  const stableOpenInBuilder = useCallback((units: BoardUnit[], title?: string) => {
    openBuilderRef.current(units, title);
  }, []);


  const hasAnyExpanded = expandedId !== null;

  // Re-render once a minute so "Cập nhật N phút trước" stays current.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const updatedLabel = formatTimeAgo(syncStatus?.lastSyncAt, lang, nowTick);
  const patchNumber = (syncStatus?.patchLabel || tftData.patchLabel || '').match(/\d+\.\d+/)?.[0] ?? null;

  return (
    <div className="space-y-2.5 pb-12">
      {/* Page header: title + data freshness (what MetaTFT, tactics.tools, Mobalytics and Blitz all show) */}
      <header className="pt-1 pb-1">
        <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
          {tx('Best TFT Set {set} comps', 'Đội hình ĐTCL Mùa {set}', { set: tftData.setNumber })}
        </h1>
        <p className="text-[12px] text-[#9CA3AF] mt-1">
          {ACTIVE_SET.status === 'pbe' ? (
            // PBE comps come from global PBE games (all ranks), not the live region/rank sync,
            // so the live "updated N min ago · Challenger VN2" freshness would be misleading.
            <span className="text-[#F5A623]">
              {tx(
                'PBE preview (provisional): global PBE games, all ranks, no ranked matches yet',
                'Bản xem trước PBE (tạm): số liệu PBE toàn cầu, mọi rank, chưa có trận xếp hạng'
              )}
            </span>
          ) : (
            // Short freshness line only: the data source (servers, ranks) is not spelled out to users
            <>
              {patchNumber && (
                <>
                  {tx('Patch ', 'Bản ')}
                  <span className="font-mono-num">{patchNumber}</span>
                </>
              )}
              {updatedLabel && (
                <span className="text-[#848B98]">
                  {patchNumber ? ' · ' : ''}
                  {tx('Updated {ago}.', 'Cập nhật {ago}.', { ago: updatedLabel })}
                </span>
              )}
            </>
          )}
          {ACTIVE_SET.status === 'pbe' && patchNumber && (
            <>
              {' '}· {tx('patch', 'bản')} <span className="font-mono-num">{patchNumber}</span>
            </>
          )}
        </p>
      </header>

      {/* Top Meta Pulse Strip: no card frame (the comp list below is the one framed block); a hairline closes it */}
      <div className="border-b border-white/[0.08] pb-1.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 xl:divide-x divide-white/[0.08]">
          {metaPulseItems.map((item, idx) => {
            const { primaryCarry, carryChamp } = getCompCoreRoles(item.comp.units);
            const costColors = getCostColor(carryChamp?.cost ?? 4);
            const isSelected = expandedId === item.comp.id;
            const localized = getCompText(item.comp, lang);

            return (
              <div
                key={item.key}
                role="button"
                tabIndex={0}
                onClick={() => handleSelectPulseComp(item.comp.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelectPulseComp(item.comp.id);
                  }
                }}
                className={`px-3 py-2 text-left transition-colors cursor-pointer select-none ${
                  idx % 2 === 1 ? 'sm:border-l sm:border-white/[0.08] xl:border-l-0' : ''
                } ${idx >= 2 ? 'sm:border-t sm:border-white/[0.08] xl:border-t-0' : ''} ${
                  isSelected
                    ? 'bg-[#1F222B]'
                    : 'hover:bg-[#1F222B]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] text-[#9CA3AF] truncate">{item.label}</span>
                  <span
                    className={`text-[12px] font-mono-num font-semibold shrink-0 ${item.metricCls}`}
                  >
                    {item.metric}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 min-w-0">
                  {/* Carry portrait with the tier tile on its corner, so name and subline share one left edge */}
                  <div className="relative shrink-0">
                    {carryChamp ? (
                      <ChampionTooltipTrigger
                        champId={primaryCarry.champId}
                        stars={primaryCarry.stars}
                        items={primaryCarry.items}
                        luxElement={primaryCarry.luxElement}
                      >
                        <div
                          className="w-9 h-9 rounded-[6px] overflow-hidden bg-[#111318]"
                          style={{ border: `1.5px solid ${costColors.border}` }}
                        >
                          <img
                            src={carryChamp.tileIcon}
                            alt={locName(carryChamp)}
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </ChampionTooltipTrigger>
                    ) : (
                      <div className="w-9 h-9 rounded-[6px] bg-[#111318]" />
                    )}
                    <MetallicTierBadge
                      tier={item.comp.tier}
                      size="sm"
                      className="absolute -right-1.5 -bottom-1.5 ring-2 ring-[#181B22]"
                    />
                  </div>

                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="text-[13px] font-semibold text-[#F3F4F6] truncate">{localized.name}</div>
                    <div className="mt-0.5 text-[11px] text-[#8B919C] truncate">{item.sub}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Blitz-style filter bar: search · archetype · tier · style · sort · item bag */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TftSearchInput
            value={search}
            onChange={setSearch}
            aria-label={tx('Search comps', 'Tìm đội hình')}
            placeholder={tx('Search champion, trait, item…', 'Tìm tướng, tộc hệ, trang bị…')}
            wrapperClassName="flex-1 min-w-[180px] sm:flex-none sm:w-[260px]"
          />

          {/* Playstyle lives in the segmented row below (and in search: "slow roll 6"), so no second playstyle dropdown here */}
          <TftSelect<SortKey>
            ariaLabel={tx('Sort by', 'Sắp xếp theo')}
            value={effectiveSort}
            onChange={setSortBy}
            prefix={tx('Sort:', 'Xếp theo:')}
            menuMinWidth={180}
            options={[
              ...(bag.length >= 2
                ? [{ value: 'bagFit' as const, label: tx('Item bag fit', 'Độ hợp túi đồ') }]
                : []),
              { value: 'tier', label: t('comps.sort.tier') },
              { value: 'avgPlace', label: t('comps.sort.avgPlace') },
              { value: 'top4Rate', label: t('comps.sort.top4Rate') },
              { value: 'winRate', label: t('comps.sort.winRate') },
              { value: 'pickRate', label: t('comps.sort.pickRate') },
            ]}
          />

          <TftSelect<TierRank | 'ALL'>
            ariaLabel={tx('Tier', 'Bậc')}
            value={tierFilter}
            onChange={setTierFilter}
            prefix={tx('Tier:', 'Bậc:')}
            menuMinWidth={150}
            options={(['ALL', 'S', 'A', 'B', 'C', 'D'] as const).map((key) => ({
              value: key,
              textLabel: key,
              label: key === 'ALL' ? tx('All', 'Tất cả') : key,
              icon: key === 'ALL' ? undefined : <MetallicTierBadge tier={key} size="sm" />,
            }))}
          />

          {/* Item bag is a filter: one trigger in this row; its tray opens under the row */}
          <button
            type="button"
            aria-expanded={bagTrayVisible}
            aria-controls="comps-item-bag"
            onClick={() => setBagTrayOpen((v) => !v)}
            className={`h-[38px] px-3 rounded-[8px] border text-[13px] inline-flex items-center gap-2 cursor-pointer transition-colors ${
              bagTrayVisible
                ? 'bg-[#262A34] border-white/[0.16] text-[#F3F4F6]'
                : 'bg-[#181B22] border-white/[0.10] text-[#D1D5DB] hover:border-white/[0.22]'
            }`}
          >
            <span>{tx('Item bag', 'Túi mảnh đồ')}</span>
            <span className={`font-mono-num text-[12px] ${bag.length > 0 ? 'text-[#F5A623]' : 'text-[#8B919C]'}`}>
              {bag.length}/8
            </span>
            <ChevronGlyph direction={bagTrayVisible ? 'up' : 'down'} className="w-3.5 h-3.5 text-[#8B919C]" />
          </button>

          <TftSegmented<ArchetypeFilter>
            ariaLabel={tx('Archetype', 'Kiểu đội hình')}
            value={archetype}
            onChange={setArchetype}
            size="sm"
            options={[
              { value: 'ALL', label: `${t('comps.filter.all')} (${comps.length})` },
              { value: 'FAST', label: t('comps.filter.fast') },
              { value: 'REROLL', label: t('comps.filter.reroll') },
              { value: 'EMBLEM', label: t('comps.filter.emblem') },
              { value: 'EASY', label: t('comps.filter.easy') },
            ]}
          />

        </div>

        {bagTrayVisible && (
          <div id="comps-item-bag">
            <ItemBagOptimizer
              bag={bag}
              onAddComponent={handleAddComponent}
              onRemoveAt={handleRemoveBagSlot}
              onClearBag={handleClearBag}
              topMatchCount={positiveBagFitCount}
            />
          </div>
        )}
      </div>

      {/* Comp table: one container, row dividers, one sortable header. Dims while a deferred search re-filters. */}
      <div className={`transition-opacity duration-150 ${isFiltering ? 'opacity-60' : 'opacity-100'}`}>
        <div
          key={listVersion}
          className={`relative ${
            filteredComps.length > 0
              ? 'reveal-rows rounded-[10px] border border-white/[0.08] bg-[#181B22] overflow-hidden divide-y divide-white/[0.06]'
              : ''
          }`}
        >
          <FrameProgressBar active={liveLoading} label={tx('Loading live stats', 'Đang tải số liệu mới')} />
          {filteredComps.length > 0 && (
            <CompTableHeader sortBy={effectiveSort} onSort={setSortBy} />
          )}
          {filteredComps.length === 0 ? (
            // Empty result: plain text where the table would be, no frame around it
            <div>
              <TacticalStateView
                variant="empty-search"
                title={
                  search.trim()
                    ? tx('No comp matches “{q}”', 'Không có đội hình nào khớp “{q}”', { q: search.trim() })
                    : tx('No comp matches these filters', 'Không có đội hình nào khớp bộ lọc')
                }
                subtitle={tx(
                  'Try clearing search keywords or switching Tier / Playstyle filters.',
                  'Thử xóa từ khóa tìm kiếm hoặc đặt lại bộ lọc Bậc / Lối chơi.'
                )}
                actionLabel={tx('Reset filters', 'Đặt lại bộ lọc')}
                onAction={resetAllFilters}
              />
            </div>
          ) : (
            filteredComps.map((comp) => (
              <CompLedgerRow
                key={comp.id}
                comp={comp}
                lang={lang}
                region={region}
                bagFit={bag.length >= 2 ? bagFitMap.get(comp.id) : undefined}
                expanded={expandedId === comp.id}
                hasAnyExpanded={hasAnyExpanded}
                isCodeCopied={copiedCodeId === comp.id}
                isShareCopied={copiedShareId === comp.id}
                onToggle={toggleExpand}
                onCopyCode={handleCopyRiotCode}
                onShareLink={handleShareCompLink}
                isPinned={pinnedIds.includes(comp.id)}
                onTogglePin={togglePin}
                onOpenInBuilder={stableOpenInBuilder}
              />
            ))
          )}
        </div>
      </div>

    </div>
  );
};

/* ==================== COLLAPSIBLE ~72PX COMP ROW & 4-TAB DRAWER ==================== */

interface CompLedgerRowProps {
  comp: MetaComp;
  lang: Language;
  region: StatsRegion;
  bagFit?: CompBagFit;
  expanded: boolean;
  hasAnyExpanded: boolean;
  isCodeCopied: boolean;
  isShareCopied: boolean;
  onToggle: (id: string) => void;
  onCopyCode: (comp: MetaComp) => void;
  onShareLink: (comp: MetaComp) => void;
  isPinned: boolean;
  onTogglePin: (id: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
}

/** Shared column layout so the table header and every comp row line up. */
// Name/traits column takes the slack, units get a fixed 468px (fits 10 tiles + divider), stats stay auto.
// The full table needs ~1150px (240 + 468 + 388 + gaps + padding), so it starts at xl (1280px).
// From lg (1024px) name and units share a line and the stat strip spans below; under lg each row
// stacks: name, units, stats.
const COMP_ROW_GRID =
  'grid grid-cols-1 lg:grid-cols-[minmax(240px,1fr)_468px] xl:grid-cols-[minmax(240px,1fr)_468px_auto] items-center gap-x-4 gap-y-2';
const COMP_KPI_COLS = 'grid-cols-4 gap-x-3 sm:gap-x-4 xl:grid-cols-[repeat(4,52px)] xl:gap-x-2';
const COMP_ACTIONS_W = 'xl:w-[140px]';

const COMP_SORT_COLUMNS: ReadonlyArray<{ key: SortKey; label: () => string }> = [
  { key: 'avgPlace', label: () => tx('Avg', 'TB') },
  { key: 'pickRate', label: () => tx('Pick', 'TL chọn') },
  { key: 'winRate', label: () => tx('Win', 'Hạng 1') },
  { key: 'top4Rate', label: () => 'Top 4' },
];

/** Column header for the comp table; stat headers sort the list (desktop only). */
const CompTableHeader: React.FC<{ sortBy: SortKey; onSort: (key: SortKey) => void }> = ({ sortBy, onSort }) => (
  <div className={`hidden xl:grid px-3 h-9 ${COMP_ROW_GRID} text-[11px] text-[#8B919C]`}>
    <span>{tx('Comp', 'Đội hình')}</span>
    <span>{tx('Units', 'Tướng')}</span>
    <div className="flex items-center gap-4">
      <div className={`grid ${COMP_KPI_COLS}`}>
        {COMP_SORT_COLUMNS.map((col) => {
          const active = sortBy === col.key;
          return (
            <button
              key={col.key}
              type="button"
              onClick={() => onSort(col.key)}
              aria-pressed={active}
              className={`h-9 text-right whitespace-nowrap cursor-pointer transition-colors outline-none focus-visible:text-white ${
                active ? 'text-[#F3F4F6] font-semibold' : 'hover:text-[#C9CDD4]'
              }`}
            >
              {col.label()}
              {active && <span aria-hidden="true" className="ml-0.5">↓</span>}
            </button>
          );
        })}
      </div>
      <span className={COMP_ACTIONS_W} aria-hidden="true" />
    </div>
  </div>
);

const CompLedgerRowComponent: React.FC<CompLedgerRowProps> = ({
  comp,
  lang,
  region,
  bagFit,
  expanded,
  hasAnyExpanded,
  isCodeCopied,
  isShareCopied,
  onToggle,
  onCopyCode,
  onShareLink,
  isPinned,
  onTogglePin,
  onOpenInBuilder,
}) => {
  const { t, locName, locDesc } = useLanguage();
  const [activeTab, setActiveTab] = useState<DrawerTab>('quickstart');
  const [boardPhase, setBoardPhase] = useState<'late' | 'early'>('late');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [mirrored, setMirrored] = useState(false);

  const localized = useMemo(() => getCompText(comp, lang), [comp, lang]);
  const compGoldCost = useMemo(() => calculateBoardGoldCost(comp.units), [comp.units]);
  const coreRoles = useMemo(() => getCompCoreRoles(comp.units), [comp.units]);
  const synergies = useMemo(() => calculateSynergies(comp.units), [comp.units]);
  const activeSynergies = useMemo(
    () => synergies.filter((s) => s.style > 0),
    [synergies]
  );

  const sortedUnits = useMemo(
    () =>
      [...comp.units].sort((a, b) => {
        const isCarryA = a.champId === coreRoles.primaryCarry?.champId ? 1 : 0;
        const isCarryB = b.champId === coreRoles.primaryCarry?.champId ? 1 : 0;
        if (isCarryA !== isCarryB) return isCarryB - isCarryA;
        const ca = champById.get(a.champId)?.cost ?? 1;
        const cb = champById.get(b.champId)?.cost ?? 1;
        return b.items.length - a.items.length || cb - ca;
      }),
    [comp.units, coreRoles.primaryCarry]
  );

  // Lazy-computed drawer data so collapsed rows render in ~0ms
  const earlyBoardUnits = useMemo<BoardUnit[]>(() => {
    if (!expanded) return [];
    let fCol = 2;
    let bCol = 6;
    const carryItems = coreRoles.primaryCarry?.items.slice(0, 2) ?? [];
    let assignedItems = false;

    return comp.earlyUnits.map((cid) => {
      const ch = champById.get(cid);
      const isRanged = (ch?.stats.range ?? 1) >= 3;
      const row = isRanged ? 3 : 0;
      const col = isRanged ? Math.max(0, bCol--) : Math.min(6, fCol++);
      const items = !assignedItems && isRanged && carryItems.length > 0 ? carryItems : [];
      if (items.length > 0) assignedItems = true;
      return {
        champId: cid,
        row,
        col,
        stars: 2,
        items,
      };
    });
  }, [expanded, comp.earlyUnits, coreRoles.primaryCarry]);

  const displayedBoard = useMemo(() => {
    if (!expanded) return comp.units;
    const base = boardPhase === 'early' ? earlyBoardUnits : comp.units;
    return mirrored ? mirrorBoardUnits(base) : base;
  }, [expanded, boardPhase, earlyBoardUnits, comp.units, mirrored]);

  const displayedHeatmap = useMemo(() => {
    if (!expanded) return [];
    const base: HexHeatPoint[] = hasObservedSample(comp) ? comp.hexHeatmap ?? [] : [];
    if (!mirrored) return base;
    return base.map((pt) => ({
      ...pt,
      col: Math.max(0, Math.min(6, 6 - pt.col)),
    }));
  }, [expanded, comp, mirrored]);

  const positioningTip = useMemo(
    () =>
      expanded && coreRoles.primaryCarry
        ? buildPositioningTip(
            comp,
            coreRoles.primaryCarry,
            lang,
            coreRoles.carryChamp,
            coreRoles.tankChamp
          )
        : null,
    [expanded, comp, coreRoles, lang]
  );

  const lv9CapUnits = useMemo(
    () => (expanded ? suggestLv9CapUnits(comp, synergies, lang) : []),
    [expanded, comp, synergies, lang]
  );

  const carryBisCombos = useMemo(
    () =>
      expanded && coreRoles.primaryCarry
        ? buildUnitBisCombos(comp, coreRoles.primaryCarry)
        : [],
    [expanded, comp, coreRoles.primaryCarry]
  );

  const tankBisCombos = useMemo(
    () =>
      expanded && coreRoles.primaryTank
        ? buildUnitBisCombos(comp, coreRoles.primaryTank)
        : [],
    [expanded, comp, coreRoles.primaryTank]
  );

  const itemDeltaRows = useMemo(
    () => (expanded ? buildCompItemDeltas(comp) : []),
    [expanded, comp]
  );

  const hasStarRates = hasObservedSample(comp) && Object.keys(comp.starRates ?? {}).length > 0;

  const carryAltItems = useMemo(
    () =>
      expanded && coreRoles.primaryCarry
        ? suggestCarryAltItems(coreRoles.primaryCarry, coreRoles.carryChamp, 4)
        : [],
    [expanded, coreRoles.primaryCarry, coreRoles.carryChamp]
  );

  const tankAltItems = useMemo(
    () =>
      expanded && coreRoles.primaryTank ? suggestTankAltItems(coreRoles.primaryTank, 4) : [],
    [expanded, coreRoles.primaryTank]
  );

  const timings = useMemo(
    () => (expanded ? getLevelTimings(comp.playstyle) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [expanded, comp.playstyle, lang]
  );

  const recommendedAugments = useMemo(
    () => (expanded ? getRecommendedAugmentsByTier(comp) : []),
    [expanded, comp]
  );

  const recommendedWisps = useMemo(
    () => (expanded ? getRecommendedWisps(comp) : []),
    [expanded, comp]
  );

  const bagCraftableSet = useMemo(
    () => new Set((bagFit?.craftableItems ?? []).map((i) => i.apiName)),
    [bagFit]
  );

  const ogCardUrl = useMemo(
    () =>
      expanded
        ? buildOgImageUrl({
            compId: comp.id,
            title: localized.name,
            tier: comp.tier,
            avgPlace: comp.avgPlace,
            winRate: comp.winRate,
            top4Rate: comp.top4Rate,
            region,
          })
        : '',
    [expanded, comp, localized.name, region]
  );

  const avgPlaceColor = comp.avgPlace <= 4.15 ? '#2DD4BF' : '#E5E7EB';
  const carrySplash = splashThumb(coreRoles.carryChamp);

  // Blitz groups the lineup into Core ("Trấn Phái") and Flex ("Linh Hoạt") units.
  const { coreUnits, flexUnits } = useMemo(() => {
    const isCore = (u: BoardUnit) =>
      u.items.length > 0 ||
      u.stars === 3 ||
      u.champId === coreRoles.primaryCarry?.champId ||
      u.champId === coreRoles.primaryTank?.champId;
    const core = sortedUnits.filter(isCore);
    const flex = sortedUnits.filter((u) => !isCore(u));
    return core.length === 0 ? { coreUnits: sortedUnits, flexUnits: [] } : { coreUnits: core, flexUnits: flex };
  }, [sortedUnits, coreRoles.primaryCarry, coreRoles.primaryTank]);


  const squareBtn =
    'touch-hit w-8 h-8 rounded-[8px] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors duration-150 outline-none focus-visible:bg-white/[0.08]';
  const squareIdle = 'text-[#8B919C] hover:bg-white/[0.06] hover:text-white';

  return (
    <article
      id={`comp-row-${comp.id}`}
      // Open comp: lighter surface + full amber ring. While one comp is open the others dim (hover restores)
      className={`relative overflow-hidden transition-[background-color,opacity] duration-200 ${
        expanded
          ? 'bg-[#20242D] rounded-[10px]'
          : `hover:bg-white/[0.02] ${hasAnyExpanded ? 'opacity-40 hover:opacity-100' : ''}`
      }`}
    >
      {/* Focus ring drawn as a top overlay so the drawer's own surfaces can't paint over its lower edge */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-30 rounded-[10px] border border-[#F5A623]/70 transition-opacity duration-200 ${
          expanded ? 'opacity-100' : 'opacity-0'
        }`}
      />
      {/* Faded carry splash art on the right, masked from transparent (left) to ~22% (right) */}
      {carrySplash && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-[46%] max-h-[120px] overflow-hidden">
          <img
            src={carrySplash}
            alt=""
            loading="lazy"
            decoding="async"
            onError={splashFallback(coreRoles.carryChamp?.splashIcon)}
            className="w-full h-full object-cover object-[center_20%] opacity-[0.13]"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
            }}
          />
        </div>
      )}

      {/* Single-row header (click / Enter / Space toggles the body) */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        aria-controls={`comp-body-${comp.id}`}
        onClick={() => onToggle(comp.id)}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle(comp.id);
          }
        }}
        className={`relative px-3 py-2 ${COMP_ROW_GRID} cursor-pointer outline-none focus-visible:bg-white/[0.03]`}
      >
        {/* Tier · name · traits · playstyle */}
        <div className="flex items-center gap-2.5 min-w-0">
          <MetallicTierBadge tier={comp.tier} size="xl" className="shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-[#F3F4F6] leading-tight truncate" title={localized.name}>
              {localized.name}
            </h2>
            {/* One line of trait crests; extras collapse into "+N" */}
            <div className="flex flex-nowrap items-center gap-x-2.5 mt-1.5 min-w-0 overflow-hidden">
              {/* Up to 6 crests; with more, show 5 and keep room for the "+N" so it never clips */}
              {activeSynergies.slice(0, activeSynergies.length > 6 ? 5 : 6).map((syn) => (
                <TraitBadge key={syn.trait.apiName} activeTrait={syn} mini className="shrink-0" />
              ))}
              {activeSynergies.length > 6 && (
                <span className="shrink-0 text-[12px] text-[#8B919C] font-mono-num">+{activeSynergies.length - 5}</span>
              )}
            </div>
            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-[#8B919C] whitespace-nowrap">
              {/* Playstyle as a solid badge: Fast (level up) amber, Slow Roll (reroll) teal */}
              <span
                className={`inline-flex items-center h-5 px-1.5 rounded-[4px] text-[11px] font-semibold ${
                  comp.playstyle.startsWith('Fast')
                    ? 'bg-[#F5A623]/[0.16] text-[#F5C451]'
                    : 'bg-[#2DD4BF]/[0.14] text-[#5EEAD4]'
                }`}
              >
                {comp.playstyle}
              </span>
              <span
                className="inline-flex items-center gap-1 font-mono-num text-[#F5C451]"
                title={tx('Total board cost: {cost} gold', 'Tổng giá đội hình: {cost} vàng', { cost: compGoldCost })}
              >
                <TftGoldStackIcon className="w-3.5 h-3.5" />
                {compGoldCost}
              </span>
              {bagFit && bagFit.craftableItems.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-[#10B981]">
                    {bagFit.bisHits > 0
                      ? tx('{n} BiS craftable', 'Ghép được {n} đồ chuẩn', { n: bagFit.bisHits })
                      : tx('{n} flex slam', 'Ghép được {n} đồ tạm', { n: bagFit.flexHits })}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Lineup: Core | Flex */}
        <div className="flex items-end gap-4 overflow-x-auto xl:overflow-visible min-w-0">
          {/* Labeled groups: "Core" / "Flex" with a hairline, like the in-game planner */}
          <div className="shrink-0">
            <div className="flex items-center gap-2 mb-0.5 text-[11px] text-[#8B919C]">
              {tx('Core', 'Cốt lõi')}
              <span aria-hidden="true" className="flex-1 h-px bg-white/[0.08]" />
            </div>
          <div className="flex items-end gap-1 shrink-0">
            {coreUnits.map((u) => (
              <ChampPortrait
                key={`${u.champId}-${u.row}-${u.col}`}
                champId={u.champId}
                stars={u.stars}
                items={u.items}
                luxElement={u.luxElement}
                size="sm9"
                showName
                className="shrink-0"
              />
            ))}
          </div>
          </div>
          {flexUnits.length > 0 && (
            <div className="shrink-0">
            <div className="flex items-center gap-2 mb-0.5 text-[11px] text-[#8B919C]">
              {tx('Flex', 'Linh hoạt')}
              <span aria-hidden="true" className="flex-1 h-px bg-white/[0.08]" />
            </div>
            <div className="flex items-end gap-1 shrink-0">
              {flexUnits.map((u) => (
                <ChampPortrait
                  key={`${u.champId}-${u.row}-${u.col}`}
                  champId={u.champId}
                  stars={u.stars}
                  items={u.items}
                  luxElement={u.luxElement}
                  size="sm9"
                  showName
                  className="shrink-0 opacity-80"
                />
              ))}
            </div>
            </div>
          )}
        </div>

        {/* KPIs + actions (spans the row on lg, its own column on xl). The stats keep their natural
            width; on narrow phones the action buttons wrap to their own line instead of squeezing
            the numbers into each other. */}
        <div className="flex flex-wrap items-center justify-between xl:justify-end gap-x-4 gap-y-2 lg:col-span-2 xl:col-span-1">
          <dl className={`grid shrink-0 ${COMP_KPI_COLS} font-mono-num`}>
            {[
              { k: tx('Avg', 'TB'), v: comp.avgPlace.toFixed(2), color: avgPlaceColor, bold: true },
              { k: tx('Pick', 'TL chọn'), v: `${comp.pickRate.toFixed(1)}%` },
              { k: tx('Win', 'Hạng 1'), v: `${comp.winRate.toFixed(1)}%` },
              { k: 'Top 4', v: `${comp.top4Rate.toFixed(1)}%` },
            ].map((m) => (
              <div key={m.k} className="xl:text-right">
                <dt className="text-[10px] text-[#8B919C] font-sans whitespace-nowrap xl:sr-only">{m.k}</dt>
                <dd
                  className={`text-[14px] leading-tight ${m.bold ? 'font-bold' : 'font-semibold text-[#E5E7EB]'}`}
                  style={m.color ? { color: m.color } : undefined}
                >
                  {m.v}
                </dd>
              </div>
            ))}
          </dl>

          <div className={`flex items-center justify-end gap-1 max-xl:pointer-coarse:gap-3 ml-auto ${COMP_ACTIONS_W}`} onClick={(e) => e.stopPropagation()}>
            {/* Copy the Team Planner code: paste it in game (Team Planner → paste) */}
            <HintTooltip
              label={isCodeCopied ? tx('Code copied', 'Đã chép mã') : tx('Copy game code', 'Chép mã game')}
              description={tx(
                'In TFT, open Team Planner and paste the code to load this comp.',
                'Trong game, mở Team Planner và dán mã để nạp đội hình này.'
              )}
            >
              <button
                type="button"
                onClick={() => onCopyCode(comp)}
                aria-label={tx('Copy Team Planner code', 'Chép mã đội hình để dán vào game')}
                className={`${squareBtn} ${isCodeCopied ? 'text-[#10B981]' : squareIdle}`}
              >
                {isCodeCopied ? <CheckGlyph className="w-4 h-4" /> : <CopyCodeGlyph className="w-4 h-4" />}
              </button>
            </HintTooltip>
            <HintTooltip
              label={isShareCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
              description={tx('A link straight to this comp, to share with friends.', 'Link mở thẳng đội hình này, để gửi cho bạn bè.')}
            >
              <button
                type="button"
                onClick={() => onShareLink(comp)}
                aria-label={tx('Copy link', 'Chép link')}
                className={`${squareBtn} ${isShareCopied ? 'text-[#10B981]' : squareIdle}`}
              >
                {isShareCopied ? <CheckGlyph className="w-4 h-4" /> : <LinkGlyph className="w-4 h-4" />}
              </button>
            </HintTooltip>
            <HintTooltip
              label={isPinned ? tx('Unpin', 'Bỏ ghim') : tx('Pin to top', 'Ghim lên đầu')}
              description={tx('Pinned comps stay at the top of the list.', 'Đội hình đã ghim luôn nằm đầu danh sách.')}
            >
              <button
                type="button"
                aria-pressed={isPinned}
                onClick={() => onTogglePin(comp.id)}
                aria-label={isPinned ? tx('Unpin', 'Bỏ ghim') : tx('Pin to top', 'Ghim lên đầu')}
                className={`${squareBtn} ${isPinned ? 'text-[#F5A623] hover:bg-white/[0.06]' : squareIdle}`}
              >
                <PinGlyph className="w-4 h-4" filled={isPinned} />
              </button>
            </HintTooltip>
            <button
              type="button"
              onClick={() => onToggle(comp.id)}
              aria-label={expanded ? t('comps.action.collapse') : t('comps.action.expand')}
              aria-expanded={expanded}
              className={`${squareBtn} ${squareIdle}`}
            >
              <ChevronGlyph
                direction="down"
                className={`w-3.5 h-3.5 transition-transform duration-200 ease-out ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Multi-Tab Expanded Tactical Drawer (Smooth 60fps Framer Motion) */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            // Opacity/transform only: animating height reflows every card below on each frame.
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            id={`comp-body-${comp.id}`}
            className="relative border-t border-white/[0.06]"
          >
            {/* Tactical Drawer Sub-Tab Header */}
            <div className="px-3 pt-1.5 flex flex-wrap items-end justify-between gap-2">
              <div role="tablist" className="flex items-end gap-0.5 min-w-0 max-w-full scroll-row">
                {(
                  [
                    ['quickstart', tx('Quick start', 'Bắt đầu nhanh')],
                    ['bis', tx('Items', 'Trang bị')],
                    ['board', tx('Positioning', 'Bàn cờ & heatmap')],
                    ['economy', tx('Economy', 'Tiêu vàng')],
                    ['augments', tx('Augments', 'Lõi & Bùa')],
                  ] as const
                ).map(([tabKey, tabLabel]) => (
                  <button
                    key={tabKey}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tabKey}
                    onClick={() => setActiveTab(tabKey)}
                    className={`relative h-8 px-3 rounded-t-[8px] text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      activeTab === tabKey ? 'text-white' : 'text-[#8B919C] hover:text-[#E5E7EB]'
                    }`}
                  >
                    {activeTab === tabKey && (
                      <motion.span
                        layoutId={`drawer-tab-${comp.id}`}
                        transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
                        className="absolute inset-0 rounded-t-[8px] bg-[#171A20]"
                      />
                    )}
                    <span className="relative z-10">{tabLabel}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pb-1.5">
                <EntityLink
                  kind="comp"
                  id={comp.id}
                  className="h-7 px-2.5 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] text-[11px] font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <CompGuideGlyph className="w-3 h-3 shrink-0 text-[#9CA3AF]" />
                  <span>{tx('Full guide', 'Hướng dẫn chi tiết')}</span>
                </EntityLink>

                <button
                  type="button"
                  onClick={() => onShareLink(comp)}
                  className="h-7 px-2.5 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] text-[11px] font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  {isShareCopied ? (
                    <CheckGlyph className="w-3 h-3 text-[#10B981] shrink-0" />
                  ) : (
                    <LinkGlyph className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                  )}
                  <span>
                    {isShareCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenInBuilder(displayedBoard, localized.name)}
                  className="h-7 px-3 rounded-[6px] bg-[#D4A853] hover:bg-[#E5BE6E] text-[#111318] text-xs font-bold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalBoardGlyph className="w-3 h-3 shrink-0" />
                  <span>{t('comps.action.openBuilder')}</span>
                </button>
              </div>
            </div>

            {/* Drawer tab body */}
            {/* Tab body on the same surface as the active tab; content eases up a few px on switch */}
            <motion.div
              key={activeTab}
              className="bg-[#171A20]"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* TAB 0: BLITZ-STYLE QUICK START (2-column 47/53) */}
              {activeTab === 'quickstart' && (
                <div>
                  <CompQuickStartPanel
                    comp={comp}
                    lang={lang}
                    earlyBoard={earlyBoardUnits}
                    capUnits={lv9CapUnits}
                    timings={timings}
                    primaryCarryId={coreRoles.primaryCarry?.champId}
                    primaryTankId={coreRoles.primaryTank?.champId}
                  />
                </div>
              )}

              {/* TAB 1: 4x7 BOARD, HEATMAP & LV9 CAP */}
              {activeTab === 'board' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.08]">
                  <div className="lg:col-span-7 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center border border-white/[0.08] rounded-[6px] overflow-hidden bg-[#111318]">
                        <button
                          type="button"
                          onClick={() => setBoardPhase('late')}
                          className={`px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                            boardPhase === 'late'
                              ? 'bg-[#D4A853] text-[#111318]'
                              : 'text-[#8B93A5] hover:text-white'
                          }`}
                        >
                          {tx('Final Board ({n})', 'Đội hình cuối ({n})', { n: comp.units.length })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setBoardPhase('early')}
                          className={`px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border-l border-white/[0.08] ${
                            boardPhase === 'early'
                              ? 'bg-[#38BDF8] text-[#111318]'
                              : 'text-[#8B93A5] hover:text-white'
                          }`}
                        >
                          {tx('Stage 2–3 Opener', 'Giữ máu Stage 2–3')}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {displayedHeatmap.length > 0 && (
                          <button
                            type="button"
                            disabled={boardPhase !== 'late'}
                            onClick={() => setShowHeatmap((v) => !v)}
                            className={`h-7 px-2.5 rounded-[6px] border text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                              showHeatmap && boardPhase === 'late'
                                ? 'bg-white/[0.10] text-white border-transparent'
                                : 'hover:bg-white/[0.06] text-[#CBD5E1] border-transparent'
                            }`}
                          >
                            <HeatmapGridGlyph className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {showHeatmap && boardPhase === 'late'
                                ? tx('Heatmap: ON', 'Heatmap vị trí: BẬT')
                                : tx('Position heatmap', 'Heatmap vị trí')}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setMirrored((v) => !v)}
                          className={`h-7 px-2.5 rounded-[6px] border text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 cursor-pointer ${
                            mirrored
                              ? 'bg-white/[0.10] text-white border-transparent'
                              : 'hover:bg-white/[0.06] text-[#CBD5E1] border-transparent'
                          }`}
                        >
                          <MirrorHorizGlyph className="w-3.5 h-3.5 shrink-0" />
                          <span>{tx('Mirror', 'Lật góc')}</span>
                        </button>
                        </div>
                      </div>

                      {showHeatmap && boardPhase === 'late' && displayedHeatmap.length > 0 && (
                        <div className="px-2.5 py-1.5 rounded-[6px] bg-[#111318] border border-[#10B981]/35 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num text-[#CBD5E1]">
                          <span className="font-semibold text-[#10B981]">
                            {tx('Heatmap Legend: % hex frequency · #Avg Place', 'Chú giải Heatmap: % tỉ lệ đặt ô · #Hạng TB')}
                          </span>
                          <span className="inline-flex items-center gap-2.5">
                            <span className="inline-flex items-center gap-1 text-[#6EE7B7]">
                              <span className="w-2 h-2 rounded-[2px] bg-[#10B981]" />
                              {tx('Green ≤4.1', 'Xanh ≤4.1')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#7DD3FC]">
                              <span className="w-2 h-2 rounded-[2px] bg-[#38BDF8]" />
                              {tx('Blue ≤4.4', 'Lam ≤4.4')}
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#FDE68A]">
                              <span className="w-2 h-2 rounded-[2px] bg-[#F59E0B]" />
                              {tx('Amber >4.4', 'Vàng >4.4')}
                            </span>
                          </span>
                        </div>
                      )}

                      <div className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-2.5 overflow-x-auto flex justify-center">
                        <HexBoard
                          units={displayedBoard}
                          heatmap={displayedHeatmap}
                          showHeatmap={showHeatmap && boardPhase === 'late' && displayedHeatmap.length > 0}
                          compact={false}
                        />
                      </div>

                      {positioningTip && (
                        <div className="bg-[#111318] border border-white/[0.08] border-l-2 border-l-[#D4A853] rounded-[6px] px-3 py-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-0.5">
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#D4A853]">
                              <TftStatRangeIcon className="w-3.5 h-3.5" />
                              <span>
                                {tx('Positioning', 'Lưu ý xếp vị trí')}
                              </span>
                            </span>
                            <span className="text-[10px] font-mono-num font-semibold text-[#8B93A5]">
                              {positioningTip.badge}
                            </span>
                          </div>
                          <p className="text-xs text-[#CBD5E1] leading-relaxed">
                            {positioningTip.text}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="lg:col-span-5 divide-y divide-white/[0.08] border-t lg:border-t-0 border-white/[0.08]">
                      {/* Active Trait Synergies */}
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#8B93A5] mb-2">
                          {t('builder.synergies')} ({activeSynergies.length})
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {activeSynergies.map((syn) => (
                            <TraitBadge key={syn.trait.apiName} activeTrait={syn} />
                          ))}
                        </div>
                      </div>

                      {/* Early Opener Units & Stage 2-3 Item Holders */}
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#8B93A5] mb-2">
                          {tx('Stage 2–3 opener & item holders', 'Khung đầu trận & Tướng giữ đồ Stage 2–3')}
                        </div>
                        <div className="flex flex-wrap items-start gap-3">
                          {comp.earlyUnits.map((cid, idx) => {
                            const earlyChamp = champById.get(cid);
                            return (
                              <div key={cid} className="flex flex-col items-center w-[64px]">
                                <ChampPortrait
                                  champId={cid}
                                  stars={2}
                                  items={
                                    idx === 0 && coreRoles.primaryCarry
                                      ? coreRoles.primaryCarry.items.slice(0, 2)
                                      : []
                                  }
                                  size="sm"
                                />
                                {earlyChamp && (
                                  <span
                                    className="mt-1 text-[10px] font-medium text-[#CBD5E1] truncate max-w-[64px] text-center leading-tight"
                                    title={locName(earlyChamp)}
                                  >
                                    {locName(earlyChamp)}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* Level 9 Cap Unit Recommendations */}
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#D4A853] mb-2">
                          {t('comps.drawer.lv9Cap')}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {lv9CapUnits.map(({ champ, sharedTrait }) => (
                            <div
                              key={champ.apiName}
                              className="bg-[#111318] border border-white/[0.08] rounded-[6px] p-2 flex items-center gap-2 min-w-0"
                            >
                              <ChampPortrait
                                champId={champ.apiName}
                                size="xs"
                                className="shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <div
                                  className="text-xs font-bold text-white truncate max-w-[96px]"
                                  title={locName(champ)}
                                >
                                  {locName(champ)}
                                </div>
                                {sharedTrait && (
                                  <div
                                    className="text-[10px] font-mono-num text-[#D4A853] truncate max-w-[96px]"
                                    title={`+${sharedTrait}`}
                                  >
                                    +{sharedTrait}
                                  </div>
                                )}
                                <div
                                  className="text-[10px] font-mono-num"
                                  style={{ color: getPlaceTextColor(champ.avgPlace) }}
                                >
                                  {champ.avgPlace.toFixed(2)}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 2: BiS COMBOS, ITEM DELTAS & STAR RATES */}
                {activeTab === 'bis' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.08]">
                    {/* Left 7 Cols: Carry & Tank 3-Item BiS Combos + Flex Slams */}
                    <div className={`${hasStarRates ? 'lg:col-span-7' : 'lg:col-span-12'} divide-y divide-white/[0.08]`}>
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#D4A853] mb-3">
                          {t('comps.drawer.bis')}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Primary Carry BiS Trios */}
                          {coreRoles.primaryCarry &&
                            coreRoles.carryChamp &&
                            (carryBisCombos.length > 0 ||
                              resolveKnownItemIds(coreRoles.primaryCarry.items).length > 0) && (
                            <div className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-3">
                              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/[0.08]">
                                <div className="flex items-center gap-2 min-w-0">
                                  <ChampPortrait
                                    champId={coreRoles.primaryCarry.champId}
                                    stars={coreRoles.primaryCarry.stars}
                                    size="xs"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">
                                      {locName(coreRoles.carryChamp)}
                                    </div>
                                    <div className="text-[10px] text-[#D4A853] font-semibold">
                                      {tx('Primary carry BiS', 'Chủ lực chính')}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                {carryBisCombos.length === 0 && (
                                  <GuideComboRow items={coreRoles.primaryCarry.items} />
                                )}
                                {carryBisCombos.map((combo, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] bg-[#181B22] border border-white/[0.08]"
                                  >
                                    <div className="flex items-center gap-1">
                                      {combo.items.map((iid, i) => (
                                        <ItemIcon
                                          key={`${iid}-${i}`}
                                          itemId={iid}
                                          size="xs"
                                          className={
                                            bagCraftableSet.has(resolveCanonicalItemId(iid))
                                              ? 'ring-1 ring-[#10B981]'
                                              : ''
                                          }
                                        />
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-2 font-mono-num text-right shrink-0">
                                      <span
                                        className="text-[11px] font-bold"
                                        style={{
                                          color:
                                            combo.placeDelta > 0
                                              ? '#CBD5E1'
                                              : getPlaceTextColor(combo.avgPlace),
                                        }}
                                      >
                                        {combo.avgPlace.toFixed(2)}
                                      </span>
                                      <span
                                        className="text-[11px] font-bold"
                                        style={{ color: getDeltaTextColor(combo.placeDelta) }}
                                      >
                                        <PlaceDelta delta={combo.placeDelta} />
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Primary Tank BiS Trios */}
                          {coreRoles.primaryTank &&
                            coreRoles.tankChamp &&
                            (tankBisCombos.length > 0 ||
                              resolveKnownItemIds(coreRoles.primaryTank.items).length > 0) && (
                            <div className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-3">
                              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/[0.08]">
                                <div className="flex items-center gap-2 min-w-0">
                                  <ChampPortrait
                                    champId={coreRoles.primaryTank.champId}
                                    stars={coreRoles.primaryTank.stars}
                                    size="xs"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-white truncate">
                                      {locName(coreRoles.tankChamp)}
                                    </div>
                                    <div className="text-[10px] text-[#38BDF8] font-semibold">
                                      {tx('Primary tank BiS', 'Chống chịu chính')}
                                    </div>
                                  </div>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                {tankBisCombos.length === 0 && (
                                  <GuideComboRow items={coreRoles.primaryTank.items} />
                                )}
                                {tankBisCombos.map((combo, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[6px] bg-[#181B22] border border-white/[0.08]"
                                  >
                                    <div className="flex items-center gap-1">
                                      {combo.items.map((iid, i) => (
                                        <ItemIcon
                                          key={`${iid}-${i}`}
                                          itemId={iid}
                                          size="xs"
                                          className={
                                            bagCraftableSet.has(resolveCanonicalItemId(iid))
                                              ? 'ring-1 ring-[#10B981]'
                                              : ''
                                          }
                                        />
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-2 font-mono-num text-right shrink-0">
                                      <span
                                        className="text-[11px] font-bold"
                                        style={{
                                          color:
                                            combo.placeDelta > 0
                                              ? '#CBD5E1'
                                              : getPlaceTextColor(combo.avgPlace),
                                        }}
                                      >
                                        {combo.avgPlace.toFixed(2)}
                                      </span>
                                      <span
                                        className="text-[11px] font-bold"
                                        style={{ color: getDeltaTextColor(combo.placeDelta) }}
                                      >
                                        <PlaceDelta delta={combo.placeDelta} />
                                      </span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Individual Item Place Deltas + Flex Slam Alternatives */}
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                        {itemDeltaRows.length > 0 && (
                          <div>
                            <div className="text-[11px] font-bold text-[#8B93A5] mb-2">
                              {tx('Placement change per item', 'Chênh lệch hạng theo trang bị')}
                            </div>
                            <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-[6px] bg-[#111318]">
                              {itemDeltaRows.slice(0, 5).map((row) => {
                                const item = itemById.get(row.itemId);
                                if (!item) return null;
                                return (
                                  <div
                                    key={row.itemId}
                                    className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <ItemIcon itemId={item.apiName} size="xs" />
                                      <span className="text-[#E4E7EC] font-medium truncate">
                                        {locName(item)}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2.5 font-mono-num shrink-0">
                                      <span
                                        className="text-[11px]"
                                        style={{
                                          color:
                                            row.placeDelta > 0
                                              ? '#CBD5E1'
                                              : getPlaceTextColor(row.avgPlace),
                                        }}
                                      >
                                        {row.avgPlace.toFixed(2)}
                                      </span>
                                      <span
                                        className="text-[11px] font-bold w-[58px] text-right"
                                        style={{ color: getDeltaTextColor(row.placeDelta) }}
                                      >
                                        <PlaceDelta delta={row.placeDelta} />
                                      </span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        <div>
                          <div className="text-[11px] font-bold text-[#8B93A5] mb-2">
                            {tx('Flex slam alternatives', 'Đồ ghép tình thế thay thế (Flex Slams)')}
                          </div>
                          <div className="bg-[#111318] border border-white/[0.08] rounded-[6px] p-3 space-y-2.5">
                            <div>
                              <div className="text-[10px] font-semibold text-[#D4A853] mb-1.5">
                                {tx('Carry flex slams:', 'Ghép tạm cho Chủ lực:')}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {carryAltItems.map((it) => (
                                  <ItemIcon key={it.apiName} itemId={it.apiName} size="sm" />
                                ))}
                              </div>
                            </div>
                            <div className="pt-2 border-t border-white/[0.08]">
                              <div className="text-[10px] font-semibold text-[#38BDF8] mb-1.5">
                                {tx('Frontline flex slams:', 'Ghép tạm cho Tuyến đầu:')}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {tankAltItems.map((it) => (
                                  <ItemIcon key={it.apiName} itemId={it.apiName} size="sm" />
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right 5 Cols: Unit 1★ / 2★ / 3★ Star-Rate & Avg-Place Table */}
                    {hasStarRates && (
                      <div className="lg:col-span-5 p-4 border-t lg:border-t-0 border-white/[0.08]">
                        <div className="text-[11px] font-bold text-[#8B93A5] mb-2.5">
                          {t('comps.drawer.starRates')}
                        </div>

                        <div className="border border-white/[0.08] rounded-[10px] overflow-hidden bg-[#111318]">
                          <div className="grid grid-cols-[1fr_72px_72px_72px] gap-1.5 px-3 py-1.5 border-b border-white/[0.08] bg-[#181B22] text-[10px] font-bold text-[#848B98]">
                            <span>{tx('Unit', 'Tướng')}</span>
                            <span className="text-right text-[#94A3B8]">1★</span>
                            <span className="text-right text-[#E2E8F0]">2★</span>
                            <span className="text-right text-[#F59E0B]">3★</span>
                          </div>

                          <div className="divide-y divide-white/[0.08]">
                            {sortedUnits.map((u) => {
                              const champ = champById.get(u.champId);
                              if (!champ) return null;
                              const stars = buildUnitStarRates(comp, u);
                              const s1 = stars.find((s) => s.stars === 1);
                              const s2 = stars.find((s) => s.stars === 2);
                              const s3 = stars.find((s) => s.stars === 3);

                              return (
                                <div
                                  key={u.champId}
                                  className="grid grid-cols-[1fr_72px_72px_72px] items-center gap-1.5 px-3 py-1.5 text-xs"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ChampPortrait champId={u.champId} stars={u.stars} size="xs" />
                                    <span className="font-semibold text-[#E4E7EC] truncate">
                                      {locName(champ)}
                                    </span>
                                  </div>

                                  {[s1, s2, s3].map((st, idx) => (
                                    <div key={idx} className="text-right font-mono-num">
                                      {st ? (
                                        <>
                                          <div
                                            className="text-[11px] font-bold leading-tight"
                                            style={{ color: getPlaceTextColor(st.avgPlace) }}
                                          >
                                            {st.avgPlace.toFixed(2)}
                                          </div>
                                          <div className="text-[9px] text-[#848B98] leading-tight">
                                            {st.rate.toFixed(0)}%
                                          </div>
                                        </>
                                      ) : (
                                        <span className="text-[10px] text-[#353A46]">—</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: CAROUSEL PRIORITY, LEVELING ECONOMY TIMELINE & COMMIT CONDITIONS */}
                {activeTab === 'economy' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.08]">
                    <div className="lg:col-span-7 divide-y divide-white/[0.08]">
                      {/* Visual Carousel Component Priority Chain */}
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#D4A853] mb-2.5">
                          {t('comps.drawer.carousel')}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 bg-[#111318] border border-white/[0.08] rounded-[10px] p-3">
                          {comp.carouselPriority.map((compItemId, idx) => {
                            const normCompId = resolveCanonicalItemId(compItemId);
                            const baseItem = itemById.get(normCompId);
                            if (!baseItem) return null;

                            // Find equipped BiS items in this comp built from this component
                            const buildsInto: string[] = [];
                            for (const u of comp.units) {
                              for (const rawEq of u.items) {
                                const eq = itemById.get(resolveCanonicalItemId(rawEq));
                                if (
                                  eq &&
                                  eq.composition.map(resolveCanonicalItemId).includes(normCompId) &&
                                  !buildsInto.includes(eq.apiName)
                                ) {
                                  buildsInto.push(eq.apiName);
                                }
                              }
                            }

                            return (
                              <React.Fragment key={`${normCompId}-${idx}`}>
                                <div className="flex items-center gap-2.5 px-3 py-2 rounded-[6px] bg-[#181B22] border border-white/[0.08]">
                                  <span className="text-xs font-mono-num font-bold text-[#D4A853]">
                                    #{idx + 1}
                                  </span>
                                  <ItemIcon itemId={baseItem.apiName} size="md" />
                                  <div>
                                    <div className="text-xs font-bold text-white">
                                      {locName(baseItem)}
                                    </div>
                                    {buildsInto.length > 0 && (
                                      <div className="flex items-center gap-1 mt-1">
                                        <span className="text-[9px] text-[#848B98]">
                                          →
                                        </span>
                                        {buildsInto.slice(0, 3).map((bid) => (
                                          <ItemIcon key={bid} itemId={bid} size="xs" />
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {idx < comp.carouselPriority.length - 1 && (
                                  <ChevronGlyph
                                    direction="right"
                                    className="w-4 h-4 text-[#D4A853]"
                                  />
                                )}
                              </React.Fragment>
                            );
                          })}
                        </div>
                      </div>

                      {/* Stage-by-Stage Leveling & Gold Economy Timeline */}
                      <div className="p-4">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="text-[11px] font-bold text-[#8B93A5]">
                            {tx('Leveling & Economy Curve ({style})', 'Lộ trình Kinh tế & Lên cấp ({style})', {
                              style: comp.playstyle,
                            })}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#D4A853]">
                            <TftGoldCoinIcon className="w-3.5 h-3.5" />
                            <span>
                              {tx('50g Interest Standard', 'Chuẩn lợi tức 50 vàng')}
                            </span>
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-5 border border-white/[0.08] rounded-[10px] divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] bg-[#111318]">
                          {timings.map((tm, idx) => (
                            <div key={tm.stage} className="p-3 flex flex-col justify-between">
                              <div>
                                <div className="flex items-center justify-between text-xs font-mono-num font-bold">
                                  <span className="text-[#D4A853]">{tm.stage}</span>
                                  <span className="text-[#38BDF8]">{tm.lv}</span>
                                </div>
                                <div className="mt-1 inline-block px-1.5 py-[1px] rounded-[3px] bg-[#181B22] border border-white/[0.08] text-[10px] font-mono-num font-semibold text-[#10B981]">
                                  {tm.gold}
                                </div>
                                <p className="text-[11px] text-[#CBD5E1] mt-1.5 leading-snug">
                                  {tm.note}
                                </p>
                              </div>
                              <div className="mt-2 pt-1.5 border-t border-white/[0.08] text-[9px] font-mono-num text-[#848B98]">
                                {tx('Step {step}/5', 'Bước {step}/5', { step: idx + 1 })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Right 5 Cols: When-to-Play Commit Conditions */}
                    <div className="lg:col-span-5 p-4 border-t lg:border-t-0 border-white/[0.08] space-y-3">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                          <span className="text-[11px] font-bold text-[#10B981]">
                            {t('comps.drawer.whenToPlay')}
                          </span>
                          <div className="flex items-center gap-1.5 text-[10px] font-mono-num">
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#111318] border border-white/[0.08] text-[#CBD5E1]">
                              {tx('Difficulty:', 'Độ khó:')}{' '}
                              <strong className="text-white">
                                {localizeDifficulty(comp.difficulty, lang)}
                              </strong>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-[3px] bg-[#111318] border border-white/[0.08] text-[#CBD5E1]">
                              {tx('Contested:', 'Tranh bài:')}{' '}
                              <strong className="text-[#D4A853]">
                                {localizeContested(comp.contested, lang)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 bg-[#111318] border border-white/[0.08] rounded-[10px] p-3.5">
                          {localized.whenToPlay.map((cond, idx) => (
                            <div key={idx} className="flex items-start gap-2 text-xs text-[#E4E7EC]">
                              <span className="text-[#10B981] font-mono-num font-bold mt-0.5">
                                ✓
                              </span>
                              <span className="leading-relaxed">{cond}</span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-3">
                        <div className="text-[10px] font-bold text-[#848B98] mb-1.5">
                          {tx('Archetype Tags', 'Nhãn')}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {localized.tags.map((tg, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded-[3px] bg-[#181B22] border border-white/[0.08] text-[11px] font-semibold text-[#CBD5E1]"
                            >
                              {tg}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: AUGMENTS, SET 18 FOREST WISPS & STEP-BY-STEP PLAYBOOK */}
                {activeTab === 'augments' && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-white/[0.08]">
                    {/* Left 7 Cols: Silver / Gold / Prismatic Augments + set wisps */}
                    <div className="lg:col-span-7 divide-y divide-white/[0.08]">
                      <div className="p-4">
                        <div className="text-[11px] font-bold text-[#D4A853] mb-2.5">
                          {t('comps.drawer.augments')} (
                          {tx('Silver · Gold · Prismatic', 'Bạc · vàng · Kim Cương')})
                        </div>

                        <div className="divide-y divide-white/[0.08] border border-white/[0.08] rounded-[10px] bg-[#111318] overflow-hidden">
                          {recommendedAugments.map((aug) => {
                            const delta = Number((aug.avgPlace - 4.5).toFixed(2));
                            const levelLabel = t(`aug.level.${aug.tierLevel}` as const);
                            const levelBadgeCls =
                              aug.tierLevel === 3
                                ? 'text-[#D7B8F5]'
                                : aug.tierLevel === 2
                                  ? 'text-[#F5D388]'
                                  : 'text-[#CBD5E1]';

                            return (
                              <AugmentTooltipTrigger
                                key={aug.apiName}
                                augmentId={aug.apiName}
                                className="block"
                              >
                                <div className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[#1F222B] transition-colors cursor-help">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <img
                                      src={aug.icon}
                                      alt={locName(aug)}
                                      className="w-8 h-8 rounded-[6px] object-cover bg-[#181B22] border border-white/[0.08] shrink-0"
                                    />
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-xs font-bold text-white truncate">
                                          {locName(aug)}
                                        </span>
                                        <span
                                          className={`text-[10px] font-semibold shrink-0 ${levelBadgeCls}`}
                                        >
                                          {levelLabel}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-[#8B93A5] truncate mt-0.5">
                                        {locDesc(aug)}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-2.5 shrink-0 font-mono-num">
                                    <span
                                      className="text-xs font-bold"
                                      style={{ color: getPlaceTextColor(aug.avgPlace) }}
                                    >
                                      {aug.avgPlace.toFixed(2)}
                                    </span>
                                    <span
                                      className="text-[11px] font-bold w-[56px] text-right"
                                      style={{ color: getDeltaTextColor(delta) }}
                                    >
                                      <PlaceDelta delta={delta} />
                                    </span>
                                    <MetallicTierBadge tier={aug.tierRank} size="sm" />
                                  </div>
                                </div>
                              </AugmentTooltipTrigger>
                            );
                          })}
                        </div>
                      </div>

                      {/* Set wisps (Set 18 Bùa Rừng / Set 19 Nhạc Cụ) */}
                      <div className="p-4">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#10B981] mb-2.5">
                          <TftWispIcon className="w-3.5 h-3.5" />
                          <span>{t('db.sub.wisps')}</span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {recommendedWisps.map((wisp) => (
                            <div
                              key={wisp.apiName}
                              className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-2.5 flex flex-col justify-between gap-1.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <img
                                    src={wisp.icon}
                                    alt={locName(wisp)}
                                    className="w-7 h-7 rounded-[6px] object-cover bg-[#181B22] border border-white/[0.08] shrink-0"
                                  />
                                  <span className="text-xs font-bold text-white truncate">
                                    {locName(wisp)}
                                  </span>
                                </div>
                                <MetallicTierBadge tier={wisp.tier} size="sm" />
                              </div>
                              <p className="text-[11px] text-[#8B93A5] leading-snug">
                                {locDesc(wisp)}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Right 5 Cols: Step-by-Step Tactical Execution Playbook + OG Card Link */}
                    <div className="lg:col-span-5 p-4 border-t lg:border-t-0 border-white/[0.08] space-y-3">
                      <div>
                        <div className="text-[11px] font-bold text-[#D4A853] mb-2.5">
                          {t('comps.drawer.guide')}
                        </div>
                        <ol className="space-y-2.5 bg-[#111318] border border-white/[0.08] rounded-[10px] p-3.5">
                          {localized.guide.map((step, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2.5 text-xs text-[#E4E7EC] leading-relaxed"
                            >
                              <span className="w-5 h-5 rounded-[3px] bg-[#1F222B] border border-white/[0.08] text-[#D4A853] font-mono-num font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      {ogCardUrl && (
                        <div className="bg-[#111318] border border-white/[0.08] rounded-[10px] p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white">
                              {tx('1200×630 Discord / Social OG Card', 'Thẻ chia sẻ Discord / Facebook 1200×630')}
                            </div>
                            <div className="text-[11px] text-[#848B98] truncate">
                              {tx(
                                'Auto-renders tier, metrics & 9-unit lineup on paste',
                                'Tự động hiển thị bậc, thông số & đội hình khi dán link'
                              )}
                            </div>
                          </div>
                          <a
                            href={ogCardUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-[6px] bg-[#181B22] hover:bg-[#1F222B] border border-white/[0.08] text-[11px] font-semibold text-[#38BDF8] whitespace-nowrap shrink-0"
                          >
                            {tx('Preview PNG', 'Xem ảnh OG')}
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};

const CompLedgerRow = React.memo(CompLedgerRowComponent);

