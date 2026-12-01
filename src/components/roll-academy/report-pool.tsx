import { useState } from 'react';
import { tx } from '../../lib/i18n/tx';
import { getPoolSnapshot, type createSession } from '../../lib/roll-academy/engine';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';

type Session = ReturnType<typeof createSession>;

/** The whole shared pool at the end of the round, behind a quiet toggle. */
export function ReportPool({ session }: { session: Session }) {
  const name = useAcademyNames();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="ra-pool-details">
        <button type="button" className="ra-button rr-quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? tx('Hide full pool', 'Ẩn toàn bộ bể') : tx('View full pool', 'Xem toàn bộ bể')}
        </button>
      </div>
      {open && (
        <section className="ra-panel ra-table-scroll ra-full-pool">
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
            <tbody>{getPoolSnapshot(session).map((entry) => (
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
        </section>
      )}
    </>
  );
}
