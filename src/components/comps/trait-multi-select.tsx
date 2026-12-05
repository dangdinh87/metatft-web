import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import type { Trait } from '../../types/tft';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { normalizeSearch } from '../../lib/tft-aliases';
import { ChevronIcon, CloseIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { isUniqueTrait, traitPlayCounts, type CompTraitProfile } from './comp-trait-filter';

/**
 * "Tộc/Hệ" filter of the comp tier list: a large dropdown (grid of trait tiles) where any number of
 * traits can be picked. It stays open while picking; Xong, Escape or a click outside closes it.
 * Each tile shows how many comps (left by the other filters) play the trait; tiles at 0 are dimmed.
 * Picks combine with OR and rank (see comp-trait-filter), so any mix of emblems still finds comps.
 * Tile order is decided when the menu opens and kept while it is open, so nothing moves under the
 * pointer. One-champion traits sit behind a "show more" button unless already picked or searched.
 */

type KindTab = 'all' | 'origin' | 'class';

export interface TraitMultiSelectProps {
  traits: ReadonlyArray<Trait>;
  /** Selected trait apiNames, in pick order. */
  value: ReadonlyArray<string>;
  onChange: (next: string[]) => void;
  /** Trait profiles of the comps left by the other filters (tile counts come from these). */
  pool: ReadonlyArray<CompTraitProfile>;
  /** Comps playing each trait over the whole list: tile order (most played first). */
  usage: ReadonlyMap<string, number>;
}

const PANEL_MAX_WIDTH = 720;
const VIEWPORT_PAD = 8;
const GAP = 6;
/** Below this width the panel is a bottom sheet: a wrapping filter row would move the trigger anyway. */
const SHEET_MAX_VW = 640;
/** Filter rows up to this wide get a panel spanning the whole row when it can't start under the trigger. */
const FULL_ROW_MAX_PX = 860;
const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

interface PanelPosition {
  sheet: boolean;
  top: number;
  left: number;
  width: number;
  maxHeight: number;
}

const CheckGlyph: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={className} fill="none" stroke="#D4A853" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m3.5 8.5 3 3 6-7" />
  </svg>
);

