import { ChampionImage } from './common/ChampionImage';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  champById,
  getPlaceTextColor,
  playableChampions,
  tftData,
  costFillStyle,
} from '../data/gameData';
import { META_COMPS } from '../data/metaComps';
import { supportsEmblemLab } from '../data/set19-verified-rules';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { entityMatchesSearch, normalizeSearch } from '../lib/tft-aliases';
import type { BoardUnit, MetaComp, StatsRegion } from '../types/tft';
import { fetchMetaComps } from '../utils/apiClient';
import type { PageTab, RankFilter } from './Navbar';
import { TftGoldCoinIcon, TftGoldStackIcon } from './common/TftIcons';
import { CloseIcon, ExternalLinkIcon, SearchIcon } from './common/ui-icons';
import { openEntityDetail } from './details/detailTypes';
import { openAssistant, preloadAssistantPanel } from './assistant/assistant-events';
import { MetallicTierBadge } from './primitives/MetallicTierBadge';
import { TraitHexCrest } from './primitives/TraitHexCrest';
import { hasObservedSample } from '../lib/observed-stats';
import { MascotAvatar } from './common/mascot';
import { MOD_KEY_LABEL } from '../lib/ui/modifier-key-label';
import { EMBLEM_LAB_NAV_LABEL } from '../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../lib/sets/use-active-set';
import { useInertBackground } from '../lib/ui/use-inert-background';
import { useDebouncedSearch } from '../lib/ui/use-debounced-search';

/**
 * Palette results for one query over the bundled data + live comps. A plain function so the Enter key
 * can run it on the very latest text while the drawn list still waits out the typing debounce.
 */
function searchPalette(query: string, liveComps: ReadonlyArray<MetaComp>) {
  const q = query.trim().toLowerCase();
  // Accent-free + abbreviation matching ("vo cuc", "ie", "j4") on top of the substring checks
  const nq = normalizeSearch(query);
  // 1–3 letter queries ("ie", "bt", "j4") would substring-match half the dataset, so they only
  // match whole words / known abbreviations; longer queries also match anywhere in names and text.
  const short = nq.length > 0 && nq.length <= 3;
  const hit = (text?: string | null): boolean => !short && Boolean(text && text.toLowerCase().includes(q));
  // A 2–3 letter query that starts no name in a section may sit inside one ("um" → Braum, Amumu; owner
  // 14/12/2026). Only as a fallback, so "an" keeps its word-start hits instead of half the dataset.
  const inside = (e: { name: string; nameEn?: string }): boolean =>
    nq.length >= 2 && (normalizeSearch(e.name).includes(nq) || normalizeSearch(e.nameEn ?? '').includes(nq));
  const orInside = <T extends { name: string; nameEn?: string }>(hits: T[], pool: readonly T[]): T[] =>
    short && hits.length === 0 ? pool.filter(inside) : hits;

  const compHits = liveComps
    .filter((c) => {
      if (!q) return true;
      if (q.includes('ít tranh') || q.includes('it tranh') || q.includes('uncontested')) {
        return c.contested === 'Thấp';
      }
      if (q.includes('fast 9')) return c.playstyle === 'Fast 9';
      if (q.includes('reroll') || q.includes('slow roll')) {
        return c.playstyle.startsWith('Slow Roll');
      }
      const unitNamesMatch = c.units.some((u) => {
        const ch = champById.get(u.champId);
        if (!ch) return false;
        return (
          hit(ch.name) ||
          hit(ch.nameEn) ||
          entityMatchesSearch(ch, nq)
        );
      });
      return (
        hit(c.name) ||
        hit(c.nameEn) ||
        hit(c.subtitle) ||
        hit(c.subtitleEn) ||
        hit(c.playstyle) ||
        c.tags.some((tg) => hit(tg)) ||
        unitNamesMatch
      );
    });
  // Same fallback for comps: the ones that play a unit whose name holds the letters ("um" → Braum comps)
  const comps = (
    short && compHits.length === 0
      ? liveComps.filter((c) => c.units.some((u) => {
          const ch = champById.get(u.champId);
          return ch ? inside(ch) : false;
        }))
      : compHits
  ).slice(0, 5);

  const champHits = playableChampions
    .filter(
      (c) =>
        !q ||
        hit(c.name) ||
        hit(c.nameEn) ||
        entityMatchesSearch(c, nq) ||
        c.traits.some((tr) => hit(tr)) ||
        Boolean(c.traitsEn && c.traitsEn.some((tr) => hit(tr))) ||
        hit(c.roleLabel) ||
        hit(c.roleLabelEn) ||
        hit(c.ability.name) ||
        hit(c.ability.nameEn)
    )
  const champs = orInside(champHits, playableChampions).slice(0, 6);

  const itemHits = tftData.items
    .filter(
      (i) =>
        !q ||
        hit(i.name) ||
        hit(i.nameEn) ||
        entityMatchesSearch(i, nq) ||
        hit(i.desc) ||
        hit(i.descEn) ||
        hit(i.emblemTraitName) ||
        hit(i.emblemTraitNameEn)
    )
  const items = orInside(itemHits, tftData.items).slice(0, 5);

  const traits = q
    ? orInside(
        tftData.traits.filter(
          (tr) =>
            hit(tr.name) ||
            hit(tr.nameEn) ||
            entityMatchesSearch(tr, nq) ||
            hit(tr.desc) ||
            hit(tr.descEn)
        ),
        tftData.traits
      ).slice(0, 4)
    : [];

  const augments = q
    ? orInside(
        tftData.augments.filter(
          (a) =>
            hit(a.name) ||
            hit(a.nameEn) ||
            entityMatchesSearch(a, nq) ||
            hit(a.desc) ||
            hit(a.descEn)
        ),
        tftData.augments
      ).slice(0, 4)
    : [];

  const wisps = q
    ? (tftData.wisps || [])
        .filter(
          (w) =>
            w.name.toLowerCase().includes(q) ||
            Boolean(w.nameEn && w.nameEn.toLowerCase().includes(q)) ||
            w.desc.toLowerCase().includes(q) ||
            Boolean(w.descEn && w.descEn.toLowerCase().includes(q))
        )
        .slice(0, 4)
    : [];

  const hasAny =
    comps.length > 0 ||
    champs.length > 0 ||
    items.length > 0 ||
    traits.length > 0 ||
    augments.length > 0 ||
    wisps.length > 0;

  return { comps, champs, items, traits, augments, wisps, hasAny };
}

