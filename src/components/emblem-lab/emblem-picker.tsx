/**
 * Emblem Lab's input: the grid of every emblem of the set in its groups (Spatula, Frying Pan, drop only); on
 * one-column layouts once something is picked, the same emblems as one scrolling row so the results stay on the
 * first screen while another emblem is still one tap away. The picked emblems show as removable chips at the top
 * of the answer (SelectedEmblemsBar), never in the picker: a list growing in the picker moved tiles from under the
 * finger (a second tap on the same spot must add the second copy).
 */
import React, { useState } from 'react';
import { itemById, traitById } from '../../data/gameData';
import type { EmblemDefinition } from '../../lib/emblem-lab/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { CloseIcon, GridIcon } from '../common/ui-icons';

/** A picker group in display order; `componentId` undefined = the drop-only emblems */
export interface PickerGroup {
  componentId?: string;
  emblems: EmblemDefinition[];
}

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
  onAdd: (id: string) => void;
  className?: string;
}> = ({ emblem, count, onAdd, className = '' }) => {
  const { locName } = useLanguage();
  const item = itemById.get(emblem.id);
  const name = locName(item) || emblem.name;
  return (
    // No hover card: it covered the neighbouring tiles while the pointer moved to the next pick
    <button
      type="button"
      onClick={() => onAdd(emblem.id)}
      aria-label={tx('Add {name}', 'Thêm {name}', { name })}
      aria-pressed={count > 0}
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
      <span className="line-clamp-2 break-words text-[11px] leading-tight text-[#D1D5DB]">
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
 * The picked emblems as one line of chips above the answer: the trait name (as on the tile) and a second copy's ×2.
 * A chip is its own remove button (one copy per tap), so taking an emblem back is one tap where the eye already
 * is, not a trip to the bottom of the picker. It lives in the answer column, so it never moves a tile from under
 * the finger.
 */
export const SelectedEmblemsBar: React.FC<{
  selection: readonly string[];
  emblemById: ReadonlyMap<string, EmblemDefinition>;
  onRemoveOne: (id: string) => void;
  onClear: () => void;
}> = ({ selection, emblemById, onRemoveOne, onClear }) => {
  const { locName } = useLanguage();
  const counts = copiesOf(selection);
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
      {[...counts].map(([id, count]) => {
        const emblem = emblemById.get(id);
        if (!emblem) return null;
        const item = itemById.get(id);
        const name = locName(traitById.get(emblem.traitId)) || locName(item) || emblem.name;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onRemoveOne(id)}
            aria-label={
              count > 1 ? tx('Remove one copy of {name}', 'Bớt một {name}', { name }) : tx('Remove {name}', 'Bỏ {name}', { name })
            }
            className="group inline-flex h-11 items-center gap-1.5 rounded-[8px] bg-[#262A34] pr-2 pl-1.5 text-[13px] font-semibold text-[#F3F4F6] ring-1 ring-[#F5A623]/40 outline-none transition-colors duration-150 hover:bg-[#2E333F] focus-visible:ring-white/55 sm:h-9 cursor-pointer"
          >
            {item?.icon && <img src={item.icon} alt="" width={24} height={24} className="h-6 w-6 shrink-0 rounded-[5px] object-cover" />}
            {name}
            {count > 1 && <span className="font-mono-num text-[12px] text-[#F5A623]">×{count}</span>}
            <CloseIcon className="ml-0.5 h-3.5 w-3.5 text-[#9CA3AF] transition-colors group-hover:text-white" />
          </button>
        );
      })}
      {selection.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="inline-flex h-11 items-center rounded-[8px] px-2.5 text-[13px] text-[#9CA3AF] outline-none transition-colors duration-150 hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.08] sm:h-9 cursor-pointer"
        >
          {tx('Clear all', 'Xóa hết')}
        </button>
      )}
    </div>
  );
};

/** Every emblem in its groups. `onCollapse`: a one-column layout opened it from the row, offer to fold it back. */
export const EmblemGrid: React.FC<{
  groups: readonly PickerGroup[];
  counts: ReadonlyMap<string, number>;
  onAdd: (id: string) => void;
  onCollapse?: () => void;
  className?: string;
}> = ({ groups, counts, onAdd, onCollapse, className = '' }) => {
  const { locName } = useLanguage();
  return (
    <div role="group" aria-label={tx('Pick emblems', 'Chọn ấn')} className={`space-y-3 lg:flex lg:gap-8 lg:space-y-0 ${className}`}>
      {groups.map((group) => {
        const component = group.componentId ? itemById.get(group.componentId) : undefined;
        return (
          <section key={group.componentId ?? 'drop'}>
            <h3 className="mb-1 flex items-center gap-1.5 text-[12px] font-semibold text-[#9CA3AF]">
              {component?.icon && <img src={component.icon} alt="" width={16} height={16} className="h-4 w-4 rounded-[3px]" />}
              {component ? locName(component) : tx('Drop only', 'Chỉ rơi')}
            </h3>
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
  onAdd: (id: string) => void;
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
        {tx('All emblems', 'Mở lưới')}
      </button>
      <div role="group" aria-label={tx('Pick emblems', 'Chọn ấn')} className="scroll-row flex min-w-0 flex-1 gap-1">
        {[...lead, ...rest].map((emblem) => (
          // 72px: the longest one-line names ("Ionic Spark", "Phi Thường") broke in two at 68px
          <EmblemTile key={emblem.id} emblem={emblem} count={counts.get(emblem.id) ?? 0} onAdd={onAdd} className="w-[72px] shrink-0" />
        ))}
      </div>
    </div>
  );
};
