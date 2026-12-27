import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { TRAIT_HEX_RATIO, traitTierTexture } from '../primitives/game-textures';
import { DisabledAugmentNote } from './disabled-augment-note';
import { ChampionImage } from './ChampionImage';
import { AbilityDescription, StatText } from './ability-description';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  augmentById,
  champById,
  getCostColor,
  itemById,
  tftData,
  traitById,
  traitByName,
  costFillStyle,
  getChampionArtRecordForSet,
} from '../../data/gameData';
import { ACTIVE_SET_NUMBER, onActiveSetChange } from '../../data/set-registry';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { Champion, TftItem } from '../../types/tft';
import { getUnitGoldValue } from '../../utils/tftGold';
import type { DetailEntityKind } from '../details/detailTypes';
import { EntityLink } from './EntityLink';
import { HexCrestLogo, TftGoldStackIcon, TftStatIcon } from './TftIcons';
import { UnlockConditionCallout } from './unlock-condition-callout';
import { cleanTraitDescLines, readableStatText } from '../../lib/trait-desc-lines';
import { gameItemSuggestions, topPlayedItems } from '../../lib/game-item-suggestions';
import { fetchUnitItems } from '../../lib/stats/insights-client';
import { TOOLTIP_SURFACE_STYLE } from '../primitives/tooltip-surface';
import { restingAfterPress, TOOLTIP_CALM_DELAY_MS, TOOLTIP_OPEN_DELAY_MS, tooltipPace } from '../primitives/tooltip-timing';
import { HintTooltip as HintBubble } from '../primitives/HintTooltip';

/* ==================== DEPTH CONTEXT & SINGLETON COORDINATION ==================== */

interface TooltipDepthContextValue {
  depth: number;
  onChildPopoverHover?: (childId: symbol, hovering: boolean) => void;
}

export const TooltipDepthContext = createContext<TooltipDepthContextValue>({
  depth: 0,
});

/** Close function of the open card per depth; `instant` = a neighbour takes over (no fade-out, it glides) */
type CloseFn = (instant?: unknown) => void;
const activeTooltipByDepth = new Map<number, CloseFn>();

function registerActiveTooltipAtDepth(depth: number, closeFn: CloseFn) {
  const prev = activeTooltipByDepth.get(depth);
  if (prev && prev !== closeFn) {
    prev(true);
  }
  activeTooltipByDepth.set(depth, closeFn);
}

function clearActiveTooltipAtDepth(depth: number, closeFn: CloseFn) {
  if (activeTooltipByDepth.get(depth) === closeFn) {
    activeTooltipByDepth.delete(depth);
  }
}

/* ==================== PRECOMPUTED TRAIT & COST INDEXES ==================== */

function getTooltipCostColors(cost: number): { border: string; text: string } {
  // Single site palette (gameData COST_HUES)
  const c = getCostColor(cost);
  return { border: c.border, text: c.text };
}

// Per-set indexes, rebuilt when the active set switches in place
const champsByTraitName = new Map<string, Champion[]>();
const emblemByTraitName = new Map<string, TftItem>();
function buildTraitIndexes(): void {
  champsByTraitName.clear();
  emblemByTraitName.clear();
  for (const c of tftData.champions) {
    if (c.isSummon) continue;
    for (const tName of c.traits) {
      const list = champsByTraitName.get(tName);
      if (list) {
        list.push(c);
      } else {
        champsByTraitName.set(tName, [c]);
      }
    }
  }
  for (const list of champsByTraitName.values()) {
    list.sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'vi'));
  }

  for (const it of tftData.items) {
    if (it.emblemTraitName) {
      const existing = emblemByTraitName.get(it.emblemTraitName);
      if (!existing || (existing.composition.length !== 2 && it.composition.length === 2)) {
        emblemByTraitName.set(it.emblemTraitName, it);
      }
    }
  }
}
buildTraitIndexes();
onActiveSetChange(buildTraitIndexes);

/** Augment rarity as text color only (silver / gold / prismatic); no tinted box. */
const AUGMENT_LEVEL_CLS: Record<1 | 2 | 3, string> = {
  1: 'text-[#CBD5E1]',
  2: 'text-[#F5D388]',
  3: 'text-[#D7B8F5]',
};

/* ==================== PORTAL POPOVER SHELL ==================== */

interface TooltipShellProps {
  disabled?: boolean;
  className?: string;
  widthClass?: string;
  /** Hover delay before opening (default TOOLTIP_OPEN_DELAY_MS, primitives/tooltip-timing) */
  openDelayMs?: number;
  renderContent: (closeTooltip: () => void) => React.ReactNode;
  /** Called once when the pointer first reaches the trigger: start loading what the card needs before it opens. */
  onWarm?: () => void;
  /** Edge colour of the card (the champion's cost colour); default the neutral ring */
  accent?: string;
  children: React.ReactNode;
}

interface NativeClaimedEvent extends MouseEvent {
  __tftTooltipClaimedDepth?: number;
  __tftTooltipClaimedBy?: symbol;
}

function computeUnionRect(root: HTMLElement): DOMRect | null {
  let top = Infinity;
  let left = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  const includeRect = (r: DOMRect): boolean => {
    if (r.width === 0 && r.height === 0) return false;
    if (r.top < top) top = r.top;
    if (r.left < left) left = r.left;
    if (r.right > right) right = r.right;
    if (r.bottom > bottom) bottom = r.bottom;
    return true;
  };

  includeRect(root.getBoundingClientRect());

  for (let i = 0; i < root.children.length; i += 1) {
    const child = root.children[i];
    if (!includeRect(child.getBoundingClientRect())) {
      for (let j = 0; j < child.children.length; j += 1) {
        includeRect(child.children[j].getBoundingClientRect());
      }
    }
  }

  if (top === Infinity) return null;
  return new DOMRect(left, top, right - left, bottom - top);
}

function resolveAnchorRect(
  el: HTMLElement | null,
  fallbackPt?: { x: number; y: number } | null,
  depth = 0
): DOMRect | null {
  if (!el) return null;
  if (depth === 0) {
    const unitAnchor = el.closest('[data-tft-unit-anchor="true"]') as HTMLElement | null;
    if (unitAnchor && !unitAnchor.closest('[data-tft-tooltip-popover="true"]')) {
      const unitRect = computeUnionRect(unitAnchor);
      if (unitRect) {
        return unitRect;
      }
    }
  }
  const direct = el.getBoundingClientRect();
  if (direct.width > 0 || direct.height > 0) {
    return direct;
  }
  const union = computeUnionRect(el);
  if (union) {
    return union;
  }
  if (fallbackPt) {
    return new DOMRect(fallbackPt.x, fallbackPt.y, 1, 1);
  }
  return null;
}

const MAX_TOOLTIP_DEPTH = 1;
/**
 * A trigger that wraps a whole row (icon + name + numbers) opens only over the element marked with
 * this attribute, usually the icon: hovering the text next to it must not pop a tooltip.
 * Triggers with no marked element keep the old behaviour (the whole wrapped content is live).
 */
export const TOOLTIP_HOTSPOT_ATTR = 'data-tooltip-hotspot';
const HOTSPOT_SELECTOR = `[${TOOLTIP_HOTSPOT_ATTR}]`;

/** null = the trigger has no hotspot (whole content live); otherwise the hotspot under the pointer, or false. */
function hotspotUnder(wrap: HTMLElement | null, target: EventTarget | null): HTMLElement | false | null {
  if (!wrap || !wrap.querySelector(HOTSPOT_SELECTOR)) return null;
  if (!(target instanceof Element)) return false;
  const hit = target.closest(HOTSPOT_SELECTOR) as HTMLElement | null;
  return hit && wrap.contains(hit) ? hit : false;
}

/**
 * Touch: phones fire emulated mouseover/mouseenter after a tap (and Safari does it again when a tap
 * makes something appear under the finger, e.g. a unit placed on the builder board). On a trigger
 * that is itself a link or button the tap already does something, so a tooltip popping up from those
 * fake hover events only covers the page and never closes (there is no mouseleave on touch).
 * Only triggers that are or sit in a link/button are skipped; passive ones are left as they were.
 */