export interface CommandPaletteProps {
  open: boolean;
  region?: StatsRegion;
  rankFilter?: RankFilter;
  onClose: () => void;
  onNavigateTab: (tab: PageTab) => void;
  onOpenInBuilder: (units: BoardUnit[], title?: string) => void;
  onQuickPlayerSearch?: (riotId: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  region = 'GLOBAL',
  rankFilter = 'AUTO',
  onClose,
  onNavigateTab,
  onOpenInBuilder,
  onQuickPlayerSearch,
}) => {
  const { lang, locale, locName, locDesc, locRole, t } = useLanguage();
  const emblemLabAvailable = supportsEmblemLab(useActiveSetNumber());
  const [query, setQuery] = useState('');
  const [liveComps, setLiveComps] = useState<MetaComp[]>(META_COMPS);
  const inputRef = useRef<HTMLInputElement>(null);
  // Keyboard-highlighted result (APG combobox: focus stays in the input, arrows move this); -1 = none
  const [active, setActive] = useState(-1);
  const listboxId = useId();
  const optionId = (i: number) => `${listboxId}-opt-${i}`;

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
  const results = useMemo(() => searchPalette(resultsQuery, liveComps), [resultsQuery, liveComps]);

  // Every result in the order it is drawn: what the arrow keys walk and Enter opens. Shift+Enter on a
  // comp opens it in the Team Builder (the row's icon button, kept out of the tab order).
  const options = useMemo(() => {
    const out: Array<{ open: () => void; builder?: () => void }> = [];
    for (const c of results.comps) {
      out.push({
        open: () => openEntityDetail('comp', c.id),
        builder: () => onOpenInBuilder(c.units, lang === 'en' ? c.nameEn || c.name : c.name),
      });
    }
    for (const ch of results.champs) out.push({ open: () => openEntityDetail('unit', ch.apiName) });
    for (const it of results.items) out.push({ open: () => openEntityDetail('item', it.apiName) });
    for (const tr of results.traits) out.push({ open: () => openEntityDetail('trait', tr.apiName) });
    for (const a of results.augments) out.push({ open: () => openEntityDetail('augment', a.apiName) });
    for (let i = 0; i < results.wisps.length; i++) out.push({ open: () => onNavigateTab('database') });
    return out;
  }, [results, lang, onOpenInBuilder, onNavigateTab]);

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
  const looksLikeRiotId = trimmedQuery.includes('#') && trimmedQuery.length >= 4;

  const quickNavLinks: Array<{ tab: PageTab; title: string }> = [
    { tab: 'explorer', title: tx('Stats', 'Thống kê') },
    { tab: 'builder', title: tx('Team Builder', 'Xếp bài') },
    ...(emblemLabAvailable ? [{ tab: 'emblemLab', title: EMBLEM_LAB_NAV_LABEL[locale] } as const] : []),
    { tab: 'database', title: tx('Database', 'Dữ liệu') },
  ];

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
        <kbd className="font-sans text-[10px] text-[#848B98] shrink-0">{MOD_KEY_LABEL} J</kbd>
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
                (e.shiftKey && opt.builder ? opt.builder : opt.open)();
                onClose();
                return;
              }
              if (e.key === 'Enter') {
                if (looksLikeRiotId && onQuickPlayerSearch) {
                  onQuickPlayerSearch(trimmedQuery);
                  onClose();
                  return;
                }
                if (trimmedQuery) {
                  // Enter right after a keystroke: answer the text in the box, not the list still debouncing
                  const top = query === resultsQuery ? results : searchPalette(query, liveComps);
                  if (top.comps[0]) {
                    openEntityDetail('comp', top.comps[0].id);
                    onClose();
                  } else if (top.champs[0]) {
                    openEntityDetail('unit', top.champs[0].apiName);
                    onClose();
                  } else if (top.items[0]) {
                    openEntityDetail('item', top.items[0].apiName);
                    onClose();
                  } else if (top.traits[0]) {
                    openEntityDetail('trait', top.traits[0].apiName);
                    onClose();
                  } else if (top.augments[0]) {
                    openEntityDetail('augment', top.augments[0].apiName);
                    onClose();
                  }
                }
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
              {quickNavLinks.map(({ tab, title }) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    onNavigateTab(tab);
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-[6px] text-xs font-semibold text-[#9CA3AF] hover:text-white hover:bg-[#1F222B] transition-colors cursor-pointer"
                >
                  {title}
                </button>
              ))}
            </nav>
          )}

          {/* Result count for screen readers (the list itself changes silently as you type) */}
          {trimmedQuery && (
            <span className="sr-only" role="status" aria-live="polite">
              {tx('{n} results', '{n} kết quả', { n: options.length })}
            </span>
          )}
          {/* Results: one listbox (sections are groups), driven by the input's arrow keys */}
          <div id={listboxId} role="listbox" aria-label={tx('Results', 'Kết quả')}>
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
                      onClick={() => {
                        openEntityDetail('comp', comp.id);
                        onClose();
                      }}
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
                      onClick={() => {
                        onOpenInBuilder(comp.units, compTitle);
                        onClose();
                      }}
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
                      onClick={() => {
                        openEntityDetail('unit', ch.apiName);
                        onClose();
                      }}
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
                    onClick={() => {
                      openEntityDetail('item', it.apiName);
                      onClose();
                    }}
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
                    onClick={() => {
                      openEntityDetail('trait', tr.apiName);
                      onClose();
                    }}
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
                    onClick={() => {
                      openEntityDetail('augment', aug.apiName);
                      onClose();
                    }}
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
                  onClick={() => {
                    onNavigateTab('database');
                    onClose();
                  }}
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

          {trimmedQuery && !results.hasAny && !looksLikeRiotId && (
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
