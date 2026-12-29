import { ArrowRightIcon } from '@solar-icons/react/line-duotone/arrow-right';
import { motion } from 'framer-motion';
import { useView } from '../lib/api';
import { art } from '../lib/art';
import { change, clock, dayMonth, longDay, num, pct, vnDate, weekday } from '../lib/format';
import type { Views } from '../lib/types';
import { LineChart, Spark } from '../ui/charts';
import { Bars, compUrl, Delta, Empty, Figure, Panel, Ready, Tier } from '../ui/parts';
import { LevelIcon } from '../ui/level';
import { Body, Link } from '../ui/shell';

const ART = 'https://metatft.cc/art/set19-key-1920.webp';
type Data = Views['today'];

function Hero({ d }: { d: Data }) {
  const n = d.status.issues.length;
  const { counts } = d.status;
  return (
    <header className="relative isolate overflow-hidden px-4 pt-7 pb-6 sm:px-8 sm:pt-16 sm:pb-9">
      <img src={ART} alt="" fetchPriority="high" className="art-fade absolute inset-y-0 right-0 -z-10 h-full w-full object-cover object-[center_42%] opacity-55 md:w-[78%] md:opacity-80" />
      <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-7 md:flex-row md:items-end">
        <div className="max-w-xl">
          <p className="text-[14px] font-medium text-soft">{longDay(d.today)}</p>
          <h1 className="mt-1 text-[30px] leading-[1.15] font-extrabold tracking-tight text-balance sm:text-[42px]">{n ? `${n} việc cần xử lý` : 'Web đang chạy bình thường'}</h1>
          <Link to="/tinh-trang" className="mt-3 inline-flex items-center gap-2 text-[14px] font-semibold text-soft hover:text-ink">
            <LevelIcon level={counts.error ? 'error' : counts.warn ? 'warn' : 'ok'} />
            {counts.ok} dịch vụ chạy tốt{counts.unknown ? `, ${counts.unknown} chưa đọc được` : ''}
            <ArrowRightIcon className="size-4" />
          </Link>
        </div>
        {d.patch && <PatchTimer d={d} />}
      </div>
    </header>
  );
}

/** Days left as filled steps, like an event timer in the game */
function PatchTimer({ d }: { d: Data }) {
  const { patch } = d;
  if (!patch) return null;
  const steps = 14;
  const gone = Math.max(0, steps - patch.daysLeft);
  return (
    <Link to="/ban-cap-nhat" className="group w-full rounded-xl md:max-w-[340px] bg-[#0b0c10]/80 p-4 transition-colors hover:bg-[#0b0c10]/95">
      <div className="flex items-end justify-between gap-6">
        <div>
          <div className="text-[13px] text-soft">Bản {patch.patch} lên game</div>
          <div className="mt-0.5 text-[30px] leading-none font-extrabold">{patch.daysLeft === 0 ? 'Hôm nay' : `Còn ${patch.daysLeft} ngày`}</div>
        </div>
        <div className="text-right text-[13px] leading-5 text-soft">{weekday(patch.date)} {dayMonth(patch.date)}{!patch.sure && <div className="text-dim">dự kiến</div>}</div>
      </div>
      <div className="mt-3.5 flex gap-1" aria-hidden>
        {Array.from({ length: steps }, (_, i) => <motion.i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i < gone ? 'var(--color-gold)' : '#2b303b' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }} />)}
      </div>
    </Link>
  );
}

function Figures({ d }: { d: Data }) {
  const { visits: v, actions: a } = d;
  const same = v.sameHours;
  const week = d.week.slice(0, 7).map((w) => w.visits);
  const live = a !== null && a.day === d.today;
  const on = !a ? '' : live ? `hôm nay, tới ${clock(a.at || d.now)}` : a.day === vnDate(d.now - 86_400_000) ? 'hôm qua' : `ngày ${dayMonth(a.day)}`;
  // Part of a day never stands alone: the whole day before it is named beside it
  const of = (n: number, before: number | undefined) => (a?.people ? `${pct(n / a.people)} số người vào web${live && before ? `. Cả hôm qua: ${num(before)} người` : ''}` : null);
  return (
    <Panel>
      <div className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
        <Figure label={`Lượt vào hôm nay, tới ${clock(d.readAt || d.now)}`} value={v.today} sub={<Delta change={same && d.hour > 0 ? change(same.today, same.yesterday, `hôm qua, tính tới ${d.hour}:00`) : null} />} />
        <Figure label="Lượt vào hôm qua" value={v.yesterday} spark={<span className="hidden sm:block"><Spark values={week} color="#f5a623" /></span>} sub={<Delta change={v.yesterday === null ? null : change(v.yesterday, v.dayBefore, 'hôm kia')} />} />
        <Figure label={`Người mở đội hình ${on}`} value={a?.opened ?? null} sub={a && of(a.opened, a.before?.opened)} />
        <Figure label={`Người chép mã ${on}`} value={a?.copied ?? null} sub={a && of(a.copied, a.before?.copied)} />
      </div>
      {a?.source === 'ga' && <p className="mt-6 text-[13px] leading-5 text-dim">Số người mở đội hình và chép mã theo Google Analytics, thường trễ 1–2 ngày. Từ 30/12 hai số này là của hôm nay.</p>}
    </Panel>
  );
}

