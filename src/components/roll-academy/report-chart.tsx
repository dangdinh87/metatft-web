import { useState, type CSSProperties, type PointerEvent } from 'react';
import { tx } from '../../lib/i18n/tx';
import type { buildReport } from '../../lib/roll-academy/report';
import type { createSession } from '../../lib/roll-academy/engine';
import type { TimelineEvent } from '../../lib/roll-academy/types';
import { AcademyArtwork } from './AcademyArtwork';
import { useAcademyNames } from './academy-display';
import { useSeconds } from './report-stats';

type Session = ReturnType<typeof createSession>;
type Report = ReturnType<typeof buildReport>;

const W = 760;
const H = 250;
const X0 = 36;
const X1 = W - 14;
const Y_TOP = 24;
const Y_BASE = H - 40;
const TICKS = [5, 10, 15, 20, 30, 60, 120];

interface Point { event: TimelineEvent; x: number; y: number; delta: number; index: number }

/** Gold over time as a step line tracking rolls, purchases, sales and gold loot. */
export function ReportChart({ session, report }: { session: Session; report: Report }) {
  const name = useAcademyNames();
  const seconds = useSeconds();
  const [hover, setHover] = useState<number | null>(null);
  const events = report.timeline;
  const total = Math.max(1_000, report.durationMs, ...events.map((event) => event.t));
  const start = session.scenario.gold;
  const top = Math.max(10, Math.ceil(Math.max(start, ...events.map((event) => event.gold)) / 10) * 10);
  const x = (t: number) => X0 + (t / total) * (X1 - X0);
  const y = (gold: number) => Y_BASE - (gold / top) * (Y_BASE - Y_TOP);
  let path = `M${x(0)} ${y(start)}`;
  let before = start;
  const points: Point[] = events.map((event, index) => {
    path += `H${x(event.t).toFixed(1)}V${y(event.gold).toFixed(1)}`;
    const point = { event, x: x(event.t), y: y(event.gold), delta: event.gold - before, index };
    before = event.gold;
    return point;
  });
  path += `H${X1}`;
  const step = TICKS.find((tick) => total / 1000 / tick <= 6) ?? 120;
  const labels = Array.from({ length: Math.floor(total / 1000 / step) + 1 }, (_, n) => n * step);
  const rolls = points.filter((point) => point.event.kind === 'roll');
  const gaps = rolls.slice(1).map((point, n) => point.event.t - rolls[n].event.t);
  const rhythm = gaps.length > 0 ? gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length : null;
  const has = (test: (event: TimelineEvent) => boolean) => events.some(test);
  const active = hover === null ? null : points[hover];
  const firstTarget = report.targets[0]?.championId;

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    let best: number | null = null;
    let reach = 16;
    for (const point of points) {
      const distance = Math.abs(point.x - px);
      if (distance < reach) { reach = distance; best = point.index; }
    }
    setHover(best);
  };

  const label = (point: Point) => {
    const { event } = point;
    const who = event.championId ? name(event.championId) : '';
    const change = `${point.delta > 0 ? '+' : '−'}${Math.abs(point.delta)}`;
    if (event.kind === 'roll') return tx('Roll {change}', 'Roll {change}', { change });
    if (event.kind === 'xp') return tx('Buy XP {change}', 'Mua XP {change}', { change });
    if (event.kind === 'sell') return tx('Sold {name} {change}', 'Bán {name} {change}', { name: who, change });
    if (event.kind === 'loot') return tx('Loot gold {change}', 'Nhận vàng từ cầu hoặc hộp {change}', { change });
    return tx('Bought {name} {change}', 'Mua {name} {change}', { name: who, change });
  };

  return (
    <section className="ra-panel rr-chart-panel rr-rise" style={{ '--i': 7 } as CSSProperties}>
      <div className="ra-panel-head">
        <h3>{tx('Gold over time', 'Vàng theo thời gian')}</h3>
        {rhythm !== null && <span>{tx('A roll every {seconds}', 'Roll mỗi {seconds}', { seconds: seconds(rhythm) })}</span>}
      </div>
      <div className="rr-chart" onPointerMove={move} onPointerLeave={() => setHover(null)}
        role="img" aria-label={tx('Gold over time with {rolls} rolls', 'Vàng theo thời gian với {rolls} lượt roll', { rolls: report.rolls })}>
        <svg viewBox={`0 0 ${W} ${H}`} className="rr-chart-svg" aria-hidden="true">
          <path className="rr-area" d={`${path}V${Y_BASE}H${X0}Z`} />
          <path className="rr-line" d={path} pathLength={1} />
          {labels.map((t) => <text key={t} className="rr-axis" x={x(t * 1000)} y={H - 6} textAnchor={t === 0 ? 'start' : 'middle'}>{t}{tx('s', 's')}</text>)}
          <text className="rr-axis" x={X0 - 8} y={y(top) + 4} textAnchor="end">{top}</text>
          <text className="rr-axis" x={X0 - 8} y={Y_BASE + 4} textAnchor="end">0</text>
          {rolls.map((point) => {
            const missed = (point.event.missed ?? 0) > 0;
            return <rect key={point.index} className="rr-roll" data-missed={missed} x={point.x - 1} y={Y_BASE + (missed ? 7 : 10)} width={2} height={missed ? 14 : 10} rx={1}
              style={{ '--at': point.x / W } as CSSProperties} />;
          })}
          {points.filter((point) => point.event.kind === 'buy' && !point.event.target).map((point) => (
            <circle key={point.index} className="rr-dot rr-wrong" cx={point.x} cy={point.y} r={4.5} style={{ '--at': point.x / W } as CSSProperties} />
          ))}
          {points.filter((point) => point.event.kind === 'sell').map((point) => (
            <path key={point.index} className="rr-dot rr-sell" d={`M${point.x} ${point.y - 5.5}l5 9h-10z`} style={{ '--at': point.x / W } as CSSProperties} />
          ))}
          {points.filter((point) => point.event.kind === 'xp').map((point) => (
            <rect key={point.index} className="rr-dot rr-xp" x={point.x - 4} y={point.y - 4} width={8} height={8} rx={1.5} style={{ '--at': point.x / W } as CSSProperties} />
          ))}
          {points.filter((point) => point.event.kind === 'loot').map((point) => (
            <path key={point.index} className="rr-dot" fill="var(--ra-gold)" d={`M${point.x} ${point.y - 5}l5 5-5 5-5-5z`} style={{ '--at': point.x / W } as CSSProperties} />
          ))}
        </svg>
        <div className="rr-pins" aria-hidden="true">
          {points.filter((point) => point.event.kind === 'buy' && point.event.target && point.event.championId).map((point) => (
            <span key={point.index} className="rr-pin" style={{ left: `${(point.x / W) * 100}%`, top: `${(point.y / H) * 100}%`, '--at': point.x / W } as CSSProperties}>
              <AcademyArtwork rules={session.rules} id={point.event.championId!} cost={session.champions[point.event.championId!]?.cost} type="square" className="rr-pin-art" />
            </span>
          ))}
          {active && (
            <span className="rr-chart-tip" style={{ left: `${(active.x / W) * 100}%`, top: `${(active.y / H) * 100}%` }} data-below={active.y / H < 0.3} data-edge={active.x / W < 0.2 ? 'left' : active.x / W > 0.75 ? 'right' : undefined}>
              <b className="font-mono-num">{seconds(active.event.t)}</b>
              {label(active)}
              <span className="font-mono-num">{tx('{gold} left', 'còn {gold}', { gold: active.event.gold })}</span>
              {active.event.reactionMs !== undefined && <span className="font-mono-num">{seconds(active.event.reactionMs)}</span>}
            </span>
          )}
        </div>
      </div>
      <ul className="rr-legend">
        {rolls.length > 0 && <li><i className="rr-key-roll" />{tx('Roll', 'Roll')}</li>}
        {has((event) => (event.missed ?? 0) > 0) && <li><i className="rr-key-roll" data-missed="true" />{tx('Roll that left a target', 'Roll để trôi tướng mục tiêu')}</li>}
        {has((event) => event.kind === 'buy' && event.target === true) && firstTarget && (
          <li><AcademyArtwork rules={session.rules} id={firstTarget} cost={session.champions[firstTarget]?.cost} type="square" className="rr-key-art" />{tx('Target bought', 'Mua tướng mục tiêu')}</li>
        )}
        {has((event) => event.kind === 'buy' && event.target === false) && <li><i className="rr-key-dot" />{tx('Wrong buy', 'Mua nhầm')}</li>}
        {has((event) => event.kind === 'sell') && <li><i className="rr-key-sell" />{tx('Sold', 'Bán')}</li>}
        {has((event) => event.kind === 'xp') && <li><i className="rr-key-xp" />{tx('Buy XP', 'Mua XP')}</li>}
        {has((event) => event.kind === 'loot') && <li>
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path fill="var(--ra-gold)" d="M5 0l5 5-5 5-5-5z" /></svg>
          {tx('Loot gold', 'Vàng từ phần thưởng')}
        </li>}
      </ul>
    </section>
  );
}
