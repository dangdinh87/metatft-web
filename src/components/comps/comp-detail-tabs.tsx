import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  calculateSynergies,
  mirrorBoardUnits,
  tftData,
} from '../../data/gameData';
import { useLanguage, type Language } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { orderTraits } from '../../lib/trait-order';
import type {
  Augment,
  BoardUnit,
  MetaComp,
  TftWisp,
} from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { CompQuickStartPanel } from './CompQuickStartPanel';
import type { BoardSpot } from './comp-search-board';
import { buildOpenerBoard } from './comp-stage-boards';
import { CompDrawerSkeleton, DRAWER_BODY_MIN_H } from './comp-drawer-skeleton';
import { CompUnitsPanel, hasUnitsPanelContent } from './comp-units-panel';
import { compAugmentGroups } from '../../lib/comp-augment-groups';
import { CompAugmentGroups } from './comp-augment-groups';
import { CompAugmentsPanel, uniqueGuideNotes } from './comp-augments-panel';
import { CompHeroAugmentNeed, compNeededHeroAugment } from './comp-hero-augment-need';
import { CompItemsPanel } from './comp-items-panel';
import { loadCompEmblemUse } from './comp-emblem-use-loader';
import { buildCompItemHolders, type CompItemHolder } from './comp-item-holders';
import { CompPositioningPanel } from './comp-positioning-panel';
import { keepLoneUnitsApart } from '../../lib/lone-unit-positioning';
import {
  CheckIcon,
  ExternalLinkIcon,
  GuideIcon,
  PinIcon,
  ShareIcon,
} from '../common/ui-icons';
import {
  compCoreRoles,
  type CompBagFit,
} from './ItemBagOptimizer';

import {
  buildCompItemDeltas,
  suggestLv9CapUnits,
  sortUnitsCarryFirst,
} from './comp-detail-data';


/** The quiet buttons beside the gold "Chép mã game": no tile of their own, so the bar has one thing that stands out */
const BAR_BTN =
  'h-8 px-2.5 max-sm:px-2 rounded-[8px] text-[13px] font-semibold text-[#C3C8D0] hover:bg-white/[0.06] hover:text-white active:scale-[0.97] whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-[background-color,color,transform] duration-150 ease-out outline-none focus-visible:bg-white/[0.08]';

type DrawerTab = 'quickstart' | 'bis' | 'units' | 'board' | 'augments';

export interface CompDetailTabsProps {
  comp: MetaComp;
  lang: Language;
  /** Localized comp text (name for the builder title, when-to-play, coaching notes). */
  localized: { name: string; whenToPlay: string[]; guide: string[] };
  bagFit?: CompBagFit;
  /** False on the full-screen view's first paint: a skeleton until the heavy data is built. A row's drawer mounts ready. */
  ready: boolean;
  isShareCopied: boolean;
  onShareLink: (comp: MetaComp) => void;
  isPinned?: boolean;
  /** Phones pin from here: a closed row has no room for the button. Absent: nothing to pin */
  onTogglePin?: (id: string) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  /** The board the row shows, for the gold "Chép mã game". Absent in full screen: its header has the button */
  copyUnits?: readonly BoardUnit[];
  /** 'fullscreen' prefixes ids so the same comp can be open inline and full screen at once. */
  variant?: 'drawer' | 'fullscreen';
  /** The board a search drew on the row: the quick start opens on it */
  openAt?: BoardSpot;
}

