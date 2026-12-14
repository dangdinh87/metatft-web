/**
 * "Trang bị": the core build (with its recipe) and flex items.
 * Flex = the champion's own items that beat its average AND were held in enough games. No role-wide pool any more:
 * pooled over every tank it put Infinity Edge on Annie (10/12/2026). Thin sample → no flex list, never a guess.
 * While the item request is in flight the section shows placeholders, not the shared static build.
 * Numbers are ours only; no counts.
 */
import React, { useMemo } from 'react';
import { itemById } from '../../../data/gameData';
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

const PlaceholderRows: React.FC<{ rows: number }> = ({ rows }) => (
  <div className="flex flex-col gap-1" aria-hidden="true">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="h-[36px] animate-pulse rounded-[8px] bg-[#1B1F27]" />
    ))}
  </div>
);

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
  /** The item request is still in flight. */
  loading: boolean;
  liveItems: UnitItemInsight | null;
  /** The champion's games in the same server/rank (the units table), to turn pick rates into a game count. */
  unitGames?: number;
}> = ({ champ, coreItems, loading, liveItems, unitGames }) => {
  const { locName } = useLanguage();
  const core = useMemo(() => coreItems.slice(0, 3), [coreItems]);

  const fromMatches = (liveItems?.items.length ?? 0) > 0;

  const { flex, numbersFor } = useMemo(() => {
    const own = new Map((liveItems?.items ?? []).map((i) => [i.id, i]));
    // "Good" means it beats the champion's own average on a real sample: items that place worse, or that only a
    // handful of boards held, never make the flex list.
    // Emblems add a trait, they are not an item for this champion (Định 08/12/2026), so they never show here.
    const isFlex = (i: { id: string; placeDelta: number; pickRate: number }) => {
      const it = itemById.get(i.id);
      if (!it || it.category === 'emblem' || core.includes(i.id) || i.placeDelta >= 0) return false;
      if (i.pickRate < FLEX_MIN_PICK_RATE) return false;
      return !unitGames || (i.pickRate / 100) * unitGames >= FLEX_MIN_GAMES;
    };
    return {
      flex: (liveItems?.items ?? [])
        .filter(isFlex)
        .sort((a, b) => a.placeDelta - b.placeDelta)
        .slice(0, FLEX_SHOWN)
        .map((i) => ({ id: i.id, placeDelta: i.placeDelta, top4Rate: i.top4Rate })),
      numbersFor: (id: string): ItemNumbers | undefined => own.get(id),
    };
  }, [liveItems, core, unitGames]);

  if (loading) {
    return (
      <GameSection title={tx('Items', 'Trang bị')}>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
          <div className="min-w-0">
            <SubHead tag={tx('Core', 'Chuẩn')} note={tx('Loading match stats…', 'Đang tải số trận…')} />
            <PlaceholderRows rows={3} />
          </div>
        </div>
      </GameSection>
    );
  }

  if (core.length === 0 && flex.length === 0) return null;
  const baseAvg = fromMatches && liveItems?.avgPlace ? liveItems.avgPlace : undefined;

  return (
    <GameSection title={tx('Items', 'Trang bị')}>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        {core.length > 0 && (
          <div className="min-w-0">
            <SubHead
              tag={tx('Core', 'Chuẩn')}
              note={fromMatches ? tx('Most built', 'Hay lên nhất') : tx('General suggestion · no match stats yet', 'Gợi ý chung · chưa có số trận')}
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
      {baseAvg ? (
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
