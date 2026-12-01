import type { CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import { BADGE_IDS, type BadgeId, type BadgeProgress } from '../../lib/roll-academy/achievements';
import { TftGoldCoinIcon } from '../common/TftIcons';
import './academy-badges.css';

const ICON = '/art/roll-academy/ui/';
/** Official TFT UI icons (self-hosted); the interest badge uses the flat gold coin instead. */
const ART: Record<BadgeId, string | null> = {
  firstS: 'goldstar',
  perfect: 'levelup',
  rerollStar3: 'reroll',
  allFive: 'silverstar',
  daily3: 'streak',
  daily7: 'streak',
  swift: 'buy-xp',
  keepInterest: null,
};

/** Name and the one-line way to earn it. */
export function badgeText(id: BadgeId): { name: string; how: string } {
  switch (id) {
    case 'firstS': return { name: tx('First S grade', 'Hạng S đầu tiên'), how: tx('Get an S grade in any challenge.', 'Đạt hạng S ở bất kỳ thử thách nào.') };
    case 'perfect': return { name: tx('Perfect 100', 'Trăm điểm'), how: tx('Score 100 with at least 4 target buys.', 'Đạt 100 điểm với ít nhất 4 lần mua tướng mục tiêu.') };
    case 'rerollStar3': return { name: tx('Reroll 3★', 'Lên 3★ Reroll'), how: tx('Take a unit to 3 stars in Reroll 3★.', 'Đưa tướng lên 3 sao trong Reroll 3★.') };
    case 'allFive': return { name: tx('All five', 'Đủ 5 thử thách'), how: tx('Get a B or better in all five challenges.', 'Đạt hạng B trở lên ở cả 5 thử thách.') };
    case 'daily3': return { name: tx('3-day streak', 'Chuỗi 3 ngày'), how: tx('Play the daily challenge 3 days in a row.', 'Chơi thử thách ngày 3 ngày liên tiếp.') };
    case 'daily7': return { name: tx('7-day streak', 'Chuỗi 7 ngày'), how: tx('Play the daily challenge 7 days in a row.', 'Chơi thử thách ngày 7 ngày liên tiếp.') };
    case 'swift': return { name: tx('Quick hands', 'Tay nhanh'), how: tx('Median reaction under 0.5 s over 5 target buys.', 'Phản xạ trung vị dưới 0,5 giây qua ít nhất 5 lần mua mục tiêu.') };
    case 'keepInterest': return { name: tx('Full interest', 'Giữ trọn lãi'), how: tx('Get every target without losing any interest.', 'Đủ tướng mục tiêu mà không mất vàng lãi nào.') };
  }
}

export function BadgeMark({ id }: { id: BadgeId }) {
  const art = ART[id];
  return (
    <span className="rab-mark" aria-hidden="true">
      {art ? <img src={`${ICON}${art}.png`} alt="" width={32} height={32} draggable={false} /> : <TftGoldCoinIcon className="rab-coin" />}
      {id === 'daily3' && <b>3</b>}
      {id === 'daily7' && <b>7</b>}
    </span>
  );
}

/** Picker page: every badge, earned ones in gold, locked ones dimmed with the way to earn them on hover or focus. */
export function BadgeShelf({ earned }: { earned: BadgeProgress['earned'] }) {
  const count = BADGE_IDS.filter((id) => earned[id] !== undefined).length;
  return (
    <section className="ra-panel rab-shelf" aria-label={tx('Badges', 'Huy hiệu')} data-badge-shelf>
      <div className="ra-panel-head">
        <h2>{tx('Badges', 'Huy hiệu')}</h2>
        <span>{count}/{BADGE_IDS.length} · {tx('at the challenge setup or harder', 'đúng thiết lập gốc hoặc khó hơn')}</span>
      </div>
      <ul className="rab-grid">
        {BADGE_IDS.map((id) => {
          const have = earned[id] !== undefined;
          const { name, how } = badgeText(id);
          return (
            <li key={id} className="rab-badge rr-tip" tabIndex={0} data-badge={id} data-earned={have} data-tip={how}>
              <BadgeMark id={id} />
              <span className="rab-name">{name}</span>
              <span className="sr-only">{have ? tx('Earned', 'Đã đạt') : tx('Locked', 'Chưa đạt')}. {how}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Results screen: the badges this run just unlocked, popping in one after another. */
export function ReportBadges({ unlocked }: { unlocked: readonly BadgeId[] }) {
  if (unlocked.length === 0) return null;
  return (
    <section className="rab-unlock" aria-live="polite" aria-label={tx('New badges', 'Huy hiệu mới')} data-new-badges>
      <h3>{tx('New badge', 'Huy hiệu mới')}</h3>
      {unlocked.map((id, index) => {
        const { name, how } = badgeText(id);
        return (
          <div key={id} className="rab-unlock-item" data-badge={id} style={{ '--i': index } as CSSProperties}>
            <BadgeMark id={id} />
            <span><b>{name}</b><small>{how}</small></span>
          </div>
        );
      })}
    </section>
  );
}
