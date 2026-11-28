import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { splashFallback, splashThumb } from '../../lib/champ-splash';
import { useTrackLiveLoad } from './detail-live-loading';
import { COMP_COACHING_EN, META_COMPS } from '../../data/metaComps';
import {
  augmentById,
  calculateSynergies,
  champById,
  itemById,
  mirrorBoardUnits,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { onActiveSetChange } from '../../data/set-registry';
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
  PlaystyleTag,
  TftItem,
  TftWisp,
} from '../../types/tft';
import { buildOgImageUrl, fetchMetaComps } from '../../utils/apiClient';
import { encodeBoardState, encodeRiotTeamCode } from '../../utils/boardCodec';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon, type ItemIconProps } from '../common/ItemIcon';
import {
  CheckGlyph,
  ChevronGlyph,
  CloseGlyph,
  CopyGlyph,
  ImportGlyph,
  TftGoldCoinIcon,
  TftStatIcon,
} from '../common/TftIcons';
import { AugmentTooltipTrigger, ItemTooltipTrigger } from '../common/TftTooltip';
import { TraitBadge } from '../common/TraitBadge';
import {
  AP_CORE_ITEM_IDS,
  getCompCoreRoles,
  PURE_TANK_ITEM_IDS,
  suggestCarryAltItems,
  suggestTankAltItems,
} from '../comps/ItemBagOptimizer';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { PlaceSparkline1To8 } from '../primitives/PlaceSparkline1To8';
import { TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect, type TftSelectOption } from '../primitives/TftSelect';
import type { DetailPageCommonProps } from './detailTypes';
import { placeColor, deltaColor, Panel, StatBlock } from './detail-ui';

type BoardStageTab = 'stage2' | 'stage3' | 'final';

/**
 * Item icon as a crawlable link to the item page. The tooltip trigger wraps the anchor (not the
 * other way round) so clicks inside the portaled tooltip don't bubble into the link.
 */
const ItemIconLink: React.FC<{ itemId: string; size?: ItemIconProps['size'] }> = ({ itemId, size }) =>
  itemById.has(itemId) ? (
    <ItemTooltipTrigger itemId={itemId}>
      <EntityLink kind="item" id={itemId} className="inline-flex shrink-0">
        <ItemIcon
          itemId={itemId}
          size={size}
          showTooltip={false}
          className="cursor-pointer hover:border-[#D4A853] transition-colors"
        />
      </EntityLink>
    </ItemTooltipTrigger>
  ) : null;

interface CompRoleAssignment {
  roleKey: 'primaryCarry' | 'mainTank' | 'duoCarry' | 'support';
  priorityRank: 1 | 2 | 3 | 4;
  roleTitle: string;
  unit: BoardUnit;
  champ: Champion;
  bisCombos: ItemComboStat[];
  /** Comp's listed items, shown without numbers when no builds were observed */
  bisGuideItems: string[];
  replacements: TftItem[];
}

interface EconomyCheckpoint {
  stage: '2-1' | '2-5' | '3-2' | '4-1' | '4-2' | '5-2';
  level: string;
  goldFloor: string;
  safeHp: string;
  action: string;
}

const fiveCostChamps = (): Champion[] => tftData.champions.filter((c) => c.cost === 5 && !c.isSummon);
let FIVE_COST_CHAMPS = fiveCostChamps();
onActiveSetChange(() => {
  FIVE_COST_CHAMPS = fiveCostChamps();
});

const GHOST_BTN =
  'h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] hover:border-white/[0.22] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55';
const GHOST_BTN_SM =
  'h-7 px-2.5 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] border border-white/[0.08] hover:border-white/[0.22] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55';
const PRIMARY_BTN =
  'h-8 px-3.5 rounded-[8px] bg-[#D4A853] hover:bg-[#E5BE6E] text-[#111318] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/55';
const TOGGLE_BASE =
  'h-7 px-2.5 rounded-[8px] border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55 disabled:opacity-40 disabled:cursor-not-allowed';
const TOGGLE_ON = 'bg-[#2B303C] border-white/[0.22] text-[#F3F4F6]';
const TOGGLE_OFF =
  'bg-[#1F222B] hover:bg-[#262A34] border-white/[0.08] hover:border-white/[0.22] text-[#E5E7EB]';
const CHIP =
  'inline-flex items-center gap-1 px-2 h-6 rounded-[6px] bg-white/[0.06] text-[11px] font-medium text-[#D1D5DB] whitespace-nowrap shrink-0';

/** S grade is amber (DESIGN color meaning); other grades stay neutral. */
function gradeCls(tier: string): string {
  if (tier === 'S') return 'text-[#F5A623] bg-[#F5A623]/10';
  if (tier === 'A') return 'text-[#E5E7EB] bg-white/[0.10]';
  return 'text-[#9CA3AF] bg-white/[0.06]';
}

/** Wraps digit runs in `font-mono-num` so only numbers use the mono face. */
const MonoNums: React.FC<{ text: string }> = ({ text }) => (
  <>
    {text.split(/(\d+(?:[–.,]\d+)*\+?)/g).map((part, idx) =>
      /^\d/.test(part) ? (
        <span key={idx} className="font-mono-num">
          {part}
        </span>
      ) : (
        <React.Fragment key={idx}>{part}</React.Fragment>
      )
    )}
  </>
);

const UTILITY_SUPPORT_ITEMS = [
  'TFT_Item_Morellonomicon',
  'TFT_Item_StatikkShiv',
  'TFT_Item_IonicSpark',
  'TFT_Item_Redemption',
  'TFT_Item_RedBuff',
  'TFT_Item_SpectralGauntlet',
  'TFT_Item_AdaptiveHelm',
  'TFT_Item_FrozenHeart',
];

const VI_DIACRITIC_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

/**
 * Per-comp sample stats only count as observed when the comp has real ranked boards;
 * seeded comps (gamesSampled 0) may carry placeholder values.
 */
function hasObservedSample(comp: MetaComp): boolean {
  return (comp.gamesSampled ?? 0) > 0;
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

function localizeWispCategory(cat: TftWisp['category'], lang: Language): string {
  if (lang === 'en') {
    if (cat === 'economy') return 'Economy';
    if (cat === 'summon') return 'Summon';
    return 'Combat';
  }
  if (cat === 'economy') return 'Kinh tế';
  if (cat === 'summon') return 'Triệu hồi';
  return 'Giao tranh';
}

function getCompLocalizedBundle(comp: MetaComp, lang: Language): {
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
      whenToPlay:
        comp.whenToPlay && comp.whenToPlay.length > 0
          ? comp.whenToPlay
          : ['Có mảnh trang bị hợp cho chủ lực và nâng được tuyến đầu 2★ ở Stage 2.'],
      guide:
        comp.guide && comp.guide.length > 0
          ? comp.guide
          : ['Giữ 50 vàng lấy lãi và chuyển sang khung chủ lực ở cấp mục tiêu.'],
      tags: comp.tags,
    };
  }

  const enEntry = COMP_COACHING_EN[comp.id];
  const synergies = calculateSynergies(comp.units).filter((s) => s.style > 0);
  const { carryChamp, tankChamp } = getCompCoreRoles(comp.units);
  const carryEn = carryChamp?.nameEn || carryChamp?.name || 'Primary carry';
  const tankEn = tankChamp?.nameEn || tankChamp?.name || 'Frontline tank';

  const safeName =
    comp.nameEn && !VI_DIACRITIC_RE.test(comp.nameEn)
      ? comp.nameEn
      : !VI_DIACRITIC_RE.test(comp.name)
        ? comp.name
        : `${synergies
            .slice(0, 2)
            .map((s) => s.trait.nameEn || s.trait.name)
            .join(' ')} ${carryEn}`.trim();

  const safeSubtitle =
    comp.subtitleEn && !VI_DIACRITIC_RE.test(comp.subtitleEn)
      ? comp.subtitleEn
      : !VI_DIACRITIC_RE.test(comp.subtitle)
        ? comp.subtitle
        : `${carryEn}${tankChamp && tankChamp.apiName !== carryChamp?.apiName ? ` & ${tankEn}` : ''} · ${comp.playstyle}`;

  const safeWhen =
    enEntry?.whenToPlay ??
    (comp.whenToPlay && comp.whenToPlay.every((s) => !VI_DIACRITIC_RE.test(s)) && comp.whenToPlay.length > 0
      ? comp.whenToPlay
      : [
          `Open with components for ${carryEn} and a 2★ frontline in Stage 2.`,
          `Few players contest ${carryEn} and ${tankEn} before Stage 3-2.`,
          `Your augments fit the ${comp.playstyle} tempo.`,
        ]);

  const safeGuide =
    enEntry?.guide ??
    (comp.guide && comp.guide.every((s) => !VI_DIACRITIC_RE.test(s)) && comp.guide.length > 0
      ? comp.guide
      : [
          `Stabilize in Stage 2-3 with 2★ item holders while building toward 50 gold.`,
          `Hit your ${comp.playstyle} spike to get 2★ ${carryEn} and ${tankEn} without dropping below 40 HP.`,
          `From Stage 4, scout opponent corners and mirror your positioning to protect ${carryEn} from diagonal burst.`,
        ]);

  const safeTags =
    enEntry?.tags ??
    (comp.tags.every((tg) => !VI_DIACRITIC_RE.test(tg)) && comp.tags.length > 0
      ? comp.tags
      : synergies.slice(0, 3).map((s) => s.trait.nameEn || s.trait.name));

  return {
    name: safeName,
    subtitle: safeSubtitle,
    whenToPlay: safeWhen,
    guide: safeGuide,
    tags: safeTags,
  };
}