function TopComps({ d }: { d: Data }) {
  return (
    <Panel title="Đội được mở nhiều nhất" note={d.topDay ? `Ngày ${dayMonth(d.topDay)}, tính theo người` : undefined} right={<Link to="/doi-hinh" className="text-[14px] font-semibold text-gold-soft hover:text-gold">Xem cả bảng</Link>}>
      {d.topComps.length ? (
        <ol className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
          {d.topComps.map((c, i) => (
            <motion.li key={c.card.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.05, ease: [0.2, 0.8, 0.2, 1] }}>
              <a href={compUrl(c.card)} target="_blank" rel="noreferrer" className="group relative block aspect-[4/5] overflow-hidden rounded-lg bg-raised">
                <img src={art(c.card.units[0], 'splash')} alt="" className="absolute inset-0 h-full w-full object-cover object-[50%_18%] transition-transform duration-500 ease-out group-hover:scale-105" />
                <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-[#08090c] via-[#08090c]/75 to-transparent" />
                <div className="absolute top-2.5 left-2.5">{c.card.tier ? <Tier tier={c.card.tier} size={26} /> : <span className="rounded bg-[#08090c]/85 px-2 py-1 text-[12px] font-semibold">Bài dị</span>}</div>
                <div className="absolute inset-x-0 bottom-0 p-3">
                  <div className="line-clamp-2 text-[15px] leading-5 font-bold">{c.card.name}</div>
                  <div className="mt-2 flex items-end justify-between gap-2">
                    <span className="text-[24px] leading-none font-extrabold">{num(c.opened)}</span>
                    <span className="text-[12px] leading-4 text-soft">{pct(c.copied / Math.max(1, c.opened))} chép mã</span>
                  </div>
                </div>
              </a>
            </motion.li>
          ))}
        </ol>
      ) : <Empty>Chưa đọc được số người mở từng đội.</Empty>}
    </Panel>
  );
}

export function Today() {
  const query = useView('today');
  if (!query.data) return <><div className="h-44" /><Body><Ready query={query}>{() => null}</Ready></Body></>;
  const d = query.data;
  const hours = Array.from({ length: 24 }, (_, h) => `${h}h`);
  return (
    <>
      <Hero d={d} />
      <Body>
        {d.status.issues.length > 0 && (
          <Panel title="Cần xử lý">
            <ul className="space-y-4">
              {d.status.issues.slice(0, 4).map((r) => (
                <li key={r.id} className="flex gap-3"><LevelIcon level={r.level} className="mt-0.5" /><div className="min-w-0"><div className="font-semibold">{r.name}: {r.text}</div>{r.impact && <div className="text-[14px] leading-5 text-soft">{r.impact}</div>}{r.fix && <div className="mt-0.5 text-[14px] leading-5 text-dim">{r.fix}</div>}</div></li>
              ))}
            </ul>
          </Panel>
        )}
        <Figures d={d} />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Panel title="Lượt vào theo giờ">
            <LineChart unit="lượt" labels={hours} tipLabel={(i) => `${i}:00 đến ${i + 1}:00`} series={[{ name: 'Hôm qua', color: '#848b98', values: d.visits.hoursYesterday }, { name: 'Hôm nay', color: '#f5a623', values: d.visits.hoursToday, main: true }]} />
          </Panel>
          <Panel title="Họ đến từ đâu" note={d.sources.day === vnDate(d.now) ? 'Hôm nay' : `Ngày ${dayMonth(d.sources.day)}`}>
            <Bars unit="lượt" limit={6} rows={d.sources.rows.map((r) => ({ id: r.name, ...r }))} />
          </Panel>
        </div>
        <TopComps d={d} />
      </Body>
    </>
  );
}
