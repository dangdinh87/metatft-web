import { ChampionImage } from './common/ChampionImage';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { costFillStyle, getPlaceTextColor } from '../data/gameData';
import { META_COMPS } from '../data/metaComps';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import type { BoardUnit, MetaComp, StatsRegion } from '../types/tft';
import { fetchMetaComps } from '../utils/apiClient';
import type { PageTab, RankFilter } from './Navbar';
import { useCompLexicon } from './comps/use-comp-search';
import { searchHint } from './comps/comp-search-note';
import { TftGoldCoinIcon, TftGoldStackIcon } from './common/TftIcons';
import { CloseIcon, ExternalLinkIcon, SearchIcon } from './common/ui-icons';
import { openEntityDetail } from './details/detailTypes';
import { openAssistant, preloadAssistantPanel } from './assistant/assistant-events';
import { MetallicTierBadge } from './primitives/MetallicTierBadge';
import { TraitHexCrest } from './primitives/TraitHexCrest';
import { hasObservedSample } from '../lib/observed-stats';
import { MascotAvatar } from './common/mascot';
import { MOD_KEY_LABEL } from '../lib/ui/modifier-key-label';
import { emblemLabHref } from '../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../lib/sets/use-active-set';
import { useInertBackground } from '../lib/ui/use-inert-background';
import { useDebouncedSearch } from '../lib/ui/use-debounced-search';
import { openSitePath } from '../lib/ui/follow-site-link';
import { track } from '../lib/track';
import { isOutsidePage, isPageName } from './palette-pages';
import { searchPalette } from './palette-search';
import { OPEN_COMMAND_PALETTE_EVENT } from './command-palette-events';
import { openPage, useSitePages } from './use-site-pages';

/** What a result is, for the counter: never which one, nor what was typed */
type PickKind = 'page' | 'emblem' | 'comp' | 'unit' | 'item' | 'trait' | 'augment';

/** A pause this long says the words are finished */
const SETTLED_MS = 1500;

