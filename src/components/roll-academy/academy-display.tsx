import type { CSSProperties } from 'react';
import { COST_HUES, champById } from '../../data/gameData';
import type { AcademyChampion } from '../../lib/roll-academy/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { TftGoldStackIcon } from '../common/TftIcons';

export function useAcademyNames() {
  const { locName } = useLanguage();
  return (id: string) => {
    const champion = champById.get(id);
    return champion ? locName(champion) : id;
  };
}

export function AcademyCost({ cost }: { cost: AcademyChampion['cost'] }) {
  return (
    <span className="ra-cost font-mono-num">
      <TftGoldStackIcon className="size-3.5" />
      {cost}
    </span>
  );
}

/** Solid cost chip: the site's flat gold-stack glyph (currentColor) + number on the cost colour. */
export function AcademyCostPill({ cost }: { cost: AcademyChampion['cost'] }) {
  const hue = COST_HUES[cost];
  return (
    <span className="ra2-cost-pill font-mono-num" style={{ background: hue.border, color: hue.badgeText }}>
      {/* Same flat stack glyph as every other cost pill on the site */}
      <TftGoldStackIcon className="size-3" />
      {cost}
    </span>
  );
}

/** Odds per cost tier, lifted a step from the frame colours so they read on the dark floor. */
export const ODDS_COLORS = ['#9aa3b2', '#11B288', '#4b9be0', '#d36be6', '#FFB93B'] as const;

const STAR_ICON = { silver: '/art/roll-academy/ui/silverstar.png', gold: '/art/roll-academy/ui/goldstar.png' } as const;

/** Official TFT star icons: silver for a lone star, gold for 2 and 3. Each is an `<i>` so a merge can stagger them in. */
export function AcademyStars({ count }: { count: number }) {
  const src = count > 1 ? STAR_ICON.gold : STAR_ICON.silver;
  return <>{Array.from({ length: count }, (_, n) => <i key={n} style={{ '--n': n } as CSSProperties}>
    <img src={src} alt="" draggable={false} />
  </i>)}</>;
}

/** Gold cost on a shop card's name plate: the flat gold-stack glyph and the number, no pill. */
export function AcademyPlateCost({ cost }: { cost: AcademyChampion['cost'] }) {
  return <span className="ra2-plate-cost font-mono-num"><TftGoldStackIcon className="ra2-plate-coin" />{cost}</span>;
}

export function academyModeName(mode: string): string {
  switch (mode) {
    case 'reaction': return tx('Reaction', 'Phản xạ');
    case 'reroll': return tx('Reroll to 3★', 'Reroll 3 sao');
    case 'contested': return tx('Contested', 'Tranh bài');
    case 'daily': return tx('Daily challenge', 'Thử thách ngày');
    default: return tx('Roll Down', 'Roll Down');
  }
}

export function academyLobbyName(lobby: string): string {
  switch (lobby) {
    case 'free': return tx('Free practice', 'Luyện tự do');
    case 'contested': return tx('Contested lobby', 'Lobby tranh bài');
    case 'dynamic': return tx('Dynamic lobby', 'Lobby thay đổi');
    case 'custom': return tx('Custom lobby', 'Lobby tùy chỉnh');
    default: return tx('Realistic lobby', 'Lobby mô phỏng');
  }
}

export function clockLabel(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
