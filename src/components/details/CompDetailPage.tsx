import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { copyText } from '../../lib/ui/copy-text';
import { useIsPhone } from '../../lib/ui/use-is-phone';
import { ChampionImage } from '../common/ChampionImage';
import { useTrackLiveLoad } from './detail-live-loading';
import { COMP_COACHING_EN, HIDDEN_COMP_IDS, META_COMPS, withCuratedDefinition } from '../../data/metaComps';
import {
  calculateSynergies,
  champById,
  itemById,
  mirrorBoardUnits,
  resolveCanonicalItemId,
  tftData,
} from '../../data/gameData';
import { getAcademyCompPreset } from '../../data/roll-academy';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { buildRollAcademyLink } from '../../lib/seo/roll-academy-link';
import {
  regionToUrlParam,
  type BoardUnit,
  type Champion,
  type MetaComp,
} from '../../types/tft';
import { buildOgImageUrl, fetchMetaComps, retryWhenOnline } from '../../utils/apiClient';
import { encodeBoardState, encodeRiotTeamCode } from '../../utils/boardCodec';
import { calculateBoardGoldCost } from '../../utils/tftGold';
import { ChampPortrait } from '../common/ChampPortrait';
import { HexBoard } from '../common/HexBoard';
import { TftGoldCoinIcon, TftStatIcon } from '../common/TftIcons';
import { CheckIcon, ChevronIcon, CloseIcon, CopyIcon, ImportIcon } from '../common/ui-icons';
import { HintTooltip } from '../common/TftTooltip';
import { TraitBadge } from '../common/TraitBadge';
import {
  AP_CORE_ITEM_IDS,
  compCoreRoles,
} from '../comps/ItemBagOptimizer';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { LoadFailedNotice, LoadFailedState, TacticalStateView } from '../primitives/TacticalStateView';
import { TftSegmented } from '../primitives/TftSegmented';
import { TftSelect, type TftSelectOption } from '../primitives/TftSelect';
import type { DetailPageCommonProps } from './detailTypes';
import { findCompOrMergeHome } from '../../lib/comp-merge-home';
import { placeColor, PlaceBars, SectionHead, StatBlock, SuggestedTag } from './detail-ui';
import { DifficultyBadge, HeroAugmentChip, PlaystyleBadge } from '../comps/comp-badges';
import { compHeroAugment, heroAugmentShare } from '../../lib/hero-augment';
import { PatchTrendChip } from '../comps/comp-signals-ui';
import { hasObservedSample } from '../../lib/observed-stats';
import { buildCompItemDeltas, getLevelSteps, levelStepLabel, sortUnitsCarryFirst, suggestLv9CapUnits } from '../comps/comp-detail-data';
import { FittedTraitRow } from '../comps/fitted-trait-row';
import { isGeneratedGuideLine } from '../../lib/comp-guide-facts';
import { CompAugmentList, CompGamePlan, CompStarTable } from './comp-guide-sections';
import { CompLevelBoardsSection } from './comp-level-boards-section';
import { CompLobbySection } from './comp-lobby-section';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import { CompPageTabs } from './comp-page-tabs';
import { CompItemsPanel } from '../comps/comp-items-panel';
import { buildCarouselPlan, buildCompItemHolders } from '../comps/comp-item-holders';

type BoardStageTab = 'stage2' | 'stage3' | 'final';

interface EconomyCheckpoint {
  /** A stage such as '3-2' (from the comp's own plan, so any stage, not a fixed set) */
  stage: string;
  level: string;
  goldFloor: string;
  safeHp: string;
  action: string;
}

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

// Flat UI: blocks are separated by fill and small gaps, never by neutral borders or shadows.
const WELL = 'rounded-[8px] bg-[#111318]';
const SECTION_TITLE = 'text-[13px] font-semibold leading-tight text-[#F3F4F6]';
const BTN =
  'h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-xs font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer';
const BTN_PRIMARY =
  'btn-primary h-8 px-3.5 text-xs shrink-0';
const TOGGLE_BASE =
  'h-7 px-2.5 rounded-[8px] text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer';
