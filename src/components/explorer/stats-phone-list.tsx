/**
 * Phones: the stats table as a plain list (owner 26/12/2026: "page thống kê trên mobile làm rất tệ"). The ten-column
 * table scrolled sideways and inside its own box, and its name column cut "Baron Nashor" to "Baron Na…". Here a row
 * is one tap target with the tier, the name and the three numbers people compare (TB · Top 4 or Top 1 · Chọn). It
 * scrolls with the page, the column header sticks under the site header, and the rest (placement spread, best
 * pairings) is on the page a tap opens.
 */
import React from 'react';
import {
  augmentById,
  champById,
  costRingStyle,
  getPlaceTextColor,
  itemById,
  traitById,
  traitByName,
} from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { augmentCategoryLabel } from '../../lib/augment-category';
import type { EntityStatRow } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { EntityLink } from '../common/EntityLink';
import { UnitCostTag } from '../common/UnitCostTag';
import { ChevronIcon } from '../common/ui-icons';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { TraitHexCrest } from '../primitives/TraitHexCrest';

export type StatsPhoneSort = 'tier' | 'avgPlace' | 'placeDelta' | 'top4Rate' | 'winRate' | 'pickRate';

/** Header and rows share the tracks: tier, picture, name, three numbers */
const TRACKS = 'grid grid-cols-[24px_36px_minmax(0,1fr)_36px_44px_44px] items-center gap-x-2 px-2.5';
const SMALL_ICON = 'w-4 h-4 rounded-[3px] object-cover shrink-0';

const Glyph: React.FC<{ src?: string; className?: string }> = ({ src, className = SMALL_ICON }) =>
  src ? <img src={src} alt="" loading="lazy" decoding="async" className={className} /> : null;

/** Picture, name and one short line under it: cost + trait icons, recipe, or breakpoints */
function useRowIdentity(row: EntityStatRow): { picture: React.ReactNode; name: string; sub: React.ReactNode } | null {
  const { t, locName } = useLanguage();
  if (row.entityType === 'units') {
    const ch = champById.get(row.id);
    if (!ch) return null;
    return {
      picture: (
        <span className="block w-9 h-9 rounded-[6px] overflow-hidden bg-[#111318]" style={costRingStyle(ch.cost, 1.5, '#111318')}>
          <ChampionImage championId={ch.apiName} kind="portrait" alt="" className="w-full h-full object-cover" />
        </span>
      ),
      name: locName(ch),
      sub: (
        <>
          <UnitCostTag cost={ch.cost} />
          {ch.traits.map((name) => (
            <Glyph key={name} src={traitByName.get(name)?.icon} className="w-3.5 h-3.5 object-contain shrink-0 opacity-80" />
          ))}
        </>
      ),
    };
  }
  if (row.entityType === 'items') {
    const it = itemById.get(row.id);
    if (!it) return null;
    const [a, b] = it.composition.map((id) => itemById.get(id));
    return {
      picture: <Glyph src={it.icon} className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover" />,
      name: locName(it),
      sub:
        a && b ? (
          <>
            <Glyph src={a.icon} />
            <Glyph src={b.icon} />
          </>
        ) : (
          t(`item.cat.${it.category}` as const)
        ),
    };
  }
  if (row.entityType === 'traits') {
    const tr = traitById.get(row.id) ?? traitByName.get(row.id);
    if (!tr) return null;
    return {
      picture: <TraitHexCrest icon={tr.icon} label="" size={32} />,
      name: locName(tr),
      // One breakpoint (Boy Band "1") says nothing on its own
      sub: tr.effects.length > 1 ? tr.effects.map((e) => e.minUnits).join(' / ') : null,
    };
  }
  const aug = augmentById.get(row.id);
  if (!aug) return null;
  const category = augmentCategoryLabel(aug);
  return {
    picture: <Glyph src={aug.icon} className="w-9 h-9 rounded-[6px] bg-[#111318] object-cover" />,
    name: locName(aug),
    sub: `${t(`aug.level.${aug.tierLevel}` as const)}${category ? ` · ${category}` : ''}`,
  };
}

