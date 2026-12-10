import { forwardRef } from 'react';
import { tx } from '../../lib/i18n/tx';
import { GRADE_FLOORS, type buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';
import { CheckIcon, CloseIcon, ResetIcon } from '../common/ui-icons';
import { TrendIcon } from '../primitives/smooth-icons';
import { AcademyArtwork } from './AcademyArtwork';
import { clockLabel, useAcademyNames } from './academy-display';
import { challengeFor, challengeTitle, dailyDay } from './report-challenge';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

const WIDE_ART = '/art/ambient/set19-wide-1920.webp';
const MAX_SHOWN_TARGETS = 6;

function scoreTip(): string {
  const grades = [...GRADE_FLOORS.map(([grade, floor]) => `${grade} ${floor}+`), 'D'].join(' · ');
  return tx(
    'Out of 100. Up to −50 for target units you let go, −10 per wrong buy, −5 per buy that failed (no gold or full bench). {grades}',
    'Tối đa 100 điểm. Trừ tới 50 nếu để trôi tướng mục tiêu, 10 mỗi lần mua nhầm, 5 mỗi lần mua hụt (hết vàng hoặc đầy hàng chờ). Hạng: {grades}',
    { grades },
  );
}

/** Points against the player's best earlier run of this challenge: first attempt, new best, tie or below. */
function Delta({ score, best }: { score: number | null; best: number | null }) {
  if (score === null) return null;
  if (best === null) return <span className="rr-delta">{tx('First run of this challenge', 'Lần đầu chơi thử thách này')}</span>;
  const diff = score - best;
  if (diff === 0) return <span className="rr-delta">{tx('Matches your best', 'Ngang kỷ lục của bạn')}</span>;
  return (
    <span className="rr-delta" data-up={diff > 0} data-down={diff < 0}>
      <b className="inline-flex items-center gap-1 font-mono-num">
        <TrendIcon dir={diff > 0 ? 'up' : 'down'} />
        {diff > 0 ? `+${diff}` : `−${-diff}`}
      </b>
      {diff > 0 ? tx('new best', 'kỷ lục mới') : tx('vs your best', 'so với kỷ lục')}
    </span>
  );
}

export const ReportHero = forwardRef<HTMLHeadingElement, {
  session: Session;
  report: Report;
  best: number | null;
  hasHistory: boolean;
  onReplay: () => void;
  onSetup: () => void;
  onHistory: () => void;
}>(function ReportHero({ session, report, best, hasHistory, onReplay, onSetup, onHistory }, headingRef) {
  const name = useAcademyNames();
  const { scenario } = session;
  const challenge = challengeFor(scenario.mode, scenario.targetIds);
  const day = dailyDay(scenario.mode, scenario.seed);
  const art = challenge?.art ?? [WIDE_ART];
  const shown = report.targets.slice(0, MAX_SHOWN_TARGETS);
  return (
    <section className="rr-hero" aria-label={tx('Results', 'Kết quả')}>
      <span className="rr-hero-art" aria-hidden="true" data-count={art.length}>
        {art.map((src) => <img key={src} src={src} alt="" draggable={false} decoding="async" />)}
      </span>
      <div className="rr-hero-body">
        <div className="rr-hero-title">
          <h2 ref={headingRef} tabIndex={-1}>{session.items
            ? tx('Realistic Roll Down', 'Roll thực chiến') : challengeTitle(scenario.mode, scenario.targetIds, day)}</h2>
          <p>
            {report.finishReason === 'timer' ? tx('Time expired', 'Hết giờ') : tx('Ended early', 'Kết thúc sớm')}
            {' · '}
            <span className="font-mono-num">{clockLabel(report.durationMs)}</span>
          </p>
        </div>
        <div className="rr-score rr-tip" tabIndex={0} data-tip={scoreTip()} data-tip-side="bottom">
          <span className="rr-grade font-tft-display" data-grade={report.grade ?? 'none'} aria-label={tx('Grade', 'Hạng')}>{report.grade ?? '—'}</span>
          <span className="rr-score-main">
            <span className="rr-score-num">
              <strong className="font-mono-num" data-academy-score>{report.score ?? '—'}</strong>
              {report.score !== null && <small>/100</small>}
            </span>
            {report.score === null
              ? <span className="rr-delta">{tx('Too few actions to score', 'Chưa đủ thao tác để chấm')}</span>
              : <Delta score={report.score} best={best} />}
          </span>
        </div>
        <ul className="rr-done" aria-label={tx('Targets', 'Mục tiêu')}>{shown.map((target) => {
          const done = target.ownedCopies >= target.goalCopies;
          return (
            <li key={target.championId} data-done={done}>
              <AcademyArtwork rules={session.rules} id={target.championId} cost={session.champions[target.championId]?.cost} type="square" className="rr-done-art" />
              <span className="rr-done-text">
                <b>{name(target.championId)}</b>
                <span className="font-mono-num">
                  {done ? `${scenario.targetStars}★` : `${target.ownedCopies}/${target.goalCopies}`}
                  {done ? <CheckIcon className="rr-mark" /> : <CloseIcon className="rr-mark" />}
                </span>
              </span>
            </li>
          );
        })}{report.targets.length > shown.length && <li className="rr-done-more font-mono-num">+{report.targets.length - shown.length}</li>}</ul>
        <div className="rr-actions">
          <button type="button" className="ra-button ra-primary rr-replay" onClick={onReplay}>
            <ResetIcon className="size-4" />
            {tx('Play again', 'Chơi lại')}
            <kbd>R</kbd>
          </button>
          <button type="button" className="ra-button rr-quiet" onClick={onSetup}>{tx('Change challenge', 'Đổi thử thách')}</button>
          {hasHistory && <button type="button" className="ra-button rr-quiet" onClick={onHistory}>{tx('History', 'Lịch sử')}</button>}
        </div>
      </div>
    </section>
  );
});
