import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CompItemBoostsSection } from '../comps/comp-item-boosts-ui';
import { createPortal } from 'react-dom';
import { copyText } from '../../lib/ui/copy-text';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { parseLevelPlan } from '../../lib/comp-level-plan';
import { ChampionImage } from '../common/ChampionImage';
import { useTrackLiveLoad } from './detail-live-loading';
import { COMP_COACHING_EN, HIDDEN_COMP_IDS, META_COMPS, withCuratedDefinition } from '../../data/metaComps';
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
import { getAcademyCompPreset } from '../../data/roll-academy';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildRollAcademyLink } from '../../lib/seo/roll-academy-link';
import type {
  ActiveTrait,
  Augment,
  BoardUnit,
  Champion,
  ItemComboStat,
  MetaComp,
  PlaystyleTag,
  TftItem,
  UnitPresence,
} from '../../types/tft';
import { buildOgImageUrl, fetchMetaComps } from '../../utils/apiClient';
import { encodeBoardState, encodeRiotTeamCode } from '../../utils/boardCodec';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon, type ItemIconProps } from '../common/ItemIcon';
import { TftGoldCoinIcon, TftStatIcon } from '../common/TftIcons';
import { CheckIcon, ChevronIcon, CloseIcon, CopyIcon, ImportIcon } from '../common/ui-icons';
import { AugmentTooltipTrigger, HintTooltip, ItemTooltipTrigger } from '../common/TftTooltip';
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
import { TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect, type TftSelectOption } from '../primitives/TftSelect';
import type { DetailPageCommonProps } from './detailTypes';
import { placeColor, deltaColor, EstimatedTag, PlaceBars, SectionHead, StatBlock } from './detail-ui';
import { DifficultyBadge, PlaystyleBadge } from '../comps/comp-badges';
import { PatchTrendChip } from '../comps/comp-signals-ui';
import { hasObservedSample } from '../../lib/observed-stats';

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
          className="cursor-pointer"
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
  /** A stage such as '3-2' (from the comp's own plan, so any stage, not a fixed set) */
  stage: string;
  level: string;
  goldFloor: string;
  safeHp: string;
  action: string;
}

// Unlock-only champions never show in the shop on their own, so they are not a "just add one" suggestion
const fiveCostChamps = (): Champion[] => tftData.champions.filter((c) => c.cost === 5 && !c.isSummon && !c.unlockCondition);

/** Level a champion's unlock quest needs ("Req. Lvl 7 - …"), 0 when it has no level gate, -1 when it is not locked. */
function unlockLevelOf(champId: string): number {
  const c = champById.get(champId);
  if (!c?.unlockCondition) return -1;
  const m = /Lvl\s*(\d+)/i.exec(c.unlockConditionEn || '') || /Cấp\s*(\d+)/i.exec(c.unlockCondition);
  return m ? Number(m[1]) : 0;
}
/** Stage 2 (Lv 4/5): only units that can be in the shop from the start. */
const fitsOpener = (champId: string) => unlockLevelOf(champId) === -1;
/** Stage 3 (Lv 6/7): no unlocks gated at Lv 7 or higher, and no 7-cost or two-slot units. */
const fitsMidgame = (champId: string) => {
  const c = champById.get(champId);
  return !!c && unlockLevelOf(champId) < 7 && c.cost <= 5 && c.slots !== 2;
};
let FIVE_COST_CHAMPS = fiveCostChamps();
onActiveSetChange(() => {
  FIVE_COST_CHAMPS = fiveCostChamps();
});

// Flat UI: blocks are separated by fill and small gaps, never by neutral borders or shadows.
const CARD = 'rounded-[10px] bg-[#181B22] p-4';
const WELL = 'rounded-[8px] bg-[#111318]';
const SECTION_TITLE = 'text-[13px] font-semibold leading-tight text-[#F3F4F6]';
const LABEL = 'text-[11px] text-[#8B919C]';
const BTN =
  'h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer';
const BTN_PRIMARY =
  'btn-primary h-8 px-3.5 text-xs shrink-0';
const TOGGLE_BASE =
  'h-7 px-2.5 rounded-[8px] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer';
const TOGGLE_ON = 'bg-[#2B303C] text-[#F3F4F6]';
const TOGGLE_OFF = 'bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB]';

