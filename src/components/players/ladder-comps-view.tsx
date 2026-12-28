import React from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { translateCompName } from '../../lib/clustering/comp-name-words';
import type { LadderComp, LadderCompsAnswer } from '../../lib/players/ladder-comps';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { Skeleton, SkeletonLine } from '../primitives/loading-states';

/** Average place, gold when it is a real result rather than an average lobby */
const Avg: React.FC<{ value: number; className?: string }> = ({ value, className = '' }) => (
  <span className={`${className} ${value <= 3.5 ? 'text-[#E9C86F]' : 'text-[#E5E7EB]'}`}>{value.toFixed(2)}</span>
);

/** Picture and name of a comp; a link to its guide when the site has one */
const CompLine: React.FC<{ comp: LadderComp; note: React.ReactNode; className?: string; textClassName?: string }> = ({
  comp,
  note,
  className = '',
  textClassName = '',
}) => {
  const { locName } = useLanguage();
  const inner = (
    <>
      <ChampPortrait champId={comp.champId} size="xs" link={false} className="shrink-0" />
      <span className={`min-w-0 flex-1 ${textClassName}`}>
        <span className="line-clamp-2 whitespace-normal text-[13px] font-semibold leading-[17px] text-[#F3F4F6] group-hover/comp:text-[#F3D58A]">{translateCompName(comp.name, locName) ?? comp.name}</span>
        <span className="block truncate text-[12px] leading-4 tabular-nums text-[#9CA3AF]">{note}</span>
      </span>
    </>
  );
  const cls = `group/comp flex min-w-0 items-center gap-2 ${className}`;
  return comp.page ? (
    <EntityLink kind="comp" id={comp.page} className={`${cls} rounded-[8px] outline-none focus-ring-brand`}>
      {inner}
    </EntityLink>
  ) : (
    <span className={cls}>{inner}</span>
  );
};

/**
 * One player's most played comps, side by side. Between lg and xl two names would wrap in some rows and not in others:
 * the second comp is its picture there.
 */
export const PlayerComps: React.FC<{ comps: readonly LadderComp[] }> = ({ comps }) => {
  if (!comps.length) return <span className="text-[#5B6270]">—</span>;
  return (
    <span className="flex min-w-0 gap-3">
      {comps.slice(0, 2).map((c, i) => (
        <CompLine
          key={c.name}
          comp={c}
          className={i ? 'max-lg:hidden xl:flex-1 xl:basis-0' : 'flex-1 basis-0'}
          textClassName={i ? 'max-xl:hidden' : ''}
          note={
            <>
              {tx('{n} games', '{n} trận', { n: c.games })} · {tx('Avg', 'TB')} <Avg value={c.avgPlace} className="font-semibold" />
            </>
          }
        />
      ))}
    </span>
  );
};

/** Cells of the panel: two rows of four (of three under xl, so no name wraps), two columns on tablets, a list on phones */
const CELLS = 8;
const GRID = 'grid gap-x-5 gap-y-1 px-3 pb-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-3 xl:grid-cols-4';
const cut = (i: number) => (i >= 6 ? 'max-sm:hidden lg:max-xl:hidden' : i >= 5 ? 'max-sm:hidden' : '');

/**
 * What the ladder plays, most played first, with the average place next to it: a popular comp is not always a good one
 * (28/12/2026, VN: Encore Ahri 8% of games at 4.44, Ngoại Đạo Qiyana 5% at 2.00).
 */
export const LadderTopComps: React.FC<{ comps: LadderCompsAnswer | undefined; regionName: string }> = ({ comps, regionName }) => {
  const cells = (comps?.top ?? []).slice(0, CELLS);
  if (comps && !cells.length) return null;
  return (
    <section aria-busy={!comps}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-3 pb-2 sm:px-5">
        <h2 className="text-[15px] font-bold text-[#F3F4F6]">{tx('What top {region} plays', 'Top {region} đang chơi gì', { region: regionName })}</h2>
        {comps && (
          <p className="text-[12px] text-[#8B919C]">
            {tx('Games of {n} players on this ladder, last {days} days', 'Trận của {n} người trong bảng, {days} ngày qua', {
              n: comps.players,
              days: comps.days,
            })}
          </p>
        )}
      </div>
      {comps ? (
        <ol className={GRID}>
          {cells.map((c, i) => (
            <li key={c.name} className={`flex min-w-0 items-center gap-2 py-1.5 ${cut(i)}`}>
              <CompLine
                comp={c}
                className="flex-1"
                note={tx('{pct}% of games · {n} players', '{pct}% số trận · {n} người', { pct: Math.round(c.share), n: c.players })}
              />
              <span className="shrink-0 text-right">
                <Avg value={c.avgPlace} className="block font-display-num text-[18px] leading-[18px]" />
                <span className="block text-[11px] leading-4 text-[#8B919C]">{tx('Avg', 'TB')}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div aria-hidden="true" className={GRID}>
          {Array.from({ length: CELLS }, (_, i) => (
            <div key={i} className={`flex h-12 items-center gap-2 ${cut(i)}`}>
              <Skeleton className="h-9 w-9 shrink-0 rounded-[6px]" />
              <span className="flex-1 space-y-2">
                <SkeletonLine className="w-3/4" />
                <SkeletonLine className="w-1/2" />
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
