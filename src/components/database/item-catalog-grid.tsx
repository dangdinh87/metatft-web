/**
 * /items, Blitz style (owner 21/12/2026: "làm giống blitz cho trang trang bị"): every item as a square tile (icon over
 * a one-line name), grouped like the game's item kinds — craftable, emblems, artifacts, radiant, components. The
 * search keeps the groups and drops the tiles that don't match.
 */
import React, { useMemo, useState } from 'react';
import { tftData } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../lib/search/fold-search';
import type { ItemCategory, TftItem } from '../../types/tft';
import { EntityLink } from '../common/EntityLink';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';

const GROUPS: readonly ItemCategory[] = ['craftable', 'emblem', 'artifact', 'radiant', 'component'];

const Tile: React.FC<{ item: TftItem }> = ({ item }) => {
  const { locName } = useLanguage();
  return (
    <ItemTooltipTrigger itemId={item.apiName} className="block">
      <EntityLink
        kind="item"
        id={item.apiName}
        className="group flex h-full flex-col items-center gap-2 rounded-[10px] border border-white/[0.07] bg-[#15181F] px-1.5 pt-3 pb-2.5 cursor-pointer transition-colors hover:border-white/[0.18] hover:bg-[#1A1E26]"
      >
        <img data-tooltip-hotspot src={item.icon} alt="" loading="lazy" className="h-10 w-10 rounded-[6px] object-cover" />
        <span className="w-full truncate text-center text-[12px] font-semibold text-[#E5E7EB] group-hover:text-white">{locName(item)}</span>
      </EntityLink>
    </ItemTooltipTrigger>
  );
};

export const ItemCatalogGrid: React.FC = () => {
  const { t, locName, lang } = useLanguage();
  const [searchInput, setSearch] = useState('');
  const search = useDebouncedSearch(searchInput);

  const groups = useMemo(() => {
    const q = search.trim();
    return GROUPS.map((cat) => {
      const sorted = tftData.items.filter((it) => it.category === cat).sort((a, b) => locName(a).localeCompare(locName(b), lang));
      const items = q ? rankBySearch(q, sorted, (it) => searchRank(q, it, [locName(it), it.name, it.nameEn], [it.desc, it.descEn])) : sorted;
      return { cat, items };
    }).filter((g) => g.items.length > 0);
  }, [search, locName, lang]);

  return (
    <div className="space-y-5">
      <TftSearchInput
        value={searchInput}
        onChange={setSearch}
        size="sm"
        wrapperClassName="w-full sm:w-72"
        placeholder={tx('Search items', 'Tìm trang bị')}
        aria-label={tx('Search items', 'Tìm trang bị')}
      />
      {groups.length === 0 && <p className="text-[13px] text-[#9CA3AF]">{tx('No item matches.', 'Không có trang bị nào khớp.')}</p>}
      {groups.map(({ cat, items }) => (
        <section key={cat} aria-label={t(`item.cat.${cat}`)}>
          <h2 className="mb-2.5 text-[18px] font-semibold text-[#F3F4F6]">{t(`item.cat.${cat}`)}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-2">
            {items.map((it) => (
              <Tile key={it.apiName} item={it} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
};
