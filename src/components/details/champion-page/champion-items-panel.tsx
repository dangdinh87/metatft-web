/**
 * "Trang bị": the core build (with its recipe) and flex items.
 * Core = the game's suggestion for the champion's role (Owner 14/12/2026: "đồ chuẩn giống trong game"); match numbers
 * sit next to an item only when enough boards held it, else a 1-cost's 20-game items read as a verdict.
 * Flex = the champion's own items that beat its average AND were held in enough games. No role-wide pool any more:
 * pooled over every tank it put Infinity Edge on Annie (10/12/2026). Thin sample → no flex list, never a guess.
 * Numbers are ours only; no counts.
 */
import React, { useMemo } from 'react';
import { itemById } from '../../../data/gameData';
import { UTILITY_ITEM_IDS } from '../../../lib/game-item-suggestions';
import { useLanguage } from '../../../lib/i18n/LanguageContext';
import { tx } from '../../../lib/i18n/tx';
import type { UnitItemInsight } from '../../../lib/stats/insights-types';
import type { Champion } from '../../../types/tft';
import { ItemTooltipTrigger } from '../../common/TftTooltip';
import { deltaTone, GameItemSlot, GameSection, percent, signedDelta } from '../detail-game/game-primitives';

interface ItemNumbers {
  placeDelta: number;
  top4Rate: number;
}

/** Two decimals, as the comp list shows average places */
const place = (n: number) => n.toFixed(2);

const FLEX_SHOWN = 6;
/**
 * An item needs this share of the champion's boards AND this many estimated games to be a flex pick: Shojin at 1.4%
 * (~27 of Annie's 1,905 games) topped the list at −1.10 place, ahead of Crownguard at 10%.
 */
const FLEX_MIN_PICK_RATE = 2;
const FLEX_MIN_GAMES = 30;

/**
 * "Hạng TB 4.12 · Top 4 49.7%": the champion's average place in games it held the item, green when better than
 * its average without a filter, red when worse. Owner 14/12/2026 "tham số khá khó hiểu": a bare "−0.13 hạng"
 * read as nothing (less of what? better or worse?).
 */
const Numbers: React.FC<{ n?: ItemNumbers; baseAvg?: number }> = ({ n, baseAvg }) =>
  n ? (
    <div className="truncate text-[12px] leading-tight text-[#8B919C]">
      {baseAvg ? (
        <>
          {tx('Avg place', 'Hạng TB')}{' '}
          <b className="font-bold" style={{ color: deltaTone(n.placeDelta) }}>
            {place(baseAvg + n.placeDelta)}
          </b>
        </>
      ) : (
        <b className="font-bold" style={{ color: deltaTone(n.placeDelta) }}>
          {signedDelta(n.placeDelta)}
        </b>
      )}{' '}
      · Top 4 {percent(n.top4Rate)}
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

const ItemRow: React.FC<{ itemId: string; numbers?: ItemNumbers; baseAvg?: number; recipe?: boolean }> = ({
  itemId,
  numbers,
  baseAvg,
  recipe,
}) => {
  const { locName } = useLanguage();
  const item = itemById.get(itemId);
  if (!item) return null;
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-[8px] bg-[#1B1F27] px-1.5 py-1">
      <GameItemSlot itemId={itemId} size={28} />
      <div className="min-w-0">
        <div className="truncate text-[12px] font-semibold leading-tight text-[#F3F4F6]">{locName(item)}</div>
        <Numbers n={numbers} baseAvg={baseAvg} />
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
  /** The champion's games in the same server/rank (the units table), to turn pick rates into a game count. */
  unitGames?: number;
}> = ({ champ, coreItems, liveItems, unitGames }) => {
  const { lang, locName } = useLanguage();
  const roleLabel = (lang === 'vi' ? champ.roleLabel : champ.roleLabelEn) || champ.roleLabelEn || '';
  const core = useMemo(() => coreItems.slice(0, 3), [coreItems]);

  const { flex, numbersFor } = useMemo(() => {
    // A real sample: enough of the champion's boards held the item. Below it there are no numbers and no flex pick.
    const enough = (i: { pickRate: number }) =>
      i.pickRate >= FLEX_MIN_PICK_RATE && (!unitGames || (i.pickRate / 100) * unitGames >= FLEX_MIN_GAMES);
    const sampled = (liveItems?.items ?? []).filter(enough);
    const own = new Map(sampled.map((i) => [i.id, i]));
    // "Good" means it beats the champion's own average. Emblems add a trait (Định 08/12/2026) and Tactician's items
    // add a unit or slot: neither is an item for this champion, so they never show here.
    const isFlex = (i: { id: string; placeDelta: number }) => {
      const it = itemById.get(i.id);
      if (!it || it.category === 'emblem' || UTILITY_ITEM_IDS.has(i.id)) return false;
      return !core.includes(i.id) && i.placeDelta < 0;
    };
    return {
      flex: sampled
        .filter(isFlex)
        .sort((a, b) => a.placeDelta - b.placeDelta)
        .slice(0, FLEX_SHOWN)
        .map((i) => ({ id: i.id, placeDelta: i.placeDelta, top4Rate: i.top4Rate })),
      numbersFor: (id: string): ItemNumbers | undefined => own.get(id),
    };
  }, [liveItems, core, unitGames]);

  if (core.length === 0 && flex.length === 0) return null;
  const baseAvg = liveItems?.avgPlace || undefined;
  const anyNumbers = flex.length > 0 || core.some((id) => numbersFor(id));

  return (
    <GameSection title={tx('Items', 'Trang bị')}>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        {core.length > 0 && (
          <div className="min-w-0">
            <SubHead
              tag={tx('Core', 'Chuẩn')}
              note={
                roleLabel
                  ? tx('Suggested in game · {role}', 'Gợi ý trong game · {role}', { role: roleLabel })
                  : tx('Suggested in game', 'Gợi ý trong game')
              }
            />
            <div className="flex flex-col gap-1">
              {core.map((id) => (
                <ItemRow key={id} itemId={id} numbers={numbersFor(id)} baseAvg={baseAvg} recipe />
              ))}
            </div>
          </div>
        )}
        {flex.length > 0 && (
          <div className="min-w-0">
            <SubHead
              tag="Flex"
              note={tx('Best on {name}', 'Đồ tốt trên {name}', { name: locName(champ) })}
            />
            <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {flex.map((it) => (
                <ItemRow key={it.id} itemId={it.id} numbers={it} baseAvg={baseAvg} />
              ))}
            </div>
          </div>
        )}
      </div>
      {baseAvg && anyNumbers ? (
        <p className="mt-2 text-[12px] text-[#8B919C]">
          {tx(
            '{name} overall: avg place {avg}. Green = better with the item, red = worse.',
            '{name} nói chung: hạng TB {avg}. Xanh = cầm món đó tốt hơn, đỏ = kém hơn.',
            { name: locName(champ), avg: place(baseAvg) }
          )}
        </p>
      ) : null}
    </GameSection>
  );
};