const TOGGLE_ON = 'bg-[#2B303C] text-[#F3F4F6]';
const TOGGLE_OFF = 'bg-[#1F222B] hover:bg-[#262A34] text-[#E5E7EB]';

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
  // A variant folded into another comp (archetype-merge) is not "unseen": its link opens that comp
  const seen = new Set(merged.flatMap((c) => [c.id, ...(c.mergedIds ?? [])]));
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
  const { carryChamp, tankChamp } = compCoreRoles(comp);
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
  const { primaryCarry, primaryTank } = compCoreRoles(comp);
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
  // The live request failed (5xx, 429, offline, timeout): what is on screen stays, plus a retry line.
  // A comp that only exists in live data must not read as "not found" then.
  const [liveFailed, setLiveFailed] = useState(false);
  const [liveReload, setLiveReload] = useState(0);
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
    // A retry of a live-only comp waits quietly again (not "not found" while the request runs)
    setLoadedLive(false);
    setLiveFailed(false);
    trackLive(fetchMetaComps({ region, tier: rankFilter, lang }))
      .then((res) => {
        if (cancelled) return;
        // A failed request answers with the bundled comps: keep whatever is shown (the bundled guide,
        // or the last live numbers) instead of re-merging the baseline as if it were live
        if (res.failure) setLiveFailed(true);
        else if (Array.isArray(res.comps) && res.comps.length > 0) {
          setComps(mergeStaticAndLiveComps(res.comps));
        }
        setLoadedLive(true);
      })
      .catch(() => {
        if (cancelled) return;
        setLiveFailed(true);
        setLoadedLive(true);
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, trackLive, liveReload]);
  const retryLive = useCallback(() => setLiveReload((n) => n + 1), []);
  useEffect(() => (liveFailed ? retryWhenOnline(retryLive) : undefined), [liveFailed, retryLive]);

  const comp = useMemo(() => findCompOrMergeHome(comps, id), [comps, id]);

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
    // The path already names the comp: a ?comp= copy only made the link twice as long
    url.searchParams.delete('comp');
    // The shared link always names its server, VN2 included: opened abroad, the visitor's IP default
    // (JP1, NA1…) must not swap in another server's numbers (audit 10/12/2026 P2-31)
    url.searchParams.set('region', regionToUrlParam(region) ?? region);
    if (!(await copyText(url.toString()))) return;
    setLinkCopied(true);
    window.setTimeout(() => setLinkCopied(false), 2000);
  }, [comp, region]);

  const heroAug = useMemo(() => (comp ? compHeroAugment(comp.units) : null), [comp]);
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
        ? compCoreRoles(comp)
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
    // Stage boards are guessed and mirroring changes which hexes touch: keep Amumu (Emo) clear of allies
    () => keepLoneUnitsApart(mirrored ? mirrorBoardUnits(rawActiveBoard) : rawActiveBoard),
    [rawActiveBoard, mirrored]
  );

  const stageSynergies = useMemo(
    () => calculateSynergies(displayedBoard).filter((s) => s.style > 0),
    [displayedBoard]
  );
  const phoneLineup = useMemo(
    () => (comp ? sortUnitsCarryFirst(comp.units, coreRoles.primaryCarry?.champId) : []),
    [comp, coreRoles]
  );
  const finalSynergies = useMemo(
    () => (comp ? calculateSynergies(comp.units).filter((s) => s.style > 0) : []),
    [comp]
  );

  // Units players add past the lineup, from their real level 9/10 boards
  const lv9CapUnits = useMemo(
    () => (comp ? suggestLv9CapUnits(comp, finalSynergies, lang) : []),
    [comp, finalSynergies, lang]
  );
  // A trait's augments belong to the comp only past its first breakpoint (bronze K/DA 3 is a splash, not the comp)
  const activeTraitIds = useMemo(
    () => new Set(finalSynergies.filter((s) => s.style > 1).map((s) => s.trait.apiName)),
    [finalSynergies]
  );

  // Item holders and builds: one source with the comp drawer's "Trang bị" tab (comp-item-holders.ts)
  const itemHolders = useMemo(() => (comp ? buildCompItemHolders(comp) : []), [comp]);
  const itemDeltaRows = useMemo(() => (comp ? buildCompItemDeltas(comp) : []), [comp]);

  // One leveling source with the comp drawer: the comp's plan + template lines + the level most games end at
  const checkpoints = useMemo(
    (): EconomyCheckpoint[] =>
      comp
        ? getLevelSteps(comp).map((st) => ({
            stage: st.stage,
            level: levelStepLabel(st.levels),
            goldFloor: st.gold,
            safeHp: st.hp,
            action: st.action,
          }))
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [comp, lang]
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

  const carouselPlan = useMemo(() => (comp ? buildCarouselPlan(comp) : []), [comp]);

  const stageBoardGoldCost = useMemo(
    () => calculateBoardGoldCost(displayedBoard),
    [displayedBoard]
  );

  // A comp that only exists in live data isn't there until the fetch lands: wait quietly instead of
  // flashing "not found" (announced as a status to screen readers) on a valid link
  if (!comp && !loadedLive) return <div className="min-h-[480px]" aria-busy="true" />;
  // Live-only comp and the live request failed: it may well exist, so no "not found"
  if (!comp && liveFailed) return <LoadFailedState onRetry={retryLive} />;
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
            <span className="max-sm:sr-only">{tx('Back', 'Quay lại')}</span>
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

      {/* Live numbers failed: the guide, board and items below need none of them and stay */}
      {liveFailed && (
        <LoadFailedNotice
          onRetry={retryLive}
          text={
            observed
              ? tx('New stats did not load.', 'Chưa tải được số liệu mới.')
              : tx(
                  'Stats did not load: this is the guide without ranked numbers.',
                  'Chưa tải được số liệu: đang hiện hướng dẫn, chưa có số liệu xếp hạng.'
                )
          }
        />
      )}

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
                {/* Hero Augment comps: the same icon and explanation as the tier list row, after the name */}
                <div className="flex items-center gap-2">
                  <h1 className="font-tft-display text-xl leading-tight text-[#F3F4F6] sm:text-2xl">
                    {localized.name}
                  </h1>
                  {heroAug && <HeroAugmentChip hero={heroAug} share={heroAugmentShare(comp, heroAug.champId)} />}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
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

          {/* Phones: the lineup the way the big sites open a comp (portrait, name, items; carry first) and
              one line of trait crests, before the board. The board's small hexes alone said too little. */}
          <div className="mt-3 sm:hidden">
            <div className="flex flex-wrap gap-x-1 gap-y-2">
              {phoneLineup.map((u) => (
                <ChampPortrait
                  key={`${u.champId}-${u.row}-${u.col}`}
                  champId={u.champId}
                  stars={u.stars}
                  items={u.items}
                  luxElement={u.luxElement}
                  size="sm9"
                  shape="circle"
                  showName
                  className="shrink-0"
                />
              ))}
            </div>
            <FittedTraitRow
              className="mt-2.5"
              maxRows={1}
              items={finalSynergies.map((syn) => (
                <TraitBadge
                  key={syn.trait.apiName}
                  activeTrait={syn}
                  mini
                  className="shrink-0"
                  onClick={() => onNavigateDetail({ kind: 'trait', id: syn.trait.apiName })}
                />
              ))}
              renderHidden={(from) => (
                <span className="mt-1.5 grid gap-1">
                  {finalSynergies.slice(from).map((syn) => (
                    <span key={syn.trait.apiName} className="flex items-center gap-2 text-[12.5px] text-[#E5E7EB]">
                      {syn.trait.icon && <img src={syn.trait.icon} alt="" className="h-4 w-4 object-contain" />}
                      <span className="flex-1 truncate">{locName(syn.trait)}</span>
                      <span className="font-mono-num text-[#9CA3AF]">{syn.count}</span>
                    </span>
                  ))}
                </span>
              )}
            />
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
                  {stageTab !== 'final' && (
                    <SuggestedTag
                      title={tx('Suggested board', 'Bàn gợi ý')}
                      text={tx(
                        "Put together from cheap units often seen in this comp's games, with the carry's first item. Riot only records the board at the end of a game, so there is no real stage 2–3 board.",
                        'Ráp từ các tướng rẻ hay gặp trong ván của đội, chủ lực cầm món đầu tiên. Riot chỉ ghi bàn cờ lúc hết ván nên không có bàn thật ở vòng 2–3.'
                      )}
                    />
                  )}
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
              <div className="max-sm:hidden">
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
                  <h2 className={SECTION_TITLE}>{tx('Add when you level up', 'Thêm khi lên cấp')}</h2>
                  <div className="mt-2 flex flex-wrap items-start gap-3">
                    {lv9CapUnits.map(({ champ, level }) => (
                      <div key={champ.apiName} className="flex w-[52px] flex-col items-center gap-1">
                        <ChampPortrait champId={champ.apiName} size="xs" />
                        <span className="whitespace-nowrap text-[12px] text-[#8B919C]">
                          {tx('Lv', 'Cấp')} <span className="font-mono-num">{level ?? 9}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* The boards players end on at each level (MetaTFT opens a comp with this) */}
      {observed && (comp.levelBoards?.length ?? 0) > 0 && (
        <CompLevelBoardsSection comp={comp} carryId={coreRoles.primaryCarry?.champId} onOpenInBuilder={onOpenInBuilder} />
      )}

      {/* The rest of the guide in tabs (09/12/2026: ten stacked sections were ~3,900px and hard to follow) */}
      <CompPageTabs
        ariaLabel={tx('Comp guide', 'Hướng dẫn đội hình')}
        tabs={[
          {
            id: 'items',
            label: tx('Items', 'Trang bị'),
            content: (
              <CompItemsPanel
                comp={comp}
                holders={itemHolders}
                itemDeltaRows={itemDeltaRows}
                carousel={carouselPlan}
                statsUnavailable={liveFailed}
              />
            ),
          },
          {
            id: 'plan',
            label: tx('How to play', 'Cách chơi'),
            content: (
              <div className="space-y-6">
                {/* Leveling plan as a short stage timeline; the action text sits in each tile's hint */}
                <div>
                  <SectionHead
                    lang={lang}
                    title={tx('Leveling plan', 'Lộ trình lên cấp')}
                    tag={
                      <SuggestedTag
                        title={tx('Suggested plan', 'Lộ trình gợi ý')}
                        text={
                          comp && getLevelSteps(comp).some((s) => s.fromData)
                            ? tx(
                                'Levels, gold and HP follow the usual plan for this playstyle, not this comp\'s own games. Only the step marked "Most ranked games of this comp end at this level" is counted from real games.',
                                'Mốc cấp, vàng và máu theo lộ trình chung của lối chơi này, không đo từ ván của riêng đội. Chỉ ô ghi "Đa số trận rank của đội hình kết thúc ở cấp này" là đếm từ trận thật.'
                              )
                            : tx(
                                'Levels, gold and HP follow the usual plan for this playstyle, not this comp\'s own games.',
                                'Mốc cấp, vàng và máu theo lộ trình chung của lối chơi này, không đo từ ván của riêng đội.'
                              )
                        }
                      />
                    }
                  />
                  <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">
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
                </div>
                {/* Units added past the lineup already sit under the board: not repeated here */}
                <CompGamePlan
                  comp={comp}
                  whenToPlay={localized.whenToPlay}
                  notes={localized.guide.filter((line) => !isGeneratedGuideLine(line))}
                  capUnits={[]}
                  flat
                />
                <CompAugmentList comp={comp} activeTraitIds={activeTraitIds} flat />
              </div>
            ),
          },
          ...(observed
            ? [
                {
                  id: 'stars',
                  label: tx('Units & stars', 'Tướng & sao'),
                  content: <CompStarTable comp={comp} flat />,
                },
              ]
            : []),
          {
            id: 'matchups',
            label: tx('Matchups', 'Đối thủ'),
            content: (
              <div className="space-y-6">
                {observed && (
                  <CompLobbySection comp={comp} comps={comps} nameOf={(c) => getCompLocalizedBundle(c, lang).name} flat />
                )}
                {placeBuckets && (
                  <div>
                    <SectionHead lang={lang} title={tx('Placement spread', 'Phân bố hạng')} />
                    <div className="mt-3 max-w-[420px]">
                      <PlaceBars hist={placeBuckets} />
                      <div className="mt-1 grid grid-cols-8 gap-1.5 text-center font-mono-num text-[11px] text-[#D1D5DB]">
                        {placeBuckets.map((pct, idx) => (
                          <span key={idx}>{pct.toFixed(0)}%</span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div>
                  <SectionHead lang={lang} title={tx('Scouting and matchups', 'Do thám đối thủ')} />
                  <div className="mt-3 grid gap-1.5 md:grid-cols-2">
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
                </div>
              </div>
            ),
          },
        ]}
      />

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
