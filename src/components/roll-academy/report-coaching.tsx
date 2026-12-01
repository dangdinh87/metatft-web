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
          ? { line: tx('Let {name} go {count}× while buyable', 'Để trôi {name} {count} lần dù mua được', params), fix: tx('Buy it the moment you see it.', 'Thấy là bấm mua luôn.') }
          : { line: tx('Rolled past {count} shops with {name} still buyable', 'Roll qua {count} shop có {name} mà không mua', params), fix: tx('Scan all five slots before you roll.', 'Quét hết 5 ô trước khi bấm roll.') };
      }
      case 'slow':
        return {
          line: tx('{seconds} before you first bought {name}', 'Mất {seconds} mới mua {name} lần đầu', { seconds: seconds(finding.ms), name: name(finding.championId) }),
          fix: tx('Keep your eyes on the shop, buy on sight.', 'Dán mắt vào shop, thấy là mua.'),
        };
      case 'offTarget':
        return {
          line: tx('{count} off-target buys cost {gold} gold', 'Mua nhầm {count} lần, mất {gold} vàng', { count: finding.count, gold: finding.gold }),
          fix: tx('Only buy units from your target list.', 'Chỉ bấm mua tướng mục tiêu.'),
        };
      case 'bench':
        return {
          line: tx('A full bench blocked {count} buys', 'Hàng chờ đầy làm hụt {count} lượt mua', { count: finding.count }),
          fix: tx('Sell or move a unit before the next roll.', 'Dọn chỗ trước khi roll tiếp: bán bớt hoặc đưa tướng lên sân.'),
        };
      case 'broke':
        return {
          line: tx('Short on gold {count} times when buying', 'Hết vàng đúng lúc mua {count} lần', { count: finding.count }),
          fix: tx('Keep gold for the buy before you roll again.', 'Chừa vàng để mua trước khi roll tiếp.'),
        };
      case 'interest':
        return {
          line: tx('Dropped under {below} gold at {time}: {gold} interest gone, still short', 'Tụt dưới {below} vàng lúc {time}, mất {gold} lãi mà vẫn thiếu tướng',
            { below: finding.belowGold, time: seconds(finding.atMs), gold: finding.gold }),
          fix: tx('Hold at the interest line when the shop is cold.', 'Shop xấu thì dừng roll ở mốc lãi.'),
        };
      case 'idle':
        return {
          line: tx('Time ran out with {gold} gold unspent', 'Hết giờ vẫn còn {gold} vàng', { gold: finding.gold }),
          fix: tx('Spend it on rolls instead of holding.', 'Còn vàng thì cứ roll tiếp.'),
        };
    }
  };
}

export function ReportCoaching({ session, report }: { session: Session; report: Report }) {
  const text = useFindingText(session);
  const findings = coachingFindings(session, report);
  return (
    <section className="ra-panel rr-coach rr-rise" style={{ '--i': 8 } as CSSProperties}>
      <div className="ra-panel-head"><h3>{tx('What to fix', 'Cần sửa')}</h3></div>
      {findings.length === 0 ? (
        <p className="rr-clean"><CheckIcon className="rr-mark" />{tx('Nothing major. Keep this rhythm.', 'Không có lỗi lớn. Giữ nhịp này.')}</p>
      ) : (
        <ol className="rr-findings">{findings.map((finding) => {
          const { line, fix } = text(finding);
          return <li key={`${finding.kind}-${'championId' in finding ? finding.championId : ''}`}><b>{line}</b><span>{fix}</span></li>;
        })}</ol>
      )}
    </section>
  );
}
