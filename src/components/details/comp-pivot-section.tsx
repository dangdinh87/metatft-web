/**
 * "Đội dễ đổi sang" on the comp page: where to go when the comp is contested or its units do not come, and what is kept
 * on the way, finished items and units (lib/comps/pivot-comps.ts).
 */
import React from 'react';
import type { PivotComp } from '../../lib/comps/pivot-comps';
import { tx } from '../../lib/i18n/tx';
import type { MetaComp } from '../../types/tft';
import { ChampPortrait } from '../common/ChampPortrait';
import { EntityLink } from '../common/EntityLink';
import { PlaystyleBadge } from '../comps/comp-badges';
import { ItemLink } from '../comps/comp-item-link';
import { MetallicTierBadge } from '../primitives/MetallicTierBadge';
import { placeColor } from './detail-ui';

const Kept: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-center gap-2.5">
    <span className="w-[68px] shrink-0 text-[12px] leading-tight text-[#9CA3AF]">{label}</span>
    <div className="flex min-w-0 flex-wrap gap-1">{children}</div>
  </div>
);

export const CompPivotSection: React.FC<{ pivots: readonly PivotComp[]; nameOf: (c: MetaComp) => string }> = ({ pivots, nameOf }) => (
  <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
    {pivots.map(({ comp, units, items }) => (
      <li key={comp.id} className="min-w-0 space-y-2.5 rounded-[8px] bg-[#111318] p-3">
        <div className="flex items-center gap-2.5">
          <MetallicTierBadge tier={comp.tier} size="md" />
          <div className="min-w-0 flex-1">
            <EntityLink kind="comp" id={comp.id} className="block truncate text-[14px] font-semibold text-[#F3F4F6] hover:text-white focus-ring-brand">
              {nameOf(comp)}
            </EntityLink>
            <p className="text-[12px] text-[#9CA3AF]">
              {tx('Avg place', 'Hạng TB')}{' '}
              <span className="font-mono-num font-semibold" style={{ color: placeColor(comp.avgPlace) }}>
                {comp.avgPlace.toFixed(2)}
              </span>
            </p>
          </div>
          <PlaystyleBadge playstyle={comp.playstyle} levelBoards={comp.levelBoards} />
        </div>
        {items.length > 0 && (
          <Kept label={tx('Keep items', 'Giữ đồ')}>
            {[...new Set(items)].map((id) => (
              <ItemLink key={id} itemId={id} size="sm" />
            ))}
          </Kept>
        )}
        {units.length > 0 && (
          <Kept label={tx('Keep units', 'Giữ tướng')}>
            {units.map((id) => (
              <ChampPortrait key={id} champId={id} size="xxs" />
            ))}
          </Kept>
        )}
      </li>
    ))}
  </ul>
);