/** The comp's detail tabs (quick start, items, positioning, economy, augments): the inline drawer and the full-screen view share it. */
const CompDetailTabsComponent: React.FC<CompDetailTabsProps> = ({
  comp,
  lang,
  localized,
  bagFit,
  ready: expanded,
  isShareCopied,
  onShareLink,
  isPinned = false,
  onTogglePin,
  onOpenInBuilder,
  copyUnits,
  variant = 'drawer',
  openAt,
}) => {
  const { t } = useLanguage();
  const idp = variant === 'fullscreen' ? 'fs-' : '';
  const [activeTab, setActiveTab] = useState<DrawerTab>('quickstart');
  // A drawer that opens with its body ready fades in as a whole (row-drawer.tsx): only a later tab eases in by itself
  const [tabEases, setTabEases] = useState(!expanded);
  // The Trang bị tab's "Ấn hay ghép" chunk loads while the first tab is read, so that tab opens whole
  useEffect(() => {
    void loadCompEmblemUse().catch(() => undefined);
  }, []);
  const [boardPhase, setBoardPhase] = useState<'late' | 'early'>('late');
  const [mirrored, setMirrored] = useState(false);

  const coreRoles = useMemo(() => compCoreRoles(comp), [comp]);
  const synergies = useMemo(() => orderTraits(calculateSynergies(comp.units), comp.name), [comp.units, comp.name]);
  const activeSynergies = useMemo(() => synergies.filter((s) => s.style > 0), [synergies]);
  const sortedUnits = useMemo(
    () => sortUnitsCarryFirst(comp.units, coreRoles.primaryCarry?.champId),
    [comp.units, coreRoles.primaryCarry]
  );

  // Lazy-computed drawer data so collapsed rows render in ~0ms
  const earlyBoardUnits = useMemo<BoardUnit[]>(() => {
    if (!expanded) return [];
    return buildOpenerBoard(comp);
  }, [expanded, comp]);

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

  const itemDeltaRows = useMemo(
    () => (expanded ? buildCompItemDeltas(comp) : []),
    [expanded, comp]
  );

  // Item holders for the "Trang bị" tab: one source with the comp page (comp-item-holders.ts)
  const itemHolders = useMemo<CompItemHolder[]>(() => (expanded ? buildCompItemHolders(comp) : []), [expanded, comp]);

  // No augment list with numbers (Định 08/12/2026, "data quá nhỏ"): match data carries no augments. The "Lõi" tab
  // says which KINDS to take and why instead (comp-augment-groups.tsx, 01/01/2027).
  const recommendedAugments: Augment[] = [];

  // Wisps were picked from a hash of the comp id ("variety"), not from any data about the comp: none
  // until a real per-comp source exists (Set 19 has no wisps anyway)
  const recommendedWisps: TftWisp[] = [];
  const hasAugmentGroups = useMemo(() => expanded && compAugmentGroups(comp).length > 0, [expanded, comp]);
  const hasPanelContent = recommendedAugments.length + recommendedWisps.length + uniqueGuideNotes(localized.guide).length > 0;
  const hasAugmentsContent = hasAugmentGroups || hasPanelContent || compNeededHeroAugment(comp) !== null;

  // "Tướng" tab: core/flex units, star table, commit conditions; hidden when the comp has none of them
  const hasUnitsContent = useMemo(
    () => expanded && hasUnitsPanelContent(comp, sortedUnits, localized.whenToPlay),
    [expanded, comp, sortedUnits, localized.whenToPlay]
  );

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
          className="flex items-end gap-0.5 max-[24.3rem]:gap-0 min-w-0 max-w-full scroll-row"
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
              ['augments', tx('Augments', 'Lõi')],
              ['units', tx('Units', 'Tướng')],
              ['board', tx('Positioning', 'Xếp vị trí')],
            ] as const
          )
            // Nothing to show for this comp: hide the tab rather than open an empty box
            .filter(([tabKey]) => (tabKey !== 'augments' || hasAugmentsContent) && (tabKey !== 'units' || hasUnitsContent))
            .map(([tabKey, tabLabel]) => (
            <button
              key={tabKey}
              type="button"
              role="tab"
              id={`${idp}comp-tab-${comp.id}-${tabKey}`}
              aria-selected={activeTab === tabKey}
              aria-controls={`${idp}comp-panel-${comp.id}`}
              tabIndex={activeTab === tabKey ? 0 : -1}
              onClick={() => {
                setTabEases(true);
                setActiveTab(tabKey);
              }}
              // Five tabs fit a 360px phone without scrolling (rem, so Tailwind sorts it after max-sm)
              className={`relative h-8 px-3 max-sm:px-2 max-[24.3rem]:px-1.5 rounded-t-[8px] text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === tabKey ? 'text-white' : 'text-[#C3C8D0] hover:text-white'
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

        <div className="flex flex-wrap items-center gap-0.5 pb-1.5">
          {/* A "bài dị" has no detail page (that page is built around tier and stats): its drawer is the guide */}
          {!comp.offbeat && (
          <EntityLink
            kind="comp"
            id={comp.id}
            className={BAR_BTN}
          >
            <GuideIcon className="size-3.5 shrink-0 opacity-70" />
            <span className="max-sm:sr-only">{tx('Full guide', 'Hướng dẫn chi tiết')}</span>
          </EntityLink>
          )}

          {/* The share picture and the link: in the drawer too, desktop included (owner 27/12/2026: "mobile thấy có mà
              desktop chưa thấy"). A plain "Chép link" was dropped here on 17/12 as a repeat of the row's button. */}
          <button
            type="button"
            onClick={() => onShareLink(comp)}
            className={BAR_BTN}
          >
            {isShareCopied ? (
              <CheckIcon className="size-3.5 text-[#F5A623] shrink-0" />
            ) : (
              <ShareIcon className="size-3.5 opacity-70 shrink-0" />
            )}
            <span className="max-sm:sr-only">{tx('Share', 'Chia sẻ')}</span>
          </button>
          {onTogglePin && (
            <button
              type="button"
              aria-pressed={isPinned}
              aria-label={isPinned ? tx('Unpin', 'Bỏ ghim') : tx('Pin to top', 'Ghim lên đầu')}
              onClick={() => onTogglePin(comp.id)}
              className={`${BAR_BTN} sm:hidden ${isPinned ? 'bg-[#F5A623]/[0.14] text-[#F5A623]' : ''}`}
            >
              <PinIcon className="w-3.5 h-3.5" filled={isPinned} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenInBuilder(displayedBoard, localized.name)}
            className={BAR_BTN}
          >
            <ExternalLinkIcon className="size-3.5 shrink-0 opacity-70" />
            <span className="max-[389px]:sr-only">{t('comps.action.openBuilder')}</span>
          </button>
          {copyUnits && (
            <CopyTeamCodeButton units={copyUnits} place="drawer" compId={comp.id} primary className="ml-1 h-8 px-3.5 text-[13px] max-sm:grow" iconClassName="h-3.5 w-3.5" />
          )}
        </div>
      </div>

      {/* Drawer tab body */}
      {/* Full screen: a skeleton reserves the body's height until the real body, a render later, fades in over it */}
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
        initial={tabEases ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* TAB 0: BLITZ-STYLE QUICK START (2-column 47/53) */}
        {activeTab === 'quickstart' && (
          <div>
            <CompHeroAugmentNeed comp={comp} className="px-4 pt-4 sm:px-5" />
            <CompQuickStartPanel
              // Another search while the row is open: the panel follows the board the row now draws
              key={openAt ? `${openAt.tab}:${openAt.lineup?.join() ?? ''}` : 'usual'}
              comp={comp}
              lang={lang}
              openAt={openAt}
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
            capFromBoards={Boolean(comp.levelBoards?.length)}
          />
        )}

          {/* TAB 2: ITEMS — Blitz-style holder rows + observed extras (comp-items-panel.tsx) */}
          {activeTab === 'bis' && (
            <CompItemsPanel
              comp={comp}
              holders={itemHolders}
              itemDeltaRows={itemDeltaRows}
              bagCraftable={bagCraftableSet}
              className="p-4 sm:p-5"
            />
          )}

          {/* TAB 3: UNITS — core/flex, how many stars, commit conditions (comp-units-panel.tsx) */}
          {activeTab === 'units' && (
            <CompUnitsPanel comp={comp} units={sortedUnits} whenToPlay={localized.whenToPlay} className="p-4 sm:p-5" />
          )}

          {/* TAB 4: AUGMENTS: the one the comp needs, the kinds it wants, then any hand-written coaching */}
          {activeTab === 'augments' && (
            <>
            <CompHeroAugmentNeed comp={comp} className="px-4 pt-4 sm:px-5" />
            <CompAugmentGroups comp={comp} kinds={4} className="p-4 sm:p-5" />
            {hasPanelContent && (
            <CompAugmentsPanel
              augments={recommendedAugments}
              wisps={recommendedWisps}
              notes={uniqueGuideNotes(localized.guide)}
              // "PBE data" only for the bundled PBE guides: live-clustered comps pick augments from ranked boards,
              // a bài dị from its creator's guide
              provisional={Boolean(tftData.provisional) && !comp.isLiveClustered && !comp.offbeat}
            />
            )}
            </>
          )}
      </motion.div>
        )}
      </div>
    </>
  );
};

/** Memoized: closing a row must not redraw the panel that is about to leave (28/12/2026) */
export const CompDetailTabs = React.memo(CompDetailTabsComponent);
