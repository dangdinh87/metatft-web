import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  calculateSynergies,
  champById,
  mirrorBoardUnits,
  tftData,
} from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type {
  Augment,
  BoardUnit,
  Champion,
  ItemComboStat,
  MetaComp,
  TftWisp,
} from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { CompQuickStartPanel } from './CompQuickStartPanel';
import { CompDrawerSkeleton, DRAWER_BODY_MIN_H } from './comp-drawer-skeleton';
import { CompEconomyPanel } from './comp-economy-panel';
import { CompAugmentsPanel, uniqueGuideNotes } from './comp-augments-panel';
import { CompItemsPanel, type CompItemHolder } from './comp-items-panel';
import { CompPositioningPanel } from './comp-positioning-panel';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import {
  CheckIcon,
  ExternalLinkIcon,
  GuideIcon,
  LinkIcon,
} from '../common/ui-icons';
import {
  compCoreRoles,
  suggestCarryAltItems,
  suggestTankAltItems,
  type CompBagFit,
} from './ItemBagOptimizer';

import {
  buildCompItemDeltas,
  buildUnitBisCombos,
  getLevelTimings,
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
  const { t } = useLanguage();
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
    // Mirroring a hex board changes which hexes touch (odd rows sit half a hex right): re-check Amumu after it
    return keepLoneUnitsApart(mirrored ? mirrorBoardUnits(base) : base);
  }, [expanded, boardPhase, earlyBoardUnits, comp.units, mirrored]);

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

  // Augments hidden (Định 08/12/2026, "data quá nhỏ"): a pick needed only 2 ranked boards, most boards
  // carry no augment data at all and even MetaTFT's per-comp augment stats are empty this set.
  // Bring back once a comp has a few dozen boards with augments.
  const recommendedAugments: Augment[] = [];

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

        {/* TAB 1: suggested positioning, Blitz-style board picker + big board (comp-positioning-panel.tsx) */}
        {activeTab === 'board' && (
          <CompPositioningPanel
            phase={boardPhase}
            onPhaseChange={setBoardPhase}
            mirrored={mirrored}
            onToggleMirror={() => setMirrored((v) => !v)}
            board={displayedBoard}
            finalUnits={comp.units}
            earlyUnits={earlyBoardUnits}
            activeSynergies={activeSynergies}
            lv9CapUnits={lv9CapUnits}
          />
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