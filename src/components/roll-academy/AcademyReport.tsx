import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { getPoolSnapshot, type createSession } from '../../lib/roll-academy/engine';
import type { buildReport } from '../../lib/roll-academy/report';
import { ResetIcon } from '../common/ui-icons';
import { AcademyArtwork } from './AcademyArtwork';
import { academyLobbyName, academyModeName, clockLabel, useAcademyNames } from './academy-display';
import type { HistoryEntry } from './academy-storage';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

export function AcademyHistory({ history }: { history: readonly HistoryEntry[] }) {
  const { lang } = useLanguage();
  if (history.length === 0) return null;
  const date = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-US', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <section className="ra-panel ra-history">
      <div className="ra-panel-head">
        <h2>{tx('Practice history', 'Lịch sử luyện tập')}</h2>
        <span>{tx('On this device', 'Trên thiết bị này')}</span>
      </div>
      <div className="ra-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{tx('Date', 'Ngày')}</th>
              <th scope="col">{tx('Mode', 'Chế độ')}</th>
              <th scope="col">{tx('Rules', 'Bộ luật')}</th>
              <th scope="col">{tx('Score', 'Điểm')}</th>
              <th scope="col">{tx('Completed', 'Hoàn thành')}</th>
              <th scope="col">{tx('Rolls', 'Lượt roll')}</th>
            </tr>
          </thead>
          <tbody>{history.map((entry, index) => {
            const previous = entry.comparison && history.slice(index + 1).find((older) => (
              older.version === entry.version && older.comparison === entry.comparison && older.score !== null
            ));
            const delta = entry.score !== null && previous && previous.score !== null ? entry.score - previous.score : null;
            const diff = delta === null ? '' : delta > 0 ? `+${delta}` : String(delta);
            return (
              <tr key={entry.id}>
                <td>{date.format(entry.date)}</td>
                <td>{academyModeName(entry.mode)} · {academyLobbyName(entry.lobby)}</td>
                <td className="font-mono-num">{entry.version}</td>
                <td className="font-mono-num">
                  {entry.score ?? '—'}
                  {diff && (
                    <span className="ra-history-delta" data-positive={Number(diff) > 0} data-negative={Number(diff) < 0}
                      title={tx('Compared with the previous run of the same exercise', 'So với lần trước của cùng bài tập')}>
                      {diff}
                    </span>
                  )}
                </td>
                <td className="font-mono-num">{entry.completionPct}%</td>
                <td className="font-mono-num">{entry.rolls}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

function reaction(ms: number | null) {
  return ms === null ? '—' : `${(Math.round(ms) / 1_000).toFixed(2)} ${tx('s', 'giây')}`;
}

export function AcademyReport({ session, report, onReplay, onSetup }: {
  session: Session;
  report: Report;
  onReplay: () => void;
  onSetup: () => void;
}) {
  const name = useAcademyNames();
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [viewPool, setViewPool] = useState(false);
  useEffect(() => {
    root.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, []);
  const pool = getPoolSnapshot(session);
  const targetPool = new Map(pool.map((entry) => [entry.championId, entry]));
  const neverSeen = report.targets.filter((target) => target.appeared === 0).length;
  const onBoard = new Set(session.player.board.flatMap((unit) => unit ? [unit.championId] : []));
  const targetCountOnBoard = session.scenario.targetIds.filter((id) => onBoard.has(id)).length;
  const summary = [
    [tx('Time practiced', 'Thời gian luyện'), clockLabel(report.durationMs)],
    [tx('Rolls', 'Lượt roll'), report.rolls],
    [tx('Gold spent', 'Vàng đã tiêu'), report.goldSpent],
    [tx('Gold left', 'Vàng còn lại'), report.goldRemaining],
    [tx('Board completion', 'Hoàn thành mục tiêu'), `${report.completionPct}%`],
    [tx('Contesting opponents', 'Đối thủ tranh bài'), report.contestingOpponents],
  ];
  const reactions = [
    [tx('Target copies shown', 'Bản mục tiêu xuất hiện'), report.targetsSeen],
    [tx('Target copies bought', 'Bản mục tiêu đã mua'), report.targetsBought],
    [tx('Bought / shown', 'Tỷ lệ mua / xuất hiện'), report.targetsSeen > 0 ? `${Math.round(100 * report.targetsBought / report.targetsSeen)}%` : '—'],
    [tx('Buyable targets missed', 'Bản mua được bị bỏ lỡ'), report.targetsMissed],
    [tx('Other purchases', 'Lượt mua ngoài mục tiêu'), report.wrongPurchases],
    [tx('Mean reaction', 'Phản ứng trung bình'), reaction(report.meanReactionMs)],
    [tx('Median reaction', 'Trung vị phản ứng'), reaction(report.medianReactionMs)],
    [tx('Rolls with buyable targets left', 'Roll khi còn mục tiêu mua được'), report.refreshesWithBuyableTarget],
  ];
  const resources = [
    [tx('Attempts blocked by a full bench', 'Lượt mua bị chặn vì đầy hàng chờ'), report.benchFullAttempts],
    [tx('Attempts without enough gold', 'Lượt mua thiếu vàng'), report.insufficientGoldAttempts],
    [tx('Offers which could not be bought', 'Bản xuất hiện nhưng chưa thể mua'), report.unavailableTargetOffers],
    [tx('Deliberate skips', 'Bỏ qua có chủ đích'), report.deliberateSkips],
    [tx('Targets never shown', 'Tướng mục tiêu không xuất hiện'), neverSeen],
    [tx('Target champions on board', 'Tướng mục tiêu trên sân'), `${targetCountOnBoard}/${session.scenario.targetIds.length}`],
  ];

  return (
    <div ref={root} className="ra-report" aria-label={tx('Practice results', 'Báo cáo luyện tập')}>
      <section className="ra-panel">
        <div className="ra-report-head">
          <div>
            <h2 ref={heading} tabIndex={-1}>{tx('Practice results', 'Báo cáo luyện tập')}</h2>
            <p>
              {academyModeName(session.scenario.mode)} <span aria-hidden="true">·</span>
              {' '}{report.finishReason === 'timer' ? tx('Time expired', 'Đã hết giờ') : tx('Session finished', 'Đã kết thúc')}
            </p>
            {session.rules.experimental && <p className="ra-round-rules">{tx('Experimental rules · {patch}', 'Luật thử nghiệm · {patch}', { patch: session.rules.patch })}</p>}
          </div>
          <div className="ra-score">
            <strong className="font-mono-num" data-academy-score>{report.score ?? '—'}</strong>
            <span>{report.score === null ? tx('Too few actions to score', 'Chưa đủ thao tác để chấm') : tx('Skill score / 100', 'Điểm kỹ năng / 100')}</span>
          </div>
        </div>
        <dl className="ra-report-summary">{summary.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd className="font-mono-num">{value}</dd></div>
        ))}</dl>
        <div className="ra-section ra-report-copy">
          <p>{tx(
            'The score starts at 100. Buyable targets missed can cost up to 50 points by miss rate, off-target buys up to 30 at 10 each, and blocked buys up to 20 at 5 each.',
            'Điểm bắt đầu từ 100. Tỷ lệ bỏ lỡ mục tiêu mua được trừ tối đa 50 điểm, mỗi lượt mua ngoài mục tiêu trừ 10 điểm (tối đa 30), mỗi lượt mua bị chặn trừ 5 điểm (tối đa 20).',
          )}</p>
          <p>{tx(
            'Targets you never saw, declined on purpose or could not buy do not count as missed opportunities. Shop luck and opponent purchases are shown separately.',
            'Mục tiêu chưa xuất hiện, được đánh dấu bỏ qua hoặc chưa thể mua không tính là bỏ lỡ. Kết quả ngẫu nhiên và ảnh hưởng đối thủ được ghi riêng.',
          )}</p>
        </div>
      </section>
      <div className="ra-report-grid">
        <section className="ra-panel">
          <div className="ra-panel-head"><h3>{tx('Shop and reaction', 'Thao tác và phản xạ')}</h3></div>
          <dl className="ra-metric-list">{reactions.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd className="font-mono-num">{value}</dd></div>
          ))}</dl>
        </section>
        <section className="ra-panel">
          <div className="ra-panel-head"><h3>{tx('Resources and skipped offers', 'Tài nguyên và lượt bỏ qua')}</h3></div>
          <dl className="ra-metric-list">{resources.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd className="font-mono-num">{value}</dd></div>
          ))}</dl>
        </section>
      </div>
      <section className="ra-panel">
        <div className="ra-panel-head"><h3>{tx('Target progress and shared pool', 'Tiến độ và bể tướng chung')}</h3></div>
        <p className="ra-section ra-setting-help">
          {tx(
            'Opponent holdings and reserved shop copies reduce the copies available to the next refresh.',
            'Bản đối thủ giữ và bản đang ở các shop làm giảm số bản còn lại cho lượt roll tiếp theo.',
          )}
        </p>
        <div className="ra-table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{tx('Champion', 'Tướng')}</th>
                <th scope="col">{tx('Owned / goal', 'Đang có / mục tiêu')}</th>
                <th scope="col">{tx('Offers', 'Lượt xuất hiện')}</th>
                <th scope="col">{tx('Available start → end', 'Khả dụng đầu → cuối')}</th>
                <th scope="col">{tx('Opponents hold', 'Đối thủ giữ')}</th>
                <th scope="col">{tx('At shops', 'Đang ở shop')}</th>
                <th scope="col">{tx('Removed', 'Đã rút khỏi bể')}</th>
              </tr>
            </thead>
            <tbody>{report.targets.map((target) => (
              <tr key={target.championId}>
                <th scope="row"><span className="ra-report-champion">
                  <AcademyArtwork rules={session.rules} id={target.championId} cost={session.champions[target.championId]?.cost} type="square" className="ra-art" />
                  {name(target.championId)}
                </span></th>
                <td className="font-mono-num">{target.ownedCopies}/{target.goalCopies}</td>
                <td className="font-mono-num">{target.appeared}</td>
                <td className="font-mono-num">{target.initialAvailableCopies} → {target.availableCopies}</td>
                <td className="font-mono-num">{target.opponentCopies}</td>
                <td className="font-mono-num">{targetPool.get(target.championId)?.reservedCopies ?? '—'}</td>
                <td className="font-mono-num">{targetPool.get(target.championId)?.removedCopies ?? '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="ra-section ra-pool-details">
          <button type="button" className="ra-button" aria-expanded={viewPool} onClick={() => setViewPool(!viewPool)}>
            {viewPool ? tx('Hide full pool', 'Ẩn toàn bộ bể') : tx('View full pool', 'Xem toàn bộ bể')}
          </button>
        </div>
        {viewPool && (
          <div className="ra-table-scroll ra-full-pool">
            <table>
              <thead>
                <tr>
                  <th scope="col">{tx('Champion', 'Tướng')}</th>
                  <th scope="col">{tx('Total copies', 'Tổng bản')}</th>
                  <th scope="col">{tx('Available', 'Khả dụng')}</th>
                  <th scope="col">{tx('You hold', 'Bạn giữ')}</th>
                  <th scope="col">{tx('Opponents hold', 'Đối thủ giữ')}</th>
                  <th scope="col">{tx('At shops', 'Đang ở shop')}</th>
                  <th scope="col">{tx('Removed', 'Đã rút khỏi bể')}</th>
                </tr>
              </thead>
              <tbody>{pool.map((entry) => (
                <tr key={entry.championId}>
                  <th scope="row"><span className="ra-report-champion">
                    <AcademyArtwork rules={session.rules} id={entry.championId} cost={entry.cost} type="square" className="ra-art" />
                    {name(entry.championId)} · {entry.cost}
                  </span></th>
                  <td className="font-mono-num">{entry.totalCopies}</td>
                  <td className="font-mono-num">{entry.availableCopies}</td>
                  <td className="font-mono-num">{entry.playerCopies}</td>
                  <td className="font-mono-num">{entry.opponentCopies}</td>
                  <td className="font-mono-num">{entry.reservedCopies}</td>
                  <td className="font-mono-num">{entry.removedCopies}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      <div className="ra-report-actions">
        <span className="font-mono-num">Seed {session.scenario.seed}</span>
        <button type="button" className="ra-button" onClick={onSetup}>{tx('Edit practice setup', 'Đổi thiết lập bài tập')}</button>
        <button type="button" className="ra-button ra-primary" onClick={onReplay}>
          <ResetIcon className="size-4" />
          {tx('Repeat with the same seed', 'Luyện lại cùng seed')}
        </button>
      </div>
    </div>
  );
}
