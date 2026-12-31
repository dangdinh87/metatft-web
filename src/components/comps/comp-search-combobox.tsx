import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { augmentById, champById, costFillStyle, itemById, traitById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { ChampionImage } from '../common/ChampionImage';
import { getExactCostPalette } from '../common/ChampPortrait';
import { TftGoldStackIcon } from '../common/TftIcons';
import { Keycap } from '../primitives/TftSearchInput';
import { TraitHexCrest } from '../primitives/TraitHexCrest';
import { parseCompQuery, queryWithout, type Lexicon } from './comp-query';
import {
  entityKey,
  matchRange,
  popularSuggestions,
  rankSuggestions,
  type SearchChip,
  type SuggestEntity,
  type SuggestKind,
} from './comp-search-suggest';

/**
 * Search box of the comp tier list, as a combobox (MetaTFT's "Filter Comps", owner 14/12/2026):
 * typing filters the list live, and a menu suggests the units / traits / items / augments the words name, with how many comps have
 * each. In a sentence ("nhặt được 3 con yunara thì theo bài gì") it offers the names read in it (comp-query.ts), and a pick takes
 * only that name's words out of the box. Picking a unit, item or augment turns it into an exact chip in the box
 * (icon only, so the box stays narrow); picking a trait adds it to the Tộc/Hệ filter.
 *
 * Before anything is typed the menu offers the comps viewed last (28/12/2026), then the most played units, or with
 * chips picked the units that most often go with them; the part of each name the words match is bolded.
 *
 * Keys: "/" anywhere on the page jumps into the box; ↑/↓ move, Enter picks, Tab picks the highlighted one
 * while typing, Backspace on an empty box removes the last chip, Escape closes the menu then clears.
 */
export interface CompSearchComboboxProps {
  query: string;
  onQueryChange: (next: string) => void;
  chips: ReadonlyArray<SearchChip>;
  onChipsChange: (next: SearchChip[]) => void;
  /** Every pickable entity with how many comps a pick would leave */
  entities: ReadonlyArray<SuggestEntity>;
  /** The same counted on final boards only: what the empty box offers */
  popular: ReadonlyArray<SuggestEntity>;
  /** Names of the season (use-comp-search.ts); null until the box has been used */
  lexicon: Lexicon | null;
  /** The box got the focus: a good moment to build the lexicon */
  onEngage?: () => void;
  /** Trait apiNames already in the Tộc/Hệ filter: not suggested again */
  pickedTraits: ReadonlyArray<string>;
  onPickTrait: (apiName: string) => void;
  /** Comps opened or copied before, newest first: the empty box offers them above the units */
  recent?: ReadonlyArray<RecentComp>;
  onPickRecent?: (id: string) => void;
  className?: string;
}

export interface RecentComp {
  id: string;
  name: string;
  /** Champion whose portrait stands for the comp */
  face?: string;
}

/** One row of the menu, and what stays in the box once it is picked */
interface Suggestion {
  entity: SuggestEntity;
  words: string;
  rest: string;
}

const MAX_CHIPS = 4;
const MAX_ROWS = 7;
const NO_RECENT: ReadonlyArray<RecentComp> = [];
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

/** Small art of a unit, trait, item or augment; a champion gets its cost-colored ring like everywhere else. */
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
  const item = kind === 'augment' ? augmentById.get(id) : itemById.get(id);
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

/** The name with the part the query matched in bold (accents ignored); plain when an alias matched. */
const NameWithMatch: React.FC<{ name: string; query: string }> = ({ name, query }) => {
  const range = matchRange(name, query);
  if (!range) return <>{name}</>;
  return (
    <>
      {name.slice(0, range[0])}
      <mark className="bg-transparent text-[#F5D388]">{name.slice(range[0], range[1])}</mark>
      {name.slice(range[1])}
    </>
  );
};

/** Typing in a field (or an editable area) keeps its own "/"; anywhere else it focuses the search box. */
function typingElsewhere(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

const KIND_LABEL: Record<SuggestKind, () => string> = {
  unit: () => tx('Unit', 'Tướng'),
  trait: () => tx('Trait', 'Tộc/Hệ'),
  item: () => tx('Item', 'Trang bị'),
  augment: () => tx('Augment', 'Lõi'),
};

export function CompSearchCombobox({
  query,
  onQueryChange,
  chips,
  onChipsChange,
  entities,
  popular,
  lexicon,
  onEngage,
  pickedTraits,
  onPickTrait,
  recent = NO_RECENT,
  onPickRecent,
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
  // -1 = automatic: the first suggestion while typing, nothing before (Enter on an empty box picks nothing)
  const [active, setActive] = useState(-1);

  const byKey = useMemo(() => new Map([...popular, ...entities].map((e) => [entityKey(e.kind, e.id), e])), [popular, entities]);
  const exclude = useMemo(
    () => new Set([...chips.map((c) => entityKey(c.kind, c.id)), ...pickedTraits.map((t) => entityKey('trait', t))]),
    [chips, pickedTraits]
  );
  const trimmed = query.trim();
  // Empty box: browse the popular units (or those that go with the chips) instead of matching words
  const browsing = trimmed === '';
  const suggestions = useMemo((): Suggestion[] => {
    const full = chips.length >= MAX_CHIPS;
    if (browsing) return full ? [] : popularSuggestions(popular, { exclude }).map((entity) => ({ entity, words: '', rest: '' }));
    const pool = full ? entities.filter((e) => e.kind === 'trait') : entities;
    const direct = rankSuggestions(pool, query, { exclude, limit: MAX_ROWS });
    if (direct.length > 0 || !lexicon) return direct.map((entity) => ({ entity, words: query, rest: '' }));
    // The text as a whole names nothing: the names read in it, the last one first (that is where the typing is)
    const pickable = new Map(pool.map((e) => [entityKey(e.kind, e.id), e]));
    const rows: Suggestion[] = [];
    for (const need of [...parseCompQuery(query, lexicon).needs].reverse()) {
      const words = query.slice(need.start, need.end);
      for (const { key } of need.concepts) {
        const entity = pickable.get(key.replace(/^emblem:/, 'item:'));
        if (!entity || entity.count === 0 || exclude.has(entityKey(entity.kind, entity.id))) continue;
        if (!rows.some((r) => r.entity === entity)) rows.push({ entity, words, rest: queryWithout(query, need) });
      }
    }
    return rows.slice(0, MAX_ROWS);
  }, [entities, popular, lexicon, query, exclude, chips.length, browsing]);
  // Suggestions only: the old last row "Tìm theo chữ …" repeated what typing already does (owner 15/12/2026: "dư")
  // Rows 0…recentRows-1 are comps (empty box only), the suggestions follow
  const recentRows = browsing && chips.length === 0 && onPickRecent ? recent : NO_RECENT;
  const rowCount = recentRows.length + suggestions.length;
  const open = focused && !dismissed && rowCount > 0;
  const activeIndex = active >= 0 ? Math.min(active, rowCount - 1) : browsing ? -1 : 0;

  // "/" from anywhere on the page (not while typing in another field) jumps into the box
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || typingElsewhere(e.target)) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    setActive(-1);
  };

  const pick = ({ entity, rest }: Suggestion) => {
    if (entity.kind === 'trait') onPickTrait(entity.id);
    else onChipsChange([...chips, { kind: entity.kind, id: entity.id }]);
    onQueryChange(rest);
    setActive(-1);
    // A pick closes the menu (owner 15/12/2026: "chọn 1 cái thì phải đóng select lại"); typing or a click reopens it
    setDismissed(true);
    inputRef.current?.focus();
  };

  const pickRow = (index: number) => {
    if (index >= recentRows.length) {
      pick(suggestions[index - recentRows.length]);
      return;
    }
    setDismissed(true);
    inputRef.current?.blur();
    onPickRecent?.(recentRows[index].id);
  };

  const removeChip = (index: number) => {
    onChipsChange(chips.filter((_, i) => i !== index));
    inputRef.current?.focus();
  };

  const clearAll = () => {
    onQueryChange('');
    onChipsChange([]);
    setActive(-1);
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Vietnamese IMEs (Telex/VNI) confirm with Enter/arrows: never steal those keys mid-composition
    if (e.nativeEvent.isComposing) return;
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive(activeIndex < 0 ? (step > 0 ? 0 : rowCount - 1) : (activeIndex + step + rowCount) % rowCount);
      return;
    }
    if (open && activeIndex >= 0 && (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey && !browsing))) {
      e.preventDefault();
      pickRow(activeIndex);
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
          // A click on the box after a pick (menu closed, field still focused) opens the menu again
          setDismissed(false);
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
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          aria-label={tx('Search comps by unit, trait or item', 'Tìm đội hình theo tướng, tộc hệ hoặc trang bị')}
          autoComplete="off"
          spellCheck={false}
          value={query}
          placeholder={chips.length ? tx('Add…', 'Thêm…') : tx('Unit, trait, item, augment…', 'Tướng, tộc/hệ, đồ, Lõi…')}
          onChange={(e) => changeQuery(e.target.value)}
          onFocus={() => {
            setFocused(true);
            onEngage?.();
          }}
          onBlur={() => {
            setFocused(false);
            setDismissed(false);
          }}
          onKeyDown={onKeyDown}
          className={`flex-1 min-w-[48px] h-full bg-transparent text-[12px] text-[#F3F4F6] placeholder:text-[#848B98] outline-none ${chips.length ? 'pl-1' : 'pl-1.5'}`}
        />
        {!hasContent && !focused && (
          // Shortcut hint for keyboards only (no "/" key to speak of on phones)
          <span className="hidden md:inline-flex shrink-0" aria-hidden>
            <Keycap>/</Keycap>
          </span>
        )}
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
          {recentRows.length > 0 && (
            <li role="presentation" className="px-2 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#848B98]">
              {tx('Viewed lately', 'Vừa xem')}
            </li>
          )}
          {recentRows.map((comp, i) => (
            <li
              key={comp.id}
              id={optionId(i)}
              role="option"
              aria-selected={i === activeIndex}
              onMouseEnter={() => setActive(i)}
              onClick={() => pickRow(i)}
              className={`flex items-center gap-2.5 px-2 py-1.5 rounded-[6px] cursor-pointer ${i === activeIndex ? 'bg-[#232733]' : ''}`}
            >
              {comp.face && <EntityIcon kind="unit" id={comp.face} size={26} label="" />}
              <span className="min-w-0 truncate text-[13px] font-semibold text-[#F3F4F6]">{comp.name}</span>
            </li>
          ))}
          {browsing && suggestions.length > 0 && (
            <li role="presentation" className="px-2 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#848B98]">
              {chips.length ? tx('Often played with', 'Hay đi cùng') : tx('Most played units', 'Tướng hay dùng nhất')}
            </li>
          )}
          {suggestions.map((row, at) => {
            const i = recentRows.length + at;
            const s = row.entity;
            const name = locName(s);
            const cost = s.kind === 'unit' ? champById.get(s.id)?.cost : undefined;
            return (
              <li
                key={entityKey(s.kind, s.id)}
                id={optionId(i)}
                role="option"
                aria-selected={i === activeIndex}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(row)}
                className={`flex items-center gap-2.5 px-2 py-1.5 rounded-[6px] cursor-pointer ${i === activeIndex ? 'bg-[#232733]' : ''}`}
              >
                <EntityIcon kind={s.kind} id={s.id} size={26} label={name} />
                <span className="min-w-0 flex-1 flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-semibold text-[#F3F4F6]">
                    <NameWithMatch name={name} query={row.words} />
                  </span>
                  {cost != null && (
                    // White coin and number on the cost colour, like the champion card and Database (owner 16/12/2026:
                    // the gold coin vanished on a 5-cost's gold pill)
                    <span
                      className="inline-flex items-center gap-1 h-[18px] pl-1 pr-1.5 rounded-[5px] text-[11px] font-mono-num font-bold leading-none shrink-0"
                      style={costFillStyle(cost, '#FFFFFF')}
                    >
                      <TftGoldStackIcon className="w-3 h-3 shrink-0" />
                      {cost}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-right leading-tight">
                  {/* Browsing lists units only (the header says so): no per-row kind label */}
                  {!browsing && (
                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#848B98]">{KIND_LABEL[s.kind]()}</span>
                  )}
                  <span className="block text-[11px] text-[#9CA3AF] font-mono-num">
                    {tx('{n} comps', '{n} đội hình', { n: s.count })}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>,
        document.body
      )}
    </div>
  );
}
