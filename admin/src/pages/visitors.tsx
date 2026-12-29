import { useView } from '../lib/api';
import { change, country, dayMonth, longDay, num, pct, weekday } from '../lib/format';
import { useParam } from '../lib/router';
import type { Range, Views } from '../lib/types';
import { ColumnChart, LineChart } from '../ui/charts';
import { Bars, Choices, Delta, Figure, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Data = Views['visitors'];
const rows = (list: Data['sources'], name = (n: string) => n) =>
  list.map((r) => ({ id: r.name, name: name(r.name), value: r.value, share: r.share, extra: r.before !== null && Math.max(r.before, r.value) >= 30 ? <Delta change={change(r.value, r.before, '')} /> : undefined }));

export function Visitors() {
  const [days, setDays] = useParam('ngay', '7');
  const range: Range = days === '28' ? 28 : 7;
  const query = useView('visitors', range);
  const d = query.data;
  const than = `${range} ngày trước đó`;
  const answer = d && d.average.visits !== null
    ? `Trung bình ${num(d.average.visits)} lượt vào mỗi ngày, từ ${dayMonth(d.from)} tới ${dayMonth(d.to)}.`
    : 'Bao nhiêu người vào web, từ đâu, xem gì.';
  return (
    <>
      <Head title="Người xem" answer={answer} right={<Choices label="Khoảng thời gian" value={String(range) as '7' | '28'} onChange={setDays} options={[['7', '7 ngày'], ['28', '28 ngày']]} />} />
      <Body>
        <Ready query={query}>
          {(d) => {
            const people = d.people.filter((p) => p.total !== null);
            const mean = (f: (p: (typeof people)[number]) => number | null) => people.length ? people.reduce((s, p) => s + (f(p) ?? 0), 0) / people.length : null;
            const estimates = d.days.filter((x) => x.estimate).length;
            const missing = d.days.filter((x) => x.visits === null).length;
            return (
              <>
                <Panel>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
                    <Figure label="Lượt vào mỗi ngày" value={d.average.visits === null ? null : Math.round(d.average.visits)} sub={<Delta change={d.average.visits === null ? null : change(d.average.visits, d.average.before, than)} />} />
                    <Figure label="Trang xem mỗi ngày" value={d.average.views === null ? null : Math.round(d.average.views)} sub={<Delta change={d.average.views === null ? null : change(d.average.views, d.average.viewsBefore, than)} />} />
                    <Figure label="Người mỗi ngày" value={people.length ? Math.round(mean((p) => p.total)!) : null} sub={people.length ? `Theo Google Analytics, ${people.length} ngày có số` : null} />
                    <Figure label="Trong đó lần đầu vào" value={people.length ? Math.round(mean((p) => p.fresh)!) : null} sub={people.length ? `${pct(mean((p) => p.fresh)! / mean((p) => p.total)!)} số người` : null} />
                  </div>
                </Panel>
                <Panel title="Lượt vào từng ngày" note={[estimates && `Cột nhạt là ước tính: Cloudflare chỉ giữ số đầy đủ khoảng 8 ngày, ${estimates} ngày này được lưu lại sau đó.`, missing && `${missing} ngày chưa đọc được, không tính vào trung bình.`].filter(Boolean).join(' ') || undefined}>
                  <ColumnChart unit="lượt" height={280} columns={d.days.map((x, i) => ({ label: range === 7 ? `${weekday(x.day)} ${dayMonth(x.day)}` : dayMonth(x.day), tip: longDay(x.day), value: x.visits, estimate: x.estimate, mark: i > 0 && x.patch !== d.days[i - 1].patch ? `Bản ${x.patch}` : undefined }))} />
                </Panel>
                {d.average.before !== null && <p className="text-[13px] text-dim">Mũi tên trong các bảng dưới đây so với {than}.</p>}
                <div className="grid items-start gap-4 md:grid-cols-2">
                  <Panel title="Đến từ đâu" note="Mở từ app như Facebook, TikTok thường bị tính là vào thẳng"><Bars unit="lượt" rows={rows(d.sources)} limit={6} /></Panel>
                  <Panel title="Xem trang nào"><Bars unit="lần xem" rows={rows(d.pages)} limit={6} color="var(--color-teal)" /></Panel>
                  <Panel title="Quốc gia"><Bars unit="lượt" rows={rows(d.countries, country)} limit={5} /></Panel>
                  <Panel title="Thiết bị"><Bars unit="lượt" rows={rows(d.devices)} /></Panel>
                </div>
                <Panel title="Giờ nào đông nhất" note="Trung bình một ngày trong khoảng này, giờ Việt Nam">
                  <LineChart unit="lượt" height={200} labels={Array.from({ length: 24 }, (_, h) => `${h}h`)} tipLabel={(h) => `${h}:00 đến ${h + 1}:00`} series={[{ name: 'Lượt vào', color: '#f5a623', values: d.hours, main: true }]} />
                </Panel>
              </>
            );
          }}
        </Ready>
      </Body>
    </>
  );
}
