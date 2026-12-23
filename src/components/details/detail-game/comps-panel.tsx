/**
 * "Đội hình dùng …" on the champion, item and trait pages: one line per comp (tier, name, playstyle,
 * top 4, the board, avg place); on phones the board drops under the name. Numbers only when the comp has
 * observed games. Options mark the page's champion, the units holding the page's item, or add a meta chip.
 */
import React from 'react';
import { champById, itemById, resolveCanonicalItemId } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { hasObservedSample } from '../../../lib/observed-stats';
import type { BoardUnit, Champion, MetaComp } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { PlaystyleBadge } from '../../comps/comp-badges';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { placeColor } from '../detail-ui';
import { CostPortrait, GameSection, percent } from './game-primitives';
import { defaultBoardUnits } from '../../comps/comp-default-board';

export interface DetailCompsPanelProps {
  title: React.ReactNode;
  comps: MetaComp[];
  /** Gold ring on this champion (the champion page). */
  highlightUnitId?: string;
  /** Small item icon on every unit holding it (the item page). */
  heldItemId?: string;
  /** Extra chip next to the playstyle (e.g. how many units of the trait). */
  meta?: (comp: MetaComp) => React.ReactNode;
  /** Quiet "Xếp bài" action per row. */
  onOpenInBuilder?: (units: BoardUnit[], title?: string) => void;
}

const CompRow: React.FC<Omit<DetailCompsPanelProps, 'title' | 'comps'> & { comp: MetaComp }> = ({
  comp,
  highlightUnitId,
  heldItemId,
  meta,
  onOpenInBuilder,
}) => {
  const { lang } = useLanguage();
  const observed = hasObservedSample(comp);
  const name = lang === 'en' ? comp.nameEn || comp.name : comp.name;
  const heldIcon = heldItemId ? itemById.get(heldItemId)?.icon : undefined;
  const units = defaultBoardUnits(comp)
    .map((u) => ({ u, c: champById.get(u.champId) }))
    .filter((x): x is { u: BoardUnit; c: Champion } => Boolean(x.c))
    .sort((a, b) => a.c.cost - b.c.cost || a.c.apiName.localeCompare(b.c.apiName));
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,190px)_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1.5 rounded-[8px] bg-[#1B1F27] px-2.5 py-1.5 transition-[background-color,box-shadow] hover:bg-[#20242E] hover:shadow-[inset_0_0_0_1px_rgba(233,200,111,0.55)]">
      <MetallicTierBadge tier={comp.tier} size="md" />
      <div className="min-w-0">
        <EntityLink
          kind="comp"
          id={comp.id}
          className="block truncate font-tft-display text-[14px] tracking-[0.02em] text-[#F3F4F6] hover:text-white cursor-pointer"
        >
          {name}
        </EntityLink>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
          {meta ? meta(comp) : null}
          {observed ? <span className="whitespace-nowrap text-[12px] text-[#8B919C]">Top 4 {percent(comp.top4Rate)}</span> : null}
        </div>
      </div>
      <div className="order-last col-span-3 md:order-none md:col-span-1 flex flex-wrap items-center gap-1 pt-1 md:pt-0">
        {units.map(({ u, c }) => {
          const holds = Boolean(heldItemId && u.items.some((i) => resolveCanonicalItemId(i) === heldItemId));
          return (
            <span key={`${u.champId}-${u.row}-${u.col}`} className="relative inline-block">
              <CostPortrait champ={c} size={30} stars={u.stars} current={c.apiName === highlightUnitId} />
              {holds && heldIcon ? (
                <img
                  src={heldIcon}
                  alt=""
                  className="pointer-events-none absolute -right-1 -bottom-1 w-3.5 h-3.5 rounded-[3px] outline outline-1 outline-[#0B0C10]"
                />
              ) : null}
            </span>
          );
        })}
        {onOpenInBuilder ? (
          <button
            type="button"
            onClick={() => onOpenInBuilder(comp.units, name)}
            className="ml-1 h-7 px-2 rounded-[6px] text-[12px] text-[#9CA3AF] hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            {tx('Builder', 'Xếp bài')}
          </button>
        ) : null}
      </div>
      <div className="text-right">
        {observed ? (
          <>
            <b className="block font-display-num text-[18px] font-semibold leading-none" style={{ color: placeColor(comp.avgPlace) }}>
              {comp.avgPlace.toFixed(2)}
            </b>
            <small className="text-[12px] text-[#8B919C]">{tx('Avg place', 'Hạng TB')}</small>
          </>
        ) : (
          <span className="font-display-num text-[18px] text-[#848B98]">—</span>
        )}
      </div>
    </div>
  );
};

export const DetailCompsPanel: React.FC<DetailCompsPanelProps> = ({ title, comps, ...rowProps }) => {
  if (comps.length === 0) return null;
  return (
    <GameSection title={title} right={tx('{n} comps', '{n} đội hình', { n: comps.length })}>
      <div className="flex flex-col gap-1">
        {comps.map((c) => (
          <CompRow key={c.id} comp={c} {...rowProps} />
        ))}
      </div>
    </GameSection>
  );
};