export function TraitMultiSelect({ traits, value, onChange, pool, usage }: TraitMultiSelectProps) {
  const { locName } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<KindTab>('all');
  const [showUnique, setShowUnique] = useState(false);
  const [position, setPosition] = useState<PanelPosition | null>(null);
  // Tile order frozen at open time (apiNames)
  const [frozenOrder, setFrozenOrder] = useState<string[]>([]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // Trigger + clear button wrapper: its parent is the filter row the panel lines up with
  const wrapRef = useRef<HTMLSpanElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const selected = useMemo(() => new Set(value), [value]);
  const traitById = useMemo(() => new Map(traits.map((t) => [t.apiName, t])), [traits]);
  const facets = useMemo(() => traitPlayCounts(pool), [pool]);
  const facetOf = useCallback((id: string) => facets.get(id) ?? 0, [facets]);

  const computePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    if (vw < SHEET_MAX_VW) {
      setPosition({ sheet: true, top: 0, left: 0, width: vw, maxHeight: Math.round(window.innerHeight * 0.82) });
      return;
    }
    // Stays inside the filter row (the content column): under the trigger when it fits there; on a narrow
    // row it spans the row edge to edge; otherwise it sits flush with the row's right edge
    const row = wrapRef.current?.parentElement?.getBoundingClientRect();
    const rowLeft = Math.max(VIEWPORT_PAD, row?.left ?? VIEWPORT_PAD);
    const rowRight = Math.min(vw - VIEWPORT_PAD, Math.max(row?.right ?? vw, rect.right));
    const rowWidth = rowRight - rowLeft;
    let width = Math.min(PANEL_MAX_WIDTH, rowWidth);
    let left = rect.left;
    if (rect.left + width > rowRight) {
      if (rowWidth <= FULL_ROW_MAX_PX) {
        width = rowWidth;
        left = rowLeft;
      } else {
        left = rowRight - width;
      }
    }
    left = Math.max(rowLeft, left);
    const top = rect.bottom + GAP;
    setPosition({ sheet: false, top, left, width, maxHeight: Math.max(260, window.innerHeight - top - VIEWPORT_PAD) });
  }, []);

  const openMenu = useCallback(() => {
    // Most played first (over the whole list, so the order does not shift with other filters)
    const order = [...traits]
      .sort(
        (a, b) =>
          (usage.get(b.apiName) ?? 0) - (usage.get(a.apiName) ?? 0) ||
          locName(a).localeCompare(locName(b), 'vi')
      )
      .map((t) => t.apiName);
    setFrozenOrder(order);
    computePosition();
    setOpen(true);
  }, [traits, usage, locName, computePosition]);

  const closeMenu = useCallback((refocus = true) => {
    setOpen(false);
    setQuery('');
    if (refocus) triggerRef.current?.focus();
  }, []);

  // Keep the panel under its trigger while the page scrolls or resizes
  useLayoutEffect(() => {
    if (!open) return;
    const onMove = () => computePosition();
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', onMove, true);
    return () => {
      window.removeEventListener('resize', onMove);
      window.removeEventListener('scroll', onMove, true);
    };
  }, [open, computePosition]);
  // A pick can widen the trigger (its crests) and move it: follow it
  useLayoutEffect(() => {
    if (open) computePosition();
  }, [open, value, computePosition]);

  // Click outside closes; Escape closes and gives focus back to the trigger
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      // A press during a page View Transition lands on <html> (the snapshot overlay): not "outside"
      if (target === document.documentElement) return;
      if (triggerRef.current?.contains(target) || clearRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closeMenu();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeMenu]);

  // Mouse users can type right away; on touch screens the keyboard would cover the grid
  useEffect(() => {
    if (!open || !window.matchMedia('(pointer: fine)').matches) return;
    panelRef.current?.querySelector<HTMLInputElement>('input')?.focus({ preventScroll: true });
  }, [open]);

  const toggle = (id: string) => {
    if (selected.has(id)) onChange(value.filter((x) => x !== id));
    else if (facetOf(id) > 0) onChange([...value, id]);
  };

  const orderedTraits = useMemo(
    () => frozenOrder.map((id) => traitById.get(id)).filter((t): t is Trait => Boolean(t)),
    [frozenOrder, traitById]
  );

  const needle = normalizeSearch(query.trim());
  const visible = orderedTraits.filter(
    (t) =>
      (tab === 'all' || t.kind === tab) &&
      (!needle || normalizeSearch(locName(t)).includes(needle) || normalizeSearch(t.nameEn ?? '').includes(needle))
  );
  // Searching shows one flat grid with every match; otherwise group by kind, one-champion traits folded
  const groups: Array<{ key: string; label: string; items: Trait[] }> = [];
  let foldedUnique: Trait[] = [];
  if (needle) {
    groups.push({ key: 'hits', label: '', items: visible });
  } else {
    const main = visible.filter((t) => !isUniqueTrait(t) || selected.has(t.apiName));
    foldedUnique = visible.filter((t) => isUniqueTrait(t) && !selected.has(t.apiName));
    const kinds: Array<['origin' | 'class', string]> = [
      ['origin', tx('Origins', 'Tộc')],
      ['class', tx('Classes', 'Hệ')],
    ];
    for (const [kind, label] of kinds) {
      if (tab !== 'all' && tab !== kind) continue;
      const items = main.filter((t) => t.kind === kind);
      if (items.length) groups.push({ key: kind, label, items });
    }
    // Sets whose data has no origin/class split: one plain grid
    const unkinded = main.filter((t) => t.kind !== 'origin' && t.kind !== 'class');
    if (unkinded.length && tab === 'all') groups.push({ key: 'other', label: '', items: unkinded });
    if (showUnique && foldedUnique.length) {
      groups.push({ key: 'unique', label: tx('One-champion traits', 'Tộc/hệ riêng 1 tướng'), items: foldedUnique });
    }
  }

  const pickedTraits = value.map((id) => traitById.get(id)).filter((t): t is Trait => Boolean(t));
  // Trigger crest: the picked traits, or the most played trait as a hint of what the button does
  const hintTrait = useMemo(() => {
    let best: Trait | undefined;
    for (const t of traits) if (!best || (usage.get(t.apiName) ?? 0) > (usage.get(best.apiName) ?? 0)) best = t;
    return best;
  }, [traits, usage]);

  const renderTile = (t: Trait) => {
    const isOn = selected.has(t.apiName);
    const count = facetOf(t.apiName);
    const dead = !isOn && count === 0;
    const name = locName(t);
    return (
      <button
        key={t.apiName}
        type="button"
        aria-pressed={isOn}
        disabled={dead}
        title={name}
        onClick={() => toggle(t.apiName)}
        className={`group/tile h-11 px-2.5 rounded-[8px] flex items-center gap-2.5 text-left text-[13px] outline-none focus-visible:ring-1 focus-visible:ring-white/50 transition-[background-color,color,opacity,transform] duration-150 ease-out ${
          isOn
            ? 'bg-[#2A2618] text-[#D4A853] cursor-pointer active:scale-[0.98]'
            : dead
              ? 'bg-[#1F222A] text-[#D1D5DB] opacity-35 cursor-default'
              : 'bg-[#1F222A] text-[#D1D5DB] cursor-pointer hover:bg-[#262A33] active:scale-[0.98]'
        }`}
      >
        <TraitHexCrest icon={t.icon} label={name} size={28} selected={isOn} />
        <span className="flex-1 min-w-0 truncate">{name}</span>
        {/* Count and check share one slot and swap with a short scale/fade */}
        <span className="relative inline-flex items-center justify-end min-w-[18px] h-4">
          <span
            className={`font-mono-num text-[12px] text-[#848B98] transition-[opacity,transform] duration-150 ease-out ${
              isOn ? 'opacity-0 scale-50' : 'opacity-100 scale-100'
            }`}
          >
            {count}
          </span>
          <CheckGlyph
            className={`absolute right-0 w-4 h-4 transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
              isOn ? 'opacity-100 scale-100' : 'opacity-0 scale-50'
            }`}
          />
        </span>
      </button>
    );
  };

  const hasPicks = pickedTraits.length > 0;
  return (
    <>
      {/* Trigger + its clear button are siblings (no button inside a button): with picks, hovering the
          trigger (or focusing the clear button) swaps the chevron for a ×; touch screens, which never
          hover, always show the × instead of the chevron */}
      <span ref={wrapRef} className="group/traits relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={tx('Traits', 'Tộc/Hệ')}
        onClick={() => (open ? closeMenu() : openMenu())}
        className={`h-8 pl-2.5 pr-2 rounded-[8px] text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-white/50 ${
          open ? 'bg-[#262A34] text-[#F3F4F6]' : 'bg-[#181B22] text-[#D1D5DB] hover:bg-[#1F222B]'
        }`}
      >
        {/* Picked crests pop in / out; with nothing picked a single hint crest stands in */}
        <span className="inline-flex items-center gap-0.5">
          <AnimatePresence initial={false} mode="popLayout">
            {(pickedTraits.length > 0 ? pickedTraits.slice(0, 3) : hintTrait ? [hintTrait] : []).map((t) => (
              <motion.span
                key={pickedTraits.length > 0 ? t.apiName : 'hint'}
                className="inline-flex"
                initial={{ opacity: 0, scale: 0.3, rotate: -30 }}
                animate={{ opacity: 1, scale: 1, rotate: 0, transition: { type: 'spring', stiffness: 520, damping: 22 } }}
                exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.12 } }}
              >
                <TraitHexCrest icon={t.icon} label={locName(t)} size={22} selected={pickedTraits.length > 0} />
              </motion.span>
            ))}
          </AnimatePresence>
        </span>
        {/* Once something is picked the crests say it; dropping the word keeps the filter row on one line */}
        {pickedTraits.length === 0 && <span>{tx('Traits', 'Tộc/Hệ')}</span>}
        {pickedTraits.length > 0 && (
          <span className="relative inline-flex overflow-hidden">
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={pickedTraits.length}
                className="font-mono-num text-[13px] font-semibold text-[#F5A623]"
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1, transition: { duration: 0.22, ease: EASE_OUT } }}
                exit={{ y: -10, opacity: 0, transition: { duration: 0.14 } }}
              >
                {pickedTraits.length > 3 ? `+${pickedTraits.length - 3}` : pickedTraits.length}
              </motion.span>
            </AnimatePresence>
          </span>
        )}
        <ChevronIcon
          className={`w-3.5 h-3.5 shrink-0 text-[#9CA3AF] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? 'rotate-180' : ''} ${
            hasPicks
              ? 'group-hover/traits:opacity-0 group-hover/traits:scale-50 group-has-[[data-clear]:focus-visible]/traits:opacity-0 [@media(hover:none)]:opacity-0'
              : ''
          }`}
        />
      </button>
      {hasPicks && (
        // Positioning box over the chevron; it never takes clicks itself (only the visible × does), so a
        // click there while the × is hidden still reaches the trigger underneath
        <span className="absolute right-1 top-1/2 -translate-y-1/2 flex pointer-events-none">
        <HintTooltip label={tx('Clear traits', 'Bỏ chọn tộc/hệ')}>
          <button
            ref={clearRef}
            type="button"
            data-clear
            aria-label={tx('Clear traits', 'Bỏ chọn tộc/hệ')}
            onClick={() => {
              onChange([]);
              triggerRef.current?.focus();
            }}
            // Invisible until the trigger is hovered or this button is focused
            className="w-6 h-6 rounded-[6px] flex items-center justify-center text-[#C9CDD4] cursor-pointer outline-none opacity-0 scale-50 rotate-[-90deg] pointer-events-none transition-[opacity,transform,background-color,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/traits:opacity-100 group-hover/traits:scale-100 group-hover/traits:rotate-0 group-hover/traits:pointer-events-auto focus-visible:opacity-100 focus-visible:scale-100 focus-visible:rotate-0 focus-visible:pointer-events-auto focus-visible:ring-1 focus-visible:ring-white/50 [@media(hover:none)]:opacity-100 [@media(hover:none)]:scale-100 [@media(hover:none)]:rotate-0 [@media(hover:none)]:pointer-events-auto hover:bg-white/[0.1] hover:text-white active:scale-90"
          >
            <CloseIcon className="w-3.5 h-3.5" />
          </button>
        </HintTooltip>
        </span>
      )}
      </span>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && position && position.sheet && (
              // Phone: dim the page behind the sheet; a tap on it closes (outside press)
              <motion.div
                key="trait-sheet-scrim"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.2 } }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                className="fixed inset-0 z-[199] bg-black/55"
              />
            )}
            {open && position && (
              <motion.div
                key="trait-panel"
                ref={panelRef}
                id={panelId}
                role="dialog"
                aria-label={tx('Pick traits', 'Chọn tộc/hệ')}
                // Desktop: drops from the trigger. Phone: slides up from the bottom edge.
                initial={position.sheet ? { y: '100%' } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={
                  position.sheet
                    ? { y: 0, transition: { duration: 0.32, ease: EASE_OUT } }
                    : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.2, ease: EASE_OUT } }
                }
                exit={
                  position.sheet
                    ? { y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }
                    : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }
                }
                style={
                  position.sheet
                    ? { position: 'fixed', left: 0, right: 0, bottom: 0, maxHeight: position.maxHeight }
                    : {
                        position: 'fixed',
                        top: position.top,
                        left: position.left,
                        width: position.width,
                        maxHeight: position.maxHeight,
                        transformOrigin: 'top left',
                      }
                }
                className={`z-[200] flex flex-col bg-[#1A1D24] overflow-hidden ${
                  position.sheet ? 'rounded-t-[16px] pb-[env(safe-area-inset-bottom)]' : 'rounded-[12px]'
                }`}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 pb-2">
                  <TftSearchInput
                    value={query}
                    onChange={setQuery}
                    aria-label={tx('Search traits', 'Tìm tộc/hệ')}
                    placeholder={tx('Search traits…', 'Tìm tộc/hệ…')}
                    wrapperClassName="w-full sm:w-auto sm:flex-1 min-w-0"
                  />
                  {/* Full width under the search on phones, its own size beside it from sm up */}
                  <div className="w-full sm:w-auto shrink-0">
                    <TftSegmented<KindTab>
                      value={tab}
                      onChange={setTab}
                      size="md"
                      ariaLabel={tx('Trait kind', 'Loại')}
                      fullWidth
                      options={[
                        { value: 'all', label: tx('All', 'Tất cả') },
                        { value: 'origin', label: tx('Origins', 'Tộc') },
                        { value: 'class', label: tx('Classes', 'Hệ') },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
                  {groups.length === 0 && (
                    <p className="py-6 text-center text-[13px] text-[#848B98]">{tx('No trait found', 'Không thấy tộc/hệ nào')}</p>
                  )}
                  {groups.map((g) => (
                    <div key={g.key}>
                      {g.label && <p className="pt-2.5 pb-1.5 px-0.5 text-[12px] text-[#848B98]">{g.label}</p>}
                      <div className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1 ${g.label ? '' : 'pt-1'}`}>
                        {g.items.map(renderTile)}
                      </div>
                    </div>
                  ))}
                  {!needle && foldedUnique.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowUnique((v) => !v)}
                      className="mt-2.5 text-[12px] text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-[4px]"
                    >
                      {showUnique
                        ? tx('Hide one-champion traits', 'Ẩn tộc/hệ riêng 1 tướng')
                        : tx('{n} more one-champion traits', 'Thêm {n} tộc/hệ riêng 1 tướng', { n: foldedUnique.length })}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4 px-3.5 py-2.5 bg-[#16181E] text-[13px]">
                  <span className="flex-1 min-w-0 flex items-center gap-1 text-[#848B98] overflow-hidden">
                    {pickedTraits.length > 0 ? (
                      <>
                        {pickedTraits.map((t) => (
                          <TraitHexCrest key={t.apiName} icon={t.icon} label={locName(t)} size={20} selected />
                        ))}
                        <span className="ml-1.5 truncate">
                          {pickedTraits.length > 1
                            ? tx('Best match first', 'Đội hợp nhiều tộc/hệ nhất lên đầu')
                            : tx('{n} picked', '{n} đã chọn', { n: pickedTraits.length })}
                        </span>
                      </>
                    ) : (
                      <span className="truncate">{tx('Pick one or more', 'Chọn một hay nhiều tộc/hệ')}</span>
                    )}
                  </span>
                  {pickedTraits.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onChange([])}
                      className="text-[#9CA3AF] hover:text-[#F3F4F6] transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-[4px]"
                    >
                      {tx('Clear', 'Bỏ chọn')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => closeMenu()}
                    className="text-[#F3F4F6] font-semibold cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-[4px]"
                  >
                    {tx('Done', 'Xong')}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export default TraitMultiSelect;
