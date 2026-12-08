/**
 * "Trang bị": the core build (with its recipe) and flex items.
 * Flex = the champion's own item stats when its sample is solid; otherwise items pooled over every
 * champion of the same role (role-item-insights.ts), labelled as such. Numbers are ours only; no counts.
 */
import React, { useMemo } from 'react';
import { itemById } from '../../../data/gameData';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { RoleItemInsight, UnitItemInsight } from '../../../lib/stats/insights-types';
import type { Champion } from '../../../types/tft';
import { ItemTooltipTrigger } from '../../common/TftTooltip';
import { deltaTone, GameItemSlot, GameSection, percent, signedDelta } from '../detail-game/game-primitives';

interface ItemNumbers {
  placeDelta: number;
  top4Rate: number;
}

const FLEX_SHOWN = 6;

const Numbers: React.FC<{ n?: ItemNumbers }> = ({ n }) =>
  n ? (
    <div className="truncate text-[12px] leading-tight text-[#8B919C]">
      <b className="font-bold" style={{ color: deltaTone(n.placeDelta) }}>
        {signedDelta(n.placeDelta)}
      </b>{' '}
      {tx('place', 'hạng')} · Top 4 {percent(n.top4Rate)}
    </div>
  ) : null;

const Recipe: React.FC<{ itemId: string }> = ({ itemId }) => {
  const { locName } = useLanguage();
  const parts = itemById.get(itemId)?.composition ?? [];
  if (parts.length !== 2) return null;
  return (
    <span className="ml-auto inline-flex shrink-0 items-center gap-0.5 font-display-num text-[12px] text-[#8B919C]">
      {parts.map((p, i) => {
        const part = itemById.get(p);
        return (
          <React.Fragment key={`${p}-${i}`}>
            {i > 0 ? '+' : null}
            <ItemTooltipTrigger itemId={p}>
              <img src={part?.icon} alt={part ? locName(part) : p} loading="lazy" className="w-[18px] h-[18px] rounded-[3px]" />
            </ItemTooltipTrigger>
          </React.Fragment>
        );
      })}
    </span>
  );
};

const ItemRow: React.FC<{ itemId: string; numbers?: ItemNumbers; recipe?: boolean }> = ({ itemId, numbers, recipe }) => {
  const { locName } = useLanguage();
  const item = itemById.get(itemId);
  if (!item) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-[8px] bg-[#1B1F27] px-1.5 py-1">
      <GameItemSlot itemId={itemId} size={28} />
      <div className="min-w-0">
        <div className="truncate text-[12px] font-semibold leading-tight text-[#F3F4F6]">{locName(item)}</div>
        <Numbers n={numbers} />
      </div>
      {recipe ? <Recipe itemId={itemId} /> : null}
    </div>
  );
};

const SubHead: React.FC<{ tag: string; note: string }> = ({ tag, note }) => (
  <div className="mb-1.5 flex items-baseline gap-2">
    <b className="font-tft-display text-[12px] uppercase tracking-[0.05em] text-[#E9C86F]">{tag}</b>
    <span className="truncate text-[12px] text-[#8B919C]">{note}</span>
  </div>
);

export const ChampionItemsPanel: React.FC<{
  champ: Champion;
  coreItems: string[];
  liveItems: UnitItemInsight | null;
  roleItems: RoleItemInsight | null;
}> = ({ champ, coreItems, liveItems, roleItems }) => {
  const { locName, locRole } = useLanguage();
  const core = useMemo(() => coreItems.slice(0, 3), [coreItems]);

  const { flex, ownStats, numbersFor } = useMemo(() => {
    const own = new Map((liveItems?.items ?? []).map((i) => [i.id, i]));
    const pooled = new Map((roleItems?.items ?? []).map((i) => [i.id, i]));
    // "Good" means it beats the champion's own average: items that place worse never make the flex list.
    // Emblems add a trait, they are not an item for this champion (Định 08/12/2026), so they never show here.
    const isFlex = (i: { id: string; placeDelta: number }) => {
      const it = itemById.get(i.id);
      return Boolean(it) && it?.category !== 'emblem' && !core.includes(i.id) && i.placeDelta < 0;
    };
    const ownList = (liveItems?.items ?? []).filter(isFlex);
    const useOwn = ownList.length >= 3;
    const source = useOwn
      ? [...ownList].sort((a, b) => a.placeDelta - b.placeDelta)
      : (roleItems?.items ?? []).filter(isFlex);
    return {
      flex: source.slice(0, FLEX_SHOWN).map((i) => ({ id: i.id, placeDelta: i.placeDelta, top4Rate: i.top4Rate })),
      ownStats: useOwn,
      numbersFor: (id: string): ItemNumbers | undefined => own.get(id) ?? pooled.get(id),
    };
  }, [liveItems, roleItems, core]);

  if (core.length === 0 && flex.length === 0) return null;

  return (
    <GameSection title={tx('Items', 'Trang bị')}>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        {core.length > 0 && (
          <div className="min-w-0">
            <SubHead tag={tx('Core', 'Chuẩn')} note={tx('Main build', 'Đồ chính')} />
            <div className="flex flex-col gap-1">
              {core.map((id) => (
                <ItemRow key={id} itemId={id} numbers={numbersFor(id)} recipe />
              ))}
            </div>
          </div>
        )}
        {flex.length > 0 && (
          <div className="min-w-0">
            <SubHead
              tag="Flex"
              note={
                ownStats
                  ? tx('Best on {name}', 'Đồ tốt trên {name}', { name: locName(champ) })
                  : tx('Best on {role}', 'Đồ tốt trên {role}', { role: locRole(champ) })
              }
            />
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {flex.map((it) => (
                <ItemRow key={it.id} itemId={it.id} numbers={it} />
              ))}
            </div>
          </div>
        )}
      </div>
    </GameSection>
  );
};
