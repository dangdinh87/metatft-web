import type { CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';
import { AcademyArtwork } from './AcademyArtwork';
import { AcademyCostPill, useAcademyNames } from './academy-display';
import { useSeconds } from './report-stats';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

/** One row per target: how often it showed, how often you took it, what you left behind, your quickest buy. */
export function ReportTargets({ session, report }: { session: Session; report: Report }) {
  const name = useAcademyNames();
  const seconds = useSeconds();
  return (
    <section className="ra-panel rr-targets rr-rise" style={{ '--i': 9 } as CSSProperties}>
      <div className="ra-panel-head"><h3>{tx('Each target', 'Tướng mục tiêu')}</h3></div>
      <div className="rr-rows" role="table" aria-label={tx('Each target', 'Tướng mục tiêu')}>
        <div className="rr-row rr-row-head" role="row">
          <span role="columnheader">{tx('Champion', 'Tướng')}</span>
          <span role="columnheader">{tx('Shown', 'Xuất hiện')}</span>
          <span role="columnheader">{tx('Bought', 'Đã mua')}</span>
          <span role="columnheader">{tx('Let go', 'Để trôi')}</span>
          <span role="columnheader">{tx('Fastest', 'Nhanh nhất')}</span>
        </div>
        {report.targets.map((target) => {
          const cost = session.champions[target.championId]?.cost;
          return (
            <div className="rr-row" role="row" key={target.championId}>
              <span className="rr-row-who" role="cell">
                <AcademyArtwork rules={session.rules} id={target.championId} cost={cost} type="square" className="rr-row-art" />
                <b>{name(target.championId)}</b>
                {cost && <AcademyCostPill cost={cost} />}
              </span>
              <span className="font-mono-num" role="cell">{target.appeared}</span>
              <span className="font-mono-num" role="cell">{target.bought}</span>
              <span className="font-mono-num" role="cell" data-bad={target.missed > 0}>{target.missed}</span>
              <span className="font-mono-num" role="cell">{seconds(target.fastestReactionMs)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
