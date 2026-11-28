import React, { useMemo, useState } from 'react';
import { itemById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { UnitBuildStat, UnitItemInsight, UnitItemStat, UnitPatchTrend } from '../../lib/stats/insights-types';
import { EntityLink } from '../common/EntityLink';
import { ItemIcon } from '../common/ItemIcon';
import { ItemTooltipTrigger } from '../common/TftTooltip';
import { PlaceDelta } from '../primitives/PlaceDelta';
import { TftSegmented } from '../primitives/TftSegmented';
import { deltaColor, placeColor, SectionHead } from './detail-ui';

/**
 * Live champion numbers from stored ranked boards: which items and 3-item builds the champion
 * finishes best with, and how its average place moved across patches. Both blocks are handed
 * data only when it is solid; the caller renders nothing otherwise.
 */

type Mode = 'best' | 'common';

const BUILD_ROWS = 4;
const ITEM_ROWS = 8;
const COLS = 'grid grid-cols-[42px_44px_44px_44px] items-center gap-x-1 text-right';

const ItemLink: React.FC<{ id: string }> = ({ id }) => (
  // Tooltip trigger outside the anchor so clicks in the portaled tooltip don't bubble into the link
  <ItemTooltipTrigger itemId={id}>
    <EntityLink kind="item" id={id} className="inline-flex shrink-0">
      <ItemIcon itemId={id} size="sm" showTooltip={false} className="cursor-pointer hover:border-[#D4A853] transition-colors" />
    </EntityLink>
  </ItemTooltipTrigger>
);

const StatCells: React.FC<{ stat: UnitItemStat | UnitBuildStat }> = ({ stat }) => (
  <span className={COLS}>
    <span className="font-mono-num text-[12px] font-semibold" style={{ color: placeColor(stat.avgPlace) }}>
      {stat.avgPlace.toFixed(2)}
    </span>
    <span className="text-[12px] font-semibold" style={{ color: deltaColor(stat.placeDelta) }}>
      <PlaceDelta delta={stat.placeDelta} />
    </span>
    <span className="font-mono-num text-[11px] text-[#D1D5DB]">{stat.top4Rate.toFixed(0)}%</span>
    <span className="font-mono-num text-[11px] text-[#9CA3AF]">{stat.pickRate.toFixed(0)}%</span>
  </span>
);

const ColumnHead: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center gap-2 pb-1.5 border-b border-white/[0.06] text-[11px] text-[#8B919C]">
    <span className="min-w-0 flex-1 truncate">{label}</span>
    <span className={COLS}>
      <span>{tx('Avg', 'Hạng')}</span>
      <span>{tx('Change', 'Chênh')}</span>
      <span>Top 4</span>
      <span>{tx('Pick', 'TL chọn')}</span>
    </span>
  </div>
);

export const UnitLiveItems: React.FC<{ data: UnitItemInsight; unitName: string }> = ({ data, unitName }) => {
  const { lang, locName } = useLanguage();
  const [mode, setMode] = useState<Mode>('best');

  // Server order is best average first (shrunk toward the champion's own average)
  const builds = useMemo(() => {
    const list = data.builds.filter((b) => b.items.every((id) => itemById.has(id)));
    return (mode === 'best' ? list : [...list].sort((a, b) => b.pickRate - a.pickRate)).slice(0, BUILD_ROWS);
  }, [data.builds, mode]);
  const items = useMemo(() => {
    const list = data.items.filter((i) => itemById.has(i.id));
    return (mode === 'best' ? list : [...list].sort((a, b) => b.pickRate - a.pickRate)).slice(0, ITEM_ROWS);
  }, [data.items, mode]);

  if (builds.length === 0 && items.length === 0) return null;

  return (
    <section className="py-4 first:pt-0 border-b border-white/[0.06]">
      <SectionHead
        lang={lang}
        title={tx('Items on {name}', 'Trang bị trên {name}', { name: unitName })}
        sub={tx(
          'Average place of games where {name} holds them. Change is vs the unit average.',
          'Hạng trung bình của ván {name} cầm các món này. Chênh lệch tính so với hạng TB của tướng.',
          { name: unitName }
        )}
        right={
          <TftSegmented<Mode>
            size="xs"
            ariaLabel={tx('Order items', 'Thứ tự trang bị')}
            value={mode}
            onChange={setMode}
            options={[
              { value: 'best', label: tx('Best', 'Hiệu quả') },
              { value: 'common', label: tx('Popular', 'Phổ biến') },
            ]}
          />
        }
      />

      <div className="mt-3 grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2">
        {builds.length > 0 && (
          <div className="min-w-0">
            <ColumnHead label={tx('3-item builds', 'Bộ 3 món')} />
            <ul className="divide-y divide-white/[0.06]">
              {builds.map((b) => (
                <li key={b.items.join('+')} className="flex items-center gap-2 py-2">
                  <span className="flex min-w-0 flex-1 items-center gap-1">
                    {b.items.map((id, i) => (
                      <ItemLink key={`${id}-${i}`} id={id} />
                    ))}
                  </span>
                  <StatCells stat={b} />
                </li>
              ))}
            </ul>
          </div>
        )}

        {items.length > 0 && (
          <div className="min-w-0">
            <ColumnHead label={tx('Single items', 'Từng món')} />
            <ul className="divide-y divide-white/[0.06]">
              {items.map((it) => {
                const def = itemById.get(it.id);
                return (
                  <li key={it.id} className="flex items-center gap-2 py-2">
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <ItemLink id={it.id} />
                      <span className="truncate text-[12px] text-[#E5E7EB]">{def ? locName(def) : it.id}</span>
                    </span>
                    <StatCells stat={it} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
};

export const UnitPatchTrendBlock: React.FC<{ trend: UnitPatchTrend; unitName: string }> = ({ trend, unitName }) => {
  const { lang } = useLanguage();
  const last = trend.points[trend.points.length - 1];
  const before = trend.points[trend.points.length - 2];
  const delta = Number((last.avgPlace - before.avgPlace).toFixed(2));

  return (
    <section className="py-4 first:pt-0 border-b border-white/[0.06]">
      <SectionHead
        lang={lang}
        title={tx('Average place by patch', 'Hạng TB qua các bản cập nhật')}
        sub={tx(
          '{name} across recent patches, from ranked games.',
          '{name} ở các bản gần đây, tính từ ván xếp hạng.',
          { name: unitName }
        )}
      />
      <div className="mt-3 flex flex-wrap items-end gap-x-7 gap-y-3">
        {trend.points.map((p) => (
          <div key={p.patch}>
            <div className="text-[11px] text-[#8B919C]">{tx('Patch {p}', 'Bản {p}', { p: p.patch })}</div>
            <div className="mt-1 font-mono-num text-[15px] font-semibold" style={{ color: placeColor(p.avgPlace) }}>
              {p.avgPlace.toFixed(2)}
            </div>
          </div>
        ))}
        <div className="text-[12px]">
          <span className="font-semibold" style={{ color: deltaColor(delta) }}>
            <PlaceDelta delta={delta} />
          </span>{' '}
          <span className="text-[#8B919C]">{tx('vs patch {p}', 'so với bản {p}', { p: before.patch })}</span>
        </div>
      </div>
    </section>
  );
};
