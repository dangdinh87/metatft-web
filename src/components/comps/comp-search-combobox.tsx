import React, { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { champById, itemById, traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { ChampionImage } from '../common/ChampionImage';
import { getExactCostPalette } from '../common/ChampPortrait';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import {
  entityKey,
  rankSuggestions,
  type SearchChip,
  type SuggestEntity,
  type SuggestKind,
} from './comp-search-suggest';

/**
 * Search box of the comp tier list, as a combobox (MetaTFT's "Filter Comps", owner 14/12/2026):
 * typing filters the list live by free text as before, and a menu suggests the units / traits / items the
 * words name, with how many comps carry each. Picking a unit or item turns it into an exact chip in the box
 * (icon only, so the box stays narrow); picking a trait adds it to the Tộc/Hệ filter.
 *
 * Keys: ↑/↓ move, Enter picks, Tab picks the highlighted one too, Backspace on an empty box removes the
 * last chip, Escape closes the menu then clears. The menu opens only while there is text to suggest from.
 */
export interface CompSearchComboboxProps {
  query: string;
  onQueryChange: (next: string) => void;
  chips: ReadonlyArray<SearchChip>;
  onChipsChange: (next: SearchChip[]) => void;
  /** Every pickable entity with its listed-comp count (built by the page) */
  entities: ReadonlyArray<SuggestEntity>;
  /** Trait apiNames already in the Tộc/Hệ filter: not suggested again */
  pickedTraits: ReadonlyArray<string>;
  onPickTrait: (apiName: string) => void;
  className?: string;
}

const MAX_CHIPS = 4;
const MENU_WIDTH = 300;

/** Fixed spot of the menu under the box, right edges aligned, kept on screen (it lives in a portal). */
function menuPosition(box: DOMRect): { top: number; left: number; width: number } {
  const width = Math.min(MENU_WIDTH, window.innerWidth - 24);
  const left = Math.max(12, Math.min(box.right - width, window.innerWidth - width - 12));
  return { top: box.bottom + 4, left, width };
}

const SearchGlyph: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true" className={className}>
    <circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="m10.6 10.6 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

const ClearGlyph: React.FC<{ className?: string }> = ({ className = 'w-3 h-3' }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" className={className}>
    <path d="m3 3 6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

/** Small art of a unit, trait or item; a champion gets its cost-colored ring like everywhere else. */
const EntityIcon: React.FC<{ kind: SuggestKind; id: string; size: number; label: string }> = ({ kind, id, size, label }) => {
  if (kind === 'unit') {
    const ch = champById.get(id);
    return (
      <ChampionImage
        championId={id}
        kind="portrait"
        alt=""
        className="rounded-[5px] object-cover shrink-0 border"
        style={{ width: size, height: size, borderColor: getExactCostPalette(ch?.cost ?? 1).border }}
      />
    );
  }
  if (kind === 'trait') return <TraitHexCrest icon={traitById.get(id)?.icon} label={label} size={size} />;
  const item = itemById.get(id);
  return item?.icon ? (
    <img
      src={item.icon}
      alt=""
      loading="lazy"
      draggable={false}
      className="rounded-[5px] bg-[#0F1218] object-cover shrink-0"
      style={{ width: size, height: size }}
    />
  ) : (
    <span className="rounded-[5px] bg-[#262A34] shrink-0" style={{ width: size, height: size }} />
  );
};

const KIND_LABEL: Record<SuggestKind, () => string> = {
  unit: () => tx('Unit', 'Tướng'),
  trait: () => tx('Trait', 'Tộc/Hệ'),
  item: () => tx('Item', 'Trang bị'),
};

export function CompSearchCombobox({
  query,
  onQueryChange,
  chips,
  onChipsChange,
  entities,
  pickedTraits,
  onPickTrait,
  className = '',
}: CompSearchComboboxProps) {
  const { locName } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const listId = useId();
  const [focused, setFocused] = useState(false);
  // Escape hides the menu without clearing; typing shows it again
  const [dismissed, setDismissed] = useState(false);
  const [active, setActive] = useState(0);

  const byKey = useMemo(() => new Map(entities.map((e) => [entityKey(e.kind, e.id), e])), [entities]);
  const exclude = useMemo(
    () => new Set([...chips.map((c) => entityKey(c.kind, c.id)), ...pickedTraits.map((t) => entityKey('trait', t))]),
    [chips, pickedTraits]
  );
  const suggestions = useMemo(
    () => (chips.length >= MAX_CHIPS ? rankSuggestions(entities.filter((e) => e.kind === 'trait'), query, { exclude }) : rankSuggestions(entities, query, { exclude })),
    [entities, query, exclude, chips.length]
  );
  const trimmed = query.trim();
  const open = focused && !dismissed && trimmed !== '';
  // Last row: keep the words as a free-text filter (what typing already does) and close the menu
  const rowCount = suggestions.length + 1;
  const activeIndex = Math.min(active, rowCount - 1);

  // The menu is portalled to <body> (z-[200], like the Tộc/Hệ panel): inside the page it sat under the
  // fixed patch-note card. It follows the box while the page scrolls or resizes.
  useLayoutEffect(() => {
    if (!open) return;
    let frame = 0;
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (boxRef.current) setMenuPos(menuPosition(boxRef.current.getBoundingClientRect()));
      });
    };
    if (boxRef.current) setMenuPos(menuPosition(boxRef.current.getBoundingClientRect()));
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [open]);

  const changeQuery = (next: string) => {
    onQueryChange(next);
    setDismissed(false);
    setActive(0);
  };

  const pick = (s: SuggestEntity) => {
    if (s.kind === 'trait') onPickTrait(s.id);
    else onChipsChange([...chips, { kind: s.kind, id: s.id }]);
    onQueryChange('');
    setActive(0);
    inputRef.current?.focus();
  };

  const removeChip = (index: number) => {
    onChipsChange(chips.filter((_, i) => i !== index));
    inputRef.current?.focus();
  };

  const clearAll = () => {
    onQueryChange('');
    onChipsChange([]);
    setActive(0);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Vietnamese IMEs (Telex/VNI) confirm with Enter/arrows: never steal those keys mid-composition
    if (e.nativeEvent.isComposing) return;
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((activeIndex + step + rowCount) % rowCount);
      return;
    }
    if (open && (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && activeIndex < suggestions.length))) {
      e.preventDefault();
      if (activeIndex < suggestions.length) pick(suggestions[activeIndex]);
      else setDismissed(true);
      return;
    }
    if (e.key === 'Backspace' && query === '' && chips.length > 0) {
      e.preventDefault();
      onChipsChange(chips.slice(0, -1));
      return;
    }
    if (e.key === 'Escape') {
      if (open) {
        e.stopPropagation();
        setDismissed(true);
      } else if (query || chips.length) {
        e.stopPropagation();
        clearAll();
      }
    }
  };

  const hasContent = query.length > 0 || chips.length > 0;
  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div className={`relative ${className}`}>
      <div
        ref={boxRef}
        onMouseDown={(e) => {
          // Clicking the padding or a chip focuses the field instead of blurring it
          if (e.target !== inputRef.current) {
            e.preventDefault();
            inputRef.current?.focus();
          }
        }}
        className={`flex items-center gap-1 h-8 pl-3 ${hasContent ? 'pr-1' : 'pr-3'} rounded-[8px] border cursor-text transition-colors duration-150 ${
          focused ? 'bg-[#181B22] border-white/55' : 'bg-[#181B22] border-transparent hover:bg-[#1F222B]'
        }`}
      >
        <span className="text-[#848B98] shrink-0 flex items-center">
          <SearchGlyph />
        </span>
        {chips.map((chip, i) => {
          const entity = byKey.get(entityKey(chip.kind, chip.id));
          const name = entity ? locName(entity) : chip.id;
          return (
            <span
              key={entityKey(chip.kind, chip.id)}
              title={name}
              className="group relative inline-flex items-center shrink-0 ml-0.5"
            >
              <EntityIcon kind={chip.kind} id={chip.id} size={22} label={name} />
              <button
                type="button"
                aria-label={tx('Remove {name}', 'Bỏ {name}', { name })}
                onClick={() => removeChip(i)}
                className="absolute -top-1 -right-1 w-3.5 h-3.5 inline-flex items-center justify-center rounded-full bg-[#0B0C10] text-[#C9CED8] ring-1 ring-white/25 hover:bg-[#E5484D] hover:text-white cursor-pointer"
              >
                <ClearGlyph className="w-2 h-2" />
              </button>
            </span>
          );
        })}
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open ? optionId(activeIndex) : undefined}
          aria-label={tx('Search comps by unit, trait or item', 'Tìm đội hình theo tướng, tộc hệ hoặc trang bị')}
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={chips.length ? tx('Add…', 'Thêm…') : tx('Unit, trait, item…', 'Tướng, tộc/hệ, đồ…')}
          onChange={(e) => changeQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setDismissed(false);
          }}
          onKeyDown={onKeyDown}
          className={`flex-1 min-w-[48px] h-full bg-transparent text-[12px] text-[#F3F4F6] placeholder:text-[#848B98] outline-none ${chips.length ? 'pl-1' : 'pl-1.5'}`}
        />
        {hasContent && (
          <button
            type="button"
            aria-label={tx('Clear search', 'Xoá tìm kiếm')}
            onClick={clearAll}
            className="w-6 h-6 shrink-0 inline-flex items-center justify-center rounded-[6px] text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <ClearGlyph />
          </button>
        )}
      </div>

      {open && menuPos && createPortal(
        <ul
          id={listId}
          role="listbox"
          aria-label={tx('Suggestions', 'Gợi ý')}
          // Options keep the focus in the field (mousedown would blur it before the click lands)
          onMouseDown={(e) => e.preventDefault()}
          style={{ position: 'fixed', top: menuPos.top, left: menuPos.left, width: menuPos.width }}
          className="z-[200] p-1 rounded-[10px] bg-[#13151B] border border-white/10 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
        >
          {suggestions.map((s, i) => {
            const name = locName(s);
            return (
              <li
                key={entityKey(s.kind, s.id)}
                id={optionId(i)}
                role="option"
                aria-selected={i === activeIndex}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(s)}
                className={`flex items-center gap-2.5 px-2 py-1.5 rounded-[6px] cursor-pointer ${i === activeIndex ? 'bg-[#232733]' : ''}`}
              >
                <EntityIcon kind={s.kind} id={s.id} size={26} label={name} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[#F3F4F6]">{name}</span>
                <span className="shrink-0 text-right leading-tight">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#848B98]">{KIND_LABEL[s.kind]()}</span>
                  <span className="block text-[11px] text-[#9CA3AF] font-mono-num">
                    {tx('{n} comps', '{n} đội hình', { n: s.count })}
                  </span>
                </span>
              </li>
            );
          })}
          {suggestions.length === 0 && (
            <li className="px-2 pt-1.5 pb-1 text-[12px] text-[#848B98]">
              {tx('No unit, trait or item named like this', 'Không có tướng, tộc/hệ hay trang bị nào tên như vậy')}
            </li>
          )}
          <li
            id={optionId(suggestions.length)}
            role="option"
            aria-selected={activeIndex === suggestions.length}
            onMouseEnter={() => setActive(suggestions.length)}
            onClick={() => setDismissed(true)}
            className={`flex items-center gap-2.5 px-2 py-1.5 mt-0.5 rounded-[6px] cursor-pointer border-t border-white/[0.06] ${
              activeIndex === suggestions.length ? 'bg-[#232733]' : ''
            }`}
          >
            <span className="w-[26px] h-[26px] shrink-0 inline-flex items-center justify-center rounded-[5px] bg-[#1F222B] text-[#9CA3AF]">
              <SearchGlyph />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-[#C9CED8]">
              {tx('Search the words “{q}”', 'Tìm theo chữ “{q}”', { q: trimmed })}
            </span>
          </li>
        </ul>,
        document.body
      )}
    </div>
  );
}
