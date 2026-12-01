import type { CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import { coachingFindings, type Finding, type buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';
import { CheckIcon } from '../common/ui-icons';
import { useAcademyNames } from './academy-display';
import { useSeconds } from './report-stats';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

/** One short line and one short fix per finding. */
function useFindingText(session: Session) {
  const name = useAcademyNames();
  const seconds = useSeconds();
  const reaction = session.scenario.mode === 'reaction';
  return (finding: Finding): { line: string; fix: string } => {
    switch (finding.kind) {
      case 'missed': {
        const params = { name: name(finding.championId), count: finding.count };
        return reaction
          ? { line: tx('Let {name} go {count}× while buyable', 'Để lỡ {name} {count} lần khi còn mua được', params), fix: tx('Buy it the moment you see it.', 'Thấy là mua ngay, đừng chờ.') }
          : { line: tx('Rolled past {count} shops with {name} still buyable', 'Bạn roll qua {count} shop còn {name} mua được', params), fix: tx('Scan all five slots before you roll.', 'Quét đủ 5 ô shop trước khi roll.') };
      }
      case 'slow':
        return {
          line: tx('{seconds} before you first bought {name}', 'Mất {seconds} mới mua {name} lần đầu', { seconds: seconds(finding.ms), name: name(finding.championId) }),
          fix: tx('Keep your eyes on the shop, buy on sight.', 'Giữ mắt ở hàng shop, thấy là mua.'),
        };
      case 'offTarget':
        return {
          line: tx('{count} off-target buys cost {gold} gold', 'Mua nhầm {count} tướng ngoài mục tiêu, tốn {gold} vàng', { count: finding.count, gold: finding.gold }),
          fix: tx('Only buy units from your target list.', 'Chỉ mua tướng trong danh sách mục tiêu.'),
        };
      case 'bench':
        return {
          line: tx('A full bench blocked {count} buys', 'Hàng chờ đầy chặn {count} lượt mua', { count: finding.count }),
          fix: tx('Sell or move a unit before the next roll.', 'Bán hoặc xếp bớt tướng trước khi roll tiếp.'),
        };
      case 'broke':
        return {
          line: tx('Short on gold {count} times when buying', 'Thiếu vàng {count} lần khi định mua', { count: finding.count }),
          fix: tx('Keep gold for the buy before you roll again.', 'Chừa vàng cho lượt mua trước khi roll tiếp.'),
        };
      case 'interest':
        return {
          line: tx('Dropped under {below} gold at {time}: {gold} interest gone, still short', 'Tụt dưới {below} vàng lúc {time}: mất {gold} vàng lãi mà vẫn thiếu tướng',
            { below: finding.belowGold, time: seconds(finding.atMs), gold: finding.gold }),
          fix: tx('Hold at the interest line when the shop is cold.', 'Dừng ở mốc lãi khi shop chưa có tướng.'),
        };
      case 'idle':
        return {
          line: tx('Time ran out with {gold} gold unspent', 'Hết giờ còn {gold} vàng chưa dùng', { gold: finding.gold }),
          fix: tx('Spend it on rolls instead of holding.', 'Dùng vàng để roll thay vì giữ.'),
        };
    }
  };
}

export function ReportCoaching({ session, report }: { session: Session; report: Report }) {
  const text = useFindingText(session);
  const findings = coachingFindings(session, report);
  return (
    <section className="ra-panel rr-coach rr-rise" style={{ '--i': 8 } as CSSProperties}>
      <div className="ra-panel-head"><h3>{tx('What to fix', 'Lỗi cần sửa')}</h3></div>
      {findings.length === 0 ? (
        <p className="rr-clean"><CheckIcon className="rr-mark" />{tx('Nothing major. Keep this rhythm.', 'Không có lỗi đáng kể. Giữ nhịp này.')}</p>
      ) : (
        <ol className="rr-findings">{findings.map((finding) => {
          const { line, fix } = text(finding);
          return <li key={`${finding.kind}-${'championId' in finding ? finding.championId : ''}`}><b>{line}</b><span>{fix}</span></li>;
        })}</ol>
      )}
    </section>
  );
}
