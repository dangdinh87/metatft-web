import React, { useState } from 'react';
import { champById, itemById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { ChampPortrait } from '../../common/ChampPortrait';
import { EntityLink } from '../../common/EntityLink';
import { ItemTooltipTrigger } from '../../common/TftTooltip';
import { TraitBadge } from '../../common/TraitBadge';
import { TftSegmented } from '../../primitives/TftSegmented';
import { samePick, type MatchPick } from './match-filter';
import type { ProfileFacts } from './profile-stats';

type Tab = MatchPick['kind'];
/** Rows a tab shows: enough to see the habit, short enough to keep the rail beside the first games */
const ROWS = 6;

/**
 * Units, items and traits the player uses, one kind at a time (their comps are the panel above, `ProfileComps`). A row narrows the match list to its games; the picture on it still opens
 * the unit's or item's own page.
 */
export const ProfileUsage: React.FC<{
  facts: ProfileFacts;
  pick: MatchPick | null;
  onPick: (pick: MatchPick | null) => void;
}> = ({ facts, pick, onPick }) => {
  const { locName } = useLanguage();
  const [tab, setTab] = useState<Tab>('unit');

  const rows: Array<{ id: string; name: string; games: number; top4Pct: number; avgPlace: number; icon: React.ReactNode; aside?: React.ReactNode }> =
    tab === 'unit'
        ? facts.champs.slice(0, ROWS).map((c) => ({
            ...c,
            id: c.champId,
            name: locName(champById.get(c.champId)) || c.champId,
            icon: <ChampPortrait champId={c.champId} size="xs" />,
            aside: c.topItems.map((id) => <ItemIcon key={id} id={id} className="h-5 w-5" />),
          }))
        : tab === 'item'
          ? facts.items.slice(0, ROWS).map((i) => ({
              ...i,
              id: i.itemId,
              name: locName(itemById.get(i.itemId)) || i.itemId,
              icon: <ItemIcon id={i.itemId} className="h-9 w-9" />,
              aside: i.holderId && <ChampPortrait champId={i.holderId} size="xs" className="scale-[0.72]" />,
            }))
          : facts.traits.slice(0, ROWS).map((t) => ({
              ...t,
              id: t.sample.trait.apiName,
              name: locName(t.sample.trait),
              icon: (
                <EntityLink kind="trait" id={t.sample.trait.apiName} className="grid h-9 w-9 place-items-center">
                  <TraitBadge activeTrait={t.sample} crest />
                </EntityLink>
              ),
            }));

  return (
    <section className="anim-rise rounded-[12px] bg-[#181B22] p-4" style={{ ['--i' as string]: 2 }}>
      <h2 className="text-[15px] font-bold text-[#F3F4F6]">{tx('Most played', 'Hay dùng nhất')}</h2>
      <p className="mt-0.5 text-[12px] text-[#8B919C]">{tx('Pick a row to see only those games', 'Bấm một dòng để chỉ xem các trận đó')}</p>
      <TftSegmented<Tab>
        value={tab}
        onChange={setTab}
        fullWidth
        className="mt-3"
        ariaLabel={tx('Most played', 'Hay dùng nhất')}
        options={[
          { value: 'unit', label: tx('Units', 'Tướng') },
          { value: 'item', label: tx('Items', 'Trang bị') },
          { value: 'trait', label: tx('Traits', 'Tộc/Hệ') },
        ]}
      />
      <ul className="-mx-2 mt-2">
        {rows.map((r) => {
          const target: MatchPick = { kind: tab, id: r.id };
          const on = samePick(pick, target);
          return (
            <li
              key={r.id}
              className={`relative flex min-h-12 items-center gap-2.5 rounded-[8px] px-2 py-1.5 transition-colors ${
                on ? 'bg-[#D4A853]/[0.14]' : 'hover:bg-[#1F232C]'
              }`}
            >
              {/* The whole row is the button; pictures above it keep their own link and tooltip */}
              <button
                type="button"
                aria-pressed={on}
                aria-label={tx('Only games with {name}', 'Chỉ xem trận có {name}', { name: r.name })}
                onClick={() => onPick(on ? null : target)}
                className="absolute inset-0 cursor-pointer rounded-[8px] outline-none focus-ring-brand"
              />
              <span className="relative shrink-0">{r.icon}</span>
              <span className="pointer-events-none relative min-w-0 flex-1">
                <span className={`block truncate text-[14px] font-semibold ${on ? 'text-[#F3D58A]' : 'text-[#F3F4F6]'}`}>{r.name}</span>
                <span className="block text-[12px] text-[#9CA3AF]">
                  {tx('{n} games · {pct}% top 4', '{n} trận · {pct}% top 4', { n: r.games, pct: r.top4Pct })}
                </span>
              </span>
              {r.aside && <span className="relative flex shrink-0 items-center gap-0.5">{r.aside}</span>}
              <span
                className={`font-display-num pointer-events-none relative w-9 shrink-0 text-right text-[17px] ${r.avgPlace <= 3.5 ? 'text-[#E9C86F]' : 'text-[#F3F4F6]'}`}
                title={tx('Avg place', 'Hạng TB')}
              >
                {r.avgPlace.toFixed(2)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const ItemIcon: React.FC<{ id: string; className: string }> = ({ id, className }) => {
  const { locName } = useLanguage();
  const it = itemById.get(id);
  if (!it) return null;
  return (
    <ItemTooltipTrigger itemId={id}>
      <EntityLink kind="item" id={id} className="block" aria-label={locName(it)}>
        <img src={it.icon} alt="" loading="lazy" className={`${className} rounded-[5px] bg-[#111318]`} />
      </EntityLink>
    </ItemTooltipTrigger>
  );
};
