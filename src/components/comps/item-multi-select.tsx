/**
 * "Đồ đang có" filter of the comp tier list (TFTFlow calls it line selection): pick the components and
 * items you hold, the list keeps the comps that use them and labels them Rất hợp / Hợp / Tạm
 * (comp-item-signals.ts, from ranked boards). Same large dropdown as the Tộc/Hệ filter.
 *
 * Components can be picked more than once (two swords); a picked component tile shows its count and
 * a minus. Tile counts say how many comps use the item; tiles at 0 are dimmed.
 *
 * "Ghép được": once the picked components make a finished item, the panel lists those items with the two
 * components beside them; a click combines them (the two components out, the finished item in), like on
 * the bench in game.
 */
import React, { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { itemById, resolveCanonicalItemId, tftData } from '../../data/gameData';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { EMBLEM_LAB_NAV_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { normalizeSearch } from '../../lib/tft-aliases';
import type { TftItem } from '../../types/tft';
import { ChevronIcon, CloseIcon } from '../common/ui-icons';
import { HintTooltip } from '../primitives/HintTooltip';
import { ContentIcon } from '../database/collection-ui';
import { EmblemLabLink } from '../emblem-lab/emblem-lab-link';
import { FILTER_ACTIVE_TRIGGER, FILTER_ACTIVE_TRIGGER_OPEN } from '../primitives/filter-trigger-style';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSegmented } from '../primitives/TftSegmented';
import { PANEL_EASE_OUT, useBigFilterPanel } from './use-big-filter-panel';

type ItemTab = 'component' | 'craftable' | 'special';

export interface ItemMultiSelectProps {
  /** Picked canonical item ids, in pick order; a component may repeat */
  value: ReadonlyArray<string>;
  onChange: (next: string[]) => void;
  /** Comps (left by the other filters) that use each item or component: tile counts */
  usage: ReadonlyMap<string, number>;
  /** Extra classes for the trigger wrapper (e.g. full width in the mobile filter grid) */
  className?: string;
}

const PANEL_MAX_WIDTH = 760;
const MAX_COPIES = 4;
const MAX_PICKS = 10;

const ItemImg: React.FC<{ item: TftItem; size: number; className?: string }> = ({ item, size, className = '' }) => (
  <img
    src={item.icon}
    alt=""
    width={size}
    height={size}
    loading="lazy"
    draggable={false}
    className={`rounded-[5px] bg-[#0F1218] object-cover shrink-0 ${className}`}
    style={{ width: size, height: size }}
  />
);

/** Items worth offering: components, craftable completed items, then artifacts / radiants / emblems. */
function itemsOf(tab: ItemTab): TftItem[] {
  return tftData.items.filter((i) => {
    if (!i.icon) return false;
    if (tab === 'component') return i.category === 'component';
    if (tab === 'craftable') return i.category === 'craftable';
    return i.category === 'artifact' || i.category === 'radiant' || i.category === 'emblem';
  });
}

/** Finished items (and emblems) whose two components are both among the picks, the same one twice needing two copies. */
function craftableFrom(counts: ReadonlyMap<string, number>): Array<{ item: TftItem; parts: [string, string] }> {
  if (counts.size === 0) return [];
  const out: Array<{ item: TftItem; parts: [string, string] }> = [];
  const seen = new Set<string>();
  for (const item of tftData.items) {
    if (!item.icon || item.composition.length !== 2) continue;
    if (item.category !== 'craftable' && item.category !== 'emblem') continue;
    const id = resolveCanonicalItemId(item.apiName);
    if (seen.has(id) || counts.has(id)) continue;
    const [a, b] = item.composition.map((c) => resolveCanonicalItemId(c)) as [string, string];
    const ok = a === b ? (counts.get(a) ?? 0) >= 2 : (counts.get(a) ?? 0) >= 1 && (counts.get(b) ?? 0) >= 1;
    if (!ok) continue;
    seen.add(id);
    out.push({ item, parts: [a, b] });
  }
  return out;
}

export function ItemMultiSelect({ value, onChange, usage, className = '' }: ItemMultiSelectProps) {
  const { locName, locale } = useLanguage();
  const emblemLabAvailable = supportsEmblemLab(useActiveSetNumber());
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<ItemTab>('component');
  const clearRef = useRef<HTMLButtonElement>(null);
  const { open, position, triggerRef, wrapRef, panelRef, show, close, computePosition } = useBigFilterPanel(PANEL_MAX_WIDTH, [clearRef]);
  const panelId = useId();

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const id of value) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [value]);
  const picked = value.map((id) => itemById.get(id)).filter((i): i is TftItem => Boolean(i));

  const pickedEmblems = picked.filter((i) => i.category === 'emblem').map((i) => i.apiName);

  const openMenu = useCallback(() => {
    setQuery('');
    show();
  }, [show]);
  useLayoutEffect(() => {
    if (open) computePosition();
  }, [open, value, computePosition]);

  const add = (item: TftItem) => {
    const id = resolveCanonicalItemId(item.apiName);
    const have = counts.get(id) ?? 0;
    if (value.length >= MAX_PICKS) return;
    if (item.category === 'component') {
      if (have < MAX_COPIES) onChange([...value, id]);
    } else if (have === 0) {
      onChange([...value, id]);
    } else {
      onChange(value.filter((x) => x !== id));
    }
  };
  /** Two picked components out, the finished item in (in place of the first component) */
  const combine = (item: TftItem, parts: [string, string]) => {
    const next = [...value];
    const at = next.indexOf(parts[0]);
    if (at < 0) return;
    next[at] = resolveCanonicalItemId(item.apiName);
    const second = next.lastIndexOf(parts[1]);
    if (second < 0 || second === at) return;
    next.splice(second, 1);
    onChange(next);
  };
  const crafts = useMemo(
    () =>
      craftableFrom(counts).sort(
        (a, b) =>
          (usage.get(resolveCanonicalItemId(b.item.apiName)) ?? 0) - (usage.get(resolveCanonicalItemId(a.item.apiName)) ?? 0) ||
          locName(a.item).localeCompare(locName(b.item), 'vi')
      ),
    [counts, usage, locName]
  );
  const removeOne = (id: string) => {
    const i = value.lastIndexOf(id);
    if (i >= 0) onChange([...value.slice(0, i), ...value.slice(i + 1)]);
  };

  const needle = normalizeSearch(query.trim());
  const visible = useMemo(() => {
    const pool = needle
      ? tftData.items.filter(
          (i) => i.icon && ['component', 'craftable', 'artifact', 'radiant', 'emblem'].includes(i.category ?? '')
        )
      : itemsOf(tab);
    return pool
      .filter((i) => !needle || normalizeSearch(locName(i)).includes(needle) || normalizeSearch(i.nameEn ?? '').includes(needle))
      .sort(
        (a, b) =>
          (usage.get(resolveCanonicalItemId(b.apiName)) ?? 0) - (usage.get(resolveCanonicalItemId(a.apiName)) ?? 0) ||
          locName(a).localeCompare(locName(b), 'vi')
      );
  }, [needle, tab, usage, locName]);

  const renderTile = (item: TftItem) => {
    const id = resolveCanonicalItemId(item.apiName);
    const have = counts.get(id) ?? 0;
    const count = usage.get(id) ?? 0;
    const dead = have === 0 && count === 0;
    const name = locName(item);
    return (
      <div key={item.apiName} className="relative">
        <button
          type="button"
          aria-pressed={have > 0}
          disabled={dead}
          title={name}
          onClick={() => add(item)}
          className={`w-full h-11 pl-1.5 pr-2.5 rounded-[8px] flex items-center gap-2 text-left text-[13px] outline-none focus-visible:ring-1 focus-visible:ring-white/50 transition-[background-color,color,opacity,transform] duration-150 ease-out ${
            have > 0
              ? 'bg-[#2A2618] text-[#D4A853] cursor-pointer active:scale-[0.98]'
              : dead
                ? 'bg-[#1F222A] text-[#D1D5DB] opacity-35 cursor-default'
                : 'bg-[#1F222A] text-[#D1D5DB] cursor-pointer hover:bg-[#262A33] active:scale-[0.98]'
          }`}
        >
          <ItemImg item={item} size={30} />
          <span className="flex-1 min-w-0 truncate">{name}</span>
          <span className={`font-mono-num text-[12px] ${have > 0 ? 'text-[#E9C86F] font-semibold' : 'text-[#848B98]'} ${have > 0 && item.category === 'component' ? 'mr-6' : ''}`}>
            {have > 0 ? (item.category === 'component' ? `×${have}` : '✓') : count}
          </span>
        </button>
        {have > 0 && item.category === 'component' && (
          <button
            type="button"
            aria-label={tx('Remove one {name}', 'Bớt một {name}', { name })}
            onClick={() => removeOne(id)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-[6px] flex items-center justify-center text-[15px] leading-none text-[#E9C86F] hover:bg-white/[0.1] cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-white/50"
          >
            −
          </button>
        )}
      </div>
    );
  };

  const renderCraft = ({ item, parts }: { item: TftItem; parts: [string, string] }) => {
    const name = locName(item);
    const count = usage.get(resolveCanonicalItemId(item.apiName)) ?? 0;
    const [pa, pb] = parts.map((p) => itemById.get(p));
    return (
      <button
        key={item.apiName}
        type="button"
        title={tx('Combine into {name}', 'Ghép thành {name}', { name })}
        onClick={() => combine(item, parts)}
        className={`w-full h-11 pl-1.5 pr-2.5 rounded-[8px] flex items-center gap-2 text-left text-[13px] bg-[#1F222A] text-[#D1D5DB] cursor-pointer hover:bg-[#262A33] active:scale-[0.98] outline-none focus-visible:ring-1 focus-visible:ring-white/50 transition-[background-color,transform] duration-150 ease-out ${
          count === 0 ? 'opacity-50' : ''
        }`}
      >
        <ItemImg item={item} size={30} />
        <span className="flex-1 min-w-0 flex flex-col leading-tight">
          <span className="truncate">{name}</span>
          <span className="flex items-center gap-0.5 mt-0.5" aria-hidden>
            {pa && <ItemImg item={pa} size={14} className="rounded-[3px]" />}
            <span className="text-[10px] text-[#848B98]">+</span>
            {pb && <ItemImg item={pb} size={14} className="rounded-[3px]" />}
          </span>
        </span>
        <span className="font-mono-num text-[12px] text-[#848B98]">{count}</span>
      </button>
    );
  };

  const hasPicks = picked.length > 0;
  return (
    <>
      <span ref={wrapRef} className={`group/items relative inline-flex shrink-0 ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          aria-label={tx('Items you have', 'Đồ đang có')}
          onClick={() => (open ? close() : openMenu())}
          className={`w-full h-8 pl-2 pr-2 rounded-[8px] text-[12px] inline-flex items-center gap-1.5 cursor-pointer transition-colors outline-none focus-visible:ring-1 focus-visible:ring-white/50 ${
            hasPicks
              ? open ? FILTER_ACTIVE_TRIGGER_OPEN : FILTER_ACTIVE_TRIGGER
              : open ? 'bg-[#262A34] text-[#F3F4F6]' : 'bg-[#181B22] text-[#D1D5DB] hover:bg-[#1F222B]'
          }`}
        >
          {/* Nothing picked: the header's item glyph, not a B.F. Sword (read as a picked item; owner 24/12/2026) */}
          {!hasPicks && <ContentIcon kind="item" className="size-4 text-[#9CA3AF]" />}
          <span className="inline-flex items-center gap-0.5 empty:hidden">
            <AnimatePresence initial={false} mode="popLayout">
              {picked.slice(0, 4).map((it, i) => (
                <motion.span
                  key={`${it.apiName}-${i}`}
                  className="inline-flex"
                  initial={{ opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1, transition: { type: 'spring', stiffness: 520, damping: 22 } }}
                  exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.12 } }}
                >
                  <ItemImg item={it} size={20} className="rounded-[4px]" />
                </motion.span>
              ))}
            </AnimatePresence>
          </span>
          {!hasPicks && <span>{tx('Items you have', 'Đồ đang có')}</span>}
          {/* The count, amber like the Tộc/Hệ trigger's: an item icon alone did not read as "this filter is on" */}
          {hasPicks && (
            <span className="font-mono-num text-[13px] font-semibold text-[#F5A623]">
              {picked.length > 4 ? `+${picked.length - 4}` : picked.length}
            </span>
          )}
          <ChevronIcon
            className={`ml-auto w-3.5 h-3.5 shrink-0 text-[#9CA3AF] transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${open ? 'rotate-180' : ''} ${
              hasPicks
                ? 'group-hover/items:opacity-0 group-hover/items:scale-50 group-has-[[data-clear]:focus-visible]/items:opacity-0 [@media(hover:none)]:opacity-0'
                : ''
            }`}
          />
        </button>
        {hasPicks && (
          <span className="absolute right-1 top-1/2 -translate-y-1/2 flex pointer-events-none">
            <HintTooltip label={tx('Clear items', 'Bỏ chọn đồ')}>
              <button
                ref={clearRef}
                type="button"
                data-clear
                aria-label={tx('Clear items', 'Bỏ chọn đồ')}
                onClick={() => {
                  onChange([]);
                  triggerRef.current?.focus();
                }}
                className="w-6 h-6 rounded-[6px] flex items-center justify-center text-[#C9CDD4] cursor-pointer outline-none opacity-0 scale-50 rotate-[-90deg] pointer-events-none transition-[opacity,transform,background-color,color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/items:opacity-100 group-hover/items:scale-100 group-hover/items:rotate-0 group-hover/items:pointer-events-auto focus-visible:opacity-100 focus-visible:scale-100 focus-visible:rotate-0 focus-visible:pointer-events-auto focus-visible:ring-1 focus-visible:ring-white/50 [@media(hover:none)]:opacity-100 [@media(hover:none)]:scale-100 [@media(hover:none)]:rotate-0 [@media(hover:none)]:pointer-events-auto hover:bg-white/[0.1] hover:text-white active:scale-90"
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
              <motion.div
                key="item-sheet-scrim"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: 0.2 } }}
                exit={{ opacity: 0, transition: { duration: 0.15 } }}
                className="fixed inset-0 z-[199] bg-black/55"
              />
            )}
            {open && position && (
              <motion.div
                key="item-panel"
                ref={panelRef}
                id={panelId}
                role="dialog"
                aria-label={tx('Pick your items', 'Chọn đồ đang có')}
                initial={position.sheet ? { y: '100%' } : { opacity: 0, y: -6, scale: 0.98 }}
                animate={
                  position.sheet
                    ? { y: 0, transition: { duration: 0.32, ease: PANEL_EASE_OUT } }
                    : { opacity: 1, y: 0, scale: 1, transition: { duration: 0.2, ease: PANEL_EASE_OUT } }
                }
                exit={
                  position.sheet
                    ? { y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }
                    : { opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] } }
                }
                style={
                  position.sheet
                    ? { position: 'fixed', left: 0, right: 0, bottom: 0, maxHeight: position.maxHeight }
                    : { position: 'fixed', top: position.top, left: position.left, width: position.width, maxHeight: position.maxHeight, transformOrigin: 'top left' }
                }
                className={`z-[200] flex flex-col bg-[#1A1D24] overflow-hidden ${
                  position.sheet ? 'rounded-t-[16px] pb-[env(safe-area-inset-bottom)]' : 'rounded-[12px]'
                }`}
              >
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-3 pb-2">
                  <TftSearchInput
                    value={query}
                    onChange={setQuery}
                    aria-label={tx('Search items', 'Tìm trang bị')}
                    placeholder={tx('Search items…', 'Tìm trang bị…')}
                    wrapperClassName="w-full sm:w-auto sm:flex-1 min-w-0"
                  />
                  <div className="w-full sm:w-auto shrink-0">
                    <TftSegmented<ItemTab>
                      value={tab}
                      onChange={setTab}
                      size="md"
                      ariaLabel={tx('Item kind', 'Loại đồ')}
                      fullWidth
                      options={[
                        { value: 'component', label: tx('Components', 'Mảnh đồ') },
                        { value: 'craftable', label: tx('Items', 'Trang bị') },
                        { value: 'special', label: tx('Special', 'Đồ đặc biệt') },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3">
                  {!needle && crafts.length > 0 && (
                    <section aria-label={tx('Items you can combine', 'Đồ ghép được')} className="pb-2">
                      <p className="pt-1 pb-1.5 text-[12px] text-[#848B98]">
                        {tx('You can combine (tap to merge the components)', 'Ghép được (bấm để ghép mảnh)')}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1">{crafts.map(renderCraft)}</div>
                    </section>
                  )}
                  {/* This filter ranks comps; who should wear the emblem is the emblem page's answer */}
                  {emblemLabAvailable && !needle && (pickedEmblems.length > 0 || tab === 'special') && (
                    <div className="pt-1 pb-2">
                      <EmblemLabLink emblemIds={pickedEmblems}>
                        {pickedEmblems.length ? tx('See who wears the emblem', 'Xem ai cầm ấn') : EMBLEM_LAB_NAV_LABEL[locale]}
                      </EmblemLabLink>
                    </div>
                  )}
                  {visible.length === 0 ? (
                    <p className="py-6 text-center text-[13px] text-[#848B98]">{tx('No item found', 'Không thấy trang bị nào')}</p>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1 pt-1">{visible.map(renderTile)}</div>
                  )}
                </div>

                <div className="flex items-center gap-4 px-3.5 py-2.5 bg-[#16181E] text-[13px]">
                  <span className="flex-1 min-w-0 flex items-center gap-1 text-[#848B98] overflow-hidden">
                    {hasPicks ? (
                      <>
                        {picked.map((it, i) => (
                          <button
                            key={`${it.apiName}-${i}`}
                            type="button"
                            title={tx('Remove {name}', 'Bỏ {name}', { name: locName(it) })}
                            onClick={() => removeOne(resolveCanonicalItemId(it.apiName))}
                            className="inline-flex cursor-pointer rounded-[4px] outline-none focus-visible:ring-1 focus-visible:ring-white/50"
                          >
                            <ItemImg item={it} size={22} className="rounded-[4px]" />
                          </button>
                        ))}
                        <span className="ml-1.5 truncate">{tx('Best match first', 'Đội hợp đồ nhất lên đầu')}</span>
                      </>
                    ) : (
                      <span className="truncate">{tx('Pick the components and items you hold', 'Chọn mảnh đồ, trang bị bạn đang có')}</span>
                    )}
                  </span>
                  {hasPicks && (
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
                    onClick={() => close()}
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

export default ItemMultiSelect;
