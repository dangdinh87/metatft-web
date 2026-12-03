import type { CSSProperties, ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { buildReport } from '../../lib/roll-academy/report';
import type { AcademyItemDefinition } from '../../lib/roll-academy/types';
import { TftGoldStackIcon } from '../common/TftIcons';
import { useAcademyNames } from './academy-display';

type Report = ReturnType<typeof buildReport>;

/** Seconds with two decimals in the reader's decimal mark ("0,84" in Vietnamese). */
export function useSeconds() {
  const { lang } = useLanguage();
  const format = new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (ms: number | null) => (ms === null ? '—' : `${format.format(Math.round(ms / 10) / 100)}${tx('s', 's')}`);
}

function Tile({ label, value, sub, tip, index }: { label: string; value: ReactNode; sub?: ReactNode; tip: string; index: number }) {
  return (
    <div className="rr-tile rr-tip" tabIndex={0}
      data-tip={tip} data-tip-side="bottom" style={{ '--i': index } as CSSProperties}>
      <span className="rr-tile-label">{label}</span>
      <strong className="rr-tile-value font-mono-num">{value}</strong>
      {sub && <span className="rr-tile-sub">{sub}</span>}
    </div>
  );
}

const gold = (amount: number) => <><TftGoldStackIcon className="rr-gold" />{amount}</>;

export function ReportStats({ report }: { report: Report }) {
  const seconds = useSeconds();
  return (
    <div className="rr-tiles">
      <Tile index={0} label={tx('Target hit rate', 'Tỷ lệ bắt tướng')}
        value={report.hitRatePct === null ? '—' : `${report.hitRatePct}%`}
        tip={tx('Of the target offers you could buy, the share you did buy.', 'Trong những lần tướng mục tiêu hiện ra và mua được, bạn đã mua bao nhiêu phần trăm.')} />
      <Tile index={1} label={tx('Reaction', 'Phản xạ')} value={seconds(report.medianReactionMs)}
        tip={tx('Typical time from a target showing up to your purchase (the median).', 'Từ lúc tướng mục tiêu hiện ra đến lúc bạn mua, tính theo lượt điển hình (trung vị).')} />
      <Tile index={2} label={tx('Rolls', 'Lượt roll')} value={report.rolls}
        tip={tx('How many times you refreshed the shop.', 'Số lần bạn roll shop.')} />
      <Tile index={3} label={tx('Gold spent', 'Vàng đã tiêu')} value={gold(report.goldSpent)}
        sub={tx('{gold} left', 'còn {gold}', { gold: report.goldRemaining })}
        tip={tx('Gold used on rolls, units and XP, and what you kept.', 'Vàng đã chi cho roll, mua tướng và mua XP. Số còn lại ghi bên dưới.')} />
      <Tile index={4} label={tx('Interest lost', 'Lãi mất')} value={gold(report.interestLost)}
        tip={tx('Interest per round you lost by dropping below your starting 10-gold steps.', 'Vàng lãi mỗi vòng bạn mất khi tiêu tụt xuống dưới các mốc 10 vàng lúc bắt đầu.')} />
      <Tile index={5} label={tx('Let go', 'Để trôi')} value={report.targetsMissed}
        tip={tx('Targets you could afford and fit, but left behind.', 'Tướng mục tiêu đủ vàng, đủ chỗ mà bạn vẫn để trôi.')} />
    </div>
  );
}

export function ReportItemPractice({ report, definitions }: {
  report: NonNullable<Report['items']>; definitions: Readonly<Record<string, AcademyItemDefinition>>;
}) {
  const name = useAcademyNames();
  const seconds = useSeconds();
  const itemName = (id: string) => definitions[id] ? tx(definitions[id].nameEn, definitions[id].name) : id;
  const counters = [
    [tx('Loot collected', 'Cầu và hộp đã nhặt'), report.orbsCollected + report.armoriesOpened], [tx('Loot gold', 'Vàng từ phần thưởng'), report.lootGold],
    [tx('Drops left', 'Cầu và hộp chưa nhặt'), report.groundDropsLeft],
    [tx('Typical time after landing', 'Thời gian nhặt sau khi rơi'), seconds(report.medianPickupDelayMs)],
    [tx('Last pickup at', 'Nhặt lần cuối lúc'), seconds(report.lastPickupAtMs)],
    [tx('Armory picks', 'Đồ đã chọn trong rương'), `${report.armoryItemsChosen}/${report.armoriesOpened}`],
    [tx('Items crafted', 'Đồ đã ghép'), report.itemsCombined], [tx('Items equipped', 'Đồ đã gắn'), report.itemsEquipped],
    [tx('Invalid equips', 'Lần gắn đồ bị từ chối'), report.invalidEquips], [tx('Unit moves', 'Lượt di chuyển tướng'), report.unitMoves],
    [tx('Reforges', 'Lượt dùng Búa Rèn'), report.reforges], [tx('Golden remover uses', 'Lượt dùng Nam Châm Hoàng Kim'), report.goldenRemoverUses],
    [tx('Consumables used', 'Vật phẩm tiêu hao đã dùng'), report.consumableUses],
    [tx('Star upgrades', 'Lượt nâng sao'), report.starsGained], [tx('Refused actions', 'Thao tác bị từ chối'), report.invalidActions],
    [tx('Resource limits', 'Từ chối do thiếu tài nguyên'), report.resourceRefusals],
    [tx('Intentional skips', 'Lượt chủ động bỏ qua'), report.deliberateSkips], [tx('Rewards left', 'Phần thưởng chưa xử lý'), report.unresolvedRewards],
    [tx('Board targets', 'Tướng mục tiêu trên sân'), `${report.boardTargets}/${report.targetCount}`],
    [tx('Time left', 'Thời gian còn lại'), seconds(report.remainingMs)],
  ] as const;
  return <section className="rr-item-practice" data-item-practice-report aria-labelledby="rr-item-title">
    <h2 id="rr-item-title">{tx('Realistic Roll Down', 'Roll thực chiến')}</h2>
    <dl>{counters.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {report.goals.length > 0 && <div>
      <h3>{tx('Equipment goals', 'Mục tiêu trang bị')}</h3>
      <ul>{report.goals.map(goal => <li key={goal.championId}>{name(goal.championId)} · {goal.equipped}/{goal.required}</li>)}</ul>
    </div>}
    {report.selectedItems.length > 0 && <div>
      <h3>{tx('Selected rewards', 'Đồ đã chọn')}</h3>
      <p>{report.selectedItems.map(itemName).join(' · ')}</p>
    </div>}
    <div>
      <h3>{tx('Items left in inventory', 'Đồ còn trong kho')}</h3>
      <p>{report.inventory.length ? report.inventory.map(itemName).join(' · ') : tx('Empty', 'Trống')}</p>
    </div>
  </section>;
}
