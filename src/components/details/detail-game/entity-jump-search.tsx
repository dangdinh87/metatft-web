/**
 * Search box on a detail page header: type a name, jump to another champion / item / trait / augment without going
 * back to the list (owner 22/12/2026: "cần bổ sung ô search ở các chỗ"; Blitz keeps a champion picker on its detail
 * pages). Same matching as the list pages (searchRank: name starts first, Vietnamese folded, nicknames), up to 8
 * suggestions, ↑/↓ + Enter, Escape closes. Each suggestion is a real link (crawlable, middle-click opens a tab).
 */
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { tftData } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../../lib/search/fold-search';
import { ChampionImage } from '../../common/ChampionImage';
import { EntityLink } from '../../common/EntityLink';
import { TftSearchInput } from '../../primitives/TftSearchInput';
import { openEntityDetail } from '../detailTypes';

type JumpKind = 'unit' | 'item' | 'trait' | 'augment';

interface Entry {
  id: string;
  name: string;
  nameEn?: string;
  icon?: string;
  /** Champion cost (frame colour) */
  cost?: number;
}

const SHOWN = 8;

export const EntityJumpSearch: React.FC<{ kind: JumpKind; currentId?: string }> = ({ kind, currentId }) => {
  const { locName } = useLanguage();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const entries = useMemo<Entry[]>(() => {
    if (kind === 'unit')
      return tftData.champions.filter((c) => !c.isSummon).map((c) => ({ id: c.apiName, name: c.name, nameEn: c.nameEn, cost: c.cost }));
    if (kind === 'item')
      return tftData.items.map((i) => ({ id: i.apiName, name: i.name, nameEn: i.nameEn, icon: i.icon }));
    if (kind === 'trait')
      return tftData.traits.map((t) => ({ id: t.apiName, name: t.name, nameEn: t.nameEn, icon: t.icon }));
    return tftData.augments.map((a) => ({ id: a.apiName, name: a.name, nameEn: a.nameEn, icon: a.icon }));
  }, [kind]);

  const hits = useMemo(() => {
    if (!q.trim()) return [];
    const others = entries.filter((e) => e.id !== currentId);
    return rankBySearch(q, others, (e) => searchRank(q, e, [locName(e), e.name, e.nameEn])).slice(0, SHOWN);
  }, [q, entries, currentId, locName]);

  // Close on a press outside
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && e.target instanceof Node && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  const go = (id: string) => {
    setOpen(false);
    setQ('');
    openEntityDetail(kind, id);
  };

  const placeholder =
    kind === 'unit'
      ? tx('Search champions', 'Tìm tướng')
      : kind === 'item'
        ? tx('Search items', 'Tìm trang bị')
        : kind === 'trait'
          ? tx('Search traits', 'Tìm tộc/hệ')
          : tx('Search augments', 'Tìm lõi');
  const empty =
    kind === 'unit'
      ? tx('No champion matches.', 'Không có tướng nào khớp.')
      : kind === 'item'
        ? tx('No item matches.', 'Không có trang bị nào khớp.')
        : kind === 'trait'
          ? tx('No trait matches.', 'Không có tộc/hệ nào khớp.')
          : tx('No augment matches.', 'Không có lõi nào khớp.');

  const showList = open && q.trim() !== '';

  return (
    <div ref={wrapRef} className="relative w-full sm:w-56">
      <TftSearchInput
        value={q}
        onChange={(v) => {
          setQ(v);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setOpen(false);
            return;
          }
          if (!hits.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => (i + 1) % hits.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => (i - 1 + hits.length) % hits.length);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            go(hits[Math.min(active, hits.length - 1)].id);
          }
        }}
        size="sm"
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute right-0 left-0 top-[calc(100%+6px)] z-[90] max-h-[340px] overflow-y-auto rounded-[10px] bg-[#1D2029] p-1 shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_16px_40px_-8px_rgba(0,0,0,0.7)]"
        >
          {hits.length === 0 ? (
            <li className="px-2.5 py-2 text-[12px] text-[#9CA3AF]">{empty}</li>
          ) : (
            hits.map((e, i) => (
              <li key={e.id} role="option" aria-selected={i === active}>
                <EntityLink
                  kind={kind}
                  id={e.id}
                  onBeforeNavigate={() => {
                    setOpen(false);
                    setQ('');
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-[13px] text-[#E5E7EB] cursor-pointer ${
                    i === active ? 'bg-white/[0.07] text-white' : ''
                  }`}
                >
                  <span className="block h-7 w-7 shrink-0 overflow-hidden rounded-[5px] bg-[#0F1218]">
                    {kind === 'unit' ? (
                      <ChampionImage championId={e.id} kind="square" alt="" className="h-full w-full object-cover" />
                    ) : e.icon ? (
                      <img src={e.icon} alt="" className={`h-full w-full object-contain ${kind === 'trait' ? 'p-1 brightness-0 invert' : ''}`} />
                    ) : null}
                  </span>
                  <span className="truncate">{locName(e)}</span>
                </EntityLink>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};
