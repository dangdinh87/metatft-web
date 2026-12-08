import { bundledStatsObserved } from '../../lib/observed-stats';
import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  calculateSynergies,
  champById,
  getPlaceTextColor,
  mirrorBoardUnits,
  tftData,
} from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  BoardUnit,
  Champion,
  ItemComboStat,
  MetaComp,
  TftWisp,
} from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { HexBoard } from '../common/HexBoard';
import { CompQuickStartPanel } from './CompQuickStartPanel';
import { PositioningNote } from './comp-list-ui';
import { CompDrawerSkeleton, DRAWER_BODY_MIN_H } from './comp-drawer-skeleton';
import { CompEconomyPanel } from './comp-economy-panel';
import { CompAugmentsPanel, uniqueGuideNotes } from './comp-augments-panel';
import { CompItemsPanel, type CompItemHolder } from './comp-items-panel';
import {
  CheckIcon,
  ExternalLinkIcon,
  GuideIcon,
  LinkIcon,
  MirrorIcon,
} from '../common/ui-icons';
import { TraitBadge } from '../common/TraitBadge';
import {
  compCoreRoles,
  suggestCarryAltItems,
  suggestTankAltItems,
  type CompBagFit,
} from './ItemBagOptimizer';

import {
  buildCompItemDeltas,
  buildPositioningTip,
  buildUnitBisCombos,
  getLevelTimings,
  getRecommendedAugmentsByTier,
  resolveKnownItemIds,
  suggestLv9CapUnits,
  sortUnitsCarryFirst,
} from './comp-detail-data';


type DrawerTab = 'quickstart' | 'board' | 'bis' | 'economy' | 'augments';

export interface CompDetailTabsProps {
  comp: MetaComp;
  lang: Language;
  /** Localized comp text (name for the builder title, when-to-play, coaching notes). */
  localized: { name: string; whenToPlay: string[]; guide: string[] };
  bagFit?: CompBagFit;
  /** False on the first paint: the tab body shows a skeleton until the heavy data is built. */
  ready: boolean;
  isShareCopied: boolean;
  onShareLink: (comp: MetaComp) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** 'fullscreen' prefixes ids so the same comp can be open inline and full screen at once. */
  variant?: 'drawer' | 'fullscreen';
}

