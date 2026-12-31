/**
 * Emblem Lab's input: the grid of every emblem of the set in its groups (Spatula, Frying Pan, drop only); on
 * one-column layouts once something is picked, the same emblems as one scrolling row so the results stay on the
 * first screen while another emblem is still one tap away. The picked emblems show as removable chips at the top
 * of the answer (SelectedEmblemsBar), never in the picker: a list growing in the picker moved tiles from under the
 * finger (a second tap on the same spot must add the second copy).
 */
import React, { useState } from 'react';
import { itemById, traitById } from '../../data/gameData';
import type { PickerGroup } from '../../lib/emblem-lab/emblem-order';
import type { EmblemDefinition } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { CloseIcon, GridIcon, TrashIcon } from '../common/ui-icons';

/** Picks an emblem; the click tells where, for a second tap on the same spot (use-same-spot-tap.ts) */
export type AddEmblem = (id: string, event: React.MouseEvent) => void;

/** How many copies of each emblem are picked */
export function copiesOf(selection: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const id of selection) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/** One emblem: icon, the trait it grants (shorter than "Ấn …", the group says it is an emblem), picked copies */
const EmblemTile: React.FC<{
  emblem: EmblemDefinition;
  count: number;
  onAdd: AddEmblem;
  className?: string;
  /** The label's own classes: one line in the folded row, up to two in the grid */
  labelClassName?: string;
}> = ({ emblem, count, onAdd, className = '', labelClassName = 'line-clamp-2 max-w-full break-words hyphens-auto' }) => {
  const { locName } = useLanguage();
  const item = itemById.get(emblem.id);
  const name = locName(item) || emblem.name;
  return (
    // No hover card: it covered the neighbouring tiles while the pointer moved to the next pick
    <button
      type="button"
      onClick={(event) => onAdd(emblem.id, event)}
      // Not a toggle: another press adds a second copy
      aria-label={count > 0 ? tx('Add {name}, {n} picked', 'Thêm {name}, đang có {n}', { name, n: count }) : tx('Add {name}', 'Thêm {name}', { name })}
      data-emblem-option={emblem.id}
      // Rings drawn inside the tile: the folded row scrolls (overflow) and cut an outer ring's bottom edge
      className={`relative flex min-h-[64px] flex-col items-center gap-1 rounded-[8px] px-0.5 pt-1.5 pb-1 text-center outline-none transition-colors duration-150 cursor-pointer focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/55 ${
        count > 0 ? 'bg-[#262A34] ring-1 ring-inset ring-[#F5A623]/60' : 'hover:bg-[#1F222B]'
      } ${className}`}
    >
      {item?.icon ? (
        <img src={item.icon} alt="" width={36} height={36} loading="lazy" className="h-9 w-9 rounded-[6px] bg-[#111318] object-cover" />
      ) : (
        <span className="h-9 w-9 rounded-[6px] bg-[#1F222B]" />
      )}
      <span className={`text-[11px] leading-tight text-[#D1D5DB] ${labelClassName}`}>
        {locName(traitById.get(emblem.traitId)) || name}
      </span>
      {/* The amber ring already says "picked": the badge only counts a second copy */}
      {count > 1 && (
        <span aria-hidden="true" className="absolute top-0.5 right-1 font-mono-num text-[11px] font-semibold text-[#F5A623]">
          ×{count}
        </span>
      )}
    </button>
  );
};

/**
 * The emblems in hand, the page's first block: one equal slot per copy in pick order (owner 22/12: "item đang chọn cần chỗ
 * tốt hơn"). A filled slot is its own remove button, an empty one leads to the grid. It lives above the picker, so it
 * never moves a tile from under the finger; "Xóa hết" keeps its place (invisible) with nothing picked, so the row never
 * shifts.
 */