export interface CommandPaletteProps {
  region?: StatsRegion;
  rankFilter?: RankFilter;
  onNavigateTab: (tab: PageTab) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  onQuickPlayerSearch?: (riotId: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  region = 'GLOBAL',
  rankFilter = 'AUTO',
  onNavigateTab,
  onOpenInBuilder,
  onQuickPlayerSearch,
}) => {
  const { lang, locale, locName, locDesc, locRole, t } = useLanguage();
  const setNumber = useActiveSetNumber();
  const pages = useSitePages();
  // Its own state, not App's: opening draws this box and nothing behind it (command-palette-events.ts)
  const [open, setOpen] = useState(false);
  const onClose = () => setOpen(false);
  const [query, setQuery] = useState('');
  const [liveComps, setLiveComps] = useState<MetaComp[]>(META_COMPS);
  const inputRef = useRef<HTMLInputElement>(null);
  // Keyboard-highlighted result (APG combobox: focus stays in the input, arrows move this); -1 = none
  const [active, setActive] = useState(-1);
  const listboxId = useId();
  const optionId = (i: number) => `${listboxId}-opt-${i}`;

  useEffect(() => {
    const show = () => setOpen(true);
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, show);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, show);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // The page behind is inert while the palette is open (it is portaled to <body>); on close, focus goes
  // back to whatever opened it (audit 10/12/2026 P2-24: Tab walked into the footer under the overlay)
  useInertBackground(open);
  // Focus the input on open
  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(-1);
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    // Only while open: the closed palette is mounted on every page and must not add a comps request
    if (!open) return;
    let cancelled = false;
    fetchMetaComps({ region, tier: rankFilter, lang })
      .then((res) => {
        if (!cancelled && res?.comps?.length) {
          setLiveComps(res.comps);
        }
      })
      .catch(() => {
        // Keep seeded META_COMPS baseline
      });
    return () => {
      cancelled = true;
    };
  }, [region, rankFilter, lang, open]);

  // The drawn results follow the typing once it pauses (useDebouncedSearch), not every letter
  const resultsQuery = useDebouncedSearch(query);
  const { lexicon, prepare } = useCompLexicon(liveComps, open && query.trim() !== '');
  useEffect(() => {
    if (open) prepare();
  }, [open, prepare]);
  const results = useMemo(() => searchPalette(resultsQuery, liveComps, lexicon, pages), [resultsQuery, liveComps, lexicon, pages]);
  const openEmblemLab = (emblemId: string) => openSitePath(emblemLabHref(locale, setNumber, window.location.search, emblemId));

  // Every result in the order it is drawn: what the arrow keys walk and Enter opens. Shift+Enter on a
  // comp opens it in the Team Builder (the row's icon button, kept out of the tab order).
  const options = useMemo(() => {
    const out: Array<{ kind: PickKind; open: () => void; builder?: () => void }> = [];
    if (results.emblem) out.push({ kind: 'emblem', open: () => openEmblemLab(results.emblem!.apiName) });
    for (const page of results.pages) out.push({ kind: 'page', open: () => openPage(page) });
    for (const c of results.comps) {
      out.push({
        kind: 'comp',
        open: () => openEntityDetail('comp', c.id),
        builder: () => onOpenInBuilder(c.units, lang === 'en' ? c.nameEn || c.name : c.name),
      });
    }
    for (const ch of results.champs) out.push({ kind: 'unit', open: () => openEntityDetail('unit', ch.apiName) });
    for (const it of results.items) out.push({ kind: 'item', open: () => openEntityDetail('item', it.apiName) });
    for (const tr of results.traits) out.push({ kind: 'trait', open: () => openEntityDetail('trait', tr.apiName) });
    for (const a of results.augments) out.push({ kind: 'augment', open: () => openEntityDetail('augment', a.apiName) });
    for (let i = 0; i < results.wisps.length; i++) out.push({ kind: 'item', open: () => onNavigateTab('database') });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- openEmblemLab reads the locale and set of this render
  }, [results, lang, locale, setNumber, onOpenInBuilder, onNavigateTab]);

  // How often this box is used, and how often it has no answer: once each per opening
  const counted = useRef({ search: false, empty: false });
  const pick = (kind: PickKind, openIt: () => void) => {
    if (query.trim()) {
      if (!counted.current.search) track('site_search');
      counted.current.search = true;
      track('site_search_pick', { action: kind });
    }
    openIt();
    onClose();
  };

  useEffect(() => {
    if (open) counted.current = { search: false, empty: false };
  }, [open]);
  const answered = results.hasAny;
  useEffect(() => {
    if (!open || !lexicon || resultsQuery.trim().length < 2 || resultsQuery.includes('#')) return;
    const timer = window.setTimeout(() => {
      if (!counted.current.search) track('site_search');
      counted.current.search = true;
      if (!answered && !counted.current.empty) {
        track('site_search_empty');
        counted.current.empty = true;
      }
    }, SETTLED_MS);
    return () => window.clearTimeout(timer);
  }, [open, lexicon, resultsQuery, answered]);

  // Fresh live comps reshuffle the rows: drop the highlight rather than let it point at another result
  useEffect(() => setActive(-1), [liveComps]);

  // Keep the highlighted row in view
  useEffect(() => {
    if (active < 0) return;
    document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- optionId is derived from the stable useId value
  }, [active]);

  if (!open) return null;

  // Option attributes, numbered in drawing order (must match `options`)
  let cursor = 0;
  const nextOption = () => {
    const i = cursor++;
    return {
      props: {
        id: optionId(i),
        role: 'option' as const,
        'aria-selected': i === active,
        // Results are reached with the arrow keys from the input, not with Tab
        tabIndex: -1,
        onMouseMove: () => {
          if (active !== i) setActive(i);
        },
      },
      activeClass: i === active ? 'bg-[#1F222B]' : '',
    };
  };

  const trimmedQuery = query.trim();
  const hint = trimmedQuery ? searchHint(results.needs, results.counter) : null;
  const looksLikeRiotId = trimmedQuery.includes('#') && trimmedQuery.length >= 4;

  /** Hands the reader over to the assistant (the typed query becomes the draft question). */
  const askAssistantRow = (draft: string) => (
    <div className="p-2">
      <button
        type="button"
        onPointerEnter={preloadAssistantPanel}
        onFocus={preloadAssistantPanel}
        onClick={() => {
          onClose();
          openAssistant(draft);
        }}
        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer transition-colors"
      >
        <MascotAvatar size={22} className="-my-0.5" />
        <span className="min-w-0 flex-1 text-xs font-semibold text-[#F3F4F6] truncate">
          {draft
            ? tx('Ask Choncc: "{query}"', 'Hỏi Choncc: "{query}"', { query: draft })
            : tx('Ask Choncc', 'Hỏi Choncc')}
        </span>
        <kbd className="max-sm:hidden font-sans text-[10px] text-[#848B98] shrink-0">{MOD_KEY_LABEL} J</kbd>
      </button>
    </div>
  );

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-start justify-center pt-16 px-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tx('Search', 'Tìm kiếm')}
        className="w-full max-w-2xl bg-[#181B22] rounded-[10px] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3 bg-[#111318]">
          <SearchIcon className="w-4 h-4 text-[#848B98] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(-1);
            }}
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? optionId(active) : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                if (options.length === 0) return;
                e.preventDefault();
                const down = e.key === 'ArrowDown';
                setActive((cur) => (down ? (cur + 1) % options.length : cur <= 0 ? options.length - 1 : cur - 1));
                return;
              }
              if (e.key === 'Enter' && active >= 0 && options[active]) {
                e.preventDefault();
                const opt = options[active];
                pick(opt.kind, e.shiftKey && opt.builder ? opt.builder : opt.open);
                return;
              }
              if (e.key === 'Enter' && looksLikeRiotId && onQuickPlayerSearch) {
                onQuickPlayerSearch(trimmedQuery);
                onClose();
                return;
              }
              if (e.key === 'Enter' && trimmedQuery) {
                // Enter right after a keystroke: answer the text in the box, not the list still debouncing
                const top = query === resultsQuery ? results : searchPalette(query, liveComps, lexicon, pages);
                const named = top.pages.find((p) => isPageName(p, query));
                if (top.emblem) pick('emblem', () => openEmblemLab(top.emblem!.apiName));
                else if (named) pick('page', () => openPage(named));
                else if (top.comps[0]) pick('comp', () => openEntityDetail('comp', top.comps[0].id));
                else if (top.champs[0]) pick('unit', () => openEntityDetail('unit', top.champs[0].apiName));
                else if (top.items[0]) pick('item', () => openEntityDetail('item', top.items[0].apiName));
                else if (top.traits[0]) pick('trait', () => openEntityDetail('trait', top.traits[0].apiName));
                else if (top.augments[0]) pick('augment', () => openEntityDetail('augment', top.augments[0].apiName));
                else if (top.pages[0]) pick('page', () => openPage(top.pages[0]));
              }
            }}
            placeholder={t('cmd.placeholder')}
            aria-label={tx('Search champions, items, comps or a Riot ID', 'Tìm tướng, trang bị, đội hình hoặc Riot ID')}
            className="flex-1 bg-transparent text-sm text-[#F8FAFC] placeholder:text-[#848B98] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={tx('Close', 'Đóng')}
            className="p-1 text-[#94A3B8] hover:text-white cursor-pointer shrink-0 whitespace-nowrap"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto pb-3 scroll-py-3 overscroll-contain">
          {/* Direct Riot ID Lookup Action */}
          {looksLikeRiotId && onQuickPlayerSearch && (
            <div className="p-2 bg-[#14161C]">
              <button
                type="button"
                onClick={() => {
                  onQuickPlayerSearch(trimmedQuery);
                  onClose();
                }}
                className="w-full flex items-center px-2.5 py-2 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-left cursor-pointer"
              >
                <span className="min-w-0 text-xs font-bold text-[#F5D388] truncate">
                  {tx('Look up "{query}"', 'Tra cứu "{query}"', { query: trimmedQuery })}
                </span>
              </button>
            </div>
          )}

          {!trimmedQuery && (
            <nav aria-label={t('cmd.quickNav')} className="flex flex-wrap gap-1 px-2 pt-2">
              {pages.filter((p) => p.quick).map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => pick('page', () => openPage(page))}
                  className="px-2.5 py-1.5 rounded-[6px] text-xs font-semibold text-[#9CA3AF] hover:text-white hover:bg-[#1F222B] transition-colors cursor-pointer"
                >
                  {page.title}
                </button>
              ))}
            </nav>
          )}

          {/* Result count for screen readers (the list itself changes silently as you type) */}
          {trimmedQuery && !looksLikeRiotId && (
            <span className="sr-only" role="status" aria-live="polite">
              {tx('{n} results', '{n} kết quả', { n: options.length })}
            </span>
          )}
          {hint && <p className="px-4 pt-3 text-[12px] text-[#9CA3AF]">{hint}</p>}
          {/* Results: one listbox (sections are groups), driven by the input's arrow keys */}
          <div id={listboxId} role="listbox" aria-label={tx('Results', 'Kết quả')}>
          {(results.emblem || results.pages.length > 0) && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-pages`}>
              <div id={`${listboxId}-g-pages`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {tx('Pages', 'Trang')}
              </div>
              {results.emblem && (() => {
                const emblem = results.emblem;
                const opt = nextOption();
                return (
                  <button
                    type="button"
                    {...opt.props}
                    onClick={() => pick('emblem', () => openEmblemLab(emblem.apiName))}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                  >
                    <img src={emblem.icon} alt="" className="w-7 h-7 rounded-[3px] object-cover shrink-0" />
                    <span className="min-w-0 truncate text-xs font-bold text-[#F8FAFC]">
                      {tx('Comps for {name}', 'Đội hợp {name}', { name: locName(emblem) })}
                    </span>
                  </button>
                );
              })()}
              {results.pages.map((page) => {
                const opt = nextOption();
                return (
                  <button
                    key={page.id}
                    type="button"
                    {...opt.props}
                    onClick={() => pick('page', () => openPage(page))}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                  >
                    <span className="min-w-0 truncate text-xs font-bold text-[#F8FAFC]">{page.title}</span>
                    {page.within && <span className="shrink-0 text-[11px] text-[#94A3B8]">{page.within}</span>}
                    {isOutsidePage(page) && <ExternalLinkIcon className="ml-auto h-3.5 w-3.5 shrink-0 text-[#848B98]" />}
                  </button>
                );
              })}
            </div>
          )}

          {results.comps.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-comps`}>
              <div id={`${listboxId}-g-comps`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionComps')}
              </div>
              {results.comps.map((comp) => {
                const compTitle = lang === 'en' ? comp.nameEn || comp.name : comp.name;
                const compSub = lang === 'en' ? comp.subtitleEn || comp.subtitle : comp.subtitle;
                const opt = nextOption();
                return (
                  // The row is a button (it was a clickable div); the Team Builder icon sits beside it,
                  // reachable by mouse, or Shift+Enter from the input
                  <div
                    key={comp.id}
                    className={`w-full flex items-center gap-1 rounded-[6px] hover:bg-[#1F222B] ${opt.activeClass}`}
                  >
                    <button
                      type="button"
                      {...opt.props}
                      aria-keyshortcuts="Shift+Enter"
                      onClick={() => pick('comp', () => openEntityDetail('comp', comp.id))}
                      className="min-w-0 flex-1 flex items-center justify-between gap-3 pl-2.5 py-1.5 text-left cursor-pointer outline-none"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <MetallicTierBadge tier={comp.tier} size="sm" />
                        <span className="min-w-0">
                          <span className="block text-xs font-bold text-[#F8FAFC] truncate">{compTitle}</span>
                          <span className="block text-[11px] text-[#94A3B8] truncate">{compSub}</span>
                        </span>
                      </span>
                      {hasObservedSample(comp) && (
                        <span
                          className="text-xs font-mono-num font-bold shrink-0"
                          style={{ color: getPlaceTextColor(comp.avgPlace) }}
                        >
                          {comp.avgPlace.toFixed(2)}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-hidden="true"
                      title={t('comps.action.openBuilder')}
                      onClick={() => pick('comp', () => onOpenInBuilder(comp.units, compTitle))}
                      className="w-6 h-6 mr-1.5 rounded-[6px] text-[#848B98] hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <ExternalLinkIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {results.champs.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-champs`}>
              <div id={`${listboxId}-g-champs`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionChamps')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {results.champs.map((ch) => {
                  const chName = locName(ch);
                  const chTraits =
                    lang === 'en' && ch.traitsEn?.length ? ch.traitsEn : ch.traits;
                  const opt = nextOption();
                  return (
                    <button
                      key={ch.apiName}
                      type="button"
                      {...opt.props}
                      onClick={() => pick('unit', () => openEntityDetail('unit', ch.apiName))}
                      className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                    >
                      <ChampionImage
                        championId={ch.apiName}
                        kind="portrait"
                        alt={chName}
                        className="w-8 h-8 rounded-[4px] object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F8FAFC] truncate flex items-center gap-1.5">
                          <span className="truncate">{chName}</span>
                          <span
                            className="inline-flex items-center gap-1 h-[18px] pl-1 pr-1.5 rounded-[5px] text-[11px] font-mono-num font-bold leading-none shrink-0"
                            style={costFillStyle(ch.cost, '#FFFFFF')}
                          >
                            <TftGoldStackIcon className="w-3 h-3 shrink-0" />
                            {ch.cost}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">
                          {locRole(ch)} · {chTraits.join(' / ')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {results.items.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-items`}>
              <div id={`${listboxId}-g-items`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionItems')}
              </div>
              {results.items.map((it) => {
                const itName = locName(it);
                const itDesc = locDesc(it);
                const opt = nextOption();
                return (
                  <button
                    key={it.apiName}
                    type="button"
                    {...opt.props}
                    onClick={() => pick('item', () => openEntityDetail('item', it.apiName))}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                  >
                    <img
                      src={it.icon}
                      alt={itName}
                      className="w-7 h-7 rounded-[3px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F8FAFC] truncate">{itName}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">{itDesc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {results.traits.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-traits`}>
              <div id={`${listboxId}-g-traits`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('db.sub.traits')}
              </div>
              {results.traits.map((tr) => {
                const trName = locName(tr);
                const trDesc = locDesc(tr);
                const opt = nextOption();
                return (
                  <button
                    key={tr.apiName}
                    type="button"
                    {...opt.props}
                    onClick={() => pick('trait', () => openEntityDetail('trait', tr.apiName))}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                  >
                    <TraitHexCrest icon={tr.icon} label={trName} size={26} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F8FAFC] truncate">{trName}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">{trDesc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {results.augments.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-augments`}>
              <div id={`${listboxId}-g-augments`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('db.sub.augments')}
              </div>
              {results.augments.map((aug) => {
                const augName = locName(aug);
                const augDesc = locDesc(aug);
                const opt = nextOption();
                return (
                  <button
                    key={aug.apiName}
                    type="button"
                    {...opt.props}
                    onClick={() => pick('augment', () => openEntityDetail('augment', aug.apiName))}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                  >
                    <img
                      src={aug.icon}
                      alt={augName}
                      className="w-7 h-7 rounded-[3px] object-cover shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-[#F8FAFC] truncate">{augName}</div>
                      <div className="text-[11px] text-[#94A3B8] truncate">{augDesc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {results.wisps.length > 0 && (
            <div className="p-2" role="group" aria-labelledby={`${listboxId}-g-wisps`}>
              <div id={`${listboxId}-g-wisps`} className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionWisps')}
              </div>
              {results.wisps.map((w) => {
                const opt = nextOption();
                return (
                <button
                  key={w.apiName}
                  type="button"
                  {...opt.props}
                  onClick={() => pick('item', () => onNavigateTab('database'))}
                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer outline-none ${opt.activeClass}`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#F8FAFC] truncate">{locName(w)}</div>
                    <div className="text-[11px] text-[#94A3B8] truncate">{locDesc(w)}</div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono-num font-semibold text-[#D4A853] shrink-0">
                    <TftGoldCoinIcon className="w-3 h-3 shrink-0" />
                    {tx('{cost}g', '{cost}v', { cost: w.cost })}
                  </span>
                </button>
                );
              })}
            </div>
          )}
          </div>

          {trimmedQuery && !results.hasAny && !hint && !looksLikeRiotId && (
            <div className="p-6 text-center text-xs text-[#94A3B8]">{t('cmd.noResults')}</div>
          )}

          {/* Last option: hand the query to the assistant (or just open it) */}
          {!looksLikeRiotId && askAssistantRow(trimmedQuery)}
        </div>

      </div>
    </div>,
    document.body
  );
};
