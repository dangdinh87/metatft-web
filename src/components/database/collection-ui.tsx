/**
 * Game pieces for the database page's tabs and the "Vũ trụ ĐTCL" collection, drawn with the TFT client's own art
 * (public/tft/collection, from CommunityDragon game/assets/ux/tft/outofgame — owner 21/12/2026: "dùng các icon thể
 * hiện cho linh thú, sàn... giống trong game", "bậc thì show icon"):
 *  - ContentIcon: the client's content-type glyphs (tactician, arena, boom, portal), cream on transparent, used as a CSS mask
 *    so they take the text colour of the tab they sit in.
 *  - RarityGem: the TFT rarity gems (Standard, Legendary, Mythic, Prestige; Exalted cropped from an in-game screenshot,
 *    CommunityDragon has no file for it).
 *  - GameTabs: a row of tabs in the header's look (icon, label, count as a corner superscript, sliding gold bar);
 *    scrolls sideways on phones.
 */
import React, { useEffect, useId, useRef } from 'react';
import { scrollBehavior } from '../../lib/ui/scroll-behavior';
import { NavTabIndicator, navTabClass } from '../common/nav-tab-style';
import { tx } from '../../lib/i18n/tx';

/** Client glyphs in public/tft/collection: content types (tactician, arena, boom, portal) and the game's own section icons
 * (champion helmet, item, active traits, augment cards — game/assets/ux/tft skilltree + regionportals). */
export type ContentKind =
  | 'tactician' | 'arena' | 'boom' | 'portal' | 'champion' | 'item' | 'trait' | 'augment'
  // the header's Tools and Players menus: crossed swords, the emblem spatula, the shop reroll arrow, the top-2 trophy,
  // the top-4 medal (game/assets/ux/tft regionportals + skillicons + shopbuttonicons)
  | 'builder' | 'emblem' | 'reroll' | 'leaderboard' | 'history';

export const ContentIcon: React.FC<{ kind: ContentKind; className?: string }> = ({ kind, className = 'size-5' }) => (
  <span
    aria-hidden="true"
    className={`inline-block shrink-0 bg-current ${className}`}
    style={{
      maskImage: `url(/tft/collection/icon-${kind}.png)`,
      WebkitMaskImage: `url(/tft/collection/icon-${kind}.png)`,
      maskSize: 'contain',
      WebkitMaskSize: 'contain',
      maskRepeat: 'no-repeat',
      WebkitMaskRepeat: 'no-repeat',
      maskPosition: 'center',
      WebkitMaskPosition: 'center',
    }}
  />
);

export type Rarity = 'standard' | 'legendary' | 'mythic' | 'prestige' | 'exalted';

/** The game's rarities, rarest first, with their gem colour (Treasure Realms) */
export const RARITIES: Record<Rarity, { label: () => string; color: string }> = {
  exalted: { label: () => tx('Exalted', 'Trác Việt'), color: '#8FDCF2' },
  prestige: { label: () => tx('Prestige', 'Hàng Hiệu'), color: '#FFBD59' },
  mythic: { label: () => tx('Mythic', 'Thần Thoại'), color: '#DB75FF' },
  legendary: { label: () => tx('Legendary', 'Huyền Thoại'), color: '#666EFF' },
  standard: { label: () => tx('Standard', 'Tiêu Chuẩn'), color: '#74CD59' },
};
export const isRarity = (r: string | undefined): r is Rarity => !!r && r in RARITIES;

export const RarityGem: React.FC<{ rarity: Rarity; className?: string; title?: boolean }> = ({ rarity, className = 'size-5', title = true }) => (
  <img
    src={`/tft/collection/gem-${rarity}.png`}
    alt={title ? RARITIES[rarity].label() : ''}
    title={title ? RARITIES[rarity].label() : undefined}
    className={`shrink-0 object-contain ${className}`}
  />
);

export interface GameTab<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  count?: number;
}

export function GameTabs<T extends string>({
  value,
  tabs,
  onChange,
  ariaLabel,
  className = '',
}: {
  value: T;
  tabs: ReadonlyArray<GameTab<T>>;
  onChange: (v: T) => void;
  ariaLabel: string;
  className?: string;
}) {
  // The header's tab look and its sliding gold bar (common/nav-tab-style.tsx); one bar per row
  const indicatorId = `game-tabs-${useId()}`;
  // A row wider than the screen keeps the active tab in view (the header's nav does the same)
  const rowRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = rowRef.current;
    const el = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !el || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: Math.max(0, el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2), behavior: scrollBehavior() });
  }, [value]);
  return (
    <div ref={rowRef} role="tablist" aria-label={ariaLabel} className={`scroll-row relative flex h-10 gap-1 overflow-x-auto ${className}`}>
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button key={t.value} type="button" role="tab" aria-selected={active} onClick={() => onChange(t.value)} className={`${navTabClass(active)} gap-1.5`}>
            {t.icon}
            {t.label}
            {/* The count as a small superscript in the label's corner (owner 21/12: "để lên góc cho đỡ tốn vị trí") */}
            {t.count !== undefined && (
              <span className="-ml-1 self-start pt-[9px] font-mono-num text-[10px] font-normal leading-none text-[#848B98]">{t.count.toLocaleString('vi-VN')}</span>
            )}
            {active && <NavTabIndicator layoutId={indicatorId} />}
          </button>
        );
      })}
    </div>
  );
}