const TOUCH_GHOST_HOVER_MS = 1000;
/** Pointer type of the last press on any trigger (a click event does not carry it in every browser) */
let touchPointerType = '';
let lastTouchAt = -Infinity;
if (typeof window !== 'undefined') {
  window.addEventListener(
    'touchstart',
    () => {
      lastTouchAt = performance.now();
    },
    { capture: true, passive: true }
  );
}
/** Mouse events the browser emulates right after a touch: the tap (click handler) decides, not these */
function isEmulatedAfterTouch(): boolean {
  return performance.now() - lastTouchAt < TOUCH_GHOST_HOVER_MS;
}
function isTouchHoverOnAction(wrap: HTMLElement | null, target: EventTarget | null): boolean {
  if (performance.now() - lastTouchAt > TOUCH_GHOST_HOVER_MS) return false;
  if (!wrap || !(target instanceof Element)) return false;
  const action = target.closest('a[href], button, [role="button"]');
  return Boolean(action && (wrap.contains(action) || action.contains(wrap)));
}

/**
 * Handoff between tooltips of the same depth (Blitz / Tippy-singleton feel): when one closes because
 * the pointer moved to another trigger, the next one opens without the hover delay and glides from
 * the old box to its own spot (FLIP on transform) instead of fading out and popping back in.
 */
const HANDOFF_WINDOW_MS = 300;
const lastClosedAtDepth = new Map<number, { rect: DOMRect; at: number }>();
/** Pointer is inside an open tooltip at this depth: a trigger crossed on the way there must not steal it. */
const popoverHoveredAtDepth = new Map<number, boolean>();
/** While another tooltip is open, wait this long before switching (time to travel into the open one). */
const SWITCH_INTENT_MS = 100;