/** The comp's detail tabs (quick start, items, positioning, economy, augments): the inline drawer and the full-screen view share it. */
export const CompDetailTabs: React.FC<CompDetailTabsProps> = ({
  comp,
  lang,
  localized,
  bagFit,
  ready: expanded,
  isShareCopied,
  onShareLink,
  onOpenInBuilder,
  variant = 'drawer',
}) => {
  const { t, locName } = useLanguage();
  const idp = variant === 'fullscreen' ? 'fs-' : '';
  const [activeTab, setActiveTab] = useState<DrawerTab>('quickstart');
  const [boardPhase, setBoardPhase] = useState<'late' | 'early'>('late');
  const [mirrored, setMirrored] = useState(false);

  const coreRoles = useMemo(() => compCoreRoles(comp), [comp]);
  const synergies = useMemo(() => calculateSynergies(comp.units), [comp.units]);
  const activeSynergies = useMemo(() => synergies.filter((s) => s.style > 0), [synergies]);
  const sortedUnits = useMemo(
    () => sortUnitsCarryFirst(comp.units, coreRoles.primaryCarry?.champId),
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

  // Item holders for the "Trang bị" tab: carry then tank, each with its observed combos or guide build
  const itemHolders = useMemo<CompItemHolder[]>(() => {
    const out: CompItemHolder[] = [];
    const add = (
      unit: BoardUnit | undefined,
      champ: Champion | undefined,
      role: CompItemHolder['role'],
      combos: ItemComboStat[],
      flexItems: CompItemHolder['flexItems']
    ) => {
      if (!unit || !champ) return;
      const guideItems = resolveKnownItemIds(unit.items);
      if (combos.length === 0 && guideItems.length === 0) return;
      out.push({ unit, champ, role, combos, guideItems, flexItems });
    };
    add(coreRoles.primaryCarry, coreRoles.carryChamp, 'carry', carryBisCombos, carryAltItems);
    add(coreRoles.primaryTank, coreRoles.tankChamp, 'tank', tankBisCombos, tankAltItems);
    // Every other unit the comp itemizes (secondary carries, utility holders), board order
    const shown = new Set(out.map((h) => h.unit.champId));
    for (const u of sortedUnits) {
      if (shown.has(u.champId) || u.items.length === 0) continue;
      shown.add(u.champId);
      add(u, champById.get(u.champId), 'flex', buildUnitBisCombos(comp, u), []);
    }
    return out;
  }, [comp, sortedUnits, coreRoles, carryBisCombos, tankBisCombos, carryAltItems, tankAltItems]);

  const timings = useMemo(
    () => (expanded ? getLevelTimings(comp) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tx() reads the active language at call time, so `lang` must re-run this memo
    [expanded, comp, lang]
  );

  const recommendedAugments = useMemo(
    () => (expanded ? getRecommendedAugmentsByTier(comp) : []),
    [expanded, comp]
  );

  // Wisps were picked from a hash of the comp id ("variety"), not from any data about the comp: none
  // until a real per-comp source exists (Set 19 has no wisps anyway)
  const recommendedWisps: TftWisp[] = [];
  const hasAugmentsContent =
    recommendedAugments.length + recommendedWisps.length + uniqueGuideNotes(localized.guide).length > 0;

  const bagCraftableSet = useMemo(
    () => new Set((bagFit?.craftableItems ?? []).map((i) => i.apiName)),
    [bagFit]
  );

  return (
    <>
      {/* Tactical Drawer Sub-Tab Header */}
      <div className="px-3 pt-1.5 flex flex-wrap items-end justify-between gap-2">
        <div
          role="tablist"
          aria-label={tx('Comp details', 'Chi tiết đội hình')}
          className="flex items-end gap-0.5 min-w-0 max-w-full scroll-row"
          // Arrow keys move between tabs (roving tabindex: only the active tab is in the Tab order)
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
            const tabs = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
            const i = tabs.findIndex((el) => el === document.activeElement);
            if (i < 0) return;
            e.preventDefault();
            const next =
              e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
            tabs[next].focus();
            tabs[next].click();
          }}
        >
          {(
            [
              ['quickstart', tx('Quick start', 'Bắt đầu nhanh')],
              ['bis', tx('Items', 'Trang bị')],
              ['board', tx('Suggested positioning', 'Gợi ý xếp vị trí')],
              ['economy', tx('Economy', 'Tiêu vàng')],
              ['augments', tx('Augments', 'Lõi & Bùa')],
            ] as const
          )
            // No augments, wisps or notes for this comp: hide the tab rather than open an empty box
            .filter(([tabKey]) => tabKey !== 'augments' || hasAugmentsContent)
            .map(([tabKey, tabLabel]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              id={`${idp}comp-tab-${comp.id}-${tabKey}`}
              aria-selected={activeTab === tabKey}
              aria-controls={`${idp}comp-panel-${comp.id}`}
              tabIndex={activeTab === tabKey ? 0 : -1}
              onClick={() => setActiveTab(tabKey)}
              className={`relative h-8 px-3 rounded-t-[8px] text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tabKey ? 'text-white' : 'text-[#8B919C] hover:text-[#E5E7EB]'
              }`}
            >
              {activeTab === tabKey && (
                <motion.span
                  layoutId={`${idp}drawer-tab-${comp.id}`}
                  transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }}
                  className="absolute inset-0 rounded-t-[8px] bg-[#171A20]"
                />
              )}
              <span className="relative z-10">{tabLabel}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pb-1.5">
          {/* A "bài dị" has no detail page (that page is built around tier and stats): its drawer is the guide */}
          {!comp.offbeat && (
          <EntityLink
            kind="comp"
            id={comp.id}
            className="h-7 px-2.5 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-[11px] font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <GuideIcon className="w-3 h-3 shrink-0 text-[#9CA3AF]" />
            <span>{tx('Full guide', 'Hướng dẫn chi tiết')}</span>
          </EntityLink>
          )}

          <button
            type="button"
            onClick={() => onShareLink(comp)}
            className="h-7 px-2.5 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-[11px] font-semibold text-[#E5E7EB] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            {isShareCopied ? (
              <CheckIcon className="w-3 h-3 text-[#10B981] shrink-0" />
            ) : (
              <LinkIcon className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />
            )}
            <span>
              {isShareCopied ? tx('Link copied', 'Đã chép link') : tx('Copy link', 'Chép link')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenInBuilder(displayedBoard, localized.name)}
            className="btn-primary h-7 px-3 text-xs shrink-0"
          >
            <ExternalLinkIcon className="w-3 h-3 shrink-0" />
            <span>{t('comps.action.openBuilder')}</span>
          </button>
        </div>
      </div>

      {/* Drawer tab body */}
      {/* The row opens at once with a skeleton that reserves the body's height; the real body mounts a
          render later (deferred, see `expanded` above) and cross-fades in over it. */}
      <div aria-busy={!expanded} className={`relative bg-[#171A20] ${expanded ? '' : DRAWER_BODY_MIN_H}`}>
        <AnimatePresence initial={false}>{!expanded && <CompDrawerSkeleton key="skeleton" />}</AnimatePresence>
        {expanded && (
      // Tab body on the same surface as the active tab; content eases up a few px on switch
      <motion.div
        key={activeTab}
        className="bg-[#171A20]"
        role="tabpanel"
        id={`${idp}comp-panel-${comp.id}`}
        aria-labelledby={`${idp}comp-tab-${comp.id}-${activeTab}`}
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

        {/* TAB 1: 4x7 BOARD (suggested positioning) & LV9 CAP */}
        {activeTab === 'board' && (
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-7 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center rounded-[6px] overflow-hidden bg-[#111318]">
                  <button
                    type="button"
                    onClick={() => setBoardPhase('late')}
                    aria-pressed={boardPhase === 'late'}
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
                    aria-pressed={boardPhase === 'early'}
                    className={`px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer   ${
                      boardPhase === 'early'
                        ? 'bg-[#38BDF8] text-[#111318]'
                        : 'text-[#8B93A5] hover:text-white'
                    }`}
                  >
                    {tx('Stage 2–3 Opener', 'Giữ máu Stage 2–3')}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMirrored((v) => !v)}
                    aria-pressed={mirrored}
                    className={`h-7 px-2.5 rounded-[6px] border text-[11px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1 cursor-pointer ${
                      mirrored
                        ? 'bg-white/[0.10] text-white border-transparent'
                        : 'hover:bg-white/[0.06] text-[#CBD5E1] border-transparent'
                    }`}
                  >
                    <MirrorIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tx('Mirror', 'Lật góc')}</span>
                  </button>
                  </div>
                </div>

                <div className="bg-[#111318] rounded-[10px] p-2.5 overflow-x-auto flex justify-center">
                  <HexBoard
                    units={displayedBoard}
                    compact={false}
                  />
                </div>

                {positioningTip && (
                  <PositioningNote
                    title={tx('Positioning', 'Lưu ý xếp vị trí')}
                    summary={positioningTip.badge}
                    text={positioningTip.text}
                  />
                )}
              </div>

              <div className="lg:col-span-5">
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

                {/* Units players add past the lineup (from their real level 9/10 boards) */}
                {lv9CapUnits.length > 0 && (
                <div className="p-4">
                  <div className="text-[11px] font-bold text-[#D4A853] mb-2">
                    {t('comps.drawer.lv9Cap')}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {lv9CapUnits.map(({ champ, sharedTrait, level }) => (
                      <div
                        key={champ.apiName}
                        className="bg-[#111318] rounded-[6px] p-2 flex items-center gap-2 min-w-0"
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
                            {level ? `${tx('Lv', 'Cấp')} ${level} · ` : ''}{locName(champ)}
                          </div>
                          {sharedTrait && (
                            <div
                              className="text-[10px] font-mono-num text-[#D4A853] truncate max-w-[96px]"
                              title={`+${sharedTrait}`}
                            >
                              +{sharedTrait}
                            </div>
                          )}
                          {/* pickRate 0 = no PBE row behind it: the 4.5 is a placeholder, not a stat */}
                          {bundledStatsObserved() && champ.pickRate > 0 && (
                            <div
                              className="text-[10px] font-mono-num"
                              style={{ color: getPlaceTextColor(champ.avgPlace) }}
                            >
                              {champ.avgPlace.toFixed(2)}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ITEMS — Blitz-style holder rows + observed extras (comp-items-panel.tsx) */}
          {activeTab === 'bis' && (
            <CompItemsPanel
              comp={comp}
              holders={itemHolders}
              itemDeltaRows={itemDeltaRows}
              starUnits={sortedUnits}
              bagCraftable={bagCraftableSet}
            />
          )}

          {/* TAB 3: COMMIT CONDITIONS, CAROUSEL PRIORITY & LEVELING STEPPER (comp-economy-panel.tsx) */}
          {activeTab === 'economy' && (
            <CompEconomyPanel comp={comp} timings={timings} whenToPlay={localized.whenToPlay} />
          )}

          {/* TAB 4: AUGMENTS, SET WISPS & ANY HAND-WRITTEN COACHING (comp-augments-panel.tsx) */}
          {activeTab === 'augments' && (
            <CompAugmentsPanel
              augments={recommendedAugments}
              wisps={recommendedWisps}
              notes={uniqueGuideNotes(localized.guide)}
              // "PBE data" only for the bundled PBE guides: live-clustered comps pick augments from ranked boards,
              // a bài dị from its creator's guide
              provisional={Boolean(tftData.provisional) && !comp.isLiveClustered && !comp.offbeat}
            />
          )}
      </motion.div>
        )}
      </div>
    </>
  );
};