import type { CSSProperties, ReactNode } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import type { buildReport } from '../../lib/roll-academy/report';
import { TftGoldStackIcon } from '../common/TftIcons';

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
