import { ChampionImage } from './common/ChampionImage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { champById, getPlaceTextColor, playableChampions, tftData } from '../data/gameData';
import { META_COMPS } from '../data/metaComps';
import { useLanguage } from '../lib/i18n/LanguageContext';
import { tx } from '../lib/i18n/tx';
import { entityMatchesSearch, normalizeSearch } from '../lib/tft-aliases';
import type { BoardUnit, MetaComp, StatsRegion } from '../types/tft';
import { fetchMetaComps } from '../utils/apiClient';
import { calculateBoardGoldCost } from '../utils/tftGold';
import type { PageTab, RankFilter } from './Navbar';
import { getExactCostPalette } from './common/ChampPortrait';
import { TftGoldCoinIcon } from './common/TftIcons';
import { ChevronIcon, CloseIcon, ExternalLinkIcon, SearchIcon } from './common/ui-icons';
import { openEntityDetail } from './details/detailTypes';
import { openAssistant, preloadAssistantPanel } from './assistant/assistant-events';
import { MetallicTierBadge } from './primitives/MetallicTierBadge';
import { hasObservedSample } from '../lib/observed-stats';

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
  const { lang, locName, locDesc, locRole, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [liveComps, setLiveComps] = useState<MetaComp[]>(META_COMPS);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus the input on open; give focus back to whatever opened the palette when it closes
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setQuery('');
    const t = window.setTimeout(() => inputRef.current?.focus(), 30);
    return () => {
      window.clearTimeout(t);
      if (opener?.isConnected) opener.focus();
    };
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

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Accent-free + abbreviation matching ("vo cuc", "ie", "j4") on top of the substring checks
    const nq = normalizeSearch(query);
    // 1–3 letter queries ("ie", "bt", "j4") would substring-match half the dataset, so they only
    // match whole words / known abbreviations; longer queries also match anywhere in names and text.
    const short = nq.length > 0 && nq.length <= 3;
    const hit = (text?: string | null): boolean => !short && Boolean(text && text.toLowerCase().includes(q));

    const comps = liveComps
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
      })
      .slice(0, 5);

    const champs = playableChampions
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
      .slice(0, 6);

    const items = tftData.items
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
      .slice(0, 5);

    const traits = q
      ? tftData.traits
          .filter(
            (tr) =>
              hit(tr.name) ||
              hit(tr.nameEn) ||
              entityMatchesSearch(tr, nq) ||
              hit(tr.desc) ||
              hit(tr.descEn)
          )
          .slice(0, 4)
      : [];

    const augments = q
      ? tftData.augments
          .filter(
            (a) =>
              hit(a.name) ||
              hit(a.nameEn) ||
              entityMatchesSearch(a, nq) ||
              hit(a.desc) ||
              hit(a.descEn)
          )
          .slice(0, 4)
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
  }, [query, liveComps]);

  if (!open) return null;

  const trimmedQuery = query.trim();
  const looksLikeRiotId = trimmedQuery.includes('#') && trimmedQuery.length >= 4;

  const quickNavCards: Array<{ tab: PageTab; title: string; sub: string }> = [
    {
      tab: 'explorer',
      title: tx('Stats explorer', 'Thống kê'),
      sub: tx('Unit & item stats', 'Thống kê tướng & đồ'),
    },
    {
      tab: 'builder',
      title: tx('4×7 Team Builder', 'Xếp bài 4×7'),
      sub: tx('Planner Code & OG Card', 'Mã đội hình & Ảnh OG'),
    },
    {
      tab: 'database',
      title: tx('Database', 'Dữ liệu'),
      sub: tx('10×10 recipe table', 'Bảng ghép đồ 10×10'),
    },
    {
      tab: 'tools',
      title: tx('Tools', 'Công cụ'),
      sub: tx('Spot & augment coach', 'Phân tích thế trận & Lõi'),
    },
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
        <img src="/metatft-ai-icon.svg" alt="" width={18} height={18} className="size-[18px] shrink-0" />
        <span className="min-w-0 flex-1 text-xs font-semibold text-[#F3F4F6] truncate">
          {draft
            ? tx('Ask the assistant: "{query}"', 'Hỏi trợ lý: "{query}"', { query: draft })
            : tx('Ask the MetaTFT assistant', 'Hỏi trợ lý MetaTFT')}
        </span>
        <kbd className="font-sans text-[10px] text-[#848B98] shrink-0">Ctrl/⌘ J</kbd>
      </button>
    </div>
  );

  return (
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
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (looksLikeRiotId && onQuickPlayerSearch) {
                  onQuickPlayerSearch(trimmedQuery);
                  onClose();
                  return;
                }
                if (trimmedQuery) {
                  if (results.comps[0]) {
                    openEntityDetail('comp', results.comps[0].id);
                    onClose();
                  } else if (results.champs[0]) {
                    openEntityDetail('unit', results.champs[0].apiName);
                    onClose();
                  } else if (results.items[0]) {
                    openEntityDetail('item', results.items[0].apiName);
                    onClose();
                  } else if (results.traits[0]) {
                    openEntityDetail('trait', results.traits[0].apiName);
                    onClose();
                  } else if (results.augments[0]) {
                    openEntityDetail('augment', results.augments[0].apiName);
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
                className="w-full flex items-center justify-between gap-3 px-3 py-2 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-left cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#F5D388] truncate">
                    {tx('Lookup Summoner "{query}"', 'Tra cứu Hồ sơ kỳ thủ "{query}"', { query: trimmedQuery })}
                  </div>
                  <div className="text-[11px] text-[#94A3B8]">
                    {tx('Press Enter to inspect live ranked match history', 'Nhấn Enter để mở lịch sử đấu xếp hạng trực tiếp')}
                  </div>
                </div>
                <ChevronIcon direction="right" className="w-4 h-4 text-[#848B98] shrink-0" />
              </button>
            </div>
          )}

          {!trimmedQuery && (
            <div className="p-3">
              <div className="text-[10px] font-bold text-[#848B98] px-1 mb-2">
                {t('cmd.quickNav')}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {quickNavCards.map(({ tab, title, sub }) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      onNavigateTab(tab);
                      onClose();
                    }}
                    className="px-2 py-2 rounded-[6px] bg-[#111318] hover:bg-[#1F222B] text-left whitespace-normal transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-bold text-[#F8FAFC] leading-snug">{title}</div>
                    <div className="text-[10px] text-[#94A3B8] mt-0.5 leading-snug">{sub}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {results.comps.length > 0 && (
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionComps')}
              </div>
              {results.comps.map((comp) => {
                const compTitle = lang === 'en' ? comp.nameEn || comp.name : comp.name;
                const compSub = lang === 'en' ? comp.subtitleEn || comp.subtitle : comp.subtitle;
                const compGold = calculateBoardGoldCost(comp.units);
                return (
                  <div
                    key={comp.id}
                    onClick={() => {
                      openEntityDetail('comp', comp.id);
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MetallicTierBadge tier={comp.tier} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F8FAFC] truncate flex items-center gap-1.5">
                          <span className="truncate">{compTitle}</span>
                          <span className="pill-tft-gold inline-flex items-center gap-0.5 px-1 py-[1px] rounded-[2px] text-[9px] font-mono-num font-bold whitespace-nowrap shrink-0">
                            <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
                            {compGold}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate">{compSub}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {hasObservedSample(comp) && (
                        <span
                          className="text-xs font-mono-num font-bold"
                          style={{ color: getPlaceTextColor(comp.avgPlace) }}
                        >
                          {comp.avgPlace.toFixed(2)}
                        </span>
                      )}
                      <button
                        type="button"
                        title={t('comps.action.openBuilder')}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenInBuilder(comp.units, compTitle);
                          onClose();
                        }}
                        className="w-6 h-6 rounded-[6px] bg-[#1F222B] hover:bg-[#262A34] text-[#9CA3AF] hover:text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <ExternalLinkIcon className="w-3 h-3" />
                      </button>
                      <ChevronIcon direction="right" className="w-3.5 h-3.5 text-[#848B98]" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {results.champs.length > 0 && (
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionChamps')}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                {results.champs.map((ch) => {
                  const chName = locName(ch);
                  const chTraits =
                    lang === 'en' && ch.traitsEn?.length ? ch.traitsEn : ch.traits;
                  return (
                    <button
                      key={ch.apiName}
                      type="button"
                      onClick={() => {
                        openEntityDetail('unit', ch.apiName);
                        onClose();
                      }}
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
                    >
                      <ChampionImage
                        championId={ch.apiName}
                        kind="portrait"
                        alt={chName}
                        className="w-8 h-8 rounded-[3px] object-cover shrink-0"
                        style={{ border: `1.5px solid ${getExactCostPalette(ch.cost).border}` }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#F8FAFC] truncate flex items-center gap-1.5">
                          <span className="truncate">{chName}</span>
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-mono-num font-bold text-[#FDE047] shrink-0">
                            <TftGoldCoinIcon className="w-2.5 h-2.5 shrink-0" />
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
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionItems')}
              </div>
              {results.items.map((it) => {
                const itName = locName(it);
                const itDesc = locDesc(it);
                return (
                  <button
                    key={it.apiName}
                    type="button"
                    onClick={() => {
                      openEntityDetail('item', it.apiName);
                      onClose();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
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
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('db.sub.traits')}
              </div>
              {results.traits.map((tr) => {
                const trName = locName(tr);
                const trDesc = locDesc(tr);
                return (
                  <button
                    key={tr.apiName}
                    type="button"
                    onClick={() => {
                      openEntityDetail('trait', tr.apiName);
                      onClose();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
                  >
                    <div className="w-7 h-7 hex-badge-clip bg-[#111318] flex items-center justify-center shrink-0">
                      {tr.icon ? (
                        <img
                          src={tr.icon}
                          alt={trName}
                          className="w-4 h-4 object-contain brightness-125"
                        />
                      ) : (
                        <span className="text-[10px] font-medium text-[#9CA3AF]">
                          {trName.charAt(0)}
                        </span>
                      )}
                    </div>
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
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('db.sub.augments')}
              </div>
              {results.augments.map((aug) => {
                const augName = locName(aug);
                const augDesc = locDesc(aug);
                return (
                  <button
                    key={aug.apiName}
                    type="button"
                    onClick={() => {
                      openEntityDetail('augment', aug.apiName);
                      onClose();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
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
            <div className="p-2">
              <div className="text-[10px] font-bold text-[#848B98] px-2 py-1">
                {t('cmd.sectionWisps')}
              </div>
              {results.wisps.map((w) => (
                <button
                  key={w.apiName}
                  type="button"
                  onClick={() => {
                    onNavigateTab('database');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[6px] hover:bg-[#1F222B] text-left cursor-pointer"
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
              ))}
            </div>
          )}

          {trimmedQuery && !results.hasAny && !looksLikeRiotId && (
            <div className="p-6 text-center text-xs text-[#94A3B8]">{t('cmd.noResults')}</div>
          )}

          {/* Last option: hand the query to the assistant (or just open it) */}
          {!looksLikeRiotId && askAssistantRow(trimmedQuery)}
        </div>

        <div className="px-4 py-2 bg-[#111318] flex items-center justify-between text-[11px] text-[#848B98]">
          <span>
            <kbd className="font-sans text-[#9CA3AF]">Enter</kbd> {tx('opens the first result', 'mở kết quả đầu tiên')}
          </span>
          <span>
            <kbd className="font-sans text-[#9CA3AF]">Esc</kbd> {tx('to close', 'để đóng')}
          </span>
        </div>
      </div>
    </div>
  );
};
