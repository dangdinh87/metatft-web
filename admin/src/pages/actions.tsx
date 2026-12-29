import { AltArrowDownIcon } from '@solar-icons/react/line-duotone/alt-arrow-down';
import { AnimatePresence, motion } from 'framer-motion';
import { Fragment, useState } from 'react';
import { ACTION_GROUPS } from '../../server/action-names';
import { useView } from '../lib/api';
import { dayMonth, dec, longDay, num, pct, vnDate, weekday } from '../lib/format';
import type { Views } from '../lib/types';
import { ColumnChart } from '../ui/charts';
import { cx, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Data = Views['actions'];
type ActionRow = Data['rows'][number];

/** One column a day, people only. The stronger the cell, the closer that day is to the action's best day. */
function Table({ d, group }: { d: Data; group: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const today = vnDate(d.now);
  const rows = d.rows.filter((r) => r.group === group && r.daily.some((v) => v)).sort((a, b) => b.people - a.people);
  const unused = d.rows.filter((r) => r.group === group && !r.daily.some((v) => v));
  const from = Math.max(0, d.days.length - 7);
  const days = d.days.slice(from);
  return (
    <Panel title={group}>
      {rows.length > 0 && (
        <table className="w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-1 text-[14px]">
          <thead>
            <tr className="text-left text-[12px] text-dim">
              <th className="w-auto pb-1 align-bottom font-medium">Số người</th>
              {days.map((day, i) => <th key={day} className={cx('w-[52px] pb-1 text-center align-bottom font-medium sm:w-[68px]', i < days.length - 3 && 'hidden sm:table-cell')}>{day === today ? 'Hôm nay' : <><span className="max-sm:block">{weekday(day)}</span> {dayMonth(day)}</>}</th>)}
              <th className="hidden w-24 pb-1 text-right font-medium md:table-cell">Trung bình</th>
              <th className="w-6 pb-1 sm:w-8"><span className="sr-only">Xem thêm</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const best = Math.max(...r.daily.map((v) => v ?? 0));
              const on = open === r.id;
              return (
                <Fragment key={r.id}>
                  <tr className="group cursor-pointer" onClick={() => setOpen(on ? null : r.id)}>
                    <td className="py-1 pr-2 leading-[18px] font-medium"><button type="button" aria-expanded={on} className="text-left">{r.name}</button></td>
                    {days.map((day, i) => {
                      const v = r.daily[from + i];
                      return <td key={day} className={cx('px-0.5', i < days.length - 3 && 'hidden sm:table-cell')}><div className="grid h-9 place-items-center rounded-md font-semibold" style={{ background: v && day !== today ? `rgb(245 166 35 / ${0.06 + 0.24 * (v / best)})` : '#15181e' }}>{v === null ? <span className="text-[#4a5160]">{r.since && day < r.since ? '–' : '?'}</span> : v === 0 ? <span className="text-dim">0</span> : num(v)}</div></td>;
                    })}
                    <td className="hidden text-right font-semibold md:table-cell">{dec(r.people, r.people < 10 ? 1 : 0)}</td>
                    <td><AltArrowDownIcon className={cx('ml-auto size-4 text-dim transition-transform duration-200 group-hover:text-ink', on && 'rotate-180')} aria-hidden /></td>
                  </tr>
                  <AnimatePresence initial={false}>
                    {on && <tr><td colSpan={days.length + 3} className="p-0"><motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }} className="overflow-hidden"><Detail d={d} r={r} /></motion.div></td></tr>}
                  </AnimatePresence>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      )}
      {unused.length > 0 && <p className="mt-3 text-[13px] leading-5 text-dim">Chưa ai dùng trong khoảng này: {unused.map((r) => r.name.toLowerCase()).join(', ')}.</p>}
    </Panel>
  );
}

function Detail({ d, r }: { d: Data; r: ActionRow }) {
  const days = d.days.filter((day, i) => r.since && day >= r.since && r.daily[i] !== null && day < vnDate(d.now)).length;
  const times = r.count / Math.max(1, r.people * days);
  return (
    <div className="mb-2 rounded-lg bg-raised p-4">
      <p className="text-[14px] leading-6 text-soft">
        Mỗi ngày khoảng <b className="text-ink">{dec(r.people, r.people < 10 ? 1 : 0)} người</b>, tức {pct(r.people / Math.max(1, d.meanPeople), 1)} số người vào web. Người dùng nó làm trung bình <b className="text-ink">{dec(times)} lần</b> một ngày, tổng cộng {num(r.count)} lần trong {days} ngày.
        {r.note && <> {r.note}</>}
      </p>
      <div className="mt-3"><ColumnChart height={170} unit="người" columns={d.days.map((day, i) => ({ label: dayMonth(day), tip: longDay(day), value: r.daily[i] }))} /></div>
    </div>
  );
}

export function Actions() {
  const query = useView('actions', 28);
  const d = query.data;
  const opened = d?.rows.find((r) => r.id === 'comp_open');
  const copied = d?.rows.find((r) => r.id === 'comp_copy_code');
  return (
    <>
      <Head title="Hành động" answer={d && opened && copied && d.wholeDays ? `Cứ 100 người vào web mỗi ngày thì ${Math.round((opened.people / d.meanPeople) * 100)} người mở đội hình và ${Math.round((copied.people / d.meanPeople) * 100)} người chép mã.` : 'Người ta làm gì trên web, mỗi ngày bao nhiêu người.'} />
      <Body>
        <Ready query={query}>
          {(d) => (
            <>
              <p className="text-[13px] leading-5 text-dim">
                {d.days.length ? `Bắt đầu đếm từ ${dayMonth(d.days[0])}. ` : ''}Ô càng đậm là ngày càng nhiều người dùng, dấu – là trước ngày đầu tiên có người dùng. {d.days.at(-1) === vnDate(d.now) && 'Cột Hôm nay còn đang đếm nên không tô màu. '}{d.sources.every((s) => s !== 'own') && 'Số theo Google Analytics, trễ 1–2 ngày nên ngày gần nhất có thể còn tăng.'}
              </p>
              {ACTION_GROUPS.map((g) => <Table key={g} d={d} group={g} />)}
            </>
          )}
        </Ready>
      </Body>
    </>
  );
}
