import { useLanguage } from '../../lib/i18n/LanguageContext';
import { tx } from '../../lib/i18n/tx';
import { gradeFor } from '../../lib/roll-academy/report';
import type { TrainingMode } from '../../lib/roll-academy/types';
import type { HistoryEntry } from './academy-storage';
import { challengeTitle, dailyDay } from './report-challenge';
import './report.css';

/** The first line of a history row: "Hôm nay 00:31", "Hôm qua 22:10", then "28/11 21:04". */
function whenLabel(ms: number, lang: string): string {
  const then = new Date(ms);
  const localDay = (date: Date) => Math.floor((date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000);
  const ago = localDay(new Date()) - localDay(then);
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(then);
  if (ago === 0) return tx('Today {time}', 'Hôm nay {time}', { time });
  if (ago === 1) return tx('Yesterday {time}', 'Hôm qua {time}', { time });
  const day = new Intl.DateTimeFormat(lang === 'vi' ? 'en-GB' : 'en-US', { day: '2-digit', month: '2-digit' }).format(then);
  return `${day} ${time}`;
}

function entryTitle(entry: HistoryEntry): string {
  let targetIds: string[] = [];
  try {
    const parsed: unknown = entry.comparison ? JSON.parse(entry.comparison) : null;
    const ids = (parsed as { targetIds?: unknown } | null)?.targetIds;
    if (Array.isArray(ids)) targetIds = ids.filter((id): id is string => typeof id === 'string');
  } catch {
    // An unreadable record still lists by its mode.
  }
  const mode = entry.mode as TrainingMode;
  // The daily's seed is not stored; its day is the day it was played (UTC, like the daily itself).
  const day = mode === 'daily' ? dailyDay('daily', `daily:${new Date(entry.date).toISOString().slice(0, 10)}`) : null;
  return challengeTitle(mode, targetIds, day);
}

export const HISTORY_ID = 'ra-history';

export function AcademyHistory({ history }: { history: readonly HistoryEntry[] }) {
  const { lang } = useLanguage();
  if (history.length === 0) return null;
  return (
    <section className="ra-panel ra-history" id={HISTORY_ID}>
      <div className="ra-panel-head">
        <h2>{tx('Practice history', 'Lịch sử luyện tập')}</h2>
        <span>{tx('On this device', 'Trên thiết bị này')}</span>
      </div>
      <div className="ra-table-scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{tx('When', 'Thời gian')}</th>
              <th scope="col">{tx('Challenge', 'Thử thách')}</th>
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
            const diff = delta === null || delta === 0 ? '' : delta > 0 ? `+${delta}` : `−${-delta}`;
            const grade = gradeFor(entry.score);
            return (
              <tr key={entry.id}>
                <td>{whenLabel(entry.date, lang)}</td>
                <td>{entryTitle(entry)}</td>
                <td className="font-mono-num">
                  {entry.score ?? '—'}
                  {grade && <b className="rr-history-grade">{grade}</b>}
                  {diff && (
                    <span className="ra-history-delta" data-positive={(delta ?? 0) > 0} data-negative={(delta ?? 0) < 0}
                      title={tx('Compared with the previous run of the same challenge', 'So với lần trước của cùng thử thách')}>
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
