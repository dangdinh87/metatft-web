/**
 * "Đội hình có <tướng>": one line per comp (tier, name, playstyle, top 4, the board, avg place);
 * on phones the board drops under the name. Numbers only when the comp has observed games.
 */
import React from 'react';
import { champById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import { hasObservedSample } from '../../../lib/observed-stats';
import type { Champion, MetaComp } from '../../../types/tft';
import { EntityLink } from '../../common/EntityLink';
import { PlaystyleBadge } from '../../comps/comp-badges';
import { MetallicTierBadge } from '../../primitives/MetallicTierBadge';
import { placeColor } from '../detail-ui';
import { CostPortrait, GameSection, percent } from './champion-game-primitives';

const CompRow: React.FC<{ comp: MetaComp; currentId: string }> = ({ comp, currentId }) => {
  const { lang } = useLanguage();
  const observed = hasObservedSample(comp);
  const units = comp.units
    .map((u) => ({ u, c: champById.get(u.champId) }))
    .filter((x): x is { u: MetaComp['units'][number]; c: Champion } => Boolean(x.c))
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
          {lang === 'en' ? comp.nameEn || comp.name : comp.name}
        </EntityLink>
        <div className="mt-0.5 flex items-center gap-2">
          <PlaystyleBadge playstyle={comp.playstyle} />
          {observed ? <span className="text-[12px] text-[#8B919C]">Top 4 {percent(comp.top4Rate)}</span> : null}
        </div>
      </div>
      <div className="order-last col-span-3 md:order-none md:col-span-1 flex flex-wrap gap-1 pt-1 md:pt-0">
        {units.map(({ u, c }) => (
          <CostPortrait key={`${u.champId}-${u.row}-${u.col}`} champ={c} size={30} stars={u.stars} current={c.apiName === currentId} />
        ))}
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

export const ChampionCompsPanel: React.FC<{ champ: Champion; comps: MetaComp[] }> = ({ champ, comps }) => {
  const { locName } = useLanguage();
  if (comps.length === 0) return null;
  return (
    <GameSection
      title={tx('Comps with {name}', 'Đội hình có {name}', { name: locName(champ) })}
      right={tx('{n} comps', '{n} đội hình', { n: comps.length })}
    >
      <div className="flex flex-col gap-1">
        {comps.map((c) => (
          <CompRow key={c.id} comp={c} currentId={champ.apiName} />
        ))}
      </div>
    </GameSection>
  );
};
