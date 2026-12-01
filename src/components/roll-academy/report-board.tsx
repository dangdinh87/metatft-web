import type { CSSProperties } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { createSession } from '../../lib/roll-academy/engine';
import type { AcademyUnit } from '../../lib/roll-academy/types';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';

type Session = ReturnType<typeof createSession>;

function Unit({ session, unit }: { session: Session; unit: AcademyUnit }) {
  const name = useAcademyNames();
  return (
    <li className="rr-unit" data-stars={unit.stars} aria-label={`${name(unit.championId)} ${unit.stars}★`}>
      <span className="rr-unit-tile">
        <AcademyArtwork rules={session.rules} id={unit.championId} cost={session.champions[unit.championId]?.cost} type="board" className="rr-unit-art" />
        <span className="rr-unit-stars" aria-hidden="true">{'★'.repeat(unit.stars)}</span>
      </span>
      <span className="rr-unit-name" aria-hidden="true">{name(unit.championId)}</span>
    </li>
  );
}

/** What you ended with: units on the board, then the bench slots (empty ones stay visible). */
export function ReportBoard({ session }: { session: Session }) {
  const board = session.player.board.flatMap((unit) => (unit ? [unit] : []));
  const bench = session.player.bench;
  return (
    <section className="ra-panel rr-board rr-rise" style={{ '--i': 10 } as CSSProperties}>
      <div className="ra-panel-head"><h3>{tx('Final lineup', 'Đội hình cuối')}</h3></div>
      {board.length > 0 && (
        <div className="rr-zone">
          <span className="rr-zone-label">{tx('Board', 'Sân')}</span>
          <ul className="rr-units">{board.map((unit, index) => <Unit key={index} session={session} unit={unit} />)}</ul>
        </div>
      )}
      <div className="rr-zone">
        <span className="rr-zone-label">{tx('Bench {filled}/{total}', 'Hàng chờ {filled}/{total}', { filled: bench.filter(Boolean).length, total: bench.length })}</span>
        <ul className="rr-units rr-bench">{bench.map((unit, index) => unit
          ? <Unit key={index} session={session} unit={unit} />
          : <li key={index} className="rr-unit rr-empty" aria-hidden="true"><span className="rr-unit-tile" /><span className="rr-unit-name">&nbsp;</span></li>)}</ul>
      </div>
    </section>
  );
}
