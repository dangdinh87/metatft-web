/**
 * Hover card on a tier-list comp name: when to go for the comp and its core items, without opening the
 * row. Asked for by newer players (they want "when to play" and "core items" at a glance); the open row
 * still has the full guide. Mouse only: on touch a tap opens the row, which already shows all of it.
 *
 * Content, each block only when the comp has it:
 *   - "Khi nào chơi": the comp's own coaching lines (generated filler lines are skipped);
 *   - "Khởi đầu" / "Mảnh đồ ưu tiên": early units and the item components to take;
 *   - "Đồ chính": up to three item holders, carry first, three items each.
 */
import { compCarouselPriority } from './ItemBagOptimizer';
import React from 'react';
import { champById, getCostColor, itemById, resolveCanonicalItemId } from '../../data/gameData';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { BoardUnit, MetaComp } from '../../types/tft';
import { ChampionImage } from '../common/ChampionImage';
import { RichTooltipTrigger } from '../common/TftTooltip';
import { playstyleLabel } from './comp-badges';
import { CompBoostIcons } from './comp-item-boosts-ui';

/** Lines the clustering engine / EN fallback write for every comp: they say nothing about this one. */
const GENERIC_WHEN_TO_PLAY = [
  /^Đội hình nổi lên từ/i,
  /^Khởi đầu thuận lợi với mảnh đồ chuẩn/i,
  /^Open with strong components for/i,
  /^Low lobby contention on/i,
  /^Comp found in ranked games/i,
];

export function meaningfulWhenToPlay(lines: readonly string[]): string[] {
  return lines.map((l) => l.trim()).filter((l) => l && !GENERIC_WHEN_TO_PLAY.some((re) => re.test(l)));
}

const canHover = () => typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mb-1.5 text-[12px] text-[#8B919C]">{children}</div>
);

const ItemTile: React.FC<{ id: string; size?: number }> = ({ id, size = 24 }) => {
  const { locName } = useLanguage();
  const item = itemById.get(resolveCanonicalItemId(id)) ?? itemById.get(id);
  if (!item?.icon) return null;
  return (
    <img
      src={item.icon}
      alt={locName(item)}
      title={locName(item)}
      width={size}
      height={size}
      loading="lazy"
      className="rounded-[4px] bg-[#0F1218] object-cover shrink-0"
      style={{ width: size, height: size }}
    />
  );
};

const UnitFace: React.FC<{ champId: string; size: number }> = ({ champId, size }) => {
  const { locName } = useLanguage();
  const champ = champById.get(champId);
  if (!champ) return null;
  return (
    <span
      className="rounded-full overflow-hidden bg-[#0F1218] shrink-0"
      style={{ width: size, height: size, boxShadow: `inset 0 0 0 1.5px ${getCostColor(champ.cost).border}` }}
      title={locName(champ)}
    >
      <ChampionImage championId={champ.apiName} kind="portrait" alt={locName(champ)} loading="lazy" className="w-full h-full object-cover" />
    </span>
  );
};

interface CompPeekCardProps {
  comp: MetaComp;
  name: string;
  whenToPlay: readonly string[];
  /** Board units, carry first */
  units: readonly BoardUnit[];
}

const CompPeekCard: React.FC<CompPeekCardProps> = ({ comp, name, whenToPlay, units }) => {
  const { locName } = useLanguage();
  const lines = meaningfulWhenToPlay(whenToPlay).slice(0, 3);
  const early = comp.earlyUnits.filter((id) => champById.has(id)).slice(0, 4);
  const components = compCarouselPriority(comp, 3);
  const holders = units.filter((u) => u.items.length > 0 && champById.has(u.champId)).slice(0, 3);

  return (
    <div className="px-3 pt-2.5 pb-3 space-y-3">
      <div>
        <div className="text-[13px] font-semibold leading-snug text-[#F3F4F6]">{name}</div>
        <div className="mt-0.5 text-[12px] text-[#8B919C]">{playstyleLabel(comp.playstyle)}</div>
      </div>

      {lines.length > 0 && (
        <div>
          <Label>{tx('When to play', 'Khi nào nên chơi')}</Label>
          <ul className="space-y-1">
            {lines.map((l) => (
              <li key={l} className="text-[12px] leading-snug text-[#E5E7EB]">
                {l}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(early.length > 0 || components.length > 0) && (
        <div className="flex gap-5">
          {early.length > 0 && (
            <div>
              <Label>{tx('Opener', 'Khởi đầu')}</Label>
              <div className="flex gap-1">
                {early.map((id) => (
                  <UnitFace key={id} champId={id} size={26} />
                ))}
              </div>
            </div>
          )}
          {components.length > 0 && (
            <div>
              <Label>{tx('Components', 'Mảnh đồ ưu tiên')}</Label>
              <div className="flex gap-1">
                {components.map((id) => (
                  <ItemTile key={id} id={id} size={26} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <CompBoostIcons comp={comp} />

      {holders.length > 0 && (
        <div>
          <Label>{tx('Core items', 'Đồ chính')}</Label>
          <ul className="space-y-1.5">
            {holders.map((u) => {
              const champ = champById.get(u.champId)!;
              return (
                <li key={`${u.champId}-${u.row}-${u.col}`} className="flex items-center gap-2">
                  <UnitFace champId={u.champId} size={26} />
                  <span className="flex-1 min-w-0 truncate text-[12px] text-[#E5E7EB]">{locName(champ)}</span>
                  <span className="flex gap-1">
                    {u.items.slice(0, 3).map((id, i) => (
                      <ItemTile key={`${id}-${i}`} id={id} />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

/** Wraps the comp name: hover (mouse) for the peek card after a short pause, so sweeping down the list stays quiet. */
export const CompPeekTrigger: React.FC<CompPeekCardProps & { children: React.ReactNode; className?: string }> = ({
  children,
  className,
  ...card
}) => (
  <RichTooltipTrigger
    className={className}
    widthClass="w-[300px]"
    openDelayMs={350}
    disabled={!canHover()}
    renderContent={() => <CompPeekCard {...card} />}
  >
    {children}
  </RichTooltipTrigger>
);
