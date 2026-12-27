import { ChampionImage } from '../common/ChampionImage';
import { CopyTeamCodeButton } from '../common/copy-team-code-button';
import { orderTraits } from '../../lib/trait-order';
import { UnitCostTag } from '../common/UnitCostTag';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ButtonSpinner } from '../primitives/loading-states';
import { AnimatePresence, motion } from 'framer-motion';
import {
  baseComponents,
  calculateSynergies,
  champById,
  countBoardSlots,
  getCostColor,
  itemById,
  resolveCanonicalItemId,
  lookupRecipe,
  mirrorBoardUnits,
  playableChampions,
  tftData,
  traitByName,
  getCostFill,
  costRingStyle,
} from '../../data/gameData';
import { SHOP_ODDS_BY_LEVEL } from '../../lib/tft-shop';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import type { BoardUnit, RegionCode, SavedComp, TftItem } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { LOCALES } from '../../lib/seo/site-config';
import { EMBLEM_LAB_NAV_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { tx } from '../../lib/i18n/tx';
import { buildOgImageUrl } from '../../utils/apiClient';
import {
  decodeRiotTeamCode,
  deleteCompFromStorage,
  encodeBoardState,
  loadSavedComps,
  saveCompToStorage,
} from '../../utils/boardCodec';
import {
  calculateBoardGoldCost,
  getUnitGoldValue,
} from '../../utils/tftGold';
import { HexBoard } from '../common/HexBoard';
import { ItemIcon } from '../common/ItemIcon';
import { TftSelect } from '../primitives/TftSelect';
import { CostSegmented } from '../primitives/CostSegmented';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { ChampionTooltipTrigger, HintTooltip, ItemTooltipTrigger } from '../common/TftTooltip';
import { TOOLTIP_CARDS_ATTR } from '../primitives/tooltip-timing';
import { openEntityDetail } from '../details/detailTypes';
import { TftGoldCoinIcon } from '../common/TftIcons';
import {
  BookmarkIcon,
  CheckIcon,
  CloseIcon,
  ImportIcon,
  MirrorIcon,
  PlusIcon,
  TrashIcon,
} from '../common/ui-icons';
import { buildTraitSelectOptions } from '../primitives/trait-select-options';
import { EASE_OUT, SPRING, SwapIcon, Tick, TraitRow, dropIn, fadeSwap, riseIn } from './builder-motion';
import { EmblemLabLink } from '../emblem-lab/emblem-lab-link';
import { track } from '../../lib/track';

export interface TeamBuilderPageProps {
  units: BoardUnit[];
  compTitle: string;
  region?: RegionCode;
  onChangeUnits: (units: BoardUnit[]) => void;
  onChangeTitle: (title: string) => void;
}

const TARGET_LEVELS = [4, 5, 6, 7, 8, 9, 10] as const;

const CONFIRM_TIMEOUT_MS = 4000;
const UNDO_TIMEOUT_MS = 5000;

/** Reverts a pending inline confirm on Escape, an outside click, or after a timeout. */
function useAutoRevert(
  active: boolean,
  revert: () => void,
  ref: React.RefObject<HTMLElement | null>
) {
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(revert, CONFIRM_TIMEOUT_MS);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') revert();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) revert();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
}

const Num: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <span className={`font-mono-num ${className}`}>{children}</span>;

type BuilderPickerMode = 'champions' | 'items';
type BuilderItemPanelTab = 'matrix' | 'craftable' | 'emblem' | 'artifact' | 'radiant';

/** The builder counts its game-code copies under its own event */
const countBuilderCopy = () => track('builder_copy_code');

export const TeamBuilderPage: React.FC<TeamBuilderPageProps> = ({
  units,
  compTitle,
  region = 'VN2',
  onChangeUnits,
  onChangeTitle,
}) => {
  const { lang, locale, t, locName, locRole } = useLanguage();
  const setNumber = useActiveSetNumber();
  const emblemLabAvailable = supportsEmblemLab(setNumber);

  const [targetLevel, setTargetLevel] = useState<number>(() =>
    Math.min(10, Math.max(8, countBoardSlots(units)))
  );
  const [selectedHex, setSelectedHex] = useState<{ row: number; col: number } | null>(null);
  const [pendingChampId, setPendingChampId] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  const [pickerMode, setPickerMode] = useState<BuilderPickerMode>('champions');
  const [champSearch, setChampSearch] = useState('');
  const [costFilter, setCostFilter] = useState<number | 'ALL'>('ALL');
  const [traitFilter, setTraitFilter] = useState<string>('ALL');

  const [itemSearch, setItemSearch] = useState('');
  const [itemTab, setItemTab] = useState<BuilderItemPanelTab>('matrix');

  // True 10x10 Interactive Matrix state (BFSword..Spatula + FryingPan)
  const [selectedBaseCompId, setSelectedBaseCompId] = useState<string | null>(null);
  /** The item under the pointer in the icon grid: its name shows on the line above (there is no hover card here) */
  const [hoveredItemId, setHoveredItemId] = useState<string | null>(null);
  const [hoveredMatrixPair, setHoveredMatrixPair] = useState<{
    rowId: string;
    colId: string;
    result?: TftItem;
  } | null>(null);

  const [savedComps, setSavedComps] = useState<SavedComp[]>(() => loadSavedComps());
  const [showSavedDrawer, setShowSavedDrawer] = useState(false);
  const [showImportDrawer, setShowImportDrawer] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [importError, setImportError] = useState('');
  const [copiedToast, setCopiedToast] = useState<'link' | null>(null);

  // Two-step confirms for destructive actions, plus a short undo after clearing the board.
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{ units: BoardUnit[]; title: string } | null>(
    null
  );
  const clearConfirmRef = useRef<HTMLDivElement>(null);
  const deleteConfirmRef = useRef<HTMLDivElement>(null);
  useAutoRevert(confirmClear, () => setConfirmClear(false), clearConfirmRef);
  useAutoRevert(confirmDeleteId !== null, () => setConfirmDeleteId(null), deleteConfirmRef);
  useEffect(() => {
    if (!undoSnapshot) return;
    const timer = window.setTimeout(() => setUndoSnapshot(null), UNDO_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [undoSnapshot]);

  // Shareable Link & Dynamic 1200x630 OG Preview Modal state
  const [showShareModal, setShowShareModal] = useState(false);
  const [downloadingOg, setDownloadingOg] = useState(false);
  const [ogLoaded, setOgLoaded] = useState(false);

  // All 10 base components including Spatula & Frying Pan
  const matrixComponents = useMemo(() => baseComponents.slice(0, 10), []);

  const synergies = useMemo(() => orderTraits(calculateSynergies(units)), [units]);
  const totalSlotsUsed = useMemo(() => countBoardSlots(units), [units]);
  const isOverSlotCap = totalSlotsUsed > targetLevel;
  const shopOdds = SHOP_ODDS_BY_LEVEL[targetLevel] ?? SHOP_ODDS_BY_LEVEL[8];
  const hasEclipseActive = synergies.some(
    (s) => s.trait.apiName === 'DA_18_Eclipse' && s.style > 0
  );

  const totalGoldCost = useMemo(() => calculateBoardGoldCost(units), [units]);

  const diagnostics = useMemo(() => {
    const allItems = units.flatMap((u) => u.items);
    const hasFrontline = units.some((u) => {
      const ch = champById.get(u.champId);
      return ch?.role === 'Tank' || u.row === 0;
    });
    const tankItemCount = units.reduce((acc, u) => {
      const ch = champById.get(u.champId);
      if (ch?.role === 'Tank') return acc + u.items.length;
      return acc;
    }, 0);
    const carryItemCount = units.reduce((acc, u) => {
      const ch = champById.get(u.champId);
      if (ch?.role !== 'Tank') return acc + u.items.length;
      return acc;
    }, 0);

    // Read from the item text of the active set (a hard-coded id list went stale: Set 19 has no
    // TFT_Item_SunfireCape; Rapid Fire Cannon and radiants also apply Wound / Shred). Uses the Vietnamese
    // `desc`: locale tables overwrite descEn for ko/ja/…, never desc. Wound needs its % ("Vết Thương Sâu
    // 33%") so an item that only grants immunity to it (Mittens) doesn't count.
    const itemText = (id: string) => itemById.get(resolveCanonicalItemId(id))?.desc ?? '';
    const hasAntiHeal = allItems.some((id) => /Vết Thương Sâu\s*\d+%/i.test(itemText(id)));
    const hasShred = allItems.some((id) => /Cào Xé|Phân Tách/i.test(itemText(id)));
    const activeCount = synergies.filter((s) => s.style > 0).length;

    let score = 0;
    if (units.length >= 7) score += 25;
    if (hasFrontline && tankItemCount >= 2) score += 20;
    if (carryItemCount >= 3) score += 20;
    if (activeCount >= 4) score += 15;
    if (hasAntiHeal) score += 10;
    if (hasShred) score += 10;

    const grade = score >= 85 ? 'S' : score >= 65 ? 'A' : score >= 45 ? 'B' : 'C';

    return {
      grade,
      score,
      checks: [
        {
          label: t('builder.diag.frontline'),
          ok: hasFrontline && tankItemCount >= 2,
          tip: t('builder.diag.frontlineTip'),
        },
        {
          label: t('builder.diag.carry'),
          ok: carryItemCount >= 3,
          tip: t('builder.diag.carryTip'),
        },
        {
          label: t('builder.diag.antiHeal'),
          ok: hasAntiHeal,
          tip: t('builder.diag.antiHealTip'),
        },
        {
          label: t('builder.diag.shred'),
          ok: hasShred,
          tip: t('builder.diag.shredTip'),
        },
      ],
    };
  }, [units, synergies, t]);

  const selectedUnit = useMemo(() => {
    if (!selectedHex) return null;
    return units.find((u) => u.row === selectedHex.row && u.col === selectedHex.col) ?? null;
  }, [selectedHex, units]);

  const filteredChampions = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    return playableChampions.filter((c) => {
      if (costFilter !== 'ALL' && c.cost !== costFilter) return false;
      if (traitFilter !== 'ALL' && !c.traits.includes(traitFilter)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.nameEn && c.nameEn.toLowerCase().includes(q)) ||
        c.traits.some((tr) => tr.toLowerCase().includes(q)) ||
        (c.traitsEn && c.traitsEn.some((tr) => tr.toLowerCase().includes(q)))
      );
    });
  }, [champSearch, costFilter, traitFilter]);

  const filteredItems = useMemo(() => {
    if (itemTab === 'matrix') return [];
    const q = itemSearch.trim().toLowerCase();
    return tftData.items.filter((it) => {
      if (it.category !== itemTab) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        (it.nameEn && it.nameEn.toLowerCase().includes(q))
      );
    });
  }, [itemSearch, itemTab]);

  const placeChampionAt = (champId: string, row: number, col: number) => {
    const existingIdx = units.findIndex((u) => u.row === row && u.col === col);
    const defaultLux = champId === 'DA_Lux18_Base' ? 'Hoa Linh' : undefined;
    if (existingIdx >= 0) {
      const next = [...units];
      // A different unit on the hex starts fresh, as in game (the replaced unit's items don't carry over)
      const sameChamp = next[existingIdx].champId === champId;
      next[existingIdx] = {
        ...next[existingIdx],
        champId,
        ...(sameChamp ? {} : { stars: 1 as const, items: [] }),
        ...(defaultLux ? { luxElement: defaultLux } : { luxElement: undefined }),
      };
      onChangeUnits(next);
    } else {
      onChangeUnits([
        ...units,
        {
          champId,
          row,
          col,
          stars: 1,
          items: [],
          ...(defaultLux ? { luxElement: defaultLux } : {}),
        },
      ]);
    }
    setSelectedHex({ row, col });
  };

  const moveOrSwapUnit = (fromRow: number, fromCol: number, toRow: number, toCol: number) => {
    if (fromRow === toRow && fromCol === toCol) return;
    const fromUnit = units.find((u) => u.row === fromRow && u.col === fromCol);
    if (!fromUnit) return;
    const toUnit = units.find((u) => u.row === toRow && u.col === toCol);

    const next = units.map((u) => {
      if (u.row === fromRow && u.col === fromCol) {
        return { ...u, row: toRow, col: toCol };
      }
      if (toUnit && u.row === toRow && u.col === toCol) {
        return { ...u, row: fromRow, col: fromCol };
      }
      return u;
    });
    onChangeUnits(next);
    setSelectedHex({ row: toRow, col: toCol });
  };

  /** Equips an item; false when it can't go on that unit (full, or a pointless emblem). */
  const equipItemAt = (itemId: string, row: number, col: number): boolean => {
    const target = units.find((u) => u.row === row && u.col === col);
    if (!target || target.items.length >= 3) return false;
    // An emblem does nothing twice on one unit, or for a trait the champion already has
    const emblemTrait = itemById.get(itemId)?.emblemTraitName;
    if (emblemTrait) {
      const champ = champById.get(target.champId);
      const dup = target.items.some((iid) => itemById.get(iid)?.emblemTraitName === emblemTrait);
      if (dup || champ?.traits.includes(emblemTrait)) return false;
    }
    const next = units.map((u) =>
      u.row === row && u.col === col ? { ...u, items: [...u.items, itemId] } : u
    );
    onChangeUnits(next);
    return true;
  };

  const equipOrQueueItem = (itemId: string) => {
    // Straight onto the selected unit when it fits; otherwise (no unit, full, refused emblem) hold it
    if (selectedUnit && selectedUnit.items.length < 3 && equipItemAt(itemId, selectedUnit.row, selectedUnit.col)) return;
    setPendingChampId(null);
    setPendingItemId((prev) => (prev === itemId ? null : itemId));
  };

  const handleBaseComponentClick = (compApiName: string) => {
    if (!selectedBaseCompId) {
      setSelectedBaseCompId(compApiName);
      return;
    }
    const crafted = lookupRecipe(selectedBaseCompId, compApiName);
    setSelectedBaseCompId(null);
    if (crafted) {
      equipOrQueueItem(crafted.apiName);
    }
  };

  const handleHexClick = (row: number, col: number) => {
    const clickedUnit = units.find((u) => u.row === row && u.col === col);

    if (pendingItemId && clickedUnit) {
      // A refused item (full unit, pointless emblem) stays in hand so it can go on another unit
      if (equipItemAt(pendingItemId, row, col)) setPendingItemId(null);
      setSelectedHex({ row, col });
      return;
    }

    if (pendingChampId) {
      placeChampionAt(pendingChampId, row, col);
      setPendingChampId(null);
      return;
    }

    if (selectedHex && (selectedHex.row !== row || selectedHex.col !== col)) {
      const selectedHasUnit = units.some(
        (u) => u.row === selectedHex.row && u.col === selectedHex.col
      );
      if (selectedHasUnit) {
        moveOrSwapUnit(selectedHex.row, selectedHex.col, row, col);
        return;
      }
    }

    if (clickedUnit) {
      setSelectedHex((prev) =>
        prev?.row === row && prev?.col === col ? null : { row, col }
      );
    } else {
      setSelectedHex(null);
    }
  };

  const handleRightClickHex = (row: number, col: number) => {
    const hasUnit = units.some((u) => u.row === row && u.col === col);
    if (!hasUnit) return;
    onChangeUnits(units.filter((u) => !(u.row === row && u.col === col)));
    if (selectedHex?.row === row && selectedHex?.col === col) {
      setSelectedHex(null);
    }
  };

  const setSelectedStars = (stars: 1 | 2 | 3) => {
    if (!selectedHex) return;
    onChangeUnits(
      units.map((u) =>
        u.row === selectedHex.row && u.col === selectedHex.col ? { ...u, stars } : u
      )
    );
  };

  const removeItemFromSelected = (idx: number) => {
    if (!selectedHex) return;
    onChangeUnits(
      units.map((u) =>
        u.row === selectedHex.row && u.col === selectedHex.col
          ? { ...u, items: u.items.filter((_, i) => i !== idx) }
          : u
      )
    );
  };

  const removeSelectedUnit = () => {
    if (!selectedHex) return;
    onChangeUnits(
      units.filter((u) => !(u.row === selectedHex.row && u.col === selectedHex.col))
    );
    setSelectedHex(null);
  };

  const encodedBuild = useMemo(() => encodeBoardState(units), [units]);
  const isCurrentSaved = useMemo(
    () => units.length > 0 && savedComps.some((sc) => encodeBoardState(sc.units) === encodedBuild),
    [units.length, savedComps, encodedBuild]
  );
  const effectiveTitle =
    compTitle.trim() || tx('Set {set} custom board', 'Đội hình tự xếp Mùa {set}', { set: tftData.setNumber });

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const base = `${window.location.origin}${window.location.pathname}`;
    const qs = `?tab=builder&build=${encodedBuild}&title=${encodeURIComponent(effectiveTitle)}`;
    return `${base}${qs}`;
  }, [encodedBuild, effectiveTitle]);

  const ogImageUrl = useMemo(
    () =>
      buildOgImageUrl({
        title: effectiveTitle,
        build: encodedBuild,
        region,
        tier: diagnostics.grade,
      }),
    [effectiveTitle, encodedBuild, region, diagnostics.grade]
  );

  // Escape closes the share dialog (it only closed the inline confirms before)
  useEffect(() => {
    if (!showShareModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowShareModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showShareModal]);

  // Keep the board in the URL while editing, so a reload or a back/forward restores the latest board
  // (?build= used to be written only on Share, so a reload brought back an older snapshot)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      const url = new URL(window.location.href);
      // Only while still on the builder: never stamp ?build= onto a page the user moved to
      const onBuilder =
        /\/(team-builder|xep-doi-hinh)\/?$/.test(url.pathname) || url.searchParams.get('tab') === 'builder';
      if (!onBuilder) return;
      if (encodedBuild && units.length > 0) {
        url.searchParams.set('build', encodedBuild);
        url.searchParams.set('title', effectiveTitle);
      } else {
        url.searchParams.delete('build');
        url.searchParams.delete('title');
      }
      const next = `${url.pathname}${url.search}${url.hash}`;
      if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
        window.history.replaceState(window.history.state, '', next);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [encodedBuild, effectiveTitle, units.length]);

  const openShareModal = () => {
    setOgLoaded(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'builder');
      if (encodedBuild) url.searchParams.set('build', encodedBuild);
      url.searchParams.set('title', effectiveTitle);
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    }
    setShowShareModal(true);
  };

  const handleCopyShareUrl = async () => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'builder');
      if (encodedBuild) url.searchParams.set('build', encodedBuild);
      url.searchParams.set('title', effectiveTitle);
      window.history.replaceState(
        window.history.state,
        '',
        `${url.pathname}${url.search}${url.hash}`
      );
    }
    track('builder_share');
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore clipboard errors
    }
    setCopiedToast('link');
    setTimeout(() => setCopiedToast(null), 2200);
  };

  const handleDownloadOgCard = async () => {
    if (downloadingOg) return;
    setDownloadingOg(true);
    try {
      const res = await fetch(ogImageUrl);
      const blob = await res.blob();
      const safeSlug =
        effectiveTitle
          .toLowerCase()
          .replace(/[^a-z0-9]+/gi, '-')
          .replace(/^-|-$/g, '') || `metatft-set${tftData.setNumber}`;

      if (blob.type.includes('svg') && typeof document !== 'undefined') {
        const svgUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('Image decode error'));
          img.src = svgUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = 1200;
        canvas.height = 630;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#111318';
          ctx.fillRect(0, 0, 1200, 630);
          ctx.drawImage(img, 0, 0, 1200, 630);
        }
        URL.revokeObjectURL(svgUrl);
        const pngUrl = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = pngUrl;
        link.download = `${safeSlug}-1200x630.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } else {
        const dlUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = dlUrl;
        link.download = `${safeSlug}-1200x630.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(dlUrl);
      }
    } catch {
      if (typeof window !== 'undefined') {
        window.open(ogImageUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setDownloadingOg(false);
    }
  };

  const handleImportRiotCode = (e: React.FormEvent) => {
    e.preventDefault();
    const decoded = decodeRiotTeamCode(importCode);
    if (decoded.length === 0) {
      setImportError(
        tx(
          'Invalid Team Planner code. Expected format: 02...TFTSet{set}, 40 characters.',
          'Mã đội không hợp lệ. Mã đúng có dạng 02...TFTSet{set}, 40 ký tự.',
          { set: tftData.setNumber }
        )
      );
      return;
    }
    onChangeUnits(decoded);
    setTargetLevel(Math.min(10, Math.max(8, countBoardSlots(decoded))));
    onChangeTitle(tx('Imported Team Planner comp', 'Đội hình nhập từ mã game'));
    setImportCode('');
    setImportError('');
    setShowImportDrawer(false);
    setSelectedHex(null);
  };

  const handleClearBoard = () => {
    setUndoSnapshot({ units, title: compTitle });
    onChangeUnits([]);
    setSelectedHex(null);
    setConfirmClear(false);
  };

  const handleUndoClear = () => {
    if (!undoSnapshot) return;
    onChangeUnits(undoSnapshot.units);
    if (undoSnapshot.title !== compTitle) onChangeTitle(undoSnapshot.title);
    setUndoSnapshot(null);
  };

  const handleSaveComp = () => {
    if (isCurrentSaved) {
      setShowSavedDrawer(true);
      return;
    }
    const dateLocale = LOCALES[locale].htmlLang;
    const fallback = tx('Comp {date}', 'Đội hình {date}', { date: new Date().toLocaleDateString(dateLocale) });
    const name = compTitle.trim() || fallback;
    const entry: SavedComp = {
      id: `${Date.now()}`,
      name,
      updatedAt: new Date().toLocaleString(dateLocale),
      units,
    };
    setSavedComps(saveCompToStorage(entry));
  };

  const handleQuickFillCarry = () => {
    if (!selectedUnit) return;
    const ch = champById.get(selectedUnit.champId);
    if (!ch) return;
    onChangeUnits(
      units.map((u) =>
        u.row === selectedUnit.row && u.col === selectedUnit.col
          ? { ...u, items: ch.recommendedItems.slice(0, 3) }
          : u
      )
    );
  };

  const goldSuffix = tx('g', 'v');


  const isEn = lang === 'en';
  // Borderless controls: hover fill only, so the toolbar reads as one row instead of a box grid.
  const iconBtn =
    'h-8 w-8 rounded-[8px] hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed text-[#9CA3AF] hover:text-[#F3F4F6] inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors';
  const ghostBtn =
    'h-8 px-3 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-40 disabled:cursor-not-allowed text-[12px] font-medium text-[#E5E7EB] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors';
  const smallTitle = 'text-[13px] font-semibold text-[#F3F4F6]';

  const saveLabel = isCurrentSaved ? tx('Saved', 'Đã lưu') : tx('Save comp', 'Lưu đội hình');
  const clearLabel = tx('Clear board', 'Xóa bàn cờ');
  const clearTrigger = (
    <button
      type="button"
      onClick={() => setConfirmClear(true)}
      disabled={units.length === 0}
      aria-label={clearLabel}
      className={`${iconBtn} hover:text-[#FB7185]`}
    >
      <TrashIcon className="w-3.5 h-3.5" />
    </button>
  );

  /** The items panel's line while no item is under the pointer */
  const itemHint = selectedUnit
    ? tx('Select a cell to equip it on {name}', 'Nhấn một ô để lắp ngay cho {name}', {
        name: locName(champById.get(selectedUnit.champId)),
      })
    : tx('Drag or select a cell, then pick a board unit', 'Kéo thả hoặc nhấn một ô, rồi chọn tướng trên sân');

  const costPills = (
    <CostSegmented
      value={costFilter}
      onChange={setCostFilter}
      className="lg:[&>button:not(:first-child)]:min-w-0 lg:[&>button]:px-1.5 lg:max-xl:[&>button]:px-0.5"
    />
  );

  return (
    // No hover cards on this page: they covered the board and the pickers (owner 27/12/2026)
    <div className="space-y-3" {...{ [TOOLTIP_CARDS_ATTR]: 'off' }}>
      <header className="pt-1 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="font-tft-display text-[22px] text-[#F3F4F6] leading-tight">
            {tx('TFT Set {set} team builder', 'Xếp đội hình ĐTCL Mùa {set}', { set: tftData.setNumber })}
          </h1>
          <p className="text-[12px] text-[#9CA3AF] mt-1">
            {tx(
              'Drag units onto the board, check active traits, then copy the code into the in-game Team Planner.',
              'Kéo tướng lên bàn cờ, xem tộc/hệ kích hoạt, rồi chép mã để dán vào game.'
            )}
          </p>
        </div>
        {emblemLabAvailable && <EmblemLabLink>{EMBLEM_LAB_NAV_LABEL[locale]}</EmblemLabLink>}
      </header>
      <div className="bg-[#181B22] rounded-[10px] overflow-hidden">
        {/* Toolbar: name, board stats, level, actions */}
        <div className="px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <input
            type="text"
            value={compTitle}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder={t('builder.compNamePlaceholder')}
            aria-label={tx('Comp name', 'Tên đội hình')}
            className="h-8 w-full sm:w-52 rounded-[8px] bg-[#181B22] focus:border-white/55 px-2.5 text-[13px] font-semibold text-[#F3F4F6] placeholder:text-[#848B98] outline-none transition-colors duration-150"
          />

          <div className="flex items-center gap-3 text-[12px] text-[#9CA3AF] whitespace-nowrap">
            <span className={isOverSlotCap ? 'text-[#FB7185]' : ''}>
              <Num className={isOverSlotCap ? '' : 'text-[#F3F4F6]'}>
                <Tick value={`${totalSlotsUsed}/${targetLevel}`} />
              </Num>{' '}
              {tx('slots', 'ô')}
            </span>
            <span
              className="inline-flex items-center gap-1"
              title={tx(
                'Board value: {totalGoldCost} gold (1★ = 1×, 2★ = 3×, 3★ = 9×)',
                'Tổng giá trị bàn cờ: {totalGoldCost} vàng (1★ = 1×, 2★ = 3×, 3★ = 9×)',
                { totalGoldCost }
              )}
            >
              <TftGoldCoinIcon className="w-3.5 h-3.5 shrink-0" />
              <Num className="text-[#F5A623]">
                <Tick value={totalGoldCost} />
              </Num>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[#9CA3AF]">{tx('Level', 'Cấp')}</span>
            <TftSegmented
              size="sm"
              ariaLabel={tx('Target level', 'Cấp độ mục tiêu')}
              value={String(targetLevel)}
              onChange={(v) => setTargetLevel(Number(v))}
              options={TARGET_LEVELS.map((lv) => ({
                value: String(lv),
                label: <span className="font-mono-num">{lv}</span>,
              }))}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            <HintTooltip title={t('builder.mirrorBoard')}>
              <button
                type="button"
                onClick={() => onChangeUnits(mirrorBoardUnits(units))}
                disabled={units.length === 0}
                aria-label={t('builder.mirrorBoard')}
                className={iconBtn}
              >
                <MirrorIcon className="w-3.5 h-3.5" />
              </button>
            </HintTooltip>

            <HintTooltip title={tx('Copy game code', 'Chép mã game')}>
              <CopyTeamCodeButton
                variant="icon"
                units={units}
                place="builder"
                onCopied={countBuilderCopy}
                disabled={units.length === 0}
                className={iconBtn}
                iconClassName="w-3.5 h-3.5"
              />
            </HintTooltip>

            <HintTooltip title={tx('Import game code', 'Nhập mã game')}>
              <button
                type="button"
                onClick={() => setShowImportDrawer((v) => !v)}
                aria-expanded={showImportDrawer}
                aria-label={tx('Import game code', 'Nhập mã game')}
                className={iconBtn}
              >
                <ImportIcon className="w-3.5 h-3.5" />
              </button>
            </HintTooltip>

            <HintTooltip title={saveLabel}>
              <button
                type="button"
                onClick={handleSaveComp}
                disabled={units.length === 0}
                aria-pressed={isCurrentSaved}
                aria-label={saveLabel}
                className={iconBtn}
              >
                <span className={isCurrentSaved ? 'text-[#F5A623]' : ''}>
                  <SwapIcon id={isCurrentSaved ? 'saved' : 'unsaved'}>
                    <BookmarkIcon filled={isCurrentSaved} className="w-3.5 h-3.5" />
                  </SwapIcon>
                </span>
              </button>
            </HintTooltip>

            <button
              type="button"
              onClick={() => setShowSavedDrawer((v) => !v)}
              aria-expanded={showSavedDrawer}
              className={ghostBtn}
            >
              {tx('Saved', 'Đã lưu')}
              <Num className="text-[#9CA3AF]">{savedComps.length}</Num>
            </button>

            <div className="relative">
              {/* The confirm bar covers this button; drop the hint while it is up so the
                  tooltip doesn't hang over the tabs below */}
              {confirmClear ? (
                clearTrigger
              ) : (
                <HintTooltip title={clearLabel}>{clearTrigger}</HintTooltip>
              )}
              <AnimatePresence>
                {confirmClear && (
                <motion.div
                  ref={clearConfirmRef}
                  role="alertdialog"
                  aria-label={tx('Clear board?', 'Xóa bàn cờ?')}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 4 }}
                  transition={{ duration: 0.14, ease: EASE_OUT }}
                  className="absolute right-0 top-0 z-20 h-8 pl-3 pr-1 rounded-[8px] bg-[#2A1A1F] border border-[#F43F5E]/30 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <span className="text-[12px] font-medium text-[#FB7185]">
                    {tx('Clear board?', 'Xóa bàn cờ?')}
                  </span>
                  <button
                    type="button"
                    autoFocus
                    onClick={handleClearBoard}
                    className="h-6 px-2 rounded-[6px] bg-[#F43F5E]/15 hover:bg-[#F43F5E]/25 text-[11px] font-semibold text-[#F43F5E] cursor-pointer transition-colors"
                  >
                    {tx('Clear', 'Xóa')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="h-6 px-2 rounded-[6px] hover:bg-white/[0.08] text-[11px] font-medium text-[#D1D5DB] cursor-pointer transition-colors"
                  >
                    {tx('Cancel', 'Hủy')}
                  </button>
                </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={openShareModal}
              disabled={units.length === 0}
              className="btn-primary h-8 px-3.5 text-[12px] shrink-0"
            >
              {tx('Share', 'Chia sẻ')}
            </button>
          </div>
        </div>

        {/* Import drawer */}
        <AnimatePresence initial={false}>
        {showImportDrawer && (
          <motion.form
            {...dropIn}
            onSubmit={handleImportRiotCode}
            className="px-3 py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              value={importCode}
              onChange={(e) => {
                setImportCode(e.target.value);
                setImportError('');
              }}
              aria-label={tx('Team Planner code', 'Mã đội trong game')}
              placeholder={tx(
                'Paste a Team Planner code, e.g. 02...TFTSet{setNumber}',
                'Dán mã đội chép từ game, dạng 02...TFTSet{setNumber}',
                { setNumber: tftData.setNumber }
              )}
              className="flex-1 h-8 rounded-[8px] bg-[#181B22] focus:border-white/55 px-3 text-[12px] font-mono-num text-[#F3F4F6] placeholder:text-[#848B98] outline-none transition-colors duration-150"
            />
            <button
              type="submit"
              className="h-8 px-3.5 rounded-[8px] bg-[#262A34] hover:bg-[#2B303C] text-[12px] font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {tx('Load onto board', 'Nạp lên bàn cờ')}
            </button>
            {importError && <span className="text-[12px] text-[#FB7185]">{importError}</span>}
          </motion.form>
        )}
        </AnimatePresence>

        {/* Saved drawer */}
        <AnimatePresence initial={false}>
        {showSavedDrawer && (
          <motion.div {...dropIn} className="px-3 py-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className={smallTitle}>{tx('Saved comps', 'Đội hình đã lưu')}</h3>
              <button
                type="button"
                onClick={() => setShowSavedDrawer(false)}
                aria-label={tx('Close saved comps', 'Đóng danh sách đã lưu')}
                title={tx('Close', 'Đóng')}
                className="w-7 h-7 inline-flex items-center justify-center rounded-[6px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/[0.06] cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
            {savedComps.length === 0 ? (
              <p className="text-[12px] text-[#9CA3AF]">
                {tx('No saved comps yet.', 'Chưa có đội hình nào được lưu.')}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {savedComps.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between gap-2 pl-3 pr-1.5 py-1.5 rounded-[8px] bg-[#1F222B]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onChangeUnits(sc.units);
                        setTargetLevel(Math.min(10, Math.max(8, countBoardSlots(sc.units))));
                        onChangeTitle(sc.name);
                        setShowSavedDrawer(false);
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-[12px] font-semibold text-[#F3F4F6] truncate hover:underline">
                        {sc.name}
                      </div>
                      <div className="text-[11px] text-[#9CA3AF]">
                        <Num>{sc.units.length}</Num> {tx('units', 'tướng')} ·{' '}
                        <Num>{sc.updatedAt}</Num>
                      </div>
                    </button>
                    {confirmDeleteId === sc.id ? (
                      <div
                        ref={deleteConfirmRef}
                        role="alertdialog"
                        aria-label={tx('Delete this saved comp?', 'Xóa đội hình đã lưu?')}
                        className="inline-flex items-center gap-1 shrink-0"
                      >
                        <button
                          type="button"
                          autoFocus
                          onClick={() => {
                            setSavedComps(deleteCompFromStorage(sc.id));
                            setConfirmDeleteId(null);
                          }}
                          className="h-6 px-2 rounded-[6px] bg-[#F43F5E]/15 hover:bg-[#F43F5E]/25 text-[11px] font-semibold text-[#F43F5E] cursor-pointer transition-colors"
                        >
                          {tx('Delete', 'Xóa')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-6 px-2 rounded-[6px] hover:bg-white/[0.08] text-[11px] font-medium text-[#D1D5DB] cursor-pointer transition-colors"
                        >
                          {tx('Cancel', 'Hủy')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(sc.id)}
                        aria-label={tx('Delete {name}', 'Xóa {name}', { name: sc.name })}
                        title={tx('Delete', 'Xóa')}
                        className="w-7 h-7 inline-flex items-center justify-center rounded-[6px] text-[#9CA3AF] hover:text-[#FB7185] hover:bg-white/[0.06] cursor-pointer shrink-0"
                      >
                        <TrashIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Workbench: traits | board | picker */}
        {/* One column below lg (board first, then the picker, then traits) so a phone opens on the board.
            Three columns from lg: Windows laptops at 125% scaling are ~1090px wide and should get the
            side-by-side workbench too. */}
        <div className="grid grid-cols-1 lg:grid-cols-[184px_minmax(0,1fr)_272px] xl:grid-cols-[192px_minmax(0,1fr)_340px]">
          {/* LEFT: active traits + board check */}
          <div className="flex flex-col order-last lg:order-none">
            <div className="p-3 flex-1 flex flex-col">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 mb-2">
                <h3 className={`${smallTitle} whitespace-nowrap`}>{tx('Traits', 'Tộc/hệ')}</h3>
                <span className="text-[11px] text-[#9CA3AF] whitespace-nowrap">
                  <Num>{synergies.filter((s) => s.style > 0).length}</Num>{' '}
                  {tx('active', 'đang kích hoạt')}
                </span>
              </div>

              {hasEclipseActive && (
                <p className="mb-2 text-[11px] text-[#D1D5DB]">
                  {tx('Eclipse active (Solar = Lunar)', 'Thiên Thực kích hoạt (Nhật = Nguyệt)')}
                </p>
              )}

              {synergies.length === 0 ? (
                <div className="text-[12px] text-[#9CA3AF] py-6 text-center leading-relaxed">
                  {t('builder.noSynergies')}
                </div>
              ) : (
                <motion.div
                  layoutScroll
                  className="relative space-y-1 max-h-[340px] overflow-y-auto pr-1 [scrollbar-gutter:stable]"
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    {synergies.map((syn) => (
                      <TraitRow key={syn.trait.apiName} synergy={syn} />
                    ))}
                  </AnimatePresence>
                </motion.div>
              )}
            </div>

            <div className="p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 mb-1.5">
                <h3 className={`${smallTitle} whitespace-nowrap`}>{tx('Board check', 'Kiểm tra đội hình')}</h3>
                <span
                  className="text-[11px] text-[#9CA3AF] whitespace-nowrap"
                  title={tx(
                    'Graded from the four checks below, not from match data',
                    'Chấm theo 4 mục bên dưới, không dùng dữ liệu trận đấu'
                  )}
                >
                  {tx('Grade', 'Xếp loại')}{' '}
                  <span className="text-[13px] font-semibold text-[#F5A623]">
                    <Tick value={diagnostics.grade} />
                  </span>
                </span>
              </div>
              <div className="space-y-0.5">
                {diagnostics.checks.map((ck) => (
                  <div
                    key={ck.label}
                    title={ck.tip}
                    className="flex items-center justify-between text-[12px] py-0.5"
                  >
                    <span className={`truncate ${ck.ok ? 'text-[#E5E7EB]' : 'text-[#9CA3AF]'}`}>
                      {ck.label}
                    </span>
                    <span
                      className={`text-[11px] font-medium shrink-0 ml-1 ${
                        ck.ok ? 'text-[#E5E7EB]' : 'text-[#848B98]'
                      }`}
                    >
                      {ck.ok ? tx('Pass', 'Đạt') : tx('Missing', 'Thiếu')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* CENTER: shop odds, board, selected unit */}
          <div className="p-3 flex flex-col gap-3 min-w-0 order-first lg:order-none">
            <div className="relative">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <span className="text-[12px] font-semibold text-[#F3F4F6]">
                  {tx('Shop odds', 'Tỉ lệ cửa hàng')}{' '}
                  <span className="font-normal text-[#9CA3AF]">
                    {tx('Lv', 'Cấp')} <Num>{targetLevel}</Num>
                  </span>
                </span>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-[11px]">
                  {([1, 2, 3, 4, 5] as const).map((tier) => {
                    const pct = shopOdds[tier - 1];
                    const cc = getCostColor(tier);
                    return (
                      <span
                        key={tier}
                        className="inline-flex items-center gap-1"
                        style={{ opacity: pct === 0 ? 0.4 : 1 }}
                      >
                        <span
                          className="w-2 h-2 rounded-[2px]"
                          style={{ backgroundColor: cc.border }}
                        />
                        <span className="text-[#9CA3AF]">
                          {tier}
                          {goldSuffix}
                        </span>
                        <span style={{ color: pct > 0 ? cc.text : '#848B98' }}>{pct}%</span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="mt-1.5 h-[3px] w-full flex rounded-full overflow-hidden bg-[#111318]">
                {([1, 2, 3, 4, 5] as const).map((tier) => {
                  const pct = shopOdds[tier - 1];
                  if (pct <= 0) return null;
                  return (
                    <motion.div
                      key={tier}
                      layout
                      transition={{ layout: { duration: 0.2, ease: EASE_OUT } }}
                      style={{
                        width: `${pct}%`,
                        background: getCostFill(tier),
                      }}
                    />
                  );
                })}
              </div>

              {/* Covers the shop odds while a unit or item is being placed: a row of its own pushed the board down
                  under the pointer, and the picker under the finger on phones (owner 27/12/2026). */}
              <AnimatePresence initial={false}>
              {(pendingChampId || pendingItemId) && (
                <motion.div
                  {...dropIn}
                  role="status"
                  className="absolute -inset-y-1.5 inset-x-0 z-10 px-3 rounded-[8px] bg-[#262A34] flex items-center justify-between gap-2 text-[12px]"
                >
                  <span className="text-[#E5E7EB] truncate">
                    {pendingChampId
                      ? tx(
                          'Placing {name}. Select a hex on the board.',
                          'Đang đặt {name}. Nhấn một ô trên bàn cờ.',
                          { name: locName(champById.get(pendingChampId)) }
                        )
                      : tx(
                          'Equipping {name}. Select a unit on the board.',
                          'Đang lắp {name}. Nhấn một tướng trên bàn cờ.',
                          { name: locName(itemById.get(pendingItemId!)) }
                        )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingChampId(null);
                      setPendingItemId(null);
                    }}
                    className="text-[#9CA3AF] hover:text-[#F3F4F6] font-medium shrink-0 cursor-pointer"
                  >
                    {tx('Cancel', 'Hủy')}
                  </button>
                </motion.div>
              )}
              </AnimatePresence>
            </div>

            {/* safe center: if the board is wider than the column it scrolls instead of clipping its left edge */}
            <div className="w-full overflow-x-auto flex py-1" style={{ justifyContent: 'safe center' }}>
              <HexBoard
                units={units}
                interactive
                selectedHex={selectedHex}
                onHexClick={handleHexClick}
                onRightClickHex={handleRightClickHex}
                onDropChampion={placeChampionAt}
                onMoveUnit={moveOrSwapUnit}
                onDropItem={equipItemAt}
                animateEdits
              />
            </div>

            {selectedUnit ? (
              (() => {
                const ch = champById.get(selectedUnit.champId);
                if (!ch) return null;
                const traitDisplay = ch.traits
                  .map((tn) => locName(traitByName.get(tn)) || tn)
                  .join(' · ');
                return (
                  <motion.div
                    key={`${selectedUnit.row}-${selectedUnit.col}-${selectedUnit.champId}`}
                    {...fadeSwap}
                    className="pt-3 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ChampionTooltipTrigger
                          champId={ch.apiName}
                          stars={selectedUnit.stars}
                          items={selectedUnit.items}
                          luxElement={selectedUnit.luxElement}
                        >
                          <ChampionImage
                            championId={ch.apiName}
                            kind="square"
                            alt={locName(ch)}
                            className="w-9 h-9 rounded-[6px] object-cover shrink-0 cursor-pointer"
                            style={costRingStyle(ch.cost, 1.5, '#181B22')}
                          />
                        </ChampionTooltipTrigger>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEntityDetail('unit', ch.apiName)}
                              className="font-semibold text-[#F3F4F6] hover:underline text-[13px] truncate cursor-pointer"
                            >
                              {locName(ch)}
                            </button>
                            {ch.slots === 2 && (
                              <span className="text-[11px] text-[#9CA3AF] shrink-0">
                                {tx('2 slots', '2 ô')}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#9CA3AF] flex items-center gap-1.5 truncate">
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
                              <Num className="text-[#F5A623]">
                                {getUnitGoldValue(ch.cost, selectedUnit.stars)}
                              </Num>
                            </span>
                            <span className="truncate">{locRole(ch)}</span>
                            <span className="truncate">{traitDisplay}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <TftSegmented
                          size="xs"
                          ariaLabel={tx('Star level', 'Số sao')}
                          value={String(selectedUnit.stars)}
                          onChange={(v) => setSelectedStars(Number(v) as 1 | 2 | 3)}
                          options={([1, 2, 3] as const).map((s) => ({
                            value: String(s),
                            label: <span className="font-mono-num">{s}★</span>,
                          }))}
                        />

                        <div className="inline-flex items-center gap-1">
                          {/* initial={false}: the slots that are already filled when the panel opens stay still */}
                          <AnimatePresence initial={false}>
                          {[0, 1, 2].map((slotIdx) => {
                            const iid = selectedUnit.items[slotIdx];
                            return iid ? (
                              <motion.div
                                key={`${iid}-${slotIdx}`}
                                className="relative group"
                                initial={{ opacity: 0, scale: 0.6 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={SPRING}
                              >
                                <ItemIcon itemId={iid} size="sm" />
                                <button
                                  type="button"
                                  onClick={() => removeItemFromSelected(slotIdx)}
                                  title={tx('Remove item', 'Gỡ trang bị')}
                                  aria-label={tx('Remove item', 'Gỡ trang bị')}
                                  className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#262A34] text-[#F3F4F6] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 cursor-pointer"
                                >
                                  <CloseIcon className="w-2 h-2" />
                                </button>
                              </motion.div>
                            ) : (
                              <button
                                key={`empty-${slotIdx}`}
                                type="button"
                                onClick={() => setPickerMode('items')}
                                title={tx('Open the item table', 'Mở bảng trang bị')}
                                aria-label={tx('Add item', 'Thêm trang bị')}
                                className="w-7 h-7 rounded-[6px] border-dashed text-[#848B98] hover:text-[#D1D5DB] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                              >
                                <PlusIcon className="w-3 h-3" />
                              </button>
                            );
                          })}
                          </AnimatePresence>
                        </div>

                        <button type="button" onClick={handleQuickFillCarry} className={`${ghostBtn} h-7 px-2.5 text-[11px]`}>
                          {tx('Auto BiS', 'Lắp BiS')}
                        </button>

                        <button
                          type="button"
                          onClick={removeSelectedUnit}
                          className={`${ghostBtn} h-7 px-2.5 text-[11px]`}
                        >
                          {tx('Remove unit', 'Gỡ tướng')}
                        </button>
                      </div>
                    </div>

                    {ch.apiName === 'DA_Lux18_Base' && (
                      <TftSelect
                        size="sm"
                        ariaLabel={t('builder.luxElement')}
                        prefix={`${t('builder.luxElement')}:`}
                        value={selectedUnit.luxElement || 'Hoa Linh'}
                        onChange={(el) =>
                          onChangeUnits(
                            units.map((u) =>
                              u.row === selectedUnit.row && u.col === selectedUnit.col
                                ? { ...u, luxElement: el }
                                : u
                            )
                          )
                        }
                        options={(tftData.luxForms || []).map((el, idx) => ({
                          value: el,
                          label: isEn ? tftData.luxFormsEn?.[idx] || el : el,
                        }))}
                      />
                    )}
                  </motion.div>
                );
              })()
            ) : (
              <div className="pt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px] text-[#9CA3AF]">
                {/* Mouse vs touch: phones have no right-click and the picker sits below the board */}
                <span className="pointer-coarse:hidden">
                  {tx(
                    'Drag from the right panel, or select a unit to edit stars and items. Right-click removes a unit.',
                    'Kéo thả từ khung bên phải hoặc nhấn tướng trên sân để chỉnh sao và lắp đồ. Chuột phải để gỡ tướng.'
                  )}
                </span>
                <span className="hidden pointer-coarse:inline">
                  {tx(
                    'Tap a champion below, then a hex to place it. Tap a unit on the board to edit stars, items or remove it.',
                    'Chạm tướng bên dưới rồi chạm một ô để đặt. Chạm tướng trên sân để chỉnh sao, lắp đồ hoặc gỡ.'
                  )}
                </span>
              </div>
            )}
          </div>

          {/* RIGHT: picker */}
          <div className="flex flex-col min-w-0">
            <div className="p-3 pb-0">
              <TftSegmented<BuilderPickerMode>
                fullWidth
                size="sm"
                value={pickerMode}
                onChange={setPickerMode}
                ariaLabel={tx('Picker mode', 'Chế độ chọn')}
                options={[
                  {
                    value: 'champions',
                    label: (
                      <>
                        {tx('Champions', 'Tướng')}
                        <span className="font-mono-num text-[#9CA3AF] ml-1.5">
                          {filteredChampions.length}
                        </span>
                      </>
                    ),
                  },
                  { value: 'items', label: tx('Items', 'Trang bị') },
                ]}
              />
            </div>

            {pickerMode === 'champions' ? (
              <motion.div key="champions" {...fadeSwap} className="p-3 space-y-2.5 flex-1 flex flex-col">
                {/* lg–xl: the picker column is only 272px, so the trait filter takes its own line */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <TftSearchInput
                    value={champSearch}
                    onChange={setChampSearch}
                    size="sm"
                    wrapperClassName="flex-1 min-w-0"
                    placeholder={tx('Search units, traits', 'Tìm tướng, tộc/hệ')}
                    aria-label={tx('Search units', 'Tìm tướng')}
                  />

                  <TftSelect
                    value={traitFilter}
                    onChange={setTraitFilter}
                    size="sm"
                    className="w-36 lg:max-xl:w-full justify-between"
                    menuMinWidth={180}
                    align="end"
                    ariaLabel={tx('Filter by trait', 'Lọc theo tộc/hệ')}
                    options={buildTraitSelectOptions(
                      tftData.traits,
                      locName,
                      tx('Trait: all', 'Tộc/hệ: tất cả'),
                      'ALL'
                    )}
                  />
                </div>

                {costPills}

                {/* Square champion tiles */}
                <motion.div
                  key={`${costFilter}|${traitFilter}`}
                  {...fadeSwap}
                  className="grid grid-cols-6 lg:max-xl:grid-cols-5 gap-x-1.5 gap-y-2 max-h-[372px] overflow-y-auto pr-1 [scrollbar-gutter:stable]"
                >
                  {filteredChampions.map((c) => {
                    const isPending = pendingChampId === c.apiName;
                    return (
                      <ChampionTooltipTrigger
                        key={c.apiName}
                        champId={c.apiName}
                        className="block w-full min-w-0"
                      >
                        <button
                          type="button"
                          draggable
                          aria-pressed={isPending}
                          onDragStart={(e) => {
                            e.dataTransfer.setData('application/x-tft-champ', c.apiName);
                          }}
                          onClick={() => {
                            setPendingItemId(null);
                            if (
                              selectedHex &&
                              !units.some(
                                (u) => u.row === selectedHex.row && u.col === selectedHex.col
                              )
                            ) {
                              placeChampionAt(c.apiName, selectedHex.row, selectedHex.col);
                            } else {
                              setPendingChampId(isPending ? null : c.apiName);
                            }
                          }}
                          className="w-full flex flex-col items-stretch gap-1 cursor-pointer group text-center"
                        >
                          <div
                            data-tooltip-hotspot
                            className="relative w-full aspect-square rounded-[6px] overflow-hidden bg-[#111318] transition-[border-color] duration-150"
                            style={isPending ? { border: '1.5px solid #F3F4F6' } : costRingStyle(c.cost, 1.5, '#111318')}
                          >
                            <ChampionImage
                              championId={c.apiName}
                              kind="square"
                              alt={locName(c)}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-full object-cover object-center block transition-[transform,filter] duration-200 ease-out group-hover:scale-[1.07] group-hover:brightness-110"
                            />
                            <UnitCostTag cost={c.cost} size="xs" corner className="absolute bottom-0 right-0" />
                          </div>
                          <span
                            className={`text-[11px] leading-tight truncate ${
                              isPending ? 'text-white font-medium' : 'text-[#D1D5DB]'
                            }`}
                          >
                            {locName(c)}
                          </span>
                        </button>
                      </ChampionTooltipTrigger>
                    );
                  })}
                </motion.div>
              </motion.div>
            ) : (
              <motion.div key="items" {...fadeSwap} className="p-3 space-y-2.5 flex-1 flex flex-col">
                <TftSegmented<BuilderItemPanelTab>
                  fullWidth
                  size="sm"
                  ariaLabel={tx('Item type', 'Loại trang bị')}
                  value={itemTab}
                  onChange={setItemTab}
                  options={[
                    { value: 'matrix', label: '10×10' },
                    { value: 'craftable', label: tx('Craftable', 'Đồ ghép') },
                    { value: 'emblem', label: tx('Emblem', 'Ấn') },
                    { value: 'artifact', label: tx('Artifact', 'Tạo tác') },
                    { value: 'radiant', label: tx('Radiant', 'Ánh sáng') },
                  ]}
                />

                {itemTab === 'matrix' ? (
                  <div className="space-y-2">
                    {/* Live recipe readout */}
                    <div className="flex items-center justify-between gap-1.5 min-h-[28px] text-[12px]">
                      {hoveredMatrixPair?.result ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <img
                            src={itemById.get(hoveredMatrixPair.rowId)?.icon}
                            alt=""
                            className="w-4 h-4 rounded-[3px] object-cover shrink-0"
                          />
                          <span className="text-[#9CA3AF]">+</span>
                          <img
                            src={itemById.get(hoveredMatrixPair.colId)?.icon}
                            alt=""
                            className="w-4 h-4 rounded-[3px] object-cover shrink-0"
                          />
                          <span className="text-[#9CA3AF]">=</span>
                          <img
                            src={hoveredMatrixPair.result.icon}
                            alt=""
                            className="w-4 h-4 rounded-[3px] object-cover shrink-0"
                          />
                          <span className="font-semibold text-[#F3F4F6] truncate">
                            {locName(hoveredMatrixPair.result)}
                          </span>
                        </div>
                      ) : selectedBaseCompId ? (
                        <div className="flex items-center justify-between w-full gap-2">
                          <span className="text-[#E5E7EB] truncate">
                            {tx('First: ', 'Mảnh 1: ')}
                            {locName(itemById.get(selectedBaseCompId))}.{' '}
                            {tx('Pick the second.', 'Chọn mảnh 2.')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedBaseCompId(null)}
                            className="text-[#9CA3AF] hover:text-[#F3F4F6] shrink-0 cursor-pointer"
                          >
                            {tx('Clear', 'Hủy')}
                          </button>
                        </div>
                      ) : (
                        <span className="text-[#9CA3AF] truncate">{itemHint}</span>
                      )}
                    </div>

                    {/* 10x10 recipe matrix */}
                    <div className="overflow-x-auto bg-[#111318] rounded-[8px]">
                      <table className="border-collapse w-full">
                        <thead>
                          <tr className="">
                            <th className="w-[34px] h-[34px] p-[2px] text-[10px] font-medium text-[#9CA3AF]">
                              10×10
                            </th>
                            {matrixComponents.map((colComp) => {
                              const isPicked = selectedBaseCompId === colComp.apiName;
                              const isColHover = hoveredMatrixPair?.colId === colComp.apiName;
                              return (
                                <th key={colComp.apiName} className="p-[2px]">
                                  <ItemTooltipTrigger itemId={colComp.apiName}>
                                    <button
                                      type="button"
                                      aria-label={locName(colComp)}
                                      onClick={() => handleBaseComponentClick(colComp.apiName)}
                                      className={`w-[30px] h-[30px] mx-auto rounded-[4px] overflow-hidden transition-colors cursor-pointer block ${
                                        isPicked
                                          ? 'border-white ring-1 ring-white/60'
                                          : isColHover
                                            ? 'border-white/50'
                                            : ''
                                      }`}
                                    >
                                      <img
                                        src={colComp.icon}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  </ItemTooltipTrigger>
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          {matrixComponents.map((rowComp) => {
                            const isRowPicked = selectedBaseCompId === rowComp.apiName;
                            const isRowHover = hoveredMatrixPair?.rowId === rowComp.apiName;
                            return (
                              <tr key={rowComp.apiName}>
                                <th scope="row" className="p-[2px]">
                                  <ItemTooltipTrigger itemId={rowComp.apiName}>
                                    <button
                                      type="button"
                                      aria-label={locName(rowComp)}
                                      onClick={() => handleBaseComponentClick(rowComp.apiName)}
                                      className={`w-[30px] h-[30px] mx-auto rounded-[4px] overflow-hidden transition-colors cursor-pointer block ${
                                        isRowPicked
                                          ? 'border-white ring-1 ring-white/60'
                                          : isRowHover
                                            ? 'border-white/50'
                                            : ''
                                      }`}
                                    >
                                      <img
                                        src={rowComp.icon}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                    </button>
                                  </ItemTooltipTrigger>
                                </th>

                                {matrixComponents.map((colComp) => {
                                  const crafted = lookupRecipe(rowComp.apiName, colComp.apiName);
                                  const isPending = crafted && pendingItemId === crafted.apiName;
                                  const isCross =
                                    selectedBaseCompId === rowComp.apiName ||
                                    selectedBaseCompId === colComp.apiName;

                                  return (
                                    <td
                                      key={`${rowComp.apiName}-${colComp.apiName}`}
                                      className="p-[2px]"
                                      onMouseEnter={() =>
                                        setHoveredMatrixPair({
                                          rowId: rowComp.apiName,
                                          colId: colComp.apiName,
                                          result: crafted,
                                        })
                                      }
                                      onMouseLeave={() => setHoveredMatrixPair(null)}
                                    >
                                      {crafted ? (
                                        <ItemTooltipTrigger itemId={crafted.apiName}>
                                          <button
                                            type="button"
                                            draggable
                                            aria-label={locName(crafted)}
                                            onDragStart={(e) => {
                                              e.dataTransfer.setData(
                                                'application/x-tft-item',
                                                crafted.apiName
                                              );
                                            }}
                                            onClick={() => {
                                              setSelectedBaseCompId(null);
                                              equipOrQueueItem(crafted.apiName);
                                            }}
                                            className={`w-[30px] h-[30px] mx-auto rounded-[4px] overflow-hidden transition-transform hover:scale-105 cursor-pointer block ${
                                              isPending
                                                ? 'border-white ring-1 ring-white/60'
                                                : isCross
                                                  ? ''
                                                  : ''
                                            }`}
                                          >
                                            <img
                                              src={crafted.icon}
                                              alt=""
                                              loading="lazy"
                                              className="w-full h-full object-cover"
                                            />
                                          </button>
                                        </ItemTooltipTrigger>
                                      ) : (
                                        <div className="w-[30px] h-[30px] mx-auto rounded-[4px] bg-[#181B22]" />
                                      )}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <TftSearchInput
                      value={itemSearch}
                      onChange={setItemSearch}
                      size="sm"
                      placeholder={t('builder.itemSearch')}
                      aria-label={t('builder.itemSearch')}
                    />

                    {/* Same readout line as the matrix: the tiles are icons, this is where their name is */}
                    <div className="flex min-h-5 items-center gap-1.5 text-[12px]">
                      {hoveredItemId ? (
                        <>
                          <img src={itemById.get(hoveredItemId)?.icon} alt="" className="h-4 w-4 shrink-0 rounded-[3px] object-cover" />
                          <span className="truncate font-semibold text-[#F3F4F6]">{locName(itemById.get(hoveredItemId))}</span>
                        </>
                      ) : (
                        <span className="truncate text-[#9CA3AF]">{itemHint}</span>
                      )}
                    </div>

                    <div className="grid grid-cols-7 gap-1.5 max-h-[336px] overflow-y-auto pr-1 [scrollbar-gutter:stable]">
                      {filteredItems.map((it) => {
                        const isPending = pendingItemId === it.apiName;
                        return (
                          <ItemTooltipTrigger key={it.apiName} itemId={it.apiName}>
                            {/* A real button: reachable and named for keyboard / screen-reader users */}
                            <button
                              type="button"
                              draggable
                              aria-label={locName(it)}
                              aria-pressed={isPending}
                              onDragStart={(e) => {
                                e.dataTransfer.setData('application/x-tft-item', it.apiName);
                              }}
                              onClick={() => equipOrQueueItem(it.apiName)}
                              onMouseEnter={() => setHoveredItemId(it.apiName)}
                              onMouseLeave={() => setHoveredItemId(null)}
                              onFocus={() => setHoveredItemId(it.apiName)}
                              onBlur={() => setHoveredItemId(null)}
                              className={`p-1 rounded-[6px] flex flex-col items-center cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-white/60 ${
                                isPending
                                  ? 'bg-[#262A34] ring-1 ring-white/60'
                                  : 'bg-[#1F222B] hover:bg-[#262A34]'
                              }`}
                            >
                              <ItemIcon itemId={it.apiName} size="md" showTooltip={false} />
                            </button>
                          </ItemTooltipTrigger>
                        );
                      })}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </div>
        </div>
      </div>

      {/* Undo toast after clearing the board */}
      <AnimatePresence>
      {undoSnapshot && (
        <motion.div
          {...riseIn}
          role="status"
          className="fixed bottom-[calc(1rem+var(--bottom-nav-h,0px))] left-1/2 -translate-x-1/2 z-40 px-3 py-2 rounded-[8px] bg-[#1F222B] shadow-lg flex items-center gap-3 text-[12px] text-[#E5E7EB]"
        >
          <span>{tx('Board cleared', 'Đã xóa bàn cờ')}</span>
          <button
            type="button"
            onClick={handleUndoClear}
            className="font-semibold text-white hover:underline cursor-pointer"
          >
            {tx('Undo', 'Hoàn tác')}
          </button>
        </motion.div>
      )}
      </AnimatePresence>

      {/* Share modal */}
      <AnimatePresence>
        {showShareModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={() => setShowShareModal(false)}
            className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={tx('Share this comp', 'Chia sẻ đội hình')}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto bg-[#181B22] rounded-[10px]"
            >
              <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-[14px] font-semibold text-[#F3F4F6]">
                    {tx('Share this comp', 'Chia sẻ đội hình')}
                  </h3>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">
                    {tx(
                      'Paste the link into Discord, Facebook or X to show this 1200×630 card.',
                      'Dán đường dẫn vào Discord hoặc Facebook để hiển thị thẻ đội hình 1200×630.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowShareModal(false)}
                  aria-label={tx('Close', 'Đóng')}
                  title={tx('Close', 'Đóng')}
                  className="w-8 h-8 inline-flex items-center justify-center rounded-[8px] text-[#9CA3AF] hover:text-[#F3F4F6] hover:bg-white/[0.06] cursor-pointer shrink-0"
                >
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-4 space-y-3">
                <div className="relative w-full aspect-[1200/630] rounded-[8px] overflow-hidden bg-[#111318]">
                  {!ogLoaded && (
                    <div className="absolute inset-0 flex items-center justify-center text-[12px] text-[#9CA3AF]">
                      {tx('Rendering preview...', 'Đang tạo ảnh chia sẻ...')}
                    </div>
                  )}
                  <img
                    src={ogImageUrl}
                    alt={effectiveTitle}
                    onLoad={() => setOgLoaded(true)}
                    className={`w-full h-full object-cover transition-opacity duration-150 ${
                      ogLoaded ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] text-[#9CA3AF]">
                    {tx('Share link', 'Đường dẫn chia sẻ')}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 h-9 rounded-[8px] bg-[#181B22] focus:border-white/55 px-3 text-[12px] font-mono-num text-[#D1D5DB] outline-none transition-colors duration-150"
                    />
                    <button
                      type="button"
                      onClick={handleCopyShareUrl}
                      className="btn-primary h-9 px-3.5 text-[12px] shrink-0"
                    >
                      {copiedToast === 'link' && <CheckIcon className="w-3.5 h-3.5" />}
                      <span>
                        {copiedToast === 'link'
                          ? t('comps.action.copied')
                          : tx('Copy link', 'Chép link')}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="pt-3 flex flex-wrap items-center gap-2">
                  <CopyTeamCodeButton
                    units={units}
                    place="builder"
                    onCopied={countBuilderCopy}
                    disabled={units.length === 0}
                    showIcon={false}
                    className={ghostBtn}
                    iconClassName="w-3.5 h-3.5"
                  />

                  <button
                    type="button"
                    onClick={handleDownloadOgCard}
                    disabled={downloadingOg}
                    aria-busy={downloadingOg}
                    className={ghostBtn}
                  >
                    {downloadingOg && <ButtonSpinner className="w-3.5 h-3.5" />}
                    <span>
                      {downloadingOg
                        ? tx('Creating image', 'Đang tạo ảnh')
                        : t('builder.exportPoster')}
                    </span>
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