function recentHandoff(depth: number): { rect: DOMRect; at: number } | null {
  const h = lastClosedAtDepth.get(depth);
  return h && performance.now() - h.at < HANDOFF_WINDOW_MS ? h : null;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

interface TooltipCoords {
  top: number;
  left: number;
  maxHeight?: number;
  placement: TooltipPlacement;
  ready: boolean;
}

// Grow the entrance animation from the edge that faces the anchor.
const TOOLTIP_ORIGIN: Record<TooltipPlacement, string> = {
  top: 'center bottom',
  bottom: 'center top',
  left: 'right center',
  right: 'left center',
};

/** Where the card starts / ends its fade: a few px back toward the trigger, so it slides out of it */
const TOOLTIP_FROM: Record<TooltipPlacement, string> = {
  top: 'translateY(8px)',
  bottom: 'translateY(-8px)',
  left: 'translateX(8px)',
  right: 'translateX(-8px)',
};
/** Out: quicker than in, ease-in (the card is leaving, attention has moved on) */
const LEAVE_MS = 160;
/** Soft ease-out (fast start, long gentle landing): the card settles rather than snaps */
const SOFT_EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';
const HANDOFF_MS = 240;
const ENTER_TRANSITION = `opacity 220ms ${SOFT_EASE}, transform 320ms ${SOFT_EASE}`;
const LEAVE_TRANSITION = `opacity ${LEAVE_MS}ms cubic-bezier(0.4, 0, 0.6, 1), transform ${LEAVE_MS}ms cubic-bezier(0.4, 0, 0.6, 1)`;

function clamp(val: number, min: number, max: number): number {
  return Math.min(Math.max(val, min), Math.max(min, max));
}

const PortalTooltipShell: React.FC<TooltipShellProps> = ({
  disabled = false,
  className = '',
  widthClass = 'w-[310px]',
  openDelayMs = TOOLTIP_OPEN_DELAY_MS,
  renderContent,
  onWarm,
  accent,
  children,
}) => {
  const warmedRef = useRef(false);
  const { depth, onChildPopoverHover } = useContext(TooltipDepthContext);
  const instanceIdRef = useRef<symbol>(Symbol('tft-tooltip'));

  const wrapRef = useRef<HTMLSpanElement | null>(null);
  /** What the popover sits against: the hovered hotspot, else the whole trigger. */
  const anchorElRef = useRef<HTMLElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);

  const inTriggerRef = useRef(false);
  /** Pressed here (or the trigger appeared under a pointer that just pressed): no card until the pointer leaves */
  const pressedRef = useRef(false);
  const focusedRef = useRef(false);
  const inPopoverRef = useRef(false);
  const hoveredChildrenRef = useRef<Set<symbol>>(new Set());

  const [open, setOpen] = useState(false);
  /**
   * Transitions (owner 21/12/2026: "chưa mượt, tắt bật bất ngờ, ko có animation" → "cần có sự chuyển tiếp"):
   * the card used to be placed before the first paint (so its CSS fade never ran) and unmounted the moment it
   * closed. Now: `entered` flips one frame after the placed card is painted, so it fades + grows + slides ~6px out
   * of its trigger; `leaving` keeps a closed card mounted for its fade-out. A neighbour taking over skips both:
   * the old card goes at once and the new one glides from its place (handoff below).
   */
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** Opened by a handoff: no opacity transition (measuring the placed card would otherwise start a fade from 0) */
  const [handoffIn, setHandoffIn] = useState(false);
  const leaveTimerRef = useRef<number | null>(null);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const [coords, setCoords] = useState<TooltipCoords>({
    top: -9999,
    left: -9999,
    maxHeight: undefined,
    placement: 'bottom',
    ready: false,
  });

  const cancelTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const cancelCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const resetCoords = useCallback(() => {
    setCoords((prev) =>
      prev.ready
        ? { top: -9999, left: -9999, maxHeight: undefined, placement: 'bottom', ready: false }
        : prev
    );
  }, []);

  const closeImmediate = useCallback((instant?: unknown) => {
    cancelTimers();
    const fade = instant !== true && popRef.current != null && !prefersReducedMotion();
    if (popRef.current) {
      lastClosedAtDepth.set(depth, { rect: popRef.current.getBoundingClientRect(), at: performance.now() });
    }
    inTriggerRef.current = false;
    focusedRef.current = false;
    if (inPopoverRef.current) {
      inPopoverRef.current = false;
      onChildPopoverHover?.(instanceIdRef.current, false);
    }
    hoveredChildrenRef.current.clear();
    if (inPopoverRef.current === false) popoverHoveredAtDepth.set(depth, false);
    setOpen(false);
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    leaveTimerRef.current = null;
    if (fade) {
      setLeaving(true);
      leaveTimerRef.current = window.setTimeout(() => {
        leaveTimerRef.current = null;
        setLeaving(false);
        setEntered(false);
        resetCoords();
      }, LEAVE_MS);
    } else {
      setLeaving(false);
      setEntered(false);
      resetCoords();
    }
    clearActiveTooltipAtDepth(depth, closeImmediate);
  }, [cancelTimers, depth, onChildPopoverHover, resetCoords]);

  /** Open against `rect`; `handoff` = taking over from a neighbour (no fade-in, the glide plays instead) */
  const showCard = useCallback(
    (rect: DOMRect, handoff: boolean) => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
      setLeaving(false);
      setEntered(handoff || prefersReducedMotion());
      setHandoffIn(handoff);
      registerActiveTooltipAtDepth(depth, closeImmediate);
      setAnchorRect(rect);
      setOpen(true);
    },
    [closeImmediate, depth]
  );

  // Fade in once the placed (still transparent) card has been painted
  useEffect(() => {
    if (!open || !coords.ready || entered) return;
    let r2 = 0;
    const r1 = requestAnimationFrame(() => {
      r2 = requestAnimationFrame(() => setEntered(true));
    });
    return () => {
      cancelAnimationFrame(r1);
      cancelAnimationFrame(r2);
    };
  }, [open, coords.ready, entered]);

  useEffect(() => () => {
    if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
  }, []);

  const scheduleClose = useCallback(
    (delayMs: number) => {
      // Hover-driven closing only: right after a touch the browser's emulated mouse events would shut the card a
      // tap just opened; on touch the card closes by a tap outside, a second tap, scroll or Escape
      if (isEmulatedAfterTouch()) return;
      cancelCloseTimer();
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        if (
          inTriggerRef.current ||
          focusedRef.current ||
          inPopoverRef.current ||
          hoveredChildrenRef.current.size > 0
        ) {
          return;
        }
        closeImmediate();
      }, delayMs);
    },
    [cancelCloseTimer, closeImmediate]
  );

  const handleChildPopoverHover = useCallback(
    (childId: symbol, hovering: boolean) => {
      if (hovering) {
        hoveredChildrenRef.current.add(childId);
        cancelCloseTimer();
      } else {
        hoveredChildrenRef.current.delete(childId);
        if (
          !inTriggerRef.current &&
          !focusedRef.current &&
          !inPopoverRef.current &&
          hoveredChildrenRef.current.size === 0
        ) {
          scheduleClose(120);
        }
      }
    },
    [cancelCloseTimer, scheduleClose]
  );

  useEffect(() => {
    const id = instanceIdRef.current;
    return () => {
      cancelTimers();
      onChildPopoverHover?.(id, false);
      clearActiveTooltipAtDepth(depth, closeImmediate);
    };
  }, [cancelTimers, closeImmediate, depth, onChildPopoverHover]);

  useEffect(() => {
    if (!open) return;

    const handleScroll = (e: Event) => {
      const target = e.target;
      if (
        target instanceof Element &&
        target.closest('[data-tft-tooltip-popover="true"]')
      ) {
        return;
      }
      closeImmediate();
    };

    const handleResize = () => closeImmediate();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeImmediate();
      }
    };

    // A press outside the card and its trigger closes it: on touch there is no mouseleave, so a card a tap
    // opened stayed over the page until the next scroll
    const handlePointerDown = (e: PointerEvent) => {
      const t = e.target;
      if (!(t instanceof Node)) return;
      if (popRef.current?.contains(t) || wrapRef.current?.contains(t)) return;
      if (t instanceof Element && t.closest('[data-tft-tooltip-popover="true"]')) return;
      closeImmediate();
      lastClosedAtDepth.delete(depth);
    };

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, closeImmediate, depth]);

  useLayoutEffect(() => {
    if (!open || !anchorRect || !popRef.current) return;

    // Measure the un-scaled natural box (entrance animation uses scale 0.97 -> 1).
    const popEl = popRef.current;
    const prevMaxHeight = popEl.style.maxHeight;
    const prevTransform = popEl.style.transform;
    popEl.style.maxHeight = '';
    popEl.style.transform = 'none';
    const naturalRect = popEl.getBoundingClientRect();
    popEl.style.maxHeight = prevMaxHeight;
    popEl.style.transform = prevTransform;

    const popW = naturalRect.width;
    const popH = naturalRect.height;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const MARGIN = 8;
    const GAP = 8;

    const roomAbove = anchorRect.top - GAP - MARGIN;
    const roomBelow = vh - anchorRect.bottom - GAP - MARGIN;
    const roomRight = vw - anchorRect.right - GAP - MARGIN;
    const roomLeft = anchorRect.left - GAP - MARGIN;

    const centerClampedLeft = Math.round(
      clamp(
        anchorRect.left + anchorRect.width / 2 - popW / 2,
        MARGIN,
        Math.max(MARGIN, vw - popW - MARGIN)
      )
    );

    // Nested Depth-1 Placement: side-by-side beside parent popover when horizontal room permits
    if (depth >= 1) {
      const parentPopEl = wrapRef.current?.closest(
        '[data-tft-tooltip-popover="true"]'
      ) as HTMLElement | null;
      if (parentPopEl && parentPopEl !== popEl) {
        const pRect = parentPopEl.getBoundingClientRect();
        const boundRight = Math.max(pRect.right, anchorRect.right);
        const boundLeft = Math.min(pRect.left, anchorRect.left);
        const pRight = vw - boundRight - GAP - MARGIN;
        const pLeft = boundLeft - GAP - MARGIN;

        if (pRight >= popW || pLeft >= popW) {
          const useRight = pRight >= popW;
          const placement: TooltipPlacement = useRight ? 'right' : 'left';
          const left = useRight
            ? Math.ceil(boundRight + GAP)
            : Math.floor(boundLeft - popW - GAP);
          const maxH = Math.max(140, Math.floor(vh - MARGIN * 2));
          const maxHeight = popH > maxH ? maxH : undefined;
          const effH = Math.min(popH, maxH);
          const top = Math.round(
            clamp(anchorRect.top - 8, MARGIN, Math.max(MARGIN, vh - effH - MARGIN))
          );

          setCoords({ top, left, maxHeight, placement, ready: true });
          return;
        }
      }
    }

    // Root Placement (depth === 0 or narrow nested fallback) — Guaranteed 0px overlap with anchorRect
    let top: number;
    let left: number;
    let maxHeight: number | undefined;
    let placement: TooltipPlacement;

    if (roomBelow >= popH && (roomBelow >= roomAbove || roomAbove < popH)) {
      placement = 'bottom';
      top = Math.ceil(anchorRect.bottom + GAP);
      left = centerClampedLeft;
      maxHeight = undefined;
    } else if (roomAbove >= popH) {
      placement = 'top';
      top = Math.floor(anchorRect.top - popH - GAP);
      left = centerClampedLeft;
      maxHeight = undefined;
    } else if ((roomRight >= popW || roomLeft >= popW) && popH <= vh - MARGIN * 2) {
      // A tall card (trait with its champions, a long ability) goes beside the trigger, whole, before it
      // would be cut to the room above / below and scroll inside
      const useRight = roomRight >= popW && (roomRight >= roomLeft || roomLeft < popW);
      placement = useRight ? 'right' : 'left';
      left = useRight
        ? Math.ceil(anchorRect.right + GAP)
        : Math.floor(anchorRect.left - popW - GAP);
      const maxH = Math.max(140, Math.floor(vh - MARGIN * 2));
      maxHeight = popH > maxH ? maxH : undefined;
      const effH = Math.min(popH, maxH);
      top = Math.round(
        clamp(anchorRect.top - 12, MARGIN, Math.max(MARGIN, vh - effH - MARGIN))
      );
    } else if (Math.max(roomBelow, roomAbove) >= 300) {
      if (roomBelow >= roomAbove) {
        placement = 'bottom';
        maxHeight = Math.floor(roomBelow);
        top = Math.ceil(anchorRect.bottom + GAP);
        left = centerClampedLeft;
      } else {
        placement = 'top';
        maxHeight = Math.floor(roomAbove);
        const effH = Math.min(popH, maxHeight);
        top = Math.floor(anchorRect.top - effH - GAP);
        left = centerClampedLeft;
      }
    } else {
      if (roomBelow >= roomAbove || roomAbove < 140) {
        placement = 'bottom';
        maxHeight = Math.max(140, Math.floor(roomBelow));
        top = Math.ceil(anchorRect.bottom + GAP);
        left = centerClampedLeft;
      } else {
        placement = 'top';
        maxHeight = Math.max(140, Math.floor(roomAbove));
        const effH = Math.min(popH, maxHeight);
        top = Math.floor(anchorRect.top - effH - GAP);
        left = centerClampedLeft;
      }
    }

    setCoords({ top, left, maxHeight, placement, ready: true });
  }, [open, anchorRect, depth]);

  // Glide in from the tooltip that just closed (runs before paint, so the jump is never visible)
  useLayoutEffect(() => {
    if (!open || !coords.ready || !popRef.current) return;
    const from = recentHandoff(depth);
    if (!from) return;
    lastClosedAtDepth.delete(depth);
    if (prefersReducedMotion()) return;
    const el = popRef.current;
    const to = el.getBoundingClientRect();
    const dx = from.rect.left - to.left;
    const dy = from.rect.top - to.top;
    const dw = from.rect.width - to.width;
    const dh = from.rect.height - to.height;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dw) + Math.abs(dh) < 2) return;
    // Web Animations (not inline styles): they sit on top of React's style and leave nothing behind. The box
    // moves and resizes from the old card to the new one (owner 21/12/2026 "cần sự mượt mà nhẹ nhàng": the
    // content used to swap and the height jump in one frame) while the new content fades in over it.
    const box = el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)`, width: `${from.rect.width}px`, height: `${from.rect.height}px` },
        { transform: 'translate(0px, 0px)', width: `${to.width}px`, height: `${to.height}px` },
      ],
      { duration: HANDOFF_MS, easing: SOFT_EASE }
    );
    const content = el.firstElementChild;
    const fade = content?.animate([{ opacity: 0.15 }, { opacity: 1 }], { duration: HANDOFF_MS, easing: 'ease-out' });
    return () => {
      box.cancel();
      fade?.cancel();
    };
  }, [open, coords.ready, coords.top, coords.left, depth]);

  // Keyboard: a trigger that sits inside a link or button (a portrait in its champion link) never receives focus
  // itself, the link does; listen there too so Tab onto the link opens the card like hovering it
  const focusHandlersRef = useRef<{ focus: (e: FocusEvent) => void; blur: (e: FocusEvent) => void } | null>(null);
  useEffect(() => {
    const host = wrapRef.current?.parentElement?.closest('a[href], button, [role="button"]') as HTMLElement | null;
    if (!host || disabled) return;
    const onFocus = (e: FocusEvent) => e.target === host && focusHandlersRef.current?.focus(e);
    const onBlur = (e: FocusEvent) => e.target === host && focusHandlersRef.current?.blur(e);
    host.addEventListener('focus', onFocus);
    host.addEventListener('blur', onBlur);
    return () => {
      host.removeEventListener('focus', onFocus);
      host.removeEventListener('blur', onBlur);
    };
  }, [disabled]);

  if (disabled || depth > MAX_TOOLTIP_DEPTH) {
    return <>{children}</>;
  }

  const handleTriggerEnter = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (onWarm && !warmedRef.current) {
      warmedRef.current = true;
      onWarm();
    }
    if (isTouchHoverOnAction(wrapRef.current, e.target) || isEmulatedAfterTouch()) return;
    const native = e.nativeEvent as NativeClaimedEvent;
    // Coming in from outside the window React runs onMouseOver and onMouseEnter off one native event: the second
    // call used to read as "a nested trigger took it" and cancelled the first, so the first hover showed nothing
    if (native.__tftTooltipClaimedBy === instanceIdRef.current) return;
    if (native.__tftTooltipClaimedDepth !== undefined && native.__tftTooltipClaimedDepth >= depth) {
      inTriggerRef.current = false;
      if (open) {
        scheduleClose(120);
      } else if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      return;
    }
    const hotspot = hotspotUnder(wrapRef.current, e.target);
    if (hotspot === false) {
      // Pointer is on the row but off the icon: behave as if it left the trigger
      inTriggerRef.current = false;
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (open) scheduleClose(120);
      return;
    }
    native.__tftTooltipClaimedDepth = depth;
    native.__tftTooltipClaimedBy = instanceIdRef.current;
    if (!open && restingAfterPress(e.clientX, e.clientY)) pressedRef.current = true;
    const pace = tooltipPace(wrapRef.current);
    if (pressedRef.current || pace === 'off') return;
    anchorElRef.current = hotspot ?? wrapRef.current;
    pointerRef.current = { x: e.clientX, y: e.clientY };
    inTriggerRef.current = true;
    cancelCloseTimer();

    if (open) {
      const nextRect = resolveAnchorRect(anchorElRef.current, pointerRef.current, depth);
      if (nextRect) setAnchorRect(nextRect);
      return;
    }

    if (openTimerRef.current !== null) return;
    // Another tooltip at this depth is open or just closed: switch now, no hover delay
    const switching = pace !== 'calm' && (activeTooltipByDepth.has(depth) || recentHandoff(depth) !== null);
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (!inTriggerRef.current || tooltipPace(wrapRef.current) === 'off') return;
      // The pointer was only passing through on its way into the open tooltip: leave that one open
      if (switching && popoverHoveredAtDepth.get(depth)) return;
      const rect = resolveAnchorRect(anchorElRef.current, pointerRef.current, depth);
      if (!rect) return;
      showCard(rect, activeTooltipByDepth.has(depth) || recentHandoff(depth) !== null);
    }, switching ? SWITCH_INTENT_MS : pace === 'calm' ? Math.max(TOOLTIP_CALM_DELAY_MS, openDelayMs) : openDelayMs);
  };

  const handleTriggerLeave = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (isEmulatedAfterTouch()) return;
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
    if (related && wrapRef.current && wrapRef.current.contains(related)) {
      return;
    }
    inTriggerRef.current = false;
    pressedRef.current = false;
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (open) {
      scheduleClose(220);
    }
  };

  // Keyboard focus parity: open on :focus-visible of a focusable trigger child, close on blur.
  const handleTriggerFocus = (e: React.FocusEvent<HTMLSpanElement>) => {
    try {
      if (!(e.target as HTMLElement).matches(':focus-visible')) return;
    } catch {
      // :focus-visible unsupported -> treat as keyboard focus
    }
    if (focusedRef.current || tooltipPace(wrapRef.current) === 'off') return;
    focusedRef.current = true;
    cancelCloseTimer();
    if (open || openTimerRef.current !== null) return;
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (!focusedRef.current) return;
      const hot = wrapRef.current?.querySelector(HOTSPOT_SELECTOR) as HTMLElement | null;
      anchorElRef.current = hot ?? wrapRef.current;
      const rect = resolveAnchorRect(anchorElRef.current, null, depth);
      if (!rect) return;
      showCard(rect, activeTooltipByDepth.has(depth) || recentHandoff(depth) !== null);
    }, 40);
  };

  const handleTriggerBlur = (e: React.FocusEvent<HTMLSpanElement>) => {
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
    if (related && wrapRef.current && wrapRef.current.contains(related)) return;
    if (!focusedRef.current) return;
    focusedRef.current = false;
    if (!inTriggerRef.current) {
      if (openTimerRef.current !== null) {
        window.clearTimeout(openTimerRef.current);
        openTimerRef.current = null;
      }
      if (open) scheduleClose(120);
    }
  };

  // Touch (lolchess style, the only TFT site with tooltips on phones): a tap on a trigger that is not itself a
  // link or button opens its card; a tap outside (pointerdown listener above) closes it. Links keep navigating.
  const handleTriggerPointerDown = (e: React.PointerEvent<HTMLSpanElement>) => {
    touchPointerType = e.pointerType;
    if (e.pointerType !== 'mouse') return;
    // The player has chosen: the card (or the wait for it) is only in the way of what the press does
    pressedRef.current = true;
    closeImmediate();
    lastClosedAtDepth.delete(depth);
  };
  const handleTriggerClick = (e: React.MouseEvent<HTMLSpanElement>) => {
    if (touchPointerType !== 'touch' && touchPointerType !== 'pen') return;
    const native = e.nativeEvent as NativeClaimedEvent;
    if (native.__tftTooltipClaimedDepth !== undefined && native.__tftTooltipClaimedDepth >= depth) return;
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest('a[href], button, [role="button"], input, select, textarea')) return;
    const hotspot = hotspotUnder(wrapRef.current, t);
    if (hotspot === false) return;
    native.__tftTooltipClaimedDepth = depth;
    if (open) {
      closeImmediate();
      return;
    }
    cancelTimers();
    anchorElRef.current = hotspot ?? wrapRef.current;
    const rect = resolveAnchorRect(anchorElRef.current, { x: e.clientX, y: e.clientY }, depth);
    if (!rect) return;
    showCard(rect, false);
  };

  focusHandlersRef.current = {
    focus: (e) => handleTriggerFocus(e as unknown as React.FocusEvent<HTMLSpanElement>),
    blur: (e) => handleTriggerBlur(e as unknown as React.FocusEvent<HTMLSpanElement>),
  };

  const handlePopoverMouseEnter = () => {
    popoverHoveredAtDepth.set(depth, true);
    inPopoverRef.current = true;
    cancelCloseTimer();
    onChildPopoverHover?.(instanceIdRef.current, true);
  };

  const handlePopoverMouseLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    const related = e.relatedTarget instanceof Node ? e.relatedTarget : null;
    if (related && popRef.current && popRef.current.contains(related)) {
      return;
    }
    popoverHoveredAtDepth.set(depth, false);
    inPopoverRef.current = false;
    onChildPopoverHover?.(instanceIdRef.current, false);
    scheduleClose(120);
  };

  const hasDisplayCls = className
    ? /\b(block|inline-block|inline|flex|inline-flex|grid|inline-grid|contents)\b/.test(className)
    : false;
  const wrapperCls = className ? (hasDisplayCls ? className : `inline-flex ${className}`) : 'contents';
  const zIndexCls = depth >= 1 ? 'z-[120]' : 'z-[100]';
  const shown = open && coords.ready && entered && !leaving;

  return (
    <>
      <span
        ref={wrapRef}
        data-tft-tooltip-trigger=""
        className={wrapperCls}
        onMouseEnter={handleTriggerEnter}
        onMouseOver={handleTriggerEnter}
        onMouseLeave={handleTriggerLeave}
        onMouseOut={handleTriggerLeave}
        onFocus={handleTriggerFocus}
        onBlur={handleTriggerBlur}
        onDragStart={closeImmediate}
        onPointerDown={handleTriggerPointerDown}
        onClick={handleTriggerClick}
      >
        {children}
      </span>
      {(open || leaving) &&
        typeof document !== 'undefined' &&
        createPortal(
          <TooltipDepthContext.Provider
            value={{
              depth: depth + 1,
              onChildPopoverHover: handleChildPopoverHover,
            }}
          >
            <div
              ref={popRef}
              role="tooltip"
              data-tft-tooltip-popover="true"
              data-tft-tooltip-placement={coords.placement}
              onMouseEnter={handlePopoverMouseEnter}
              onMouseLeave={handlePopoverMouseLeave}
              style={{
                top: `${coords.top}px`,
                left: `${coords.left}px`,
                maxHeight: coords.maxHeight ? `${coords.maxHeight}px` : undefined,
                opacity: shown ? 1 : 0,
                transform: shown ? undefined : `${TOOLTIP_FROM[coords.placement]} scale(${leaving ? 0.98 : 0.96})`,
                transformOrigin: TOOLTIP_ORIGIN[coords.placement],
                transition: leaving ? LEAVE_TRANSITION : handoffIn ? 'none' : ENTER_TRANSITION,
                pointerEvents: leaving ? 'none' : undefined,
                ...TOOLTIP_SURFACE_STYLE,
                ...(accent ? { boxShadow: TOOLTIP_SURFACE_STYLE.boxShadow!.toString().replace(/^0 0 0 1px [^,]+\)/, `0 0 0 1px ${accent}`) } : null),
              }}
              className={`fixed ${zIndexCls} pointer-events-auto select-text ${widthClass} max-w-[calc(100vw-16px)] rounded-[10px] text-[#F3F4F6] overflow-x-hidden overflow-y-auto motion-reduce:!transition-none`}
            >
              {renderContent(closeImmediate)}
            </div>
          </TooltipDepthContext.Provider>,
          document.body
        )}
    </>
  );
};

