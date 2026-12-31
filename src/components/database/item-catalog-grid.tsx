/**
 * /items, Blitz style (owner 21/12/2026: "làm giống blitz cho trang trang bị"): every item as a square tile (icon over
 * a name of up to two lines, the recipe under a craftable one), grouped like the game's item kinds — craftable, emblems, artifacts, radiant, components. The
 * search keeps the groups and drops the tiles that don't match.
 */
import React, { useMemo, useState } from 'react';
import { itemById, tftData } from '../../data/gameData';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { rankBySearch, searchRank } from '../../lib/search/fold-search';
import type { ItemCategory, TftItem } from '../../types/tft';
import { EMBLEM_LAB_NAV_LABEL } from '../../lib/seo/emblem-lab-link';
import { useActiveSetNumber } from '../../lib/sets/use-active-set';
import { EntityLink } from '../common/EntityLink';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { EmblemLabLink } from '../emblem-lab/emblem-lab-link';
import { RecipeByComponent } from './recipe-by-component';
import { TftSearchInput } from '../primitives/TftSearchInput';
import { useDebouncedSearch } from '../../lib/ui/use-debounced-search';

const GROUPS: readonly ItemCategory[] = ['craftable', 'emblem', 'artifact', 'radiant', 'component'];

const Tile: React.FC<{ item: TftItem }> = ({ item }) => {
  const { locName } = useLanguage();
  // Craftable items show their recipe under the name: the footer's "Bảng ghép đồ" link lands here
  const recipe = item.category === 'craftable' ? item.composition.map((id) => itemById.get(id)).filter((x): x is TftItem => !!x) : [];
  return (
    <ItemTooltipTrigger itemId={item.apiName} className="block">
      <EntityLink
        kind="item"
        id={item.apiName}
        className="group flex h-full flex-col items-center gap-2 rounded-[10px] border border-white/[0.07] bg-[#15181F] px-1 pt-2.5 pb-2 sm:px-1.5 sm:pt-3 sm:pb-2.5 cursor-pointer transition-colors hover:border-white/[0.18] hover:bg-[#1A1E26]"
      >
        <img data-tooltip-hotspot src={item.icon} alt="" loading="lazy" className="h-10 w-10 rounded-[6px] object-cover" />
        {/* Two lines, never cut: Vietnamese names are long and five items start "Áo Choàng" (owner 21/12: "khá tệ") */}
        <span className="flex min-h-[2.5em] w-full items-start justify-center text-center text-[11px] sm:text-[12px] font-semibold leading-[1.25] text-[#E5E7EB] [overflow-wrap:anywhere] group-hover:text-white">
          {locName(item)}
        </span>
        {recipe.length === 2 && (
          <span className="mt-auto inline-flex items-center gap-1 text-[11px] text-[#848B98]" aria-label={recipe.map((c) => locName(c)).join(' + ')}>
            <img src={recipe[0].icon} alt="" loading="lazy" className="h-4 w-4 rounded-[3px] object-cover" />
            +
            <img src={recipe[1].icon} alt="" loading="lazy" className="h-4 w-4 rounded-[3px] object-cover" />
          </span>
        )}
      </EntityLink>
    </ItemTooltipTrigger>
  );
};

export const ItemCatalogGrid: React.FC = () => {
  const { t, locName, lang, locale } = useLanguage();
  const emblemLabAvailable = supportsEmblemLab(useActiveSetNumber());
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
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-semibold text-[#F3F4F6]">{t(`item.cat.${cat}`)}</h2>
            {cat === 'emblem' && emblemLabAvailable && <EmblemLabLink>{EMBLEM_LAB_NAV_LABEL[locale]}</EmblemLabLink>}
          </div>
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(96px,1fr))] sm:gap-2">
            {items.map((it) => (
              <Tile key={it.apiName} item={it} />
            ))}
          </div>
        </section>
      ))}
      {!search.trim() && <RecipeByComponent />}
    </div>
  );
};
