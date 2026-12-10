import { useEffect, useMemo, useRef } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { createSession } from '../../lib/roll-academy/engine';
import { comparisonKey, previousBest, type buildReport } from '../../lib/roll-academy/report';
import type { BadgeId } from '../../lib/roll-academy/achievements';
import { ReportBadges } from './academy-badges';
import { bestBeforeRun, keyboardTargetIsEditable, readAcademyHistory, readAcademyRecords } from './academy-storage';
import { ReportBoard } from './report-board';
import { ReportChart } from './report-chart';
import { dailyDay } from './report-challenge';
import { ReportCoaching } from './report-coaching';
import { ReportHero } from './report-hero';
import { HISTORY_ID } from './report-history';
import { ReportPool } from './report-pool';
import { ReportItemPractice, ReportStats } from './report-stats';
import { ReportTargets } from './report-targets';
import './report.css';

export { AcademyHistory } from './report-history';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

/** Keys that fire this long after the report opens are ignored: they belong to the round that just ended. */
const HOTKEY_GRACE_MS = 700;

export function AcademyReport({ session, report, unlockedBadges = [], onReplay, onSetup }: {
  session: Session;
  report: Report;
  /** Badges this run just unlocked. */
  unlockedBadges?: readonly BadgeId[];
  onReplay: () => void;
  onSetup: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const replay = useRef(onReplay);
  replay.current = onReplay;

  // The run was just stored: the newest entry is this run, everything after it is earlier practice.
  // The 20-run history can lose a record, so the separate record store is read too.
  const { best, hasHistory } = useMemo(() => {
    const key = comparisonKey(session.scenario);
    const stored = readAcademyHistory();
    const [latest, ...older] = stored;
    const thisRun = latest && latest.comparison === key && latest.score === report.score && latest.rolls === report.rolls ? latest : undefined;
    const fromHistory = previousBest(thisRun ? older : stored, key, session.rules.version);
    const fromRecords = bestBeforeRun(readAcademyRecords(), key, session.rules.version, thisRun?.id);
    const best = fromHistory === null ? fromRecords : fromRecords === null ? fromHistory : Math.max(fromHistory, fromRecords);
    return { best, hasHistory: stored.length > 0 };
  }, [session, report.score, report.rolls]);

  useEffect(() => {
    const top = () => root.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    top();
    heading.current?.focus({ preventScroll: true });
    // The page slides the report in; measure again once it has settled so the hero is not left under the site header.
    const settled = window.setTimeout(top, 360);
    return () => window.clearTimeout(settled);
  }, []);

  useEffect(() => {
    const opened = performance.now();
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key !== 'r' && event.key !== 'R' && event.key !== 'Enter') return;
      if (performance.now() - opened < HOTKEY_GRACE_MS) return;
      const target = event.target;
      if (keyboardTargetIsEditable(target)) return;
      // Enter on a focused button or link means that control; a dialog (settings) keeps its own keys.
      if (event.key === 'Enter' && target instanceof Element && target.closest('button, a, summary')) return;
      if (target instanceof Node && target !== document.body && !root.current?.contains(target)) return;
      event.preventDefault();
      replay.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const day = dailyDay(session.scenario.mode, session.scenario.seed);
  const showHistory = () => document.getElementById(HISTORY_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div ref={root} className="ra-report rr" aria-label={tx('Results', 'Kết quả')}>
      <ReportHero ref={heading} session={session} report={report} best={best} hasHistory={hasHistory}
        onReplay={onReplay} onSetup={onSetup} onHistory={showHistory} />
      <ReportBadges unlocked={unlockedBadges} />
      <ReportStats report={report} />
      {report.items && session.items && <ReportItemPractice report={report.items} definitions={session.items.definitions} />}
      <div className="rr-split rr-split-chart">
        <ReportChart session={session} report={report} />
        <ReportCoaching session={session} report={report} />
      </div>
      <div className="rr-split">
        <ReportTargets session={session} report={report} />
        <ReportBoard session={session} />
      </div>
      <div className="rr-foot">
        {day && <span>{tx('Daily challenge {day}', 'Thử thách ngày {day}', { day })}</span>}
        <ReportPool session={session} />
      </div>
    </div>
  );
}