/** Augment tier label colour: silver grey, gold amber, prismatic light. */
function augLevelColor(level: number): string {
  if (level === 3) return 'text-[#E5E7EB]';
  if (level === 2) return 'text-[#F5A623]';
  return 'text-[#9CA3AF]';
}

const Dash: React.FC = () => <span className="font-mono-num text-[#848B98]">—</span>;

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

/** One bullet of the game plan. */
const PlanLine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className="flex items-start gap-2 text-xs leading-relaxed text-[#D1D5DB]">
    <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#848B98]" />
    <span>{children}</span>
  </li>
);

/** Collapsed-by-default block for secondary info. */
const Fold: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <details className="group rounded-[10px] bg-[#181B22]">
    <summary
      className={`flex cursor-pointer list-none items-center justify-between gap-2 rounded-[10px] px-4 py-3 ${SECTION_TITLE} [&::-webkit-details-marker]:hidden`}
    >
      {title}
      <ChevronIcon direction="down" className="h-3.5 w-3.5 text-[#8B919C] group-open:rotate-180" />
    </summary>
    <div className="px-4 pb-4">{children}</div>
  </details>
);

/** Units on a share of this comp's observed boards: portrait with the percentage under it. */
const UnitShareRow: React.FC<{ label: string; hint: string; units: UnitPresence[] }> = ({ label, hint, units }) => {
  if (units.length === 0) return null;
  return (
    <div className={`${WELL} p-2.5`}>
      <HintTooltip title={label} text={hint}>
        <span className="cursor-help text-xs font-semibold text-[#F3F4F6]">{label}</span>
      </HintTooltip>
      <div className="mt-2 flex flex-wrap gap-x-2 gap-y-2.5">
        {units.map((u) => (
          <div key={u.champId} className="flex w-9 flex-col items-center">
            <ChampPortrait champId={u.champId} size="xs" />
            <span className="mt-1 font-mono-num text-[11px] font-semibold leading-none text-[#D1D5DB]">
              {Math.round(u.share)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/** Share image preview, opened from the Share action so it stays out of the page flow. */
const ShareImageDialog: React.FC<{
  imageUrl: string;
  alt: string;
  fileName: string;
  linkCopied: boolean;
  onCopyLink: () => void;
  onClose: () => void;
}> = ({ imageUrl, alt, fileName, linkCopied, onCopyLink, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Portaled to <body>: an animated ancestor would otherwise become the containing block of `fixed`
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tx('Share image', 'Ảnh chia sẻ')}
        className="w-full max-w-[640px] rounded-[10px] bg-[#181B22] p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className={SECTION_TITLE}>{tx('Share image', 'Ảnh chia sẻ')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('Close', 'Đóng')}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[8px] text-[#9CA3AF] hover:bg-white/[0.06] hover:text-white"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
        <div className={`${WELL} mt-3 overflow-hidden`}>
          <img src={imageUrl} alt={alt} className="block aspect-[1200/630] h-auto w-full object-contain" />
        </div>
        <div className="mt-3 flex flex-wrap justify-end gap-1.5">
          <button type="button" onClick={onCopyLink} className={BTN}>
            {linkCopied ? (
              <CheckIcon className="h-3.5 w-3.5 text-[#10B981]" />
            ) : (
              <CopyIcon className="h-3.5 w-3.5 text-[#9CA3AF]" />
            )}
            <span>{linkCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}</span>
          </button>
          <a href={imageUrl} download={fileName} target="_blank" rel="noreferrer" className={BTN}>
            <ImportIcon className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
            <span>{tx('Download PNG', 'Tải PNG')}</span>
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
};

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
  // A payload cached in the browser can still hold a comp the owner has since hidden
  const merged = liveComps.filter((lc) => !HIDDEN_COMP_IDS.has(lc.id)).map((lc) => {
    const base = staticById.get(lc.id);
    if (!base) return lc;
    return withCuratedDefinition({
      ...base,
      ...lc,
      nameEn: lc.nameEn || base.nameEn,
      subtitleEn: lc.subtitleEn || base.subtitleEn,
      earlyUnits: lc.earlyUnits?.length ? lc.earlyUnits : base.earlyUnits,
      carouselPriority: lc.carouselPriority?.length ? lc.carouselPriority : base.carouselPriority,
      bestAugments: lc.bestAugments?.length ? lc.bestAugments : base.bestAugments,
      whenToPlay: lc.whenToPlay?.length ? lc.whenToPlay : base.whenToPlay,
      guide: lc.guide?.length ? lc.guide : base.guide,
    });
  });
  // Static comps the live engine dropped on purpose (unseen in ranked) stay reachable by direct link and
  // in the switcher, but without their bundled numbers: 'gamesSampled: 0' makes every stat render '—'
  // (they used to come back with old PBE numbers shown as current)
  const seen = new Set(merged.map((c) => c.id));
  for (const sc of META_COMPS) {
    if (!seen.has(sc.id)) merged.push({ ...sc, gamesSampled: 0 });
  }
  return merged;
}

function getCompLocalizedBundle(comp: MetaComp, lang: Language): {
  name: string;
  whenToPlay: string[];
  guide: string[];
} {
  if (lang === 'vi') {
    return {
      name: comp.name,
      whenToPlay:
        comp.whenToPlay && comp.whenToPlay.length > 0
          ? comp.whenToPlay
          : ['Có mảnh trang bị hợp cho chủ lực và nâng được tuyến đầu 2★ ở Stage 2.'],
      guide:
        comp.guide && comp.guide.length > 0
          ? comp.guide
          : ['Giữ 50 vàng lấy lãi và chuyển sang khung chủ lực ở cấp mục tiêu.'],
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

  return {
    name: safeName,
    whenToPlay: safeWhen,
    guide: safeGuide,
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
    if (champById.has(cid) && fitsOpener(cid) && !openerIds.includes(cid)) {
      openerIds.push(cid);
    }
  }
  const lowCostFromFinal = [...comp.units]
    .filter((u) => (champById.get(u.champId)?.cost ?? 5) <= 3 && fitsOpener(u.champId))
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
    .filter((u) => (champById.get(u.champId)?.cost ?? 5) <= 4 && fitsMidgame(u.champId))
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
      if (!midIds.includes(u.champId) && fitsMidgame(u.champId)) midIds.push(u.champId);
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

function suggestLv9CapUnits(comp: MetaComp, synergies: ActiveTrait[]): Champion[] {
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

    if (c.apiName === 'DA_18_ElderDragon') score += hasRiftbeast ? 52 : -30;

    for (const tName of c.traits) {
      const syn = synergyByTrait.get(tName);
      if (!syn) continue;
      score += syn.nextBreakpoint !== null && syn.count + 1 >= syn.nextBreakpoint ? 40 : 22;
    }

    return { champ: c, score };
  });

  scored.sort((a, b) => b.score - a.score || a.champ.avgPlace - b.champ.avgPlace);
  return scored.slice(0, 3).map(({ champ }) => champ);
}

/** "12%" / "<1%": a build's share of the boards it was counted in */
function shareLabel(games: number, base: number): string {
  const pct = (games / Math.max(1, base)) * 100;
  return pct < 1 ? '<1%' : `${Math.round(pct)}%`;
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
  // Full 3-item builds first (a 2-item entry is a build caught half-way), then the rest; a build seen on
  // fewer than 3 boards is noise ("5.38 ▼1.29" off two games) unless nothing better exists
  const ordered = [...observed].sort((a, b) => Number(b.items.length >= 3) - Number(a.items.length >= 3));
  for (const entry of ordered) {
    const items = known(entry.items);
    if (items.length === 0) continue;
    if (entry.games < 3 && bisCombos.length > 0) continue;
    bisCombos.push({ ...entry, items });
    if (bisCombos.length >= 3) break;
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

function templateCheckpoints(playstyle: PlaystyleTag): EconomyCheckpoint[] {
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

/**
 * The comp's own leveling plan drives the timeline (the playstyle template used to contradict it, e.g.
 * "Lv 9 @ 5-2" for a comp that stops at Lv 8). Gold floor, safe HP and the tip are borrowed from the
 * template step at the same level when there is one.
 */
function buildSixCheckpoints(comp: MetaComp): EconomyCheckpoint[] {
  const template = templateCheckpoints(comp.playstyle);
  const plan = parseLevelPlan(comp.guide);
  if (plan.length === 0) return template;
  const lv = tx('Lv', 'Cấp');
  return plan.map(({ lv: n, stage }) => {
    const t = template.find((x) => x.level === `${lv} ${n}`);
    return {
      stage,
      level: `${lv} ${n}`,
      goldFloor: t?.goldFloor ?? '',
      safeHp: t?.safeHp ?? '',
      action: t?.action ?? tx('Level to {n}.', 'Lên cấp {n}.', { n }),
    };
  });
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

  // Only the comp's own augments: never pad tiers with generic picks unrelated to the comp
  return result.sort((a, b) => a.tierLevel - b.tierLevel || a.avgPlace - b.avgPlace).slice(0, 6);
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
      title: tx('Protect against assassins like Akali', 'Chống sát thủ như Akali nhảy hàng sau'),
      rule:
        range >= 3
          ? tx(
              'Put a low-item unit next to {carry} in row 4 as bait, and pull one secondary tank back a row to peel leaping assassins.',
              'Đặt 1 tướng ít đồ cạnh {carry} ở góc hàng 4 làm mồi, kéo thêm 1 tướng chống chịu phụ lùi 1 hàng để chặn sát thủ.',
              { carry: carryName }
            )
          : tx(
              'Move {carry} one hex in from the edge if an enemy assassin (e.g. Akali) stands on the same side.',
              'Lùi {carry} vào 1 ô so với rìa bàn cờ nếu địch có sát thủ (ví dụ Akali) cùng cánh.',
              { carry: carryName }
            ),
    },
    {
      tag: tx('Vs diagonal snipes', 'Né đạn chéo'),
      title: tx('Dodge diagonal snipes like Ezreal', 'Né đòn bắn chéo góc như Ezreal'),
      rule: tx(
        'Use Mirror from Stage 4 when an enemy long-range carry (e.g. Ezreal) stands diagonally opposite {carry}.',
        'Bật Lật góc từ Vòng 4 khi chủ lực tầm xa của địch (ví dụ Ezreal) đứng chéo góc với {carry}.',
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
  const { lang, locale, t, locName } = useLanguage();

  const [comps, setComps] = useState<MetaComp[]>(() => META_COMPS);
  const [loadedLive, setLoadedLive] = useState(false);
  const [stageTab, setStageTab] = useState<BoardStageTab>('final');
  const [mirrored, setMirrored] = useState(false);
  const [codeCopied, setCodeCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const isPhone = useIsPhone(); // Roll Academy is desktop-only: no practice link on phones

  useEffect(() => {
    setStageTab('final');
    setMirrored(false);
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

  const handleCopyRiotCode = useCallback(async () => {
    if (!comp) return;
    // Say "copied" only when it really is (blocked clipboard in webviews / plain HTTP)
    if (!(await copyText(encodeRiotTeamCode(comp.units)))) return;
    setCodeCopied(true);
    window.setTimeout(() => setCodeCopied(false), 2000);
  }, [comp]);

  const handleCopyShareUrl = useCallback(async () => {
    if (!comp || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('comp', comp.id);
    if (!(await copyText(url.toString()))) return;
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  }, [comp]);

  const localized = useMemo(
    () =>
      comp
        ? getCompLocalizedBundle(comp, lang)
        : { name: '', whenToPlay: [], guide: [] },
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

  const stageSynergies = useMemo(
    () => calculateSynergies(displayedBoard).filter((s) => s.style > 0),
    [displayedBoard]
  );
  const finalSynergies = useMemo(
    () => (comp ? calculateSynergies(comp.units).filter((s) => s.style > 0) : []),
    [comp]
  );

  const lv9CapUnits = useMemo(
    () => (comp ? suggestLv9CapUnits(comp, finalSynergies) : []),
    [comp, finalSynergies]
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
    () => (comp ? buildSixCheckpoints(comp) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [comp, lang]
  );

  const recommendedAugments = useMemo(
    () => (comp ? getRecommendedAugments(comp) : []),
    [comp]
  );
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

  // Top S/A comps for the switcher; the open comp is always listed so the select never shows a blank
  const siblingComps = useMemo(() => {
    const top = comps
      .filter((c) => c.tier === 'S' || c.tier === 'A' || c.id === comp?.id)
      .sort((a, b) => a.avgPlace - b.avgPlace)
      .slice(0, 6);
    const current = comp ? comps.find((c) => c.id === comp.id) : undefined;
    return current && !top.includes(current) ? [...top, current] : top;
  }, [comps, comp]);

  // Carousel order: each component with the finished items of this comp it builds into
  const carouselPlan = useMemo(() => {
    if (!comp) return [];
    const plan: Array<{ itemId: string; buildsInto: string[] }> = [];
    for (const rawId of comp.carouselPriority) {
      const normId = resolveCanonicalItemId(rawId);
      const item = itemById.get(normId);
      if (!item) continue;
      const buildsInto: string[] = [];
      for (const u of comp.units) {
        for (const eqRaw of u.items) {
          const eq = itemById.get(resolveCanonicalItemId(eqRaw));
          if (eq && eq.composition.map(resolveCanonicalItemId).includes(normId) && !buildsInto.includes(eq.apiName)) {
            buildsInto.push(eq.apiName);
          }
        }
      }
      plan.push({ itemId: item.apiName, buildsInto: buildsInto.slice(0, 3) });
    }
    return plan;
  }, [comp]);

  const stageBoardGoldCost = useMemo(
    () => calculateBoardGoldCost(displayedBoard),
    [displayedBoard]
  );

  // A comp that only exists in live data isn't there until the fetch lands: wait quietly instead of
  // flashing "not found" (announced as a status to screen readers) on a valid link
  if (!comp && !loadedLive) return <div className="min-h-[480px]" aria-busy="true" />;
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

  const observed = hasObservedSample(comp);
  const goldWord = tx('gold', 'vàng');
  const hasPresence = observed && ((comp.coreUnits?.length ?? 0) > 0 || (comp.flexUnits?.length ?? 0) > 0);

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
  const academyPreset = getAcademyCompPreset(comp, localized.name);

  return (
    <div className="space-y-3">
      {/* Top row: back, comp switcher, actions */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <button type="button" onClick={onBack} className={BTN}>
            <ChevronIcon direction="right" className="h-3.5 w-3.5 rotate-180" />
            <span>{tx('Back', 'Quay lại')}</span>
          </button>
          <TftSelect
            size="sm"
            value={comp.id}
            options={siblingOptions}
            onChange={(id2) => {
              if (id2 !== comp.id) onNavigateDetail({ kind: 'comp', id: id2 });
            }}
            prefix={tx('Comp:', 'Đội hình:')}
            ariaLabel={tx('Switch comp', 'Chuyển đội hình')}
            className="max-w-[280px] sm:max-w-[360px]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <HintTooltip
            title={tx('Copy game code', 'Chép mã game')}
            text={tx(
              'In TFT, open Team Planner and paste the code to load this comp.',
              'Trong game, mở Team Planner và dán mã để nạp đội hình này.'
            )}
          >
            <button type="button" onClick={handleCopyRiotCode} className={BTN}>
              {codeCopied ? (
                <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[#10B981]" />
              ) : (
                <CopyIcon className="h-3.5 w-3.5 shrink-0 text-[#9CA3AF]" />
              )}
              <span>{codeCopied ? t('comps.action.copied') : tx('Copy game code', 'Chép mã game')}</span>
            </button>
          </HintTooltip>
          <button type="button" onClick={() => setShareOpen(true)} className={BTN}>
            {tx('Share', 'Chia sẻ')}
          </button>
          {academyPreset && !isPhone && (
            <a href={buildRollAcademyLink(locale, academyPreset)} className={BTN}>
              {tx('Practice rolling this comp', 'Luyện roll đội hình này')}
            </a>
          )}
          <button
            type="button"
            onClick={() => onOpenInBuilder(displayedBoard, localized.name)}
            className={BTN_PRIMARY}
          >
            {tx('Open builder', 'Mở Xếp bài')}
          </button>
        </div>
      </div>

      {/* Summary: name, tier, badges, the four stats, then the board and its traits */}
      <section className="relative overflow-hidden rounded-[10px] bg-[#181B22] p-4">
        {coreRoles.carryChamp && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-0 h-44 w-full select-none sm:w-3/5"
            style={{
              maskImage: 'radial-gradient(ellipse at top right, #000 0%, transparent 72%)',
              WebkitMaskImage: 'radial-gradient(ellipse at top right, #000 0%, transparent 72%)',
            }}
          >
            <ChampionImage
              championId={coreRoles.carryChamp.apiName}
              kind="hero"
              hideMissing
              alt=""
              className="h-full w-full object-cover object-[50%_28%] opacity-15"
            />
          </div>
        )}

        <div className="relative z-10">
          <div className="flex flex-col gap-x-8 gap-y-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <MetallicTierBadge tier={comp.tier} size="xl" />
              <div className="min-w-0">
                <h1 className="font-tft-display text-xl leading-tight text-[#F3F4F6] sm:text-2xl">
                  {localized.name}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <PlaystyleBadge playstyle={comp.playstyle} />
                  <DifficultyBadge difficulty={comp.difficulty} />
                </div>
              </div>
            </div>

            {/* Seeded comps with no ranked boards behind them carry placeholder numbers: show a dash */}
            <div className="grid grid-cols-4 gap-x-4 sm:gap-x-8 lg:shrink-0">
              <StatBlock label={tx('Avg', 'TB')}>
                {observed ? (
                  <span className="inline-flex items-baseline gap-1.5">
                    <span className="font-mono-num" style={{ color: placeColor(comp.avgPlace) }}>
                      {comp.avgPlace.toFixed(2)}
                    </span>
                    {comp.patchTrend && (
                      <span className="hidden sm:inline">
                        <PatchTrendChip trend={comp.patchTrend} />
                      </span>
                    )}
                  </span>
                ) : (
                  <Dash />
                )}
              </StatBlock>
              <StatBlock label={tx('Pick', 'TL chọn')}>
                {observed ? <span className="font-mono-num">{comp.pickRate.toFixed(1)}%</span> : <Dash />}
              </StatBlock>
              <StatBlock label={tx('Win', 'Top 1')}>
                {observed ? <span className="font-mono-num">{comp.winRate.toFixed(1)}%</span> : <Dash />}
              </StatBlock>
              <StatBlock label="Top 4">
                {observed ? <span className="font-mono-num">{comp.top4Rate.toFixed(1)}%</span> : <Dash />}
              </StatBlock>
            </div>
          </div>

          <div className="mt-4 grid gap-x-6 gap-y-4 lg:grid-cols-[auto_minmax(0,1fr)]">
            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <div className="flex items-center gap-2">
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
                  {stageTab !== 'final' && <EstimatedTag lang={lang} />}
                </div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#F5A623]">
                    <TftGoldCoinIcon className="h-3 w-3 shrink-0" />
                    <span className="font-mono-num">{stageBoardGoldCost}</span>
                    <span>{goldWord}</span>
                  </span>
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

              <div className={`${WELL} flex justify-center overflow-x-auto p-1.5 sm:p-3`}>
                <HexBoard
                  units={displayedBoard}
                  onHexClick={(row, col) => {
                    const hit = displayedBoard.find((u) => u.row === row && u.col === col);
                    if (hit) onNavigateDetail({ kind: 'unit', id: hit.champId });
                  }}
                  className="cursor-pointer"
                />
              </div>
            </div>

            <div className="min-w-0 space-y-4">
              <div>
                <h2 className={SECTION_TITLE}>{t('builder.synergies')}</h2>
                <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {stageSynergies.map((syn) => (
                    <TraitBadge
                      key={syn.trait.apiName}
                      activeTrait={syn}
                      onClick={() => onNavigateDetail({ kind: 'trait', id: syn.trait.apiName })}
                    />
                  ))}
                </div>
              </div>

              {lv9CapUnits.length > 0 && (
                <div>
                  <h2 className={SECTION_TITLE}>{tx('Add at level 9', 'Thêm ở cấp 9')}</h2>
                  <div className="mt-2 flex items-center gap-1.5">
                    {lv9CapUnits.map((champ) => (
                      <ChampPortrait key={champ.apiName} champId={champ.apiName} size="xs" />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Items per carry, then the carousel order */}
      {(roleMatrixRows.length > 0 || carouselPlan.length > 0) && (
        <section className={CARD}>
          <SectionHead lang={lang} title={tx('Items by unit', 'Trang bị theo tướng')} />
          {roleMatrixRows.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {roleMatrixRows.map((row) => (
                <div
                  key={row.unit.champId}
                  className={`${WELL} grid gap-x-5 gap-y-2 p-2 sm:grid-cols-[190px_minmax(0,1fr)] sm:items-center`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ChampPortrait champId={row.unit.champId} stars={row.unit.stars} size="xs" />
                    <div className="min-w-0">
                      <EntityLink
                        kind="unit"
                        id={row.unit.champId}
                        className="block cursor-pointer truncate text-[13px] font-semibold text-[#F3F4F6] hover:text-white"
                      >
                        {locName(row.champ)}
                      </EntityLink>
                      <div className="text-[11px] text-[#8B919C]">{row.roleTitle}</div>
                    </div>
                  </div>

                  <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-5 gap-y-2">
                    <div className="space-y-1.5">
                      {row.bisCombos.length === 0 && row.bisGuideItems.length === 0 && <Dash />}
                      {row.bisGuideItems.length > 0 && (
                        <div className="flex items-center gap-1">
                          {row.bisGuideItems.map((iid, slotIdx) => (
                            <ItemIconLink key={`${iid}-${slotIdx}`} itemId={iid} size="sm" />
                          ))}
                        </div>
                      )}
                      {row.bisCombos.map((combo, cIdx) => (
                        <div key={cIdx} className="flex items-center gap-3">
                          <div className="flex items-center gap-1">
                            {combo.items.map((iid, slotIdx) => (
                              <ItemIconLink key={`${iid}-${slotIdx}`} itemId={iid} size="sm" />
                            ))}
                          </div>
                          <div className="flex shrink-0 items-center gap-2.5 text-xs">
                            <span
                              className="w-9 text-right font-mono-num font-semibold"
                              style={{ color: placeColor(combo.avgPlace) }}
                              title={tx('Avg place with this build', 'Hạng TB với bộ đồ này')}
                            >
                              {combo.avgPlace.toFixed(2)}
                            </span>
                            <span
                              className="w-12 font-semibold"
                              style={{ color: deltaColor(combo.placeDelta) }}
                              title={tx('Change vs the comp average', 'Chênh lệch so với TB đội hình')}
                            >
                              <PlaceDelta delta={combo.placeDelta} />
                            </span>
                            {(comp.analysedBoards ?? comp.gamesSampled ?? 0) > 0 && (
                              <span
                                className="w-10 text-right font-mono-num text-[#8B919C]"
                                title={tx('Share of this comp\'s games with this build', 'Tỉ lệ trận của đội hình dùng bộ đồ này')}
                              >
                                {shareLabel(combo.games, comp.analysedBoards ?? comp.gamesSampled ?? 1)}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {row.replacements.length > 0 && (
                      <div className="flex items-center gap-2">
                        <span className={LABEL}>{tx('Swap', 'Thay thế')}</span>
                        <div className="flex items-center gap-1">
                          {row.replacements.map((alt) => (
                            <ItemIconLink key={alt.apiName} itemId={alt.apiName} size="xs" />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {carouselPlan.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span className={`${LABEL} mr-1`}>{tx('Carousel', 'Đi chợ')}</span>
              {carouselPlan.map(({ itemId, buildsInto }, idx) => (
                <span key={itemId} className={`${WELL} inline-flex items-center gap-1.5 py-1 pl-2 pr-1.5`}>
                  <span className="font-mono-num text-[11px] text-[#8B919C]">{idx + 1}</span>
                  <ItemIconLink itemId={itemId} size="sm" />
                  {buildsInto.length > 0 && (
                    <>
                      <ChevronIcon direction="right" className="h-3 w-3 text-[#848B98]" />
                      {buildsInto.map((bid) => (
                        <ItemIconLink key={bid} itemId={bid} size="xs" />
                      ))}
                    </>
                  )}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Core / flex units, from the comp's observed boards */}
      {hasPresence && (
        <section className={CARD}>
          <SectionHead lang={lang} title={tx('Core and swappable units', 'Tướng chính và tướng có thể thay')} />
          <div className="mt-3 grid gap-1.5 md:grid-cols-2">
            <UnitShareRow
              label={tx('Core', 'Tướng chính')}
              hint={tx('On at least 80% of boards', 'Có trong từ 80% đội hình trở lên')}
              units={comp.coreUnits ?? []}
            />
            <UnitShareRow
              label={tx('Swappable', 'Có thể thay')}
              hint={tx('On 30% to 80% of boards', 'Có trong 30% đến 80% đội hình')}
              units={comp.flexUnits ?? []}
            />
          </div>
        </section>
      )}

      {/* Items whose ranked boards place clearly better: "+1 bậc khi có X" */}
      <CompItemBoostsSection comp={comp} className={CARD} />

      {/* Leveling plan as a short stage timeline; the action text sits in each tile's hint */}
      <section className={CARD}>
        <SectionHead lang={lang} title={tx('Leveling plan', 'Lộ trình lên cấp')} estimated />
        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {checkpoints.map((cp) => (
            <HintTooltip
              key={cp.stage}
              className="block"
              title={tx('Stage {stage}', 'Vòng {stage}', { stage: cp.stage })}
              text={cp.action}
            >
              <div tabIndex={0} className={`${WELL} cursor-help space-y-0.5 px-2.5 py-2 text-[12px]`}>
                <div className="font-mono-num text-[13px] font-semibold text-[#F3F4F6]">{cp.stage}</div>
                <div className="text-[#E5E7EB]">
                  <MonoNums text={cp.level} />
                </div>
                {cp.goldFloor && (
                  <div className="text-[#F5A623]">
                    <MonoNums text={cp.goldFloor} />
                  </div>
                )}
                {cp.safeHp && (
                  <div className="inline-flex items-center gap-1 text-[#E5E7EB]">
                    <TftStatIcon stat="hp" className="h-3 w-3" />
                    <MonoNums text={cp.safeHp} />
                  </div>
                )}
              </div>
            </HintTooltip>
          ))}
        </div>
      </section>

      {/* Augments and the short game plan */}
      <div className="grid gap-3 lg:grid-cols-12">
        {recommendedAugments.length > 0 && (
          <section className={`${CARD} lg:col-span-7`}>
            <SectionHead lang={lang} title={t('comps.drawer.augments')} />
            <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
              {recommendedAugments.map((aug) => (
                <AugmentTooltipTrigger key={aug.apiName} augmentId={aug.apiName} className="block">
                  <EntityLink
                    kind="augment"
                    id={aug.apiName}
                    className={`${WELL} group flex cursor-pointer items-center gap-2.5 p-2`}
                  >
                    <img
                      data-tooltip-hotspot
                      src={aug.icon}
                      alt={locName(aug)}
                      className="h-8 w-8 shrink-0 rounded-[6px] bg-[#181B22] object-cover"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#F3F4F6]">{locName(aug)}</div>
                      <div className={`text-[11px] font-medium ${augLevelColor(aug.tierLevel)}`}>
                        {t(`aug.level.${aug.tierLevel}` as const)}
                      </div>
                    </div>
                  </EntityLink>
                </AugmentTooltipTrigger>
              ))}
            </div>
          </section>
        )}

        <section className={`${CARD} ${recommendedAugments.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'}`}>
          <SectionHead lang={lang} title={tx('Game plan', 'Hướng dẫn chơi')} />
          <div className="mt-3 space-y-3">
            <div>
              <div className={LABEL}>{tx('When to play', 'Khi nào nên chơi')}</div>
              <ul className="mt-1.5 space-y-1">
                {localized.whenToPlay.map((cond, idx) => (
                  <PlanLine key={idx}>{cond}</PlanLine>
                ))}
              </ul>
            </div>
            <div>
              <div className={LABEL}>{tx('Stage by stage', 'Lộ trình theo vòng')}</div>
              <ul className="mt-1.5 space-y-1">
                {localized.guide.map((step, idx) => (
                  <PlanLine key={idx}>{step}</PlanLine>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>

      {/* Secondary, collapsed */}
      {placeBuckets && (
        <Fold title={tx('Placement spread', 'Phân bố hạng')}>
          <div className="max-w-[420px]">
            <PlaceBars hist={placeBuckets} />
            <div className="mt-1 grid grid-cols-8 gap-1.5 text-center font-mono-num text-[11px] text-[#D1D5DB]">
              {placeBuckets.map((pct, idx) => (
                <span key={idx}>{pct.toFixed(0)}%</span>
              ))}
            </div>
          </div>
        </Fold>
      )}

      <Fold title={tx('Scouting and matchups', 'Do thám đối thủ')}>
        <div className="grid gap-1.5 md:grid-cols-2">
          {scoutingChecklist.map((item, idx) => (
            <div key={idx} className={`${WELL} space-y-1 p-2.5`}>
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-[#F3F4F6]">{item.title}</span>
                <span className="inline-flex h-[18px] shrink-0 items-center whitespace-nowrap rounded-[4px] bg-white/[0.06] px-1.5 text-[10px] font-medium text-[#9CA3AF]">
                  {item.tag}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#9CA3AF]">{item.rule}</p>
            </div>
          ))}
        </div>
      </Fold>

      {shareOpen && (
        <ShareImageDialog
          imageUrl={ogCardUrl}
          alt={localized.name}
          fileName={`${comp.id}-metatft-1200x630.png`}
          linkCopied={linkCopied}
          onCopyLink={handleCopyShareUrl}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
};
