import React from 'react';
import { EntityJumpSearch } from './detail-game/entity-jump-search';
import { champById } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { Mascot } from '../common/mascot';
import { type DetailPageCommonProps } from './detailTypes';
import { UnitPatchTrendBlock } from './UnitLiveStats';
import { CostPortrait } from './detail-game/game-primitives';
import { DetailPageHeader } from './detail-game/detail-page-header';
import { ChampionAbilityCard } from './champion-page/champion-ability-card';
import { ChampionStatCard } from './champion-page/champion-stat-card';
import { ChampionIdentityCard } from './champion-page/champion-identity-card';
import { ChampionItemsPanel } from './champion-page/champion-items-panel';
import { ChampionTraitsPanel } from './champion-page/champion-traits-panel';
import { ChampionCompsPanel } from './champion-page/champion-comps-panel';
import { ChampionSpreadPanel } from './champion-page/champion-spread-panel';
import { SmeechUnlockPanel } from './champion-page/smeech-unlock-panel';
import { useSmeechBoards } from './champion-page/use-smeech-boards';
import { SMEECH_ID } from '../../lib/smeech/smeech-unlock';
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

export const ChampionDetailView: React.FC<DetailPageCommonProps> = ({ id, region, rankFilter, onBack, onOpenInBuilder }) => {
  const { locName } = useLanguage();
  const champ = champById.get(id);
  const { unitRow, liveItems, liveItemsSettled, trend, comps } = useChampionPageData(champ, region, rankFilter);

  const isSmeech = id === SMEECH_ID;
  const smeechBoards = useSmeechBoards(isSmeech, region, rankFilter);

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
      <DetailPageHeader
        icon={<CostPortrait champ={champ} size={64} current />}
        hubLabel={tx('Champions', 'Tướng')}
        onHub={onBack}
        name={name}
        title={tx('{name}: items & comps', '{name}: lên đồ & đội hình', { name })}
        about={tx('items, comps, placement and pick rate', 'trang bị, đội hình, hạng TB và tỉ lệ chọn')}
        region={region}
        right={<EntityJumpSearch kind="unit" currentId={champ.apiName} />}
      />

      {/* Phones: one flex column ordered by use; lg: two columns (each column's wrapper is display:contents below lg) */}
      <div className="flex flex-col gap-2.5 lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="contents lg:flex lg:flex-col lg:gap-2.5">
          <div className="order-1 lg:order-none anim-rise">
            <ChampionIdentityCard champ={champ} liveItems={liveItems} settled={liveItemsSettled} />
          </div>
          <div className="order-6 lg:order-none flex flex-col gap-2.5">
            <ChampionSpreadPanel stars={liveItems?.stars} />
          </div>
          <div className="order-7 lg:order-none">
            <ChampionTraitsPanel champ={champ} />
          </div>
        </aside>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-2.5">
          <div className="order-2 lg:order-none anim-rise [--i:1]">
            <ChampionStatCard row={unitRow} />
          </div>
          {isSmeech && (
            <div className="order-2 lg:order-none">
              <SmeechUnlockPanel boards={smeechBoards} onOpenInBuilder={onOpenInBuilder} />
            </div>
          )}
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
