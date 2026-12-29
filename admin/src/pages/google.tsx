import { useState } from 'react';
import { useView } from '../lib/api';
import { dayMonth, dec, longDay, num, pct, when } from '../lib/format';
import type { Views } from '../lib/types';
import { ColumnChart, LineChart } from '../ui/charts';
import { cx, Empty, Figure, More, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Row = Views['google']['queries'][number];
/** A place worth improving: shown often, on the first two pages, rarely clicked */
const chance = (r: Row) => r.shown >= 50 && r.position <= 20 && r.clicks / r.shown < 0.03;

function Table({ rows, head, name }: { rows: Row[]; head: string; name?: (s: string) => string }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <Empty>Chưa đọc được.</Empty>;
  return (
    <>
      <table className="w-full table-fixed text-[14px]">
        <thead><tr className="text-left text-[12px] text-dim"><th className="pb-2 font-medium">{head}</th><th className="w-14 pb-2 text-right font-medium">Bấm</th><th className="w-16 pb-2 text-right font-medium">Hiện</th><th className="w-16 pb-2 text-right font-medium">Vị trí</th></tr></thead>
        <tbody>{rows.slice(0, all ? 60 : 12).map((r) => <tr key={r.name} className="border-t border-[#1b1f27]"><td className="py-2 pr-3 leading-5 [overflow-wrap:anywhere]">{name ? name(r.name) : r.name}</td><td className="text-right font-semibold">{num(r.clicks)}</td><td className="text-right text-soft">{num(r.shown)}</td><td className={cx('text-right', r.position <= 10 ? 'text-good' : 'text-soft')}>{dec(r.position)}</td></tr>)}</tbody>
      </table>
      {rows.length > 12 && <More open={all} onClick={() => setAll(!all)} n={Math.min(60, rows.length) - 12} />}
    </>
  );
}
const path = (u: string) => decodeURI(u.replace(/^https?:\/\/metatft\.cc/, '')) || '/';

export function Google() {
  const query = useView('google');
  const d = query.data;
  const sum = (f: (x: Views['google']['days'][number]) => number) => (d?.days ?? []).reduce((s, x) => s + f(x), 0);
  const clicks = sum((x) => x.clicks);
  const shown = sum((x) => x.shown);
  // One day far above the rest would press every other day flat
  const sorted = [...(d?.days ?? [])].sort((a, b) => b.shown - a.shown);
  const spike = sorted.length > 7 && sorted[0].shown > 5 * sorted[1].shown ? sorted[0] : null;
  const brand = (d?.queries ?? []).filter((q) => /meta\s*tft/i.test(q.name)).reduce((s, q) => s + q.clicks, 0);
  const named = (d?.queries ?? []).reduce((s, q) => s + q.clicks, 0);
  return (
    <>
      <Head title="Google" answer={d?.days.length ? `${num(clicks)} lượt bấm từ Google, ${dayMonth(d.from)} tới ${dayMonth(d.to)}. ${pct(brand / Math.max(1, named))} trong số từ khoá biết được là gõ thẳng tên web.` : 'Người ta gõ gì trên Google thì ra web mình.'} />
      <Body>
        <Ready query={query}>
          {(d) => {
            const chances = d.pages.filter(chance).sort((a, b) => b.shown - a.shown);
            return (
              <>
                <Panel><div className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4"><Figure label="Lượt bấm" value={clicks} /><Figure label="Lần hiện ra" value={shown} /><Figure label="Hiện 100 lần thì bấm" value={shown ? (clicks / shown) * 100 : null} unit="lần" /><Figure label="Từ khoá không có tên web" value={named - brand} unit="lượt bấm" /></div></Panel>
                <div className="grid gap-4 xl:grid-cols-2">
                  <Panel title="Lượt bấm mỗi ngày"><ColumnChart unit="lượt bấm" height={220} columns={d.days.map((x) => ({ label: dayMonth(x.day), tip: longDay(x.day), value: x.clicks }))} /></Panel>
                  <Panel title="Lần hiện ra mỗi ngày" note={spike ? `Không vẽ ngày ${dayMonth(spike.day)}: riêng ngày đó hiện ${num(spike.shown)} lần` : undefined}><LineChart unit="lần" height={220} labels={d.days.map((x) => dayMonth(x.day))} tipLabel={(i) => longDay(d.days[i].day)} series={[{ name: 'Lần hiện ra', color: '#2dd4bf', values: d.days.map((x) => (x === spike ? null : x.shown)), main: true }]} /></Panel>
                </div>
                <div className="grid items-start gap-4 xl:grid-cols-2">
                  <Panel title="Từ khoá"><Table head="Người ta gõ" rows={d.queries} /></Panel>
                  <Panel title="Trang được bấm"><Table head="Trang" rows={d.pages} name={path} /></Panel>
                </div>
                {chances.length > 0 && <Panel title="Hiện nhiều mà ít ai bấm" note="Đã ở hai trang đầu của Google, sửa tiêu đề và mô tả là có thể có thêm người"><Table head="Trang" rows={chances} name={path} /></Panel>}
                {d.at > 0 && <p className="text-[13px] text-dim">Đọc từ Search Console lúc {when(d.at, d.now)}. Google trễ 2–3 ngày.</p>}
              </>
            );
          }}
        </Ready>
      </Body>
    </>
  );
}