const LINK_KIND = { units: 'unit', items: 'item', traits: 'trait', augments: 'augment' } as const;

const Row: React.FC<{ row: EntityStatRow; showTop1: boolean; onOpen: (row: EntityStatRow) => void }> = ({ row, showTop1, onOpen }) => {
  const identity = useRowIdentity(row);
  if (!identity) return null;
  return (
    <li onClick={() => onOpen(row)} className={`${TRACKS} min-h-[56px] py-2 cursor-pointer active:bg-[#1F222B]`}>
      <MetallicTierBadge tier={row.tier} size="sm" />
      {identity.picture}
      <span className="min-w-0">
        <span className="line-clamp-2 text-[13px] font-semibold leading-[1.25] text-[#F8FAFC]">
          <EntityLink kind={LINK_KIND[row.entityType]} id={row.id}>
            {identity.name}
          </EntityLink>
        </span>
        <span className="mt-1 flex items-center gap-1 text-[11px] leading-none text-[#8B93A5] tabular-nums">{identity.sub}</span>
      </span>
      <span className="text-right font-mono-num text-[14px] font-bold" style={{ color: getPlaceTextColor(row.avgPlace) }}>
        {row.avgPlace.toFixed(2)}
      </span>
      <span className="text-right font-mono-num text-[12px] font-semibold text-[#E5E7EB]">
        {(showTop1 ? row.winRate : row.top4Rate).toFixed(1)}%
      </span>
      <span className="text-right font-mono-num text-[12px] text-[#9CA3AF]">{row.pickRate.toFixed(1)}%</span>
    </li>
  );
};

export const StatsPhoneList: React.FC<{
  rows: readonly EntityStatRow[];
  sortBy: StatsPhoneSort;
  sortDir: 'asc' | 'desc';
  onSort: (key: StatsPhoneSort) => void;
  onOpen: (row: EntityStatRow) => void;
}> = ({ rows, sortBy, sortDir, onSort, onOpen }) => {
  const showTop1 = sortBy === 'winRate';
  const head = (key: StatsPhoneSort, label: string, right = true) => {
    // The change against the baseline orders the list like the avg place does, so that column carries its arrow
    const active = sortBy === key || (key === 'avgPlace' && sortBy === 'placeDelta');
    return (
      <button
        type="button"
        onClick={() => onSort(key)}
        aria-pressed={active}
        className={`h-9 inline-flex items-center gap-0.5 whitespace-nowrap cursor-pointer outline-none focus-visible:text-white ${
          right ? 'justify-end' : 'justify-start'
        } ${active ? 'text-[#D4A853]' : 'text-[#9CA3AF]'}`}
      >
        {active && right && <ChevronIcon direction={sortDir === 'asc' ? 'up' : 'down'} className="w-2.5 h-2.5 shrink-0" />}
        {label}
        {active && !right && <ChevronIcon direction={sortDir === 'asc' ? 'up' : 'down'} className="w-2.5 h-2.5 shrink-0" />}
      </button>
    );
  };
  return (
    <div className="rounded-[10px] bg-[#181B22]">
      <div className={`${TRACKS} sticky top-14 z-10 rounded-t-[10px] bg-[#14161C] text-[11px] font-medium`}>
        <span className="col-span-3 inline-flex">{head('tier', tx('Tier', 'Bậc'), false)}</span>
        {head('avgPlace', tx('Avg', 'TB'))}
        {head(showTop1 ? 'winRate' : 'top4Rate', showTop1 ? 'Top 1' : 'Top 4')}
        {head('pickRate', tx('Pick', 'Chọn'))}
      </div>
      <ul className="divide-y divide-white/[0.05]">
        {rows.map((row) => (
          <Row key={`${row.entityType}-${row.id}`} row={row} showTop1={showTop1} onOpen={onOpen} />
        ))}
      </ul>
    </div>
  );
};