/* ==================== RESILIENT CDRAGON IMAGE HOOK & SAFE IMAGE ==================== */

export function useResilientImg(src?: string): {
  resolvedSrc: string | undefined;
  err: boolean;
  retrying: boolean;
  retryCount: number;
  handleError: () => void;
} {
  const [err, setErr] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setErr(false);
    setRetryCount(0);
    setRetrying(false);
  }, [src]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const handleError = useCallback(() => {
    if (!src) {
      setErr(true);
      return;
    }
    if (retryCount < 2) {
      if (timerRef.current !== null) return;
      setRetrying(true);
      const delayMs = Math.round(200 + Math.random() * 300);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setRetryCount((prev) => prev + 1);
        setRetrying(false);
      }, delayMs);
    } else {
      setErr(true);
    }
  }, [src, retryCount]);

  const resolvedSrc = !src
    ? undefined
    : retryCount === 0 || src.startsWith('data:')
      ? src
      : `${src}${src.includes('?') ? '&' : '?'}r=${retryCount}`;

  return { resolvedSrc, err, retrying, retryCount, handleError };
}

const SafeSquareImg: React.FC<{
  src?: string;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}> = ({ src, alt, className = 'w-full h-full object-cover', fallback }) => {
  const { resolvedSrc, err, retrying, retryCount, handleError } = useResilientImg(src);
  if (!resolvedSrc || err || retrying) {
    return <>{fallback}</>;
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


/* ==================== BLITZ-STYLE SHARED PRIMITIVES ==================== */

const TooltipDetailActionBar: React.FC<{
  label: string;
  kind: DetailEntityKind;
  id: string;
  onBeforeNavigate: () => void;
}> = ({ label, kind, id, onBeforeNavigate }) => (
  <EntityLink
    kind={kind}
    id={id}
    onBeforeNavigate={onBeforeNavigate}
    className="sticky bottom-0 w-full px-3 py-2 bg-[#171920] hover:bg-[#262A35] focus-visible:bg-[#262A35] focus-visible:outline-none text-[11px] font-semibold text-[#F5A623] hover:text-[#F3F4F6] flex items-center justify-between gap-2 cursor-pointer transition-colors whitespace-nowrap"
  >
    <span className="truncate">{label}</span>
  </EntityLink>
);


/** 28px rounded item icons; each keeps its nested item tooltip. */

/** "(SMCK) +10% ..." style lines are plain stat lines, not passive callouts. */
const ITEM_STAT_LINE_RE = /^\([^)]+\)\s*[+\-−]?\d/;

/** The game's trait hex in one breakpoint's tier colour (bronze / silver / gold / prismatic), trait glyph on top. */
const BreakpointCrest: React.FC<{ icon?: string; style: number }> = ({ icon, style }) => (
  <span
    aria-hidden="true"
    className="relative inline-flex shrink-0 items-center justify-center bg-no-repeat bg-center"
    style={{ width: 20, height: Math.round(20 * TRAIT_HEX_RATIO), backgroundImage: `url(${traitTierTexture(style)})`, backgroundSize: '100% 100%' }}
  >
    {icon ? <img src={icon} alt="" className="h-3 w-3 object-contain brightness-0 opacity-85" /> : null}
  </span>
);

/* ==================== 1. CHAMPION TOOLTIP TRIGGER ==================== */

export interface ChampionTooltipTriggerProps {
  champId: string;
  stars?: 1 | 2 | 3;
  /** The unit's items on this board. The card does not repeat them (they sit under the portrait); kept for callers. */
  items?: string[];
  luxElement?: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Trait icon on a filled dark hexagon (no rim): the game's trait badge, readable over any splash. */
export const TraitHexBadge: React.FC<{ icon?: string; className?: string }> = ({ icon, className = 'w-6 h-6' }) => (
  <span
    aria-hidden="true"
    className={`relative inline-grid place-items-center ${className} shrink-0 bg-[rgba(14,16,21,0.88)] [clip-path:polygon(50%_0,93%_25%,93%_75%,50%_100%,7%_75%,7%_25%)]`}
  >
    {icon ? <SafeSquareImg src={icon} alt="" className="w-[14px] h-[14px] object-contain brightness-0 invert" fallback={null} /> : null}
  </span>
);

export const ChampionTooltipTrigger: React.FC<ChampionTooltipTriggerProps> = ({
  champId,
  stars = 1,
  luxElement,
  disabled = false,
  className,
  children,
}) => {
  const { locName, locRole, lang } = useLanguage();
  const champ = champById.get(champId);
  const abilityName = (c: NonNullable<typeof champ>) => (lang === 'vi' ? c.ability.name : c.ability.nameEn || c.ability.name);
  const abilityDesc = (c: NonNullable<typeof champ>) => (lang === 'vi' ? c.ability.desc : c.ability.descEn || c.ability.desc);
  if (!champ || disabled) {
    return <>{children}</>;
  }

  // Hover = quick look: splash, traits, stats at this star level, ability, items. Placement stats live on the
  // champion page, which a click on the unit opens.
  const renderChampionCard = () => {
    const costColors = getTooltipCostColors(champ.cost);
    const champName = locName(champ);
    const goldUnit = tx('g', 'v');
    const goldScale = [
      getUnitGoldValue(champ.cost, 1),
      getUnitGoldValue(champ.cost, 2),
      getUnitGoldValue(champ.cost, 3),
    ];

    const displayTraits =
      luxElement && !champ.traits.includes(luxElement)
        ? [...champ.traits, luxElement]
        : champ.traits;

    const st = champ.stats;
    const abilityIcon = champ.ability?.icon;

    // Flat card (user direction 2026-11-29: no borders, dividers or shadows): splash banner with name,
    // role and trait hexagons over the art, a solid cost tab in its corner, then the ability and items.
    return (
      <div className="text-[#E8E6E1] pb-3">
        <div className="relative h-[168px] overflow-hidden bg-[#0F1218]">
          <div className="absolute inset-0" style={{ background: `linear-gradient(135deg, ${costColors.border}66 0%, #151821 80%)` }} />
          {/* The splash fades in when it arrives instead of popping over the open card (a cached one loads within a frame) */}
          <ChampionImage
            championId={champ.apiName}
            kind="hero"
            hideMissing
            alt=""
            loading="eager"
            onLoad={(e) => {
              e.currentTarget.dataset.loaded = '1';
            }}
            className="absolute inset-0 w-full h-full object-cover object-[50%_28%] opacity-0 transition-opacity duration-200 ease-out data-[loaded]:opacity-100"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={{ background: 'linear-gradient(90deg, rgba(11,12,16,0.85) 0%, rgba(11,12,16,0.35) 55%, rgba(11,12,16,0) 80%), linear-gradient(0deg, rgba(11,12,16,0.5) 0%, rgba(11,12,16,0) 40%)' }}
          />
          <div className="absolute inset-x-3.5 top-3 bottom-3 flex flex-col [text-shadow:0_1px_3px_rgba(0,0,0,0.85)]">
            <span className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-[20px] leading-tight font-bold text-white truncate">{champName}</span>
              {stars > 1 && <span className={`text-[12px] leading-none ${stars === 3 ? 'text-[#FFE08A]' : 'text-white/90'}`}>{'★'.repeat(stars)}</span>}
            </span>
            {locRole(champ) && <span className="text-[12px] font-semibold text-[#5EEAD4]">{locRole(champ)}</span>}
            <div className="mt-auto flex flex-col items-start gap-1.5">
              {displayTraits.map((tName) => {
                const tr = traitByName.get(tName);
                const isLuxBonus = luxElement === tName && !champ.traits.includes(tName);
                return (
                  <TraitTooltipTrigger key={tName} traitNameOrId={tName}>
                    <span className={`inline-flex items-center gap-2 text-[13px] font-semibold ${isLuxBonus ? 'text-[#F5C451]' : 'text-white'}`}>
                      <span data-tooltip-hotspot className="inline-flex cursor-help">
                        <TraitHexBadge icon={tr?.icon} />
                      </span>
                      {tr ? locName(tr) : tName}
                    </span>
                  </TraitTooltipTrigger>
                );
              })}
            </div>
          </div>
          {champ.slots === 2 && (
            <span className="absolute right-2.5 top-2.5 h-5 px-1.5 rounded-[4px] bg-black/60 text-[#FB7185] text-[10.5px] font-semibold inline-flex items-center">
              {tx('2 slots', '2 ô')}
            </span>
          )}
          <span
            className="absolute right-0 bottom-0 h-7 min-w-[44px] px-2.5 rounded-tl-[8px] inline-flex items-center justify-center gap-1.5 text-[14px] font-bold text-white"
            style={costFillStyle(champ.cost, '#FFFFFF')}
            title={`1★: ${goldScale[0]}${goldUnit} · 2★: ${goldScale[1]}${goldUnit} · 3★: ${goldScale[2]}${goldUnit}`}
          >
            <TftGoldStackIcon className="w-3.5 h-3.5" />
            {champ.cost}
          </span>
        </div>

        {champ.unlockCondition && (
          <UnlockConditionCallout
            className="mx-3.5 mt-3"
            label={tx('How to unlock', 'Cách mở khóa')}
            text={lang === 'vi' ? champ.unlockCondition : champ.unlockConditionEn || champ.unlockCondition}
          />
        )}

        {/* Items before the ability: a long ability (Lee Sin) fills the card, and the items stay in view */}
        <ChampionTopItems champ={champ} />
        {champ.ability?.desc && (
          <div className="px-3.5 pt-3">
            <div className="flex items-center gap-2.5">
              {abilityIcon && (
                <span className="block w-[34px] h-[34px] rounded-[6px] overflow-hidden bg-[#1F222B] shrink-0">
                  <SafeSquareImg src={abilityIcon} alt="" fallback={null} />
                </span>
              )}
              <span className="text-[13px] font-semibold text-[#F3F4F6] truncate">{abilityName(champ)}</span>
              {st && st.mana > 0 && (
                <span className="ml-auto shrink-0 inline-flex items-center gap-1 text-[12px] font-mono-num text-[#D1D5DB]">
                  <TftStatIcon stat="mana" className="w-3.5 h-3.5" />
                  {st.initialMana}/{st.mana}
                </span>
              )}
            </div>
            {/* Whole ability, never clamped (Owner 15/12/2026 "card nên hiển thị đủ thông tin": 45 of 94 Set 19
                abilities ran past 6 lines and lost their tail). The shell caps the card at the viewport and scrolls. */}
            <p className="mt-2 text-[12.5px] leading-[1.55] text-[#D1D5DB] whitespace-pre-line">
              <AbilityDescription text={abilityDesc(champ)} stars={stars} />
            </p>
          </div>
        )}

      </div>
    );
  };

  return (
    <PortalTooltipShell
      disabled={disabled}
      className={className}
      widthClass="w-[300px]"
      accent={`${getTooltipCostColors(champ.cost).border}99`}
      renderContent={renderChampionCard}
      onWarm={() => {
        void loadChampionTopItems(champ);
        // Start the splash download on first hover, so it is usually there by the time the card opens
        const splash = getChampionArtRecordForSet(ACTIVE_SET_NUMBER, champ.apiName, 'hero')?.url;
        if (splash) new Image().src = splash;
      }}
    >
      {children}
    </PortalTooltipShell>
  );
};

const TOP_ITEMS_SHOWN = 6;
/** Longest wait for the icons to decode before the row shows anyway */
const ICON_WAIT_MS = 450;

/** Settled rows by champion: a second hover opens with its items in place, no skeleton, no animation */
const topItemsReady = new Map<string, string[]>();
const topItemsLoading = new Map<string, Promise<string[]>>();

/**
 * The card's item list (most-held items, or the game's suggestion when the champion is too rare), with the
 * icons already decoded so they appear together instead of popping in one by one. Shared by the card and the
 * trigger's hover warm-up, which starts it before the card opens.
 */
function loadChampionTopItems(champ: Champion): Promise<string[]> {
  const ready = topItemsReady.get(champ.apiName);
  if (ready) return Promise.resolve(ready);
  let p = topItemsLoading.get(champ.apiName);
  if (!p) {
    p = fetchUnitItems(champ.apiName).then(async (data) => {
      const played = topPlayedItems(data, TOP_ITEMS_SHOWN);
      // Always a full row of 6 (Owner 15/12/2026 "sao ko đủ"): a thin sample (Lucian, 2-cost, items on <3% of his
      // boards) shows the game's role list; a short one (3–5 habits) is topped up from it, played items first.
      const game = gameItemSuggestions(champ, 8);
      const ids =
        played.length >= 3
          ? [...played, ...game.filter((id) => !played.includes(id))].slice(0, TOP_ITEMS_SHOWN)
          : game.slice(0, TOP_ITEMS_SHOWN).map((id) => `game:${id}`);
      const icons = ids.map((id) => itemById.get(id.replace(/^game:/, ''))?.icon).filter((x): x is string => Boolean(x));
      await Promise.race([
        Promise.all(
          icons.map((src) => {
            const img = new Image();
            img.src = src;
            return img.decode().catch(() => undefined);
          })
        ),
        new Promise((r) => window.setTimeout(r, ICON_WAIT_MS)),
      ]);
      topItemsLoading.delete(champ.apiName);
      // A failed request is not kept (the next hover asks again); an answer, even an empty one, is
      if (data) topItemsReady.set(champ.apiName, ids);
      return ids;
    });
    topItemsLoading.set(champ.apiName, p);
  }
  return p;
}

const ITEM_EASE = [0.23, 1, 0.32, 1] as const;

/**
 * The card's item row, as Blitz's "Top Items" (Owner 15/12/2026): the 6 items players hold on this champion most,
 * from our own matches. A champion too rare for that (Gnar's items sit under 2% of boards) shows the game's own
 * role suggestion instead. While loading: a shimmering placeholder of the same height (the open card does not
 * jump); then the icons rise in one after another (Owner 15/12/2026: "nếu chậm thì cần animation").
 */
const ChampionTopItems: React.FC<{ champ: Champion }> = ({ champ }) => {
  const { locName } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [state, setState] = useState<{ ids: string[] | undefined; animate: boolean }>(() => {
    const ready = topItemsReady.get(champ.apiName);
    return { ids: ready, animate: !ready };
  });
  useEffect(() => {
    let alive = true;
    const ready = topItemsReady.get(champ.apiName);
    if (ready) {
      setState({ ids: ready, animate: false });
      return;
    }
    setState({ ids: undefined, animate: true });
    loadChampionTopItems(champ).then((ids) => {
      if (alive) setState({ ids, animate: true });
    });
    return () => {
      alive = false;
    };
  }, [champ]);

  const { ids } = state;
  if (ids !== undefined && ids.length === 0) return null;
  const fromGame = Boolean(ids?.[0]?.startsWith('game:'));
  const list = (ids ?? [])
    .map((id) => itemById.get(id.replace(/^game:/, '')))
    .filter((x): x is TftItem => Boolean(x));
  const label = fromGame ? tx('Suggested in game', 'Gợi ý trong game') : tx('Top items', 'Đồ hay dùng');
  const animate = state.animate && !reduceMotion;

  return (
    <div className="px-3.5 pt-3">
      <div className="text-[12px] font-semibold text-[#E8E6E1]">{label}</div>
      <div className="mt-1.5 flex items-center gap-1.5 h-8">
        {ids === undefined
          ? Array.from({ length: TOP_ITEMS_SHOWN }, (_, i) => (
              // The site's skeleton block: one band of light sweeps across all six (index.css)
              <span key={i} className="skeleton-block block w-8 h-8 rounded-[5px] shrink-0" />
            ))
          : list.map((it, i) => (
              <ItemTooltipTrigger key={it.apiName} itemId={it.apiName}>
                <motion.span
                  initial={animate ? { opacity: 0, y: 6, scale: 0.86 } : false}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.26, delay: i * 0.045, ease: ITEM_EASE }}
                  className="block w-8 h-8 rounded-[5px] overflow-hidden bg-[#0F1218] cursor-help shrink-0"
                  aria-label={locName(it)}
                >
                  <SafeSquareImg src={it.icon} alt={locName(it)} fallback={null} />
                </motion.span>
              </ItemTooltipTrigger>
            ))}
      </div>
    </div>
  );
};