export const SelectedEmblemsBar: React.FC<{
  selection: readonly string[];
  emblemById: ReadonlyMap<string, EmblemDefinition>;
  onRemoveAt: (index: number) => void;
  onClear: () => void;
  /** An empty slot pressed */
  onPickMore: () => void;
  /** Slots shown: the picks a player can hold here (EMBLEM_FINDER.maxEmblems) */
  slots: number;
  slotsRef?: React.Ref<HTMLDivElement>;
}> = ({ selection, emblemById, onRemoveAt, onClear, onPickMore, slots, slotsRef }) => {
  const { locName } = useLanguage();
  const filled = selection.slice(0, slots);
  return (
    <section aria-label={tx('Emblems in hand', 'Ấn đang có')} className="flex items-center gap-2">
      <div ref={slotsRef} className="grid min-w-0 flex-1 grid-cols-3 gap-2">
        {Array.from({ length: slots }, (_, i) => {
          const id = filled[i];
          const emblem = id ? emblemById.get(id) : undefined;
          if (!id || !emblem) {
            return (
              <button
                key={`empty-${i}`}
                type="button"
                data-emblem-slot={i}
                onClick={onPickMore}
                aria-label={tx('Pick an emblem', 'Chọn ấn')}
                className="touch-hit flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-[8px] border border-dashed border-[#4A505E] bg-[#15171D]/70 px-2 text-[13px] text-[#9CA3AF] outline-none transition-colors duration-150 hover:border-[#6B7280] hover:text-[#D1D5DB] focus-visible:border-white/55 focus-visible:text-[#D1D5DB] cursor-pointer"
              >
                <span aria-hidden className="text-[15px] leading-none">+</span>
                <span className="truncate max-sm:text-[12px]">{/* "Pick an emblem" is "Pick an e…" in a third of a phone's width */ tx('Emblem', 'Chọn ấn')}</span>
              </button>
            );
          }
          const item = itemById.get(id);
          const name = locName(traitById.get(emblem.traitId)) || locName(item) || emblem.name;
          const copies = filled.filter((other) => other === id).length;
          const copy = filled.slice(0, i + 1).filter((other) => other === id).length;
          return (
            <button
              key={`${id}-${i}`}
              type="button"
              data-emblem-slot={i}
              onClick={() => onRemoveAt(i)}
              aria-label={copies > 1 ? tx('Remove {name}, copy {n}', 'Bỏ {name}, ấn thứ {n}', { name, n: copy }) : tx('Remove {name}', 'Bỏ {name}', { name })}
              // A relative box of its own: touch-hit's area and the phone's corner × sit on it
              className="touch-hit group flex h-10 min-w-0 items-center gap-1 rounded-[8px] bg-[#262A34] pr-3.5 pl-1 text-left font-semibold text-[#F3F4F6] ring-1 ring-[#F5A623]/50 outline-none transition-colors duration-150 hover:bg-[#2E333F] focus-visible:ring-white/55 sm:gap-2 sm:pr-2 sm:pl-1.5 cursor-pointer"
            >
              {item?.icon && <img src={item.icon} alt="" width={28} height={28} className="h-[22px] w-[22px] shrink-0 rounded-[5px] object-cover sm:h-7 sm:w-7 sm:rounded-[6px]" />}
              {/* Phones: two short lines instead of "Ngoại…" */}
              <span className="min-w-0 flex-1 max-sm:line-clamp-2 max-sm:text-[11px] max-sm:leading-[13px] max-sm:[overflow-wrap:anywhere] sm:truncate sm:text-[14px]">{name}</span>
              <CloseIcon className="h-4 w-4 shrink-0 text-[#9CA3AF] transition-colors group-hover:text-white max-sm:absolute max-sm:top-1 max-sm:right-1 max-sm:h-2.5 max-sm:w-2.5" />
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={onClear}
        disabled={selection.length === 0}
        aria-label={tx('Clear all', 'Xóa hết')}
        className={`touch-hit group inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[8px] bg-[#262A34] px-2.5 text-[12.5px] font-semibold text-[#E5E7EB] ring-1 ring-white/[0.12] outline-none transition-colors duration-150 hover:bg-[#3A2328] hover:text-[#FCA5A5] hover:ring-[#F87171]/40 focus-visible:ring-white/55 cursor-pointer ${selection.length === 0 ? 'invisible' : ''}`}
      >
        {/* A bin, not another ×: on phones each slot has its own × */}
        <TrashIcon className="h-3.5 w-3.5 text-[#9CA3AF] transition-colors group-hover:text-[#FCA5A5]" />
        <span className="max-sm:sr-only">{tx('Clear all', 'Xóa hết')}</span>
      </button>
    </section>
  );
};

/** Every emblem in its groups. `onCollapse`: a one-column layout opened it from the row, offer to fold it back. */
export const EmblemGrid: React.FC<{
  groups: readonly PickerGroup[];
  counts: ReadonlyMap<string, number>;
  onAdd: AddEmblem;
  onCollapse?: () => void;
  className?: string;
  gridRef?: React.Ref<HTMLDivElement>;
}> = ({ groups, counts, onAdd, onCollapse, className = '', gridRef }) => {
  const { locName } = useLanguage();
  return (
    <div ref={gridRef} role="group" aria-label={tx('Pick emblems', 'Chọn ấn')} className={`scroll-my-16 space-y-3 rounded-[10px] lg:flex lg:gap-8 lg:space-y-0 ${className}`}>
      {groups.map((group) => {
        const component = group.componentId ? itemById.get(group.componentId) : undefined;
        return (
          <section key={group.componentId ?? 'drop'}>
            <h2 className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-[#9CA3AF]">
              {component?.icon && <img src={component.icon} alt="" width={16} height={16} className="h-4 w-4 rounded-[3px]" />}
              {component ? locName(component) : tx('Cannot be crafted', 'Không ghép được')}
            </h2>
            {/* 4 a row on a phone, 8 on tablets (Spatula and Frying Pan fill whole rows); desktop: the three groups side
                by side, 4 fixed-width tiles a row. 3 × 4 × 76px + gaps is 1,012px, wider than the 984px column of a
                1024px screen (the page scrolled sideways): 70px there; from xl (1,160px column) 84px, so "True Damage"
                (78px of text) stays on one line */}
            <div className="grid grid-cols-4 gap-1 sm:grid-cols-8 lg:grid-cols-[repeat(4,70px)] xl:grid-cols-[repeat(4,84px)]">
              {group.emblems.map((emblem) => (
                <EmblemTile key={emblem.id} emblem={emblem} count={counts.get(emblem.id) ?? 0} onAdd={onAdd} />
              ))}
            </div>
          </section>
        );
      })}
      {onCollapse && (
        <button
          type="button"
          onClick={onCollapse}
          className="h-11 w-full rounded-[8px] bg-[#1F222B] text-[13px] font-medium text-[#E5E7EB] transition-colors hover:bg-[#262A34] lg:hidden cursor-pointer"
        >
          {tx('Collapse', 'Thu gọn')}
        </button>
      )}
    </div>
  );
};

/**
 * One-column layouts after the first pick: every emblem in one scrolling row, and the way back. The emblems picked
 * when the row appears lead it; the order then stays put, so a tile tapped in the middle of the row keeps its place
 * (moved to the front, it slid out of view and the row lost its scroll position).
 */
export const EmblemRow: React.FC<{
  emblems: readonly EmblemDefinition[];
  counts: ReadonlyMap<string, number>;
  onAdd: AddEmblem;
  onExpand: () => void;
  className?: string;
}> = ({ emblems, counts, onAdd, onExpand, className = '' }) => {
  const [leadIds] = useState(() => new Set(emblems.filter((emblem) => counts.has(emblem.id)).map((emblem) => emblem.id)));
  const lead = emblems.filter((emblem) => leadIds.has(emblem.id));
  const rest = emblems.filter((emblem) => !leadIds.has(emblem.id));
  return (
    <div className={`flex items-stretch gap-1.5 ${className}`}>
      <button
        type="button"
        onClick={onExpand}
        className="flex w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-[8px] bg-[#1F222B] px-1 text-[11px] leading-tight text-[#D1D5DB] transition-colors hover:bg-[#262A34] cursor-pointer"
      >
        <GridIcon className="h-5 w-5 text-[#9CA3AF]" />
        {tx('All emblems', 'Tất cả ấn')}
      </button>
      <div role="group" aria-label={tx('Pick emblems', 'Chọn ấn')} className="scroll-row flex min-w-0 flex-1 gap-1">
        {[...lead, ...rest].map((emblem) => (
          // One line each, a long name ("True Damage") widening its own tile: on two lines it made the whole row taller
          <EmblemTile key={emblem.id} emblem={emblem} count={counts.get(emblem.id) ?? 0} onAdd={onAdd} className="min-w-[72px] shrink-0" labelClassName="whitespace-nowrap px-1" />
        ))}
      </div>
    </div>
  );
};