/**
 * Places a list of unit specs neatly onto a 4x7 grid according to attack range.
 */
function autoPositionStageUnits(
  specs: Array<{ champId: string; stars: 1 | 2 | 3; items: string[] }>
): BoardUnit[] {
  const tankCols = [3, 2, 4, 1, 5, 0, 6];
  const midCols = [1, 5, 2, 4, 3, 0, 6];
  const backCols = [6, 0, 5, 1, 4, 2, 3];
  let tIdx = 0;
  let mIdx = 0;
  let bIdx = 0;
  const used = new Set<string>();
  const placed: BoardUnit[] = [];

  for (const sp of specs) {
    const ch = champById.get(sp.champId);
    if (!ch) continue;
    const range = ch.stats.range;
    let row = 0;
    let col = 3;

    if (range >= 3) {
      row = 3;
      col = backCols[bIdx % backCols.length];
      bIdx += 1;
    } else if (range === 2 || ch.role === 'ADFighter' || ch.role === 'APFighter') {
      row = 1;
      col = midCols[mIdx % midCols.length];
      mIdx += 1;
    } else {
      row = 0;
      col = tankCols[tIdx % tankCols.length];
      tIdx += 1;
    }

    while (used.has(`${row}-${col}`)) {
      col = (col + 1) % 7;
    }
    used.add(`${row}-${col}`);
    placed.push({
      champId: sp.champId,
      row,
      col,
      stars: sp.stars,
      items: sp.items,
    });
  }

  return placed;
}

function buildThreeStageBoards(comp: MetaComp): {
  stage2: BoardUnit[];
  stage3: BoardUnit[];
  final: BoardUnit[];
} {
  const { primaryCarry, primaryTank } = getCompCoreRoles(comp.units);
  const carryItems = primaryCarry?.items.map(resolveCanonicalItemId).filter((i) => itemById.has(i)) ?? [];
  const tankItems = primaryTank?.items.map(resolveCanonicalItemId).filter((i) => itemById.has(i)) ?? [];

  // Stage 2 Opener (Lv 4/5: 4-5 low-cost units)
  const openerIds: string[] = [];
  for (const cid of comp.earlyUnits) {
    if (champById.has(cid) && !openerIds.includes(cid)) {
      openerIds.push(cid);
    }
  }
  const lowCostFromFinal = [...comp.units]
    .filter((u) => (champById.get(u.champId)?.cost ?? 5) <= 3)
    .sort((a, b) => (champById.get(a.champId)?.cost ?? 3) - (champById.get(b.champId)?.cost ?? 3));

  for (const u of lowCostFromFinal) {
    if (openerIds.length >= 5) break;
    if (!openerIds.includes(u.champId)) {
      openerIds.push(u.champId);
    }
  }

  let carryItemGivenS2 = false;
  let tankItemGivenS2 = false;
  const stage2Specs = openerIds.slice(0, 5).map((cid) => {
    const ch = champById.get(cid);
    const isTank = ch?.role === 'Tank' || (ch?.stats.range ?? 1) === 1;
    let items: string[] = [];
    if (!isTank && !carryItemGivenS2 && carryItems.length > 0) {
      items = carryItems.slice(0, 1);
      carryItemGivenS2 = true;
    } else if (isTank && !tankItemGivenS2 && tankItems.length > 0) {
      items = tankItems.slice(0, 1);
      tankItemGivenS2 = true;
    }
    return {
      champId: cid,
      stars: (ch && ch.cost <= 2 ? 2 : 1) as 1 | 2 | 3,
      items,
    };
  });

  // Stage 3-2 Midgame (Lv 6/7: 6-7 units bridging opener + 3/4-cost anchors)
  const midIds: string[] = [...openerIds.slice(0, 4)];
  const midPool = [...comp.units]
    .filter((u) => (champById.get(u.champId)?.cost ?? 5) <= 4)
    .sort((a, b) => {
      const ca = champById.get(a.champId)?.cost ?? 3;
      const cb = champById.get(b.champId)?.cost ?? 3;
      return ca - cb;
    });

  for (const u of midPool) {
    if (midIds.length >= 7) break;
    if (!midIds.includes(u.champId)) {
      midIds.push(u.champId);
    }
  }
  if (midIds.length < 6) {
    for (const u of comp.units) {
      if (midIds.length >= 6) break;
      if (!midIds.includes(u.champId)) midIds.push(u.champId);
    }
  }

  let carryItemGivenS3 = false;
  let tankItemGivenS3 = false;
  const stage3Specs = midIds.slice(0, 7).map((cid) => {
    const ch = champById.get(cid);
    const isCarryMatch = cid === primaryCarry?.champId;
    const isTankMatch = cid === primaryTank?.champId;
    const isTankRole = ch?.role === 'Tank' || (ch?.stats.range ?? 1) === 1;

    let items: string[] = [];
    if ((isCarryMatch || (!isTankRole && !carryItemGivenS3)) && !carryItemGivenS3 && carryItems.length > 0) {
      items = carryItems.slice(0, 2);
      carryItemGivenS3 = true;
    } else if ((isTankMatch || (isTankRole && !tankItemGivenS3)) && !tankItemGivenS3 && tankItems.length > 0) {
      items = tankItems.slice(0, 2);
      tankItemGivenS3 = true;
    }

    return {
      champId: cid,
      stars: (ch && ch.cost <= 2 ? 2 : 1) as 1 | 2 | 3,
      items,
    };
  });

  return {
    stage2: autoPositionStageUnits(stage2Specs),
    stage3: autoPositionStageUnits(stage3Specs),
    final: comp.units,
  };
}