/* ==================== 2. ITEM TOOLTIP TRIGGER ==================== */

export interface ItemTooltipTriggerProps {
  itemId: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const ItemTooltipTrigger: React.FC<ItemTooltipTriggerProps> = ({
  itemId,
  disabled = false,
  className,
  children,
}) => {
  const { locName, locDesc, t } = useLanguage();
  const item = itemById.get(itemId);
  if (!item || disabled) {
    return <>{children}</>;
  }

  const renderItemCard = (closeImmediate: () => void) => {
    const itemName = locName(item);
    const itemDesc = locDesc(item);
    const compA = item.composition[0] ? itemById.get(item.composition[0]) : undefined;
    const compB = item.composition[1] ? itemById.get(item.composition[1]) : undefined;
    const hasRecipe = item.composition.length === 2 && Boolean(compA && compB);
    const categoryLabel = t(`item.cat.${item.category}`);

    const descLines = itemDesc
      ? itemDesc
          .split(/\n+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const calloutIdx = descLines.findIndex((l) => !ITEM_STAT_LINE_RE.test(l));

    const renderRecipeIcon = (comp: TftItem) => (
      <ItemTooltipTrigger itemId={comp.apiName}>
        <span
          className="block w-[22px] h-[22px] rounded-[4px] overflow-hidden bg-[#0F1218] hover:border-[#F5A623]/70 transition-colors cursor-help shrink-0"
          aria-label={locName(comp)}
        >
          <SafeSquareImg
            src={comp.icon}
            alt={locName(comp)}
            fallback={
              <span className="w-full h-full flex items-center justify-center text-[8px] font-bold text-[#9CA3AF]">
                {locName(comp).slice(0, 2)}
              </span>
            }
          />
        </span>
      </ItemTooltipTrigger>
    );

    return (
      <div className="">
        {/* Header: 40px icon + title + inline recipe */}
        <div className="px-3 pt-3 pb-2.5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-[6px] overflow-hidden bg-[#0F1218] shrink-0">
            <SafeSquareImg
              src={item.icon}
              alt={itemName}
              fallback={
                <div className="w-full h-full flex items-center justify-center text-[10px] font-bold text-[#9CA3AF]">
                  {itemName.slice(0, 2)}
                </div>
              }
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[14px] font-bold text-[#F3F4F6] leading-tight">
                {itemName}
              </span>
            </div>
            {hasRecipe && compA && compB ? (
              <div className="mt-1.5 flex items-center gap-1.5 min-w-0">
                {renderRecipeIcon(compA)}
                <span className="text-[11px] font-mono-num font-bold text-[#848B98] shrink-0">
                  +
                </span>
                {renderRecipeIcon(compB)}
                <span className="ml-1 text-[10px] text-[#848B98] font-medium truncate">
                  {categoryLabel}
                </span>
              </div>
            ) : (
              <div className="mt-1 text-[10px] text-[#848B98] font-medium">{categoryLabel}</div>
            )}
          </div>
        </div>

        {/* Passive callout (bold) then muted detail / stat lines */}
        {descLines.length > 0 && (
          <div className="px-3 py-2.5 space-y-1.5">
            {descLines.map((line, idx) => (
              <p
                key={idx}
                className={
                  idx === calloutIdx
                    ? 'text-[12px] font-semibold leading-[1.45] text-[#F3F4F6]'
                    : 'text-[11px] leading-[1.45] text-[#9CA3AF]'
                }
              >
                <StatText text={line} />
              </p>
            ))}
          </div>
        )}

        <TooltipDetailActionBar
          label={tx('Item details', 'Chi tiết trang bị')}
          kind="item"
          id={item.apiName}
          onBeforeNavigate={closeImmediate}
        />
      </div>
    );
  };

  return (
    <PortalTooltipShell
      disabled={disabled}
      className={className}
      widthClass="w-[280px]"
      renderContent={renderItemCard}
    >
      {children}
    </PortalTooltipShell>
  );
};

/* ==================== 3. TRAIT TOOLTIP TRIGGER ==================== */

export interface TraitTooltipTriggerProps {
  traitNameOrId: string;
  activeCount?: number;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const TraitTooltipTrigger: React.FC<TraitTooltipTriggerProps> = ({
  traitNameOrId,
  activeCount,
  disabled = false,
  className,
  children,
}) => {
  const { locName, locDesc, t } = useLanguage();
  const trait = traitByName.get(traitNameOrId) ?? traitById.get(traitNameOrId);
  if (!trait || disabled) {
    return <>{children}</>;
  }

  const renderTraitCard = (closeImmediate: () => void) => {
    const traitName = locName(trait);
    const traitDesc = locDesc(trait);
    const emblem = emblemByTraitName.get(trait.name);
    const emblemCompA = emblem?.composition[0] ? itemById.get(emblem.composition[0]) : undefined;
    const emblemCompB = emblem?.composition[1] ? itemById.get(emblem.composition[1]) : undefined;
    const traitChamps = champsByTraitName.get(trait.name) || [];
    const effects = trait.effects;

    let highestReachedMin = -1;
    if (activeCount !== undefined) {
      for (const eff of effects) {
        if (activeCount >= eff.minUnits && !eff.questOnly) highestReachedMin = eff.minUnits;
      }
    }

    // The dataset has no structured per-breakpoint text. Several traits ship their
    // description as "intro + one line per breakpoint"; pair only when that shape is clean.
    const descLines = cleanTraitDescLines(traitDesc);
    const tailLines = descLines.slice(1);
    const tailIsTemplateOnly = tailLines.length > 0 && tailLines.every((l) => !/\d/.test(l));
    const pairable =
      !tailIsTemplateOnly &&
      effects.length >= 2 &&
      descLines.length === effects.length + 1 &&
      tailLines.every((l) => /\p{L}/u.test(l) && !/^[,;.:)|]/.test(l));
    const introText = readableStatText(pairable || tailIsTemplateOnly ? descLines[0] : descLines.join('\n'));
    const effectTexts = pairable ? descLines.slice(1).map(readableStatText) : [];
    const showBreakpoints =
      effects.length >= 2 || (effects.length === 1 && effects[0].minUnits > 1);

    return (
      <div>
        {/* Title (+ emblem recipe chip) */}
        <div className="px-3 pt-3 pb-1.5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[14px] font-bold text-[#F3F4F6] leading-tight">{traitName}</div>
          </div>

          {emblem && (
            <ItemTooltipTrigger itemId={emblem.apiName}>
              <div className="inline-flex items-center gap-1 px-1.5 py-1 rounded-[6px] bg-white/[0.04] border border-[#F5A623]/40 hover:border-[#F5A623] transition-colors cursor-help shrink-0">
                <SafeSquareImg
                  src={emblem.icon}
                  alt={locName(emblem)}
                  className="w-4 h-4 rounded-[3px] object-cover"
                  fallback={null}
                />
                {emblemCompA && emblemCompB ? (
                  <>
                    <span className="text-[9px] font-mono-num text-[#9CA3AF]">=</span>
                    <SafeSquareImg
                      src={emblemCompA.icon}
                      alt={locName(emblemCompA)}
                      className="w-3.5 h-3.5 rounded-[3px] object-cover"
                      fallback={null}
                    />
                    <span className="text-[9px] font-mono-num text-[#848B98]">+</span>
                    <SafeSquareImg
                      src={emblemCompB.icon}
                      alt={locName(emblemCompB)}
                      className="w-3.5 h-3.5 rounded-[3px] object-cover"
                      fallback={null}
                    />
                  </>
                ) : (
                  // No component recipe (owner 16/12/2026: "cái nào ko ghép được show ko ghép")
                  <span className="text-[9px] font-semibold text-[#F5A623]">
                    {tx("Can't be crafted", 'Không ghép được')}
                  </span>
                )}
              </div>
            </ItemTooltipTrigger>
          )}
        </div>

        {/* Concise description */}
        {introText && (
          <div className="px-3 pb-2">
            <p className="text-[11px] leading-[1.5] text-[#D1D5DB] whitespace-pre-line">
              <StatText text={introText} />
            </p>
          </div>
        )}

        {/* Breakpoints the way the game shows them (owner 16/12/2026: "tộc hệ cần show giống trong game chứ show số
            ko làm gì", then "show các mốc icon và màu giống game"): each "(2) 10 Decibel" line behind the trait hex in
            that breakpoint's tier colour, the current one lit and the others dimmed — no number badges, no "Đang kích
            hoạt: N". Without per-breakpoint text: the hexes with their unit counts, like the trait tracker. */}
        {showBreakpoints && (() => {
          const unlit = (eff: (typeof effects)[number]) =>
            eff.minUnits !== highestReachedMin && activeCount !== undefined && activeCount > 0;
          const tone = (eff: (typeof effects)[number]) =>
            eff.minUnits === highestReachedMin ? 'text-white font-semibold' : unlit(eff) ? 'text-[#7C8390]' : 'text-[#D1D5DB]';
          return effectTexts.length > 0 ? (
            <ul className="px-3 pb-3 space-y-0.5">
              {effects.map((eff, idx) => (
                <li
                  key={eff.minUnits}
                  className={`flex items-center gap-2 rounded-[6px] px-1.5 py-1 text-[11px] leading-[1.5] ${tone(eff)} ${
                    eff.minUnits === highestReachedMin ? 'bg-white/[0.06]' : ''
                  }`}
                >
                  <span className={unlit(eff) ? 'opacity-50' : ''}>
                    <BreakpointCrest icon={trait.icon} style={eff.style} />
                  </span>
                  <span className="min-w-0"><StatText text={effectTexts[idx]} /></span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="px-3 pb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {effects.map((eff) => (
                <span key={eff.minUnits} className={`inline-flex items-center gap-1 font-mono-num text-[12px] ${tone(eff)}`}>
                  <span className={unlit(eff) ? 'opacity-50' : ''}>
                    <BreakpointCrest icon={trait.icon} style={eff.style} />
                  </span>
                  {eff.minUnits}
                </span>
              ))}
            </div>
          );
        })()}

        {/* Trait champions */}
        {traitChamps.length > 0 && (
          <div className="px-3 py-2.5 space-y-2">
            <div className="text-[11px] text-[#8B919C]">
              {t('tooltip.championsInTrait')}
            </div>
            {/* Square portraits with the cost color as the frame, name underneath (same as other unit tiles) */}
            <div className="flex flex-wrap gap-x-1.5 gap-y-2">
              {traitChamps.map((c) => {
                const cc = getTooltipCostColors(c.cost);
                const cName = locName(c);
                return (
                  <ChampionTooltipTrigger key={c.apiName} champId={c.apiName}>
                    <div className="w-9 flex flex-col items-center gap-0.5 group">
                      <div
                        data-tooltip-hotspot
                        className="cursor-help w-8 h-8 rounded-[5px] overflow-hidden bg-[#1F222B] group-hover:brightness-110 transition-[filter]"
                        style={{ border: `1.5px solid ${cc.border}` }}
                      >
                        <ChampionImage
                          championId={c.apiName}
                          kind="square"
                          alt={cName}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="w-full text-center text-[9px] leading-tight text-[#C9CDD4] truncate">{cName}</span>
                    </div>
                  </ChampionTooltipTrigger>
                );
              })}
            </div>
          </div>
        )}

        <TooltipDetailActionBar
          label={tx('Trait details', 'Chi tiết tộc/hệ')}
          kind="trait"
          id={trait.apiName}
          onBeforeNavigate={closeImmediate}
        />
      </div>
    );
  };

  return (
    <PortalTooltipShell
      disabled={disabled}
      className={className}
      widthClass="w-[300px]"
      renderContent={renderTraitCard}
    >
      {children}
    </PortalTooltipShell>
  );
};

/* ==================== 4. AUGMENT TOOLTIP TRIGGER ==================== */

export interface AugmentTooltipTriggerProps {
  augmentId: string;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}

export const AugmentTooltipTrigger: React.FC<AugmentTooltipTriggerProps> = ({
  augmentId,
  disabled = false,
  className,
  children,
}) => {
  const { lang, locName, locDesc, t } = useLanguage();
  const aug = augmentById.get(augmentId);
  if (!aug || disabled) {
    return <>{children}</>;
  }

  const renderAugmentCard = (closeImmediate: () => void) => {
    const augName = locName(aug);
    const augDesc = locDesc(aug);
    const levelCls = AUGMENT_LEVEL_CLS[aug.tierLevel] ?? AUGMENT_LEVEL_CLS[2];
    const levelLabel = t(`aug.level.${aug.tierLevel}`);
    const categoryLabel = lang === 'en' ? aug.categoryEn || aug.category : aug.category;

    return (
      <div className="">
        {/* Header */}
        <div className="px-3 pt-3 pb-2.5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-[6px] bg-[#0F1218] flex items-center justify-center shrink-0 overflow-hidden">
            <SafeSquareImg
              src={aug.icon}
              alt={augName}
              fallback={<HexCrestLogo className="w-5 h-5" />}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <span className="text-[14px] font-bold text-[#F3F4F6] leading-tight">{augName}</span>
            </div>

            {/* Rarity · category · stages as one muted line, no boxed tags */}
            <p className="mt-1 text-[12px] text-[#8B919C] leading-snug">
              <span className={`font-semibold ${levelCls}`}>{levelLabel}</span>
              {categoryLabel && <> · {categoryLabel}</>}
              {aug.stages && aug.stages.length > 0 && (
                <>
                  {' · '}
                  <span className="font-mono-num">
                    {tx('Stage {stages}', 'Vòng {stages}', { stages: aug.stages.join(' / ') })}
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <DisabledAugmentNote apiName={aug.apiName} className="mx-3 mb-1" />

        {/* Description */}
        {augDesc && (
          <div className="px-3 py-2.5">
            <div className="">
              <p className="text-[11px] leading-[1.5] text-[#D1D5DB] whitespace-pre-line">
                <StatText text={augDesc} />
              </p>
            </div>
          </div>
        )}

        <TooltipDetailActionBar
          label={tx('Augment details', 'Chi tiết lõi')}
          kind="augment"
          id={aug.apiName}
          onBeforeNavigate={closeImmediate}
        />
      </div>
    );
  };

  return (
    <PortalTooltipShell
      disabled={disabled}
      className={className}
      widthClass="w-[290px]"
      renderContent={renderAugmentCard}
    >
      {children}
    </PortalTooltipShell>
  );
};

/* ==================== 4b. RICH TOOLTIP (custom card) ==================== */

/** A tooltip with any card as content (e.g. the comp peek on the tier list), same behaviour as the entity tooltips. */
export const RichTooltipTrigger: React.FC<{
  renderContent: () => React.ReactNode;
  widthClass?: string;
  openDelayMs?: number;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ renderContent, widthClass, openDelayMs, disabled, className, children }) => (
  <PortalTooltipShell
    disabled={disabled}
    className={className}
    widthClass={widthClass}
    openDelayMs={openDelayMs}
    renderContent={renderContent}
  >
    {children}
  </PortalTooltipShell>
);

/* ==================== 5. HINT TOOLTIP (badges, icons) ==================== */

export interface HintTooltipProps {
  title: React.ReactNode;
  /** Optional second line. Leave it out for a one-line label (icon-only buttons). */
  text?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/**
 * Short explanation for a badge or icon. Same bubble as every other hint of the site (primitives/HintTooltip:
 * one layer, delay group, glide between neighbours); the wrapper keeps the callers' layout class.
 */
export const HintTooltip: React.FC<HintTooltipProps> = ({ title, text, className, children }) => (
  <HintBubble label={title} description={text}>
    <span className={className ? (/\b(block|inline-block|inline|flex|inline-flex|grid|inline-grid|contents)\b/.test(className) ? className : `inline-flex ${className}`) : 'inline-flex'}>
      {children}
    </span>
  </HintBubble>
);
