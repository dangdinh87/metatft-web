/**
 * Tacticians, arenas, booms and portals on the database page's "Vũ trụ ĐTCL" tab: every one in Riot's data, newest first
 * (src/data/tft-cosmetics.json from scripts/build-tft-cosmetics.mjs, each with the month it first appeared). The file is
 * loaded with import() when the tab opens (its own hashed chunk). Cards read like the in-game store: the art, the
 * rarity gem in its corner, name and month; the description and every level open in CosmeticDetailDialog.
 * Filters: rarity with the game's gems, kind (tacticians), release year, search; a page of 48 at a time.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../lib/search/fold-search';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { TftSelect } from '../primitives/TftSelect';
import { CosmeticDetailDialog } from './cosmetic-detail-dialog';
import { RARITIES, RarityGem, isRarity, type Rarity } from './collection-ui';
import { KIND_LABEL, NAME_KEY, loadCosmeticNames, loadCosmetics, resetCosmeticsLoad, sinceLabel, yearOf, type CollectionKind, type CosmeticEntry, type CosmeticNames, type CosmeticsData, type Kind } from './cosmetics-data';

const PAGE = 48;

/** A filter button, optionally led by a picture (the rarity gems) */
const Chip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[8px] border px-2.5 text-[12.5px] font-semibold transition-colors ${
      active ? 'border-white/25 bg-white/[0.08] text-[#F3F4F6]' : 'border-white/[0.07] text-[#9CA3AF] hover:border-white/[0.16] hover:text-[#E5E7EB]'
    }`}
  >
    {children}
  </button>
);

const ART: Record<CollectionKind, { aspect: string; position: string; min: number }> = {
  tacticians: { aspect: 'aspect-square', position: 'object-[50%_35%]', min: 150 },
  arenas: { aspect: 'aspect-[4/3]', position: 'object-top', min: 210 },
  booms: { aspect: 'aspect-square', position: 'object-center', min: 150 },
  portals: { aspect: 'aspect-square', position: 'object-center', min: 150 },
};

export const CosmeticsCollection: React.FC<{ which: CollectionKind }> = ({ which }) => {
  const { lang, locale } = useLanguage();
  const vi = lang === 'vi';
  const [data, setData] = useState<CosmeticsData | null>(null);
  // Other site languages: Riot's names for that locale replace the English ones (cosmetics-i18n/{locale}.json)
  const [names, setNames] = useState<CosmeticNames | null>(null);
  useEffect(() => {
    let alive = true;
    setNames(null);
    loadCosmeticNames(locale).then((n) => alive && setNames(n), () => {});
    return () => {
      alive = false;
    };
  }, [locale]);
  const [failed, setFailed] = useState(false);
  const [kind, setKind] = useState<'ALL' | Kind>('ALL');
  const [rarity, setRarity] = useState<'ALL' | Rarity>('ALL');
  const [year, setYear] = useState<string>('ALL');
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);
  const [shown, setShown] = useState(PAGE);
  const [open, setOpen] = useState<CosmeticEntry | null>(null);
  const art = ART[which];

  useEffect(() => {
    let alive = true;
    loadCosmetics().then(
      (d) => alive && setData(d),
      () => {
        resetCosmeticsLoad();
        if (alive) setFailed(true);
      }
    );
    return () => {
      alive = false;
    };
  }, []);
  // A new filter starts from the first page
  useEffect(() => setShown(PAGE), [kind, rarity, year, search, which]);

  const all = useMemo(() => {
    const list = data?.[which] ?? [];
    const local = names?.[NAME_KEY[which]];
    if (!local) return list;
    // The page reads nameEn / descEn / seriesEn outside Vietnamese: put the locale's text there
    return list.map((e) => {
      const row = local[e.id];
      return row ? { ...e, nameEn: row[0], descEn: row[1] || e.descEn, seriesEn: row[2] || e.seriesEn } : e;
    });
  }, [data, which, names]);
  const list = useMemo(() => {
    const kept = all.filter(
      (e) => (kind === 'ALL' || e.kind === kind) && (rarity === 'ALL' || e.rarity === rarity) && (year === 'ALL' || yearOf(e.since) === year)
    );
    const q = search.trim();
    return q ? rankBySearch(q, kept, (e) => searchRank(q, e, [e.name, e.nameEn], [e.series ?? '', e.seriesEn ?? ''])) : kept;
  }, [all, kind, rarity, year, search]);

  if (failed) return <p className="py-4 text-[13px] text-[#9CA3AF]">{tx('Could not load the collection.', 'Không tải được bộ sưu tập.')}</p>;
  if (!data) return <p className="py-4 text-[13px] text-[#9CA3AF]">{tx('Loading…', 'Đang tải…')}</p>;

  const count = (pred: (e: CosmeticEntry) => boolean) => all.filter(pred).length;
  const years = [...new Set(all.map((e) => yearOf(e.since)))].filter((y) => y && y !== 'pre').sort().reverse();
  const searchLabel = {
    tacticians: tx('Search tacticians', 'Tìm linh thú'),
    arenas: tx('Search arenas', 'Tìm sân đấu'),
    booms: tx('Search booms', 'Tìm chưởng lực'),
    portals: tx('Search portals', 'Tìm cổng dịch chuyển'),
  }[which];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <TftSearchInput value={searchInput} onChange={setSearch} size="sm" wrapperClassName="w-full sm:w-60" placeholder={searchLabel} aria-label={searchLabel} />
        <TftSelect
          value={year}
          onChange={setYear}
          size="sm"
          ariaLabel={tx('Release year', 'Năm ra mắt')}
          options={[
            { value: 'ALL', label: tx('Every year', 'Mọi năm') },
            ...years.map((y) => ({ value: y, label: `${y} (${count((e) => yearOf(e.since) === y)})` })),
            { value: 'pre', label: `${tx('Before 2023', 'Trước 2023')} (${count((e) => e.since === 'before-2023')})` },
          ]}
        />
        <span className="ml-auto text-[12px] text-[#9CA3AF]">
          <span className="font-mono-num text-[#F3F4F6]">{list.length.toLocaleString('vi-VN')}</span> / {all.length.toLocaleString('vi-VN')}
        </span>
      </div>
      <div className="scroll-row flex gap-1.5 overflow-x-auto">
        <Chip active={rarity === 'ALL'} onClick={() => setRarity('ALL')}>
          {tx('Every rarity', 'Mọi bậc')}
        </Chip>
        {(Object.keys(RARITIES) as Rarity[])
          .filter((r) => count((e) => e.rarity === r) > 0)
          .map((r) => (
            <Chip key={r} active={rarity === r} onClick={() => setRarity(rarity === r ? 'ALL' : r)}>
              <RarityGem rarity={r} className="size-5" title={false} />
              {RARITIES[r].label()}
              <span className="font-mono-num font-normal text-[#848B98]">{count((e) => e.rarity === r)}</span>
            </Chip>
          ))}
        {which === 'tacticians' && (
          <>
            <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-white/[0.08]" />
            {(['legend', 'chibi', 'breakout'] as const).map((k) => (
              <Chip key={k} active={kind === k} onClick={() => setKind(kind === k ? 'ALL' : k)}>
                {KIND_LABEL[k]()}
                <span className="font-mono-num font-normal text-[#848B98]">{count((e) => e.kind === k)}</span>
              </Chip>
            ))}
          </>
        )}
      </div>

      {list.length === 0 && <p className="py-2 text-[13px] text-[#9CA3AF]">{tx('Nothing matches.', 'Không có kết quả.')}</p>}
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${art.min}px, 1fr))` }}>
        {list.slice(0, shown).map((e) => {
          const r = isRarity(e.rarity) ? e.rarity : null;
          return (
            <button
              key={e.id}
              type="button"
              onClick={() => setOpen(e)}
              className="group flex flex-col overflow-hidden rounded-[10px] border border-white/[0.07] bg-[#15181F] text-left transition-colors hover:border-white/[0.2] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-white/60"
            >
              <span className={`relative block w-full ${art.aspect} overflow-hidden bg-[#0F1218]`}>
                {e.icon ? (
                  <img
                    src={e.icon}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={(ev) => (ev.currentTarget.style.visibility = 'hidden')}
                    className={`h-full w-full object-cover ${art.position} transition-transform duration-300 group-hover:scale-105`}
                  />
                ) : (
                  <span className="grid h-full w-full place-items-center text-[12px] text-[#848B98]">{tx('No picture yet', 'Chưa có ảnh')}</span>
                )}
                {r && <RarityGem rarity={r} className="absolute left-1.5 top-1.5 size-7 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]" />}
              </span>
              <span className="block w-full px-2.5 pt-2 pb-2.5">
                <span className="line-clamp-2 block text-[13px] font-semibold leading-snug text-[#E5E7EB] group-hover:text-white">
                  {vi ? e.name : e.nameEn || e.name}
                </span>
                <span className="mt-1 flex items-center gap-1.5 text-[11.5px] text-[#848B98]">
                  {e.kind && <span>{KIND_LABEL[e.kind as Kind]?.()}</span>}
                  {e.kind && e.since && <span aria-hidden="true">·</span>}
                  <span className="font-mono-num">{sinceLabel(e.since)}</span>
                </span>
              </span>
            </button>
          );
        })}
      </div>
      {open && <CosmeticDetailDialog entry={open} which={which} onClose={() => setOpen(null)} />}
      {list.length > shown && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setShown((n) => n + PAGE)}
            className="h-9 rounded-[8px] border border-white/[0.12] bg-[#1D2028] px-4 text-[13px] font-semibold text-[#E5E7EB] hover:border-white/[0.25] hover:text-white"
          >
            {tx('Show {n} more', 'Xem thêm {n}', { n: Math.min(PAGE, list.length - shown) })}
            <span className="ml-1.5 font-mono-num text-[#9CA3AF]">
              ({Math.min(shown, list.length)}/{list.length})
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