function suggestLv9CapUnits(
  comp: MetaComp,
  synergies: ActiveTrait[],
  lang: Language
): Array<{ champ: Champion; sharedTrait?: string }> {
  const placedIds = new Set(comp.units.map((u) => u.champId));
  const synergyByTrait = new Map<string, ActiveTrait>(synergies.map((s) => [s.trait.name, s]));
  const hasRiftbeast = synergyByTrait.has('Quái Rừng');

  const utilityBonus: Record<string, number> = {
    DA_18_Ivern: 18,
    DA_Taric18: 16,
    DA_Lux18_Base: 15,
    DA_18_Maokai: 13,
    DA_18_Alune: 12,
    DA_18_GnarSmall: 10,
    DA_18_Kennen: 10,
    DA_18_Ashe: 10,
  };

  const scored = FIVE_COST_CHAMPS.filter((c) => !placedIds.has(c.apiName)).map((c) => {
    let score = utilityBonus[c.apiName] ?? 6;
    let bestTrait: string | undefined;

    if (c.apiName === 'DA_18_ElderDragon') {
      score += hasRiftbeast ? 52 : -30;
      if (hasRiftbeast) bestTrait = lang === 'en' ? 'Riftbeast' : 'Quái Rừng';
    }

    for (let idx = 0; idx < c.traits.length; idx += 1) {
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

/** Observed builds for a unit exactly as sampled; falls back to the comp's listed items (no numbers). */
function buildUnitBisTrios(
  comp: MetaComp,
  unit: BoardUnit
): { bisCombos: ItemComboStat[]; bisGuideItems: string[] } {
  const known = (ids: string[]) =>
    ids.map(resolveCanonicalItemId).filter((id) => itemById.has(id));
  const bisCombos: ItemComboStat[] = [];
  const observed = hasObservedSample(comp) ? comp.bisDeltas?.[unit.champId] ?? [] : [];
  for (const entry of observed) {
    const items = known(entry.items);
    if (items.length === 0) continue;
    bisCombos.push({ ...entry, items });
    if (bisCombos.length >= 2) break;
  }
  return { bisCombos, bisGuideItems: bisCombos.length === 0 ? known(unit.items) : [] };
}

function buildSupportReplacements(unit: BoardUnit, limit = 4): TftItem[] {
  const equipped = new Set(unit.items.map(resolveCanonicalItemId));
  const champ = champById.get(unit.champId);
  const candidates = [
    ...UTILITY_SUPPORT_ITEMS,
    ...(champ?.recommendedItems || []).map(resolveCanonicalItemId),
  ];
  const out: TftItem[] = [];
  const seen = new Set<string>();
  for (const id of candidates) {
    if (equipped.has(id) || seen.has(id)) continue;
    const it = itemById.get(id);
    if (!it || it.category === 'component') continue;
    seen.add(it.apiName);
    out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}

function buildSixCheckpoints(playstyle: PlaystyleTag): EconomyCheckpoint[] {
  const gold = tx('gold', 'vàng');
  const hp = tx('HP', 'máu');
  const lv = tx('Lv', 'Cấp');
  const roll = 'Roll';
  const hold = tx('Hold board', 'Chốt bài');
  const mk = (
    stage: EconomyCheckpoint['stage'],
    level: string,
    goldFloor: string,
    safeHp: string,
    action: string
  ): EconomyCheckpoint => ({ stage, level, goldFloor, safeHp, action });

  if (playstyle === 'Fast 9') {
    return [
      mk('2-1', `${lv} 4`, `10+ ${gold}`, `90+ ${hp}`, tx('Level to 4 with a strong 2★ opener to start a win streak.', 'Lên cấp 4 với khung 2★ mạnh để bắt chuỗi thắng.')),
      mk('2-5', `${lv} 5`, `20+ ${gold}`, `82+ ${hp}`, tx('Hit level 5 and slot your first carry and frontline items.', 'Lên cấp 5, ghép ngay món đầu tiên cho chủ lực và tuyến đầu.')),
      mk('3-2', `${lv} 6`, `50 ${gold}`, `72+ ${hp}`, tx('Hold 50 gold for interest. Skip unnecessary rolls.', 'Giữ 50 vàng lấy lãi. Không roll lẻ.')),
      mk('4-1', `${lv} 7`, `50 ${gold}`, `60+ ${hp}`, tx('Spend only the gold above 50 on levels. Add midgame trait bridges.', 'Chỉ dùng số vàng trên 50 để mua XP. Thêm tướng nối tộc/hệ.')),
      mk('4-2', `${lv} 8`, `30–40 ${gold}`, `48+ ${hp}`, tx('Roll 10–20 gold only if you are losing HP. Otherwise save for level 9.', 'Chỉ roll 10–20 vàng nếu đang mất máu. Còn lại để dành cho cấp 9.')),
      mk('5-2', `${lv} 9`, `${roll} → 0 ${gold}`, `30+ ${hp}`, tx('Level to 9 and roll down for 2★ 5-cost units.', 'Lên cấp 9 và roll hết để lấy tướng 5 vàng 2★.')),
    ];
  }

  if (playstyle === 'Slow Roll 5') {
    return [
      mk('2-1', `${lv} 3`, `10+ ${gold}`, `88+ ${hp}`, tx('Do not buy XP in Stage 2. Hold the 1-cost pairs you need.', 'Không mua XP ở Stage 2. Giữ các cặp tướng 1 vàng cần lên 3★.')),
      mk('2-5', `${lv} 4`, `30+ ${gold}`, `72+ ${hp}`, tx('Take clean losses for early carousel priority and interest.', 'Chấp nhận thua để lấy ưu tiên đi chợ sớm và tích lãi.')),
      mk('3-2', `${lv} 5`, tx('Roll above 50 gold', 'Roll trên 50 vàng'), `62+ ${hp}`, tx('Slow roll the gold above 50 at level 5 for 3★ 1-cost units.', 'Slow roll số vàng trên 50 ở cấp 5 để lên 3★ tướng 1 vàng.')),
      mk('4-1', `${lv} 5 → 6`, `${roll} → 20 ${gold}`, `50+ ${hp}`, tx('Roll down before 4-2 to finish the remaining 3★ units.', 'Roll hết trước 4-2 để chốt các tướng 3★ còn thiếu.')),
      mk('4-2', `${lv} 6–7`, `20+ ${gold}`, `42+ ${hp}`, tx('Once 3★ is done, level up to unlock higher trait tiers.', 'Xong 3★ thì lên cấp để mở mốc tộc/hệ cao hơn.')),
      mk('5-2', `${lv} 8`, hold, `28+ ${hp}`, tx('Reach level 8 and add 4–5 cost units to finish the board.', 'Lên cấp 8, thêm tướng 4–5 vàng để hoàn thiện đội hình.')),
    ];
  }

  if (playstyle.startsWith('Slow Roll')) {
    const targetLv = playstyle.replace('Slow Roll ', '');
    return [
      mk('2-1', `${lv} 4`, `10+ ${gold}`, `88+ ${hp}`, tx('Build economy and keep copies of your reroll carry and tank.', 'Tích lãi sớm, giữ bản sao của chủ lực và chống chịu reroll.')),
      mk('2-5', `${lv} 5`, `25+ ${gold}`, `76+ ${hp}`, tx('Slot 1–2 finished items early to save HP in Stage 2.', 'Ghép sớm 1–2 trang bị hoàn chỉnh để giữ máu ở Stage 2.')),
      mk(
        '3-2',
        `${lv} 6`,
        `50 ${gold}`,
        `66+ ${hp}`,
        targetLv === '6'
          ? tx(
              'Start slow rolling above 50 gold at level 6 for 2-cost 3★ units.',
              'Bắt đầu slow roll số vàng trên 50 ở cấp 6 để lên 3★ tướng 2 vàng.'
            )
          : tx('Stabilize a 2★ board at level 6 and keep 50 gold.', 'Giữ khung 2★ ổn định ở cấp 6 và giữ 50 vàng.')
      ),
      mk('4-1', `${lv} ${targetLv}`, tx('Roll above 50 gold', 'Roll trên 50 vàng'), `54+ ${hp}`, tx('Slow roll each turn above 50 gold at level {level} for your 3★ core.', 'Slow roll mỗi vòng số vàng trên 50 ở cấp {level} để lên 3★ tướng chủ lực.', { level: targetLv })),
      mk('4-2', `${lv} ${targetLv}`, `${roll} → 20 ${gold}`, `42+ ${hp}`, tx('If you are 1–2 copies from 3★, roll down to 20 gold to keep up with Fast 8 lobbies.', 'Nếu chỉ thiếu 1–2 bản sao lên 3★, roll xuống 20 vàng để kịp nhịp lobby Fast 8.')),
      mk('5-2', `${lv} 8–9`, hold, `28+ ${hp}`, tx('With a 3★ carry online, push level 8–9 and add 5-cost utility.', 'Có 3★ chủ lực thì lên cấp 8–9 và thêm tướng 5 vàng hỗ trợ.')),
    ];
  }

  return [
    mk('2-1', `${lv} 4`, `10+ ${gold}`, `88+ ${hp}`, tx('Level to 4 with a 2★ frontline and an item holder to protect HP.', 'Lên cấp 4 với tuyến đầu 2★ và tướng cầm đồ để giữ máu.')),
    mk('2-5', `${lv} 5`, `20+ ${gold}`, `78+ ${hp}`, tx('Hit level 5, activate 2–3 traits, and slot anti-heal, shred or carry items.', 'Lên cấp 5, kích 2–3 tộc/hệ, ghép món giảm hồi máu, xuyên giáp hoặc đồ chủ lực.')),
    mk('3-2', `${lv} 6`, `50 ${gold}`, `68+ ${hp}`, tx('Level to 6 while holding 50 gold. Scout the lobby for contested lines.', 'Lên cấp 6, giữ 50 vàng. Do thám lobby xem ai tranh bài.')),
    mk('4-1', `${lv} 7 → 8`, `50 ${gold}`, `55+ ${hp}`, tx('Save 30–40 gold above the floor so you can roll hard at level 8.', 'Để dành thêm 30–40 vàng trên mốc 50 để roll mạnh ở cấp 8.')),
    mk('4-2', `${lv} 8`, `${roll} → 10 ${gold}`, `42+ ${hp}`, tx('Main roll down: get your 4-cost carry and tank to 2★ to stabilize.', 'Roll chính: đưa chủ lực và chống chịu 4 vàng lên 2★ để ổn định.')),
    mk('5-2', `${lv} 9`, `40+ ${gold}`, `25+ ${hp}`, tx('Rebuild gold on a Stage 4 win streak, then level 9 for 5-cost units.', 'Tích lại vàng khi thắng chuỗi Vòng 4, rồi lên cấp 9 lấy tướng 5 vàng.')),
  ];
}

function getRecommendedAugments(comp: MetaComp): Augment[] {
  const result: Augment[] = [];
  const seen = new Set<string>();

  for (const id of comp.bestAugments) {
    const aug = augmentById.get(id);
    if (aug && !seen.has(aug.apiName)) {
      seen.add(aug.apiName);
      result.push(aug);
    }
  }

  const wantEcon = comp.playstyle === 'Fast 9' || comp.playstyle.startsWith('Slow Roll');
  for (const tierLevel of [1, 2, 3] as const) {
    const existingForTier = result.filter((a) => a.tierLevel === tierLevel).length;
    if (existingForTier >= 2) continue;

    const candidates = tftData.augments
      .filter(
        (a) =>
          a.tierLevel === tierLevel &&
          !seen.has(a.apiName) &&
          (a.tierRank === 'S' || a.tierRank === 'A')
      )
      .sort((a, b) => {
        const prefA = wantEcon
          ? a.category === 'Kinh tế' || a.category === 'Trang bị'
            ? 0
            : 1
          : a.category === 'Giao tranh'
            ? 0
            : 1;
        const prefB = wantEcon
          ? b.category === 'Kinh tế' || b.category === 'Trang bị'
            ? 0
            : 1
          : b.category === 'Giao tranh'
            ? 0
            : 1;
        if (prefA !== prefB) return prefA - prefB;
        return a.avgPlace - b.avgPlace;
      });

    for (const c of candidates) {
      if (result.filter((a) => a.tierLevel === tierLevel).length >= 2) break;
      seen.add(c.apiName);
      result.push(c);
    }
  }

  return result.sort((a, b) => a.tierLevel - b.tierLevel || a.avgPlace - b.avgPlace).slice(0, 6);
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
      const catA = preferredCats.indexOf(a.category) === 0 ? 0 : 1;
      const catB = preferredCats.indexOf(b.category) === 0 ? 0 : 1;
      if (catA !== catB) return catA - catB;
      return (a.tier === 'S' ? 0 : 1) - (b.tier === 'S' ? 0 : 1);
    });

  const hash = comp.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const picked: TftWisp[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < pool.length && picked.length < 3; i += 1) {
    const candidate = pool[(hash + i * 3) % pool.length];
    if (candidate && !seen.has(candidate.apiName)) {
      seen.add(candidate.apiName);
      picked.push(candidate);
    }
  }
  return picked;
}

function buildScoutingMatchupChecklist(
  comp: MetaComp,
  carryChamp: Champion | undefined,
  tankChamp: Champion | undefined,
  lang: Language
): Array<{ title: string; rule: string; tag: string }> {
  const carryName =
    lang === 'en'
      ? carryChamp?.nameEn || carryChamp?.name || 'Primary carry'
      : carryChamp?.name || 'Chủ lực';
  const tankName =
    lang === 'en'
      ? tankChamp?.nameEn || tankChamp?.name || 'Main tank'
      : tankChamp?.name || 'Chống chịu';
  const range = carryChamp?.stats.range ?? 4;
  const isAp =
    carryChamp?.role === 'APCaster' ||
    carryChamp?.role === 'APFighter' ||
    comp.units.some((u) =>
      u.items.some((i) => AP_CORE_ITEM_IDS.has(resolveCanonicalItemId(i)))
    );

  return [
    {
      tag: tx('Vs assassins', 'Chống sát thủ'),
      title: tx('Protect against Rengar, Kha’Zix and Akali', 'Chống Rengar, Kha’Zix, Akali nhảy hàng sau'),
      rule:
        range >= 3
          ? tx(
              'Put a low-item unit next to {carry} in row 4 as bait, and pull one secondary tank back a row to peel leaping assassins.',
              'Đặt 1 tướng ít đồ cạnh {carry} ở góc hàng 4 làm mồi, kéo thêm 1 tướng chống chịu phụ lùi 1 hàng để chặn sát thủ.',
              { carry: carryName }
            )
          : tx(
              'Move {carry} one hex in from the edge if an enemy Rengar or Akali stands on the same side.',
              'Lùi {carry} vào 1 ô so với rìa bàn cờ nếu địch có Rengar hoặc Akali cùng cánh.',
              { carry: carryName }
            ),
    },
    {
      tag: tx('Vs diagonal snipes', 'Né đạn chéo'),
      title: tx('Dodge Avatar Lux and Ezreal', 'Né Lux Thế Thần và Ezreal'),
      rule: tx(
        'Use Mirror from Stage 4 when an enemy Lux or Ezreal stands diagonally opposite {carry}.',
        'Bật Lật góc từ Vòng 4 khi Lux hoặc Ezreal địch đứng chéo góc với {carry}.',
        { carry: carryName }
      ),
    },
    {
      tag: isAp ? tx('MR shred', 'Giảm kháng phép') : tx('Armor shred', 'Xuyên giáp'),
      title: tx('Fight on the same side as {tank}', 'Đánh cùng cánh với {tank}', { tank: tankName }),
      rule: isAp
        ? tx(
            'Keep {carry} on the same side as your Ionic Spark or Statikk Shiv holder to break the frontline faster.',
            'Xếp {carry} cùng cánh với tướng cầm Nỏ Sét hoặc Dao Điện để phá tuyến đầu nhanh hơn.',
            { carry: carryName }
          )
        : tx(
            'Keep {carry} behind {tank} and on the same side as your Last Whisper or Evenshroud source, so physical damage breaks enemy tanks first.',
            'Giữ {carry} sau {tank} và cùng cánh với nguồn Cung Xanh hoặc Giáp Vai Nguyệt Thần để bẻ tank địch trước.',
            { carry: carryName, tank: tankName }
          ),
    },
    {
      tag: tx('Lobby contention', 'Bể tướng'),
      title: tx('Pool check at 3-2 and 4-1', 'Kiểm tra bể tướng ở 3-2 và 4-1'),
      rule: tx(
        'Count who holds {carry} pairs before 4-1. If 2+ players contest it with more gold, roll one round earlier at 4-1.',
        'Đếm số người giữ cặp {carry} trước 4-1. Nếu từ 2 người tranh và nhiều vàng hơn, roll sớm 1 vòng ở 4-1.',
        { carry: carryName }
      ),
    },
  ];
}

export const CompDetailPage: React.FC<DetailPageCommonProps> = ({
  id,
  region,
  rankFilter,
  onNavigateDetail,
  onBack,
  onOpenInBuilder,
}) => {
  const { lang, t, locName, locDesc } = useLanguage();

  const [comps, setComps] = useState<MetaComp[]>(() => META_COMPS);
  const [loadedLive, setLoadedLive] = useState(false);
  const [stageTab, setStageTab] = useState<BoardStageTab>('final');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showOgPreview, setShowOgPreview] = useState(false);
  const [splashErr, setSplashErr] = useState(false);

  useEffect(() => {
    setStageTab('final');
    setShowHeatmap(false);
    setMirrored(false);
    setSplashErr(false);
  }, [id]);

  // Live numbers replace the bundled baseline; the page's thin top bar runs until they land
  const trackLive = useTrackLiveLoad();
  useEffect(() => {
    let cancelled = false;
    trackLive(fetchMetaComps({ region, tier: rankFilter, lang }))
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res.comps) && res.comps.length > 0) {
          setComps(mergeStaticAndLiveComps(res.comps));
        }
        setLoadedLive(true);
      })
      .catch(() => {
        if (!cancelled) setLoadedLive(true);
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive]);

  const comp = useMemo(() => comps.find((c) => c.id === id), [comps, id]);

  const handleCopyRiotCode = useCallback(() => {
    if (!comp) return;
    const code = encodeRiotTeamCode(comp.units);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(code).catch(() => undefined);
    }
    setCodeCopied(true);
    window.setTimeout(() => setCodeCopied(false), 2000);
  }, [comp]);

  const handleCopyShareUrl = useCallback(() => {
    if (!comp || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('comp', comp.id);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url.toString()).catch(() => undefined);
    }
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  }, [comp]);

  const localized = useMemo(
    () =>
      comp
        ? getCompLocalizedBundle(comp, lang)
        : { name: '', subtitle: '', whenToPlay: [], guide: [], tags: [] },
    [comp, lang]
  );
  const coreRoles = useMemo(
    () =>
      comp
        ? getCompCoreRoles(comp.units)
        : {
            primaryCarry: undefined as unknown as BoardUnit,
            carryChamp: undefined,
            primaryTank: undefined as unknown as BoardUnit,
            tankChamp: undefined,
          },
    [comp]
  );
  const stageBoards = useMemo(
    () =>
      comp
        ? buildThreeStageBoards(comp)
        : { stage2: [] as BoardUnit[], stage3: [] as BoardUnit[], final: [] as BoardUnit[] },
    [comp]
  );

  const rawActiveBoard =
    stageTab === 'stage2'
      ? stageBoards.stage2
      : stageTab === 'stage3'
        ? stageBoards.stage3
        : stageBoards.final;

  const displayedBoard = useMemo(
    () => (mirrored ? mirrorBoardUnits(rawActiveBoard) : rawActiveBoard),
    [rawActiveBoard, mirrored]
  );

  const rawHeatmap = useMemo<HexHeatPoint[]>(
    () => (comp && hasObservedSample(comp) ? comp.hexHeatmap ?? [] : []),
    [comp]
  );
  const displayedHeatmap = useMemo(
    () =>
      mirrored
        ? rawHeatmap.map((pt) => ({ ...pt, col: Math.max(0, Math.min(6, 6 - pt.col)) }))
        : rawHeatmap,
    [rawHeatmap, mirrored]
  );

  const stageSynergies = useMemo(
    () => calculateSynergies(displayedBoard).filter((s) => s.style > 0),
    [displayedBoard]
  );
  const finalSynergies = useMemo(
    () => (comp ? calculateSynergies(comp.units).filter((s) => s.style > 0) : []),
    [comp]
  );

  const lv9CapUnits = useMemo(
    () => (comp ? suggestLv9CapUnits(comp, finalSynergies, lang) : []),
    [comp, finalSynergies, lang]
  );

  // Unit-by-Unit Itemization Priority & BiS Delta Matrix (Primary Carry, Main Tank, Duo Carry, Support)
  const roleMatrixRows = useMemo((): CompRoleAssignment[] => {
    if (!comp) return [];
    const usedIds = new Set<string>();
    const rows: CompRoleAssignment[] = [];

    const pCarry = coreRoles.primaryCarry;
    const pCarryChamp = pCarry ? champById.get(pCarry.champId) : undefined;
    if (pCarry && pCarryChamp) {
      usedIds.add(pCarry.champId);
      rows.push({
        roleKey: 'primaryCarry',
        priorityRank: 1,
        roleTitle: tx('Primary carry', 'Chủ lực chính'),
        unit: pCarry,
        champ: pCarryChamp,
        ...buildUnitBisTrios(comp, pCarry),
        replacements: suggestCarryAltItems(pCarry, pCarryChamp, 4),
      });
    }

    const pTank = coreRoles.primaryTank;
    const pTankChamp = pTank ? champById.get(pTank.champId) : undefined;
    if (pTank && pTankChamp && !usedIds.has(pTank.champId)) {
      usedIds.add(pTank.champId);
      rows.push({
        roleKey: 'mainTank',
        priorityRank: 2,
        roleTitle: tx('Main tank', 'Chống chịu chính'),
        unit: pTank,
        champ: pTankChamp,
        ...buildUnitBisTrios(comp, pTank),
        replacements: suggestTankAltItems(pTank, 4),
      });
    }

    const remainingForDuo = comp.units
      .filter((u) => !usedIds.has(u.champId) && champById.has(u.champId))
      .sort((a, b) => {
        const ca = champById.get(a.champId)!;
        const cb = champById.get(b.champId)!;
        const score = (u: BoardUnit, ch: Champion) => {
          const nonTankItems = u.items.filter(
            (id) => !PURE_TANK_ITEM_IDS.has(resolveCanonicalItemId(id))
          ).length;
          const roleBonus = ch.role !== 'Tank' ? 20 : 0;
          return nonTankItems * 12 + roleBonus + ch.cost * 3 + (u.stars === 3 ? 10 : 0);
        };
        return score(b, cb) - score(a, ca);
      });

    const duoUnit = remainingForDuo[0];
    const duoChamp = duoUnit ? champById.get(duoUnit.champId) : undefined;
    if (duoUnit && duoChamp) {
      usedIds.add(duoUnit.champId);
      rows.push({
        roleKey: 'duoCarry',
        priorityRank: 3,
        roleTitle: tx('Duo carry', 'Phụ sát thương'),
        unit: duoUnit,
        champ: duoChamp,
        ...buildUnitBisTrios(comp, duoUnit),
        replacements: suggestCarryAltItems(duoUnit, duoChamp, 4),
      });
    }

    const remainingForSupport = comp.units
      .filter((u) => !usedIds.has(u.champId) && champById.has(u.champId))
      .sort((a, b) => {
        const ca = champById.get(a.champId)!;
        const cb = champById.get(b.champId)!;
        return b.items.length * 10 + cb.cost * 3 - (a.items.length * 10 + ca.cost * 3);
      });

    const supUnit = remainingForSupport[0];
    const supChamp = supUnit ? champById.get(supUnit.champId) : undefined;
    if (supUnit && supChamp) {
      usedIds.add(supUnit.champId);
      rows.push({
        roleKey: 'support',
        priorityRank: 4,
        roleTitle: tx('Support and utility', 'Hỗ trợ và hiệu ứng'),
        unit: supUnit,
        champ: supChamp,
        ...buildUnitBisTrios(comp, supUnit),
        replacements: buildSupportReplacements(supUnit, 4),
      });
    }

    return rows;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
  }, [comp, coreRoles, lang]);

  const checkpoints = useMemo(
    () => (comp ? buildSixCheckpoints(comp.playstyle) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [comp, lang]
  );

  const recommendedAugments = useMemo(
    () => (comp ? getRecommendedAugments(comp) : []),
    [comp]
  );
  const recommendedWisps = useMemo(() => (comp ? getRecommendedWisps(comp) : []), [comp]);
  const scoutingChecklist = useMemo(
    () =>
      comp
        ? buildScoutingMatchupChecklist(comp, coreRoles.carryChamp, coreRoles.tankChamp, lang)
        : [],
    [comp, coreRoles.carryChamp, coreRoles.tankChamp, lang]
  );

  const ogCardUrl = useMemo(
    () =>
      comp
        ? buildOgImageUrl({
            compId: comp.id,
            build: encodeBoardState(comp.units),
            title: localized.name,
            tier: comp.tier,
            avgPlace: comp.avgPlace,
            winRate: comp.winRate,
            top4Rate: comp.top4Rate,
            region,
            patch: `${tftData.setNumber}.1`,
          })
        : '',
    [comp, localized.name, region]
  );

  const placeBuckets = useMemo(
    () => (comp && hasObservedSample(comp) ? normalizeHistBuckets(comp.placeHist) : null),
    [comp]
  );

  const siblingComps = useMemo(
    () =>
      comps
        .filter((c) => c.tier === 'S' || c.tier === 'A' || c.id === comp?.id)
        .sort((a, b) => a.avgPlace - b.avgPlace)
        .slice(0, 6),
    [comps, comp?.id]
  );

  const riotCode = useMemo(() => (comp ? encodeRiotTeamCode(comp.units) : ''), [comp]);
  const compGoldCost = useMemo(
    () => (comp ? calculateBoardGoldCost(comp.units) : 0),
    [comp]
  );
  const stageBoardGoldCost = useMemo(
    () => calculateBoardGoldCost(displayedBoard),
    [displayedBoard]
  );

  if (!comp) {
    return (
      <TacticalStateView
        variant={loadedLive ? 'empty-search' : 'empty-cache'}
        title={tx('Composition "{id}" was not found', 'Không tìm thấy đội hình "{id}"', { id })}
        subtitle={tx(
          'Go back to the comp list or pick another one.',
          'Quay lại danh sách đội hình hoặc chọn đội hình khác.'
        )}
        actionLabel={tx('Back', 'Quay lại')}
        onAction={onBack}
      />
    );
  }

  const compDelta = Number((comp.avgPlace - 4.5).toFixed(2));
  const goldWord = tx('gold', 'vàng');
  const showHeat = showHeatmap && stageTab === 'final';

  const siblingOptions: TftSelectOption<string>[] = siblingComps.map((sib) => {
    const name = getCompLocalizedBundle(sib, lang).name;
    return {
      value: sib.id,
      label: name,
      textLabel: name,
      icon: (
        <span
          className={`w-4 text-center text-[11px] font-semibold ${
            sib.tier === 'S' ? 'text-[#F5A623]' : 'text-[#9CA3AF]'
          }`}
        >
          {sib.tier}
        </span>
      ),
    };
  });

  const stagePlan =
    stageTab === 'stage2'
      ? {
          lead: tx('Stage 2 (level 4/5):', 'Stage 2 (cấp 4/5):'),
          text: tx(
            'upgrade the frontline to 2★ and slot your first carry or tank item right away. Aim to keep 80+ HP into Krugs.',
            'nâng tuyến đầu lên 2★ và ghép ngay món đầu tiên cho tướng cầm đồ. Giữ trên 80 máu qua vòng Người Đá.'
          ),
        }
      : stageTab === 'stage3'
        ? {
            lead: tx('Stage 3-2 (level 6/7):', 'Stage 3-2 (cấp 6/7):'),
            text: tx(
              'shift toward your main trait units and keep the 50 gold interest floor.',
              'chuyển dần sang các tướng kích tộc/hệ chính, giữ mốc 50 vàng lấy lãi.'
            ),
          }
        : {
            lead: tx('Final board ({playstyle}):', 'Đội hình cuối ({playstyle}):', { playstyle: comp.playstyle }),
            text: tx(
              'keep the carry on the same side as your armor or MR shred. From Stage 4, scout each round and flip corners when needed.',
              'xếp chủ lực cùng cánh với nguồn xuyên giáp hoặc giảm kháng phép. Từ Stage 4, do thám mỗi vòng và lật góc khi cần.'
            ),
          };

  return (
    <div className="space-y-3">
      {/* Top row: back, comp switcher, actions */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button type="button" onClick={onBack} className={GHOST_BTN}>
            <ChevronGlyph direction="right" className="w-3.5 h-3.5 rotate-180" />
            <span>{tx('Back', 'Quay lại')}</span>
          </button>
          <TftSelect
            size="sm"
            value={comp.id}
            options={siblingOptions}
            onChange={(id2) => {
              if (id2 !== comp.id) onNavigateDetail({ kind: 'comp', id: id2 });
            }}
            prefix={tx('Other comps:', 'Đội hình khác:')}
            ariaLabel={tx('Switch comp', 'Chuyển đội hình')}
            className="max-w-[280px] sm:max-w-[360px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleCopyRiotCode}
            title={riotCode}
            className={GHOST_BTN}
          >
            {codeCopied ? (
              <CheckGlyph className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
            ) : (
              <CopyGlyph className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
            )}
            <span>
              {codeCopied
                ? t('comps.action.copied')
                : tx('Copy planner code', 'Chép mã Team Planner')}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={showOgPreview}
            onClick={() => setShowOgPreview((v) => !v)}
            className={`h-8 px-3 rounded-[8px] border text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer outline-none focus-visible:border-white/55 ${
              showOgPreview ? TOGGLE_ON : TOGGLE_OFF
            }`}
          >
            {tx('Share image', 'Ảnh chia sẻ')}
          </button>

          <button
            type="button"
            onClick={() => onOpenInBuilder(displayedBoard, localized.name)}
            className={PRIMARY_BTN}
          >
            {tx('Open builder', 'Mở Xếp bài')}
          </button>
        </div>
      </div>

      {/* Share image preview */}
      {showOgPreview && (
        <Panel
          lang={lang}
          title={tx('Share image', 'Ảnh chia sẻ')}
          subtitle={tx(
            '1200×630, built from the comp tier, stats and board.',
            '1200×630, tạo từ bậc, chỉ số và đội hình.'
          )}
          right={
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={handleCopyShareUrl} className={GHOST_BTN_SM}>
                {linkCopied ? (
                  <CheckGlyph className="w-3.5 h-3.5 text-[#10B981]" />
                ) : (
                  <CopyGlyph className="w-3.5 h-3.5 text-[#9CA3AF]" />
                )}
                <span>
                  {linkCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
                </span>
              </button>
              <a
                href={ogCardUrl}
                download={`${comp.id}-metatft-1200x630.png`}
                target="_blank"
                rel="noreferrer"
                className={GHOST_BTN_SM}
              >
                <ImportGlyph className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
                <span>{tx('Download PNG', 'Tải PNG')}</span>
              </a>
              <button
                type="button"
                onClick={() => setShowOgPreview(false)}
                aria-label={tx('Close preview', 'Đóng xem trước')}
                className="h-7 w-7 inline-flex items-center justify-center rounded-[8px] text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50"
              >
                <CloseGlyph className="w-4 h-4" />
              </button>
            </div>
          }
        >
          <div className="rounded-[8px] bg-[#111318] p-2 flex justify-center overflow-hidden">
            <img
              src={ogCardUrl}
              alt={localized.name}
              className="max-h-[280px] w-auto rounded-[4px] object-contain"
            />
          </div>
        </Panel>
      )}

      {/* Hero */}
      <div className="relative overflow-hidden bg-[#181B22] border border-white/[0.08] rounded-[10px]">
        {!splashErr && coreRoles.carryChamp?.splashIcon && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-full sm:w-[55%] select-none"
            style={{
              maskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
              WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 70%)',
            }}
          >
            <img
              src={splashThumb(coreRoles.carryChamp)}
              alt=""
              onError={splashFallback(coreRoles.carryChamp.splashIcon, () => setSplashErr(true))}
              className="w-full h-full object-cover object-top opacity-20"
            />
          </div>
        )}

        <div className="relative z-10 p-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <MetallicTierBadge tier={comp.tier} size="xl" className="mt-0.5" />
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                  <h1 className="font-tft-display text-xl sm:text-2xl text-[#F3F4F6] leading-tight">
                    {localized.name}
                  </h1>
                  <span className={CHIP}>{comp.playstyle}</span>
                  <span
                    className={`${CHIP} !text-[#F5A623] !bg-[#F5A623]/10`}
                    title={tx(
                      'Total board cost: {cost} gold (1★ = 1x, 2★ = 3x, 3★ = 9x)',
                      'Tổng giá đội hình: {cost} vàng (1★ = 1x, 2★ = 3x, 3★ = 9x)',
                      { cost: compGoldCost }
                    )}
                  >
                    <TftGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono-num">{compGoldCost}</span>
                    <span>{goldWord}</span>
                  </span>
                  <span className={`${CHIP} !text-[#9CA3AF]`}>
                    {tx('Difficulty', 'Độ khó')}
                    <span className="text-[#F3F4F6]">{localizeDifficulty(comp.difficulty, lang)}</span>
                  </span>
                  <span className={`${CHIP} !text-[#9CA3AF]`}>
                    {tx('Contested', 'Tranh bài')}
                    <span className="text-[#F3F4F6]">{localizeContested(comp.contested, lang)}</span>
                  </span>
                </div>

                <p className="text-[13px] text-[#9CA3AF]">{localized.subtitle}</p>

                <div className="flex flex-wrap items-center gap-1.5">
                  {localized.tags.map((tg, idx) => (
                    <span key={idx} className={CHIP}>
                      {tg}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-start gap-1.5">
              {comp.units.map((u, idx) => (
                <ChampPortrait
                  key={`${u.champId}-${idx}`}
                  champId={u.champId}
                  stars={u.stars}
                  items={u.items}
                  luxElement={u.luxElement}
                  size="sm9"
                  onClick={() => onNavigateDetail({ kind: 'unit', id: u.champId })}
                />
              ))}
            </div>
          </div>

          {/* Stat strip: label above value, no boxes */}
          <div className="mt-4 pt-4 border-t border-white/[0.06] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-x-8 gap-y-4 items-end">
            <div className="grid grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-4">
              <StatBlock label={t('comps.metric.avgPlace')}>
                <span className="font-mono-num" style={{ color: placeColor(comp.avgPlace) }}>
                  {comp.avgPlace.toFixed(2)}
                </span>
              </StatBlock>
              <StatBlock label={tx('Place vs 4.5', 'Chênh lệch')}>
                <span style={{ color: deltaColor(compDelta) }}>
                  <PlaceDelta delta={compDelta} />
                </span>
              </StatBlock>
              <StatBlock label={t('comps.metric.top4')}>
                <span className="font-mono-num">{comp.top4Rate.toFixed(1)}%</span>
              </StatBlock>
              <StatBlock label={t('comps.metric.win')}>
                <span className="font-mono-num">{comp.winRate.toFixed(1)}%</span>
              </StatBlock>
              <StatBlock label={t('comps.metric.pick')}>
                <span className="font-mono-num">{comp.pickRate.toFixed(2)}%</span>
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
                    avgPlace={comp.avgPlace}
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

      {/* Board by stage */}
      <Panel
        lang={lang}
        title={tx('Board by stage', 'Đội hình theo giai đoạn')}
        subtitle={
          stageTab === 'final'
            ? tx('Click a champion for details.', 'Nhấn vào tướng để xem chi tiết.')
            : tx('Derived from the final board, not measured data.', 'Suy ra từ đội hình cuối, không phải dữ liệu đo.')
        }
        estimated={stageTab !== 'final'}
        right={
          <TftSegmented<BoardStageTab>
            size="sm"
            ariaLabel={tx('Game stage', 'Giai đoạn')}
            value={stageTab}
            onChange={setStageTab}
            options={[
              { value: 'stage2', label: tx('Early', 'Đầu game') },
              { value: 'stage3', label: tx('Mid', 'Giữa game') },
              { value: 'final', label: tx('Final', 'Cuối game') },
            ]}
          />
        }
      >
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-x-6 gap-y-5">
          <div className="xl:col-span-7 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#9CA3AF]">
                <span>
                  <span className="font-mono-num text-[#E5E7EB]">{displayedBoard.length}</span>{' '}
                  {tx('units', 'tướng')}
                </span>
                <span className="text-[#848B98]" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#F5A623]">
                  <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                  <span className="font-mono-num">{stageBoardGoldCost}</span>
                  <span>{goldWord}</span>
                </span>
              </span>

              <div className="flex items-center gap-1.5">
                {displayedHeatmap.length > 0 && (
                  <button
                    type="button"
                    disabled={stageTab !== 'final'}
                    aria-pressed={showHeat}
                    onClick={() => setShowHeatmap((v) => !v)}
                    className={`${TOGGLE_BASE} ${showHeat ? TOGGLE_ON : TOGGLE_OFF}`}
                  >
                    {tx('Heatmap', 'Bản đồ nhiệt')}
                  </button>
                )}
                <button
                  type="button"
                  aria-pressed={mirrored}
                  onClick={() => setMirrored((v) => !v)}
                  className={`${TOGGLE_BASE} ${mirrored ? TOGGLE_ON : TOGGLE_OFF}`}
                >
                  {tx('Mirror', 'Lật góc')}
                </button>
              </div>
            </div>

            <div className="bg-[#111318] rounded-[8px] p-3 overflow-x-auto flex justify-center">
              <HexBoard
                units={displayedBoard}
                heatmap={displayedHeatmap}
                showHeatmap={showHeat && displayedHeatmap.length > 0}
                onHexClick={(row, col) => {
                  const hit = displayedBoard.find((u) => u.row === row && u.col === col);
                  if (hit) onNavigateDetail({ kind: 'unit', id: hit.champId });
                }}
                className="cursor-pointer"
              />
            </div>

            <p className="text-xs leading-relaxed text-[#D1D5DB]">
              <span className="font-semibold text-[#F3F4F6]">{stagePlan.lead}</span> {stagePlan.text}
            </p>
          </div>

          <div className="xl:col-span-5 min-w-0 space-y-5 xl:border-l xl:border-white/[0.06] xl:pl-6">
            <div className="space-y-2.5">
              <div>
                <h3 className="text-[13px] font-semibold text-[#F3F4F6]">
                  {t('builder.synergies')}{' '}
                  <span className="font-mono-num text-[#8B919C]">{stageSynergies.length}</span>
                </h3>
                <p className="mt-1 text-[11px] text-[#8B919C]">
                  {tx('Click a trait for details.', 'Nhấn vào tộc/hệ để xem chi tiết.')}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {stageSynergies.map((syn) => (
                  <TraitBadge
                    key={syn.trait.apiName}
                    activeTrait={syn}
                    onClick={() => onNavigateDetail({ kind: 'trait', id: syn.trait.apiName })}
                  />
                ))}
              </div>
            </div>

            <div className="pt-5 border-t border-white/[0.06] space-y-2.5">
              <div>
                <h3 className="text-[13px] font-semibold text-[#F3F4F6]">
                  {tx('Extra units at level 9', 'Tướng thêm ở cấp 9')}
                </h3>
                <p className="mt-1 text-[11px] text-[#8B919C]">
                  {tx('5-cost units that fit the active traits.', 'Tướng 5 vàng hợp với tộc/hệ đang có.')}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {lv9CapUnits.map(({ champ, sharedTrait }) => (
                  <EntityLink
                    key={champ.apiName}
                    kind="unit"
                    id={champ.apiName}
                    className="flex items-center gap-2 min-w-0 cursor-pointer group"
                  >
                    <ChampPortrait champId={champ.apiName} size="xs" showCost link={false} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#F3F4F6] truncate">
                        {locName(champ)}
                      </div>
                      {sharedTrait && (
                        <div className="text-[11px] text-[#8B919C] truncate">+{sharedTrait}</div>
                      )}
                      <div
                        className="text-[11px] font-mono-num font-semibold"
                        style={{ color: placeColor(champ.avgPlace) }}
                      >
                        {champ.avgPlace.toFixed(2)}
                      </div>
                    </div>
                  </EntityLink>
                ))}
              </div>
            </div>
          </div>
        </div>
      </Panel>

      {/* Item priority per unit */}
      <Panel
        lang={lang}
        title={tx('Item priority per unit', 'Ưu tiên trang bị theo từng tướng')}
        subtitle={tx(
          'Click a champion or item for details. Place is the comp average plus the build change.',
          'Nhấn vào tướng hoặc trang bị để xem chi tiết. Hạng TB tính theo hạng TB của đội hình cộng chênh lệch của bộ đồ.'
        )}
      >
        <div className="divide-y divide-white/[0.06]">
          {roleMatrixRows.map((row) => (
            <div
              key={row.unit.champId}
              className="py-4 first:pt-0 last:pb-0 grid grid-cols-1 lg:grid-cols-12 gap-x-6 gap-y-3 items-center"
            >
              <div className="lg:col-span-3 flex items-center gap-3 min-w-0">
                <ChampPortrait
                  champId={row.unit.champId}
                  stars={row.unit.stars}
                  items={row.unit.items}
                  luxElement={row.unit.luxElement}
                  size="md"
                  onClick={() => onNavigateDetail({ kind: 'unit', id: row.unit.champId })}
                />
                <div className="min-w-0 space-y-0.5">
                  <EntityLink
                    kind="unit"
                    id={row.unit.champId}
                    className="block text-[13px] font-semibold text-[#F3F4F6] hover:text-white truncate cursor-pointer"
                  >
                    {locName(row.champ)}
                  </EntityLink>
                  <div className="text-[11px] text-[#9CA3AF]">{row.roleTitle}</div>
                  <div className="text-[11px] text-[#8B919C]">
                    {tx('Priority', 'Ưu tiên')}{' '}
                    <span className="font-mono-num">{row.priorityRank}</span>
                    {' · '}
                    {tx('target', 'mục tiêu')}{' '}
                    <span className="font-mono-num">{row.unit.stars}★</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-2">
                {(row.bisCombos.length > 0 || row.bisGuideItems.length > 0) && (
                  <div className="text-[11px] text-[#8B919C]">
                    {tx('Best 3-item builds', 'Bộ 3 món tốt nhất')}
                  </div>
                )}
                <div className="space-y-2">
                  {row.bisGuideItems.length > 0 && (
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-1">
                        {row.bisGuideItems.map((iid, slotIdx) => (
                          <ItemIconLink key={`${iid}-${slotIdx}`} itemId={iid} size="sm" />
                        ))}
                      </div>
                      <span className="text-[11px] text-[#848B98] ml-auto lg:ml-0">
                        {tx('Guide', 'Gợi ý')}
                      </span>
                    </div>
                  )}
                  {row.bisCombos.map((combo, cIdx) => (
                    <div key={cIdx} className="flex items-center gap-4">
                      <div className="flex items-center gap-1">
                        {combo.items.map((iid, slotIdx) => (
                          <ItemIconLink key={`${iid}-${slotIdx}`} itemId={iid} size="sm" />
                        ))}
                      </div>
                      <div className="flex items-center gap-3 text-xs shrink-0 ml-auto lg:ml-0">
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
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-2">
                <div className="text-[11px] text-[#8B919C]">
                  {tx('Swap-in items', 'Món thay thế')}
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                  {row.replacements.map((alt) => (
                    <EntityLink
                      key={alt.apiName}
                      kind="item"
                      id={alt.apiName}
                      className="flex items-center gap-2 min-w-0 cursor-pointer group"
                    >
                      <ItemIcon itemId={alt.apiName} size="xs" />
                      <span className="text-[11px] text-[#D1D5DB] group-hover:text-white truncate">
                        {locName(alt)}
                      </span>
                    </EntityLink>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Economy by stage */}
      <Panel
        lang={lang}
        title={tx('Economy by stage', 'Kinh tế theo vòng')}
        subtitle={tx(
          'Sample checkpoints for {playstyle}. Not measured data.',
          'Mốc mẫu cho lối chơi {playstyle}. Không phải số liệu đo.',
          { playstyle: comp.playstyle }
        )}
        estimated
      >
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#F3F4F6]">
              {tx('Carousel priority', 'Ưu tiên đi chợ')}
            </h3>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
              {comp.carouselPriority.map((rawCompId, idx) => {
                const normId = resolveCanonicalItemId(rawCompId);
                const compItem = itemById.get(normId);
                if (!compItem) return null;

                const buildsInto: string[] = [];
                for (const u of comp.units) {
                  for (const eqRaw of u.items) {
                    const eq = itemById.get(resolveCanonicalItemId(eqRaw));
                    if (
                      eq &&
                      eq.composition.map(resolveCanonicalItemId).includes(normId) &&
                      !buildsInto.includes(eq.apiName)
                    ) {
                      buildsInto.push(eq.apiName);
                    }
                  }
                }

                return (
                  <React.Fragment key={`${normId}-${idx}`}>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[11px] font-mono-num text-[#8B919C]">{idx + 1}</span>
                      <ItemIconLink itemId={compItem.apiName} size="md" />
                      <div>
                        <EntityLink
                          kind="item"
                          id={compItem.apiName}
                          className="inline-block text-xs font-semibold text-[#F3F4F6] hover:text-white cursor-pointer"
                        >
                          {locName(compItem)}
                        </EntityLink>
                        {buildsInto.length > 0 && (
                          <div className="flex items-center gap-1 mt-1">
                            <ChevronGlyph direction="right" className="w-3 h-3 text-[#848B98]" />
                            {buildsInto.slice(0, 3).map((bid) => (
                              <ItemIconLink key={bid} itemId={bid} size="xs" />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {idx < comp.carouselPriority.length - 1 && (
                      <ChevronGlyph direction="right" className="w-4 h-4 text-[#848B98]" />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <div className="text-xs">
            <div className="hidden md:grid grid-cols-[64px_96px_132px_96px_minmax(0,1fr)] items-center gap-3 pb-2 text-[11px] text-[#8B919C] border-b border-white/[0.06]">
              <span>{tx('Stage', 'Vòng')}</span>
              <span>{tx('Level', 'Cấp')}</span>
              <span>{tx('Gold', 'Mốc vàng')}</span>
              <span>{tx('Safe HP', 'Ngưỡng máu')}</span>
              <span>{tx('What to do', 'Việc cần làm')}</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {checkpoints.map((cp) => (
                <div
                  key={cp.stage}
                  className="grid grid-cols-1 md:grid-cols-[64px_96px_132px_96px_minmax(0,1fr)] md:items-center gap-1.5 md:gap-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-3 md:block">
                    <span className="font-mono-num font-semibold text-[#F3F4F6]">{cp.stage}</span>
                    <span className="md:hidden text-[11px] text-[#9CA3AF] text-right">
                      <MonoNums text={`${cp.level} · ${cp.goldFloor} · ${cp.safeHp}`} />
                    </span>
                  </div>
                  <span className="hidden md:inline text-[#E5E7EB]">
                    <MonoNums text={cp.level} />
                  </span>
                  <span className="hidden md:inline text-[#F5A623]">
                    <MonoNums text={cp.goldFloor} />
                  </span>
                  <span className="hidden md:inline-flex items-center gap-1 text-[#E5E7EB]">
                    <TftStatIcon stat="hp" className="w-3 h-3" />
                    <span>
                      <MonoNums text={cp.safeHp} />
                    </span>
                  </span>
                  <span className="text-[#D1D5DB] leading-relaxed">{cp.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      {/* Augments, wisps, game plan, scouting */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-7 min-w-0 space-y-3">
          <Panel
            lang={lang}
            title={t('comps.drawer.augments')}
            subtitle={tx(
              'Silver, gold and prismatic. Click one for details.',
              'Bạc, vàng và Kim Cương. Nhấn vào lõi để xem chi tiết.'
            )}
          >
            <div className="divide-y divide-white/[0.06]">
              {recommendedAugments.map((aug) => {
                const delta = Number((aug.avgPlace - 4.5).toFixed(2));
                const levelCls =
                  aug.tierLevel === 3
                    ? 'text-[#E5E7EB] bg-white/[0.10]'
                    : aug.tierLevel === 2
                      ? 'text-[#F5A623] bg-[#F5A623]/10'
                      : 'text-[#9CA3AF] bg-white/[0.06]';

                return (
                  <AugmentTooltipTrigger
                    key={aug.apiName}
                    augmentId={aug.apiName}
                    className="block"
                  >
                    <EntityLink
                      kind="augment"
                      id={aug.apiName}
                      className="py-2.5 flex items-center justify-between gap-3 cursor-pointer group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={aug.icon}
                          alt={locName(aug)}
                          className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#F3F4F6] truncate">
                              {locName(aug)}
                            </span>
                            <span
                              className={`px-1.5 h-[18px] inline-flex items-center rounded-[4px] text-[10px] font-medium shrink-0 ${levelCls}`}
                            >
                              {t(`aug.level.${aug.tierLevel}` as const)}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8B919C] truncate mt-0.5">
                            {locDesc(aug)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-xs">
                        <span
                          className="w-10 text-right font-mono-num font-semibold"
                          style={{ color: placeColor(aug.avgPlace) }}
                        >
                          {aug.avgPlace.toFixed(2)}
                        </span>
                        <span
                          className="w-14 text-right font-semibold"
                          style={{ color: deltaColor(delta) }}
                        >
                          <PlaceDelta delta={delta} />
                        </span>
                        <span
                          className={`w-5 h-[18px] inline-flex items-center justify-center rounded-[4px] text-[10px] font-semibold ${gradeCls(
                            aug.tierRank
                          )}`}
                        >
                          {aug.tierRank}
                        </span>
                      </div>
                    </EntityLink>
                  </AugmentTooltipTrigger>
                );
              })}
            </div>
          </Panel>

          <Panel
            lang={lang}
            title={t('db.sub.wisps')}
            subtitle={tx('Suggested by playstyle. No measured data.', 'Gợi ý theo lối chơi. Chưa có số liệu đo.')}
            estimated
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-4">
              {recommendedWisps.map((wisp) => (
                <div key={wisp.apiName} className="space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={wisp.icon}
                        alt={locName(wisp)}
                        className="w-8 h-8 rounded-[6px] bg-[#111318] object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#F3F4F6] truncate">
                          {locName(wisp)}
                        </div>
                        <div className="text-[11px] text-[#8B919C]">
                          {localizeWispCategory(wisp.category, lang)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`w-5 h-[18px] inline-flex items-center justify-center rounded-[4px] text-[10px] font-semibold shrink-0 ${gradeCls(
                        wisp.tier
                      )}`}
                    >
                      {wisp.tier}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-[#D1D5DB]">{locDesc(wisp)}</p>
                  <div className="text-[11px] text-[#F5A623]">
                    <span className="font-mono-num">{wisp.cost}</span> {goldWord}
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="xl:col-span-5 min-w-0 space-y-3">
          <Panel lang={lang} title={tx('Game plan', 'Hướng dẫn chơi')}>
            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-[#F3F4F6]">
                  {tx('When to play', 'Khi nào nên chơi')}
                </h3>
                <ul className="space-y-1.5">
                  {localized.whenToPlay.map((cond, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[#D1D5DB] leading-relaxed">
                      <span
                        aria-hidden="true"
                        className="mt-[7px] w-1 h-1 rounded-full bg-[#848B98] shrink-0"
                      />
                      <span>{cond}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-4 border-t border-white/[0.06] space-y-2">
                <h3 className="text-xs font-semibold text-[#F3F4F6]">
                  {tx('Stage-by-stage plan', 'Lộ trình theo vòng')}
                </h3>
                <ol className="space-y-1.5">
                  {localized.guide.map((step, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-[#D1D5DB] leading-relaxed">
                      <span className="w-3 shrink-0 font-mono-num text-[#8B919C]">{idx + 1}</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </Panel>

          <Panel lang={lang} title={tx('Scouting and matchups', 'Do thám đối thủ')}>
            <div className="divide-y divide-white/[0.06]">
              {scoutingChecklist.map((item, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#F3F4F6]">{item.title}</span>
                    <span className="px-1.5 h-[18px] inline-flex items-center rounded-[4px] bg-white/[0.06] text-[10px] font-medium text-[#9CA3AF] whitespace-nowrap shrink-0">
                      {item.tag}
                    </span>
                  </div>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">{item.rule}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};
