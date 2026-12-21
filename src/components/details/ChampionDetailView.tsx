import React from 'react';
import { champById } from '../../data/gameData';
import { ACTIVE_SET } from '../../data/set-registry';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { Mascot } from '../common/mascot';
import { RegionFlag, regionName } from '../Navbar';
import { type DetailPageCommonProps } from './detailTypes';
import { UnitPatchTrendBlock } from './UnitLiveStats';
import { CostPortrait } from './detail-game/game-primitives';
import { ChampionAbilityCard } from './champion-page/champion-ability-card';
import { ChampionStatCard } from './champion-page/champion-stat-card';
import { ChampionIdentityCard } from './champion-page/champion-identity-card';
import { ChampionItemsPanel } from './champion-page/champion-items-panel';
import { ChampionTraitsPanel } from './champion-page/champion-traits-panel';
import { ChampionCompsPanel } from './champion-page/champion-comps-panel';
import { ChampionSpreadPanel } from './champion-page/champion-spread-panel';
import { useChampionPageData } from './champion-page/use-champion-page-data';

/**
 * Champion detail, laid out like Blitz's champion page (owner 21/12/2026: "học hỏi style của blitz"):
 *   header = portrait, breadcrumb, title, one line on what the page holds;
 *   left   = identity card (art, cost, role, traits, unlock, top items), stars and items held, traits;
 *   right  = performance (tier, avg place, top 4, top 1, pick, spread), ability with base-stat tiles,
 *            items players build, comps fielding the champion, patch trend.
 * Phones read one column in that order of use: identity, performance, items, comps, ability, the rest.
 * Every number comes from ranked boards or the set data; nothing from the game client's role suggestion.
 */

export const ChampionDetailView: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack }) => {
  const { locName, t } = useLanguage();
  const champ = champById.get(id);
  const { unitRow, liveItems, liveItemsSettled, trend, comps } = useChampionPageData(champ, region, rankFilter);

  if (!champ) {
    return (
      <div className="py-16 text-center">
        <Mascot size={64} mood="surprised" className="mx-auto mb-3" />
        <p className="text-[14px] text-[#E5E7EB]">{tx('Champion not found', 'Không tìm thấy tướng')}</p>
        <button
          type="button"
          onClick={onBack}
          className="mt-3 h-8 px-3 rounded-[8px] bg-[#1F222B] hover:bg-[#262A34] text-[12px] text-[#E5E7EB] cursor-pointer"
        >
          {tx('Back', 'Quay lại')}
        </button>
      </div>
    );
  }

  const name = locName(champ);

  return (
    <div className="space-y-4 pb-12">
      {/* Header, Blitz style: portrait in its cost frame, breadcrumb, title, what the page holds */}
      <header className="flex items-center gap-3.5">
        <CostPortrait champ={champ} size={64} current />
        <div className="min-w-0">
          <nav aria-label={tx('Breadcrumb', 'Đường dẫn')} className="flex items-center gap-1 text-[12px] text-[#9CA3AF]">
            <button type="button" onClick={onBack} className="hover:text-white cursor-pointer">
              {tx('Champions', 'Tướng')}
            </button>
            <span aria-hidden="true">/</span>
            <span className="truncate text-[#C3C8D0]">{name}</span>
          </nav>
          <h1 className="truncate text-[22px] sm:text-[26px] font-bold leading-tight text-[#F3F4F6]">
            {tx('{name}: items & comps', '{name}: lên đồ & đội hình', { name })}
          </h1>
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-[#9CA3AF]">
            {tx('Patch {p} stats · items, comps, placement and pick rate', 'Số liệu bản {p} · trang bị, đội hình, hạng TB và tỉ lệ chọn', {
              p: ACTIVE_SET.patch,
            })}
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <RegionFlag region={region} />
              {regionName(t(`region.${region}`))}
            </span>
          </p>
        </div>
      </header>

      {/* Phones: one flex column ordered by use; lg: two columns (each column's wrapper is display:contents below lg) */}
      <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="contents lg:flex lg:flex-col lg:gap-2.5">
          <div className="order-1 lg:order-none anim-rise">
            <ChampionIdentityCard champ={champ} liveItems={liveItems} />
          </div>
          <div className="order-6 lg:order-none flex flex-col gap-2.5">
            <ChampionSpreadPanel stars={liveItems?.stars} itemCounts={liveItems?.itemCounts} />
          </div>
          <div className="order-7 lg:order-none">
            <ChampionTraitsPanel champ={champ} />
          </div>
        </aside>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2.5">
          <div className="order-2 lg:order-none anim-rise [--i:1]">
            <ChampionStatCard row={unitRow} />
          </div>
          <div className="order-5 lg:order-none">
            <ChampionAbilityCard champ={champ} />
          </div>
          <div className="order-3 lg:order-none">
            <ChampionItemsPanel champ={champ} liveItems={liveItems} settled={liveItemsSettled} />
          </div>
          <div className="order-4 lg:order-none">
            <ChampionCompsPanel champ={champ} comps={comps} />
          </div>
          {trend && (
            <div className="order-8 lg:order-none">
              <UnitPatchTrendBlock trend={trend} unitName={name} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChampionDetailView;
