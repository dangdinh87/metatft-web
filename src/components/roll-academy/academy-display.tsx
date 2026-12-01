import { COST_HUES, champById } from '../../data/gameData';
import type { AcademyChampion } from '../../lib/roll-academy/types';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { TftGoldCoinIcon } from '../common/TftIcons';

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
      <TftGoldCoinIcon className="size-3.5" />
      {cost}
    </span>
  );
}

/** Solid cost chip, the way the game prints a unit's price: coin glyph + number on the cost colour. */
export function AcademyCostPill({ cost }: { cost: AcademyChampion['cost'] }) {
  const hue = COST_HUES[cost];
  return (
    <span className="ra2-cost-pill font-mono-num" style={{ background: hue.border, color: hue.badgeText }}>
      {/* Same coin glyph as every other cost pill on the site */}
      <TftGoldCoinIcon className="size-3" />
      {cost}
    </span>
  );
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
