import { useMemo, useState } from 'react';
import { useView } from '../lib/api';
import { art } from '../lib/art';
import { dayMonth, num, pct } from '../lib/format';
import type { Views } from '../lib/types';
import { Field } from '../ui/charts';
import { Choices, compUrl, cx, Face, More, Panel, Ready, Tier } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Row = Views['comps']['rows'][number];
const VERDICT = { low: ['Ít người chép', 'text-bad'], high: ['Nhiều người chép', 'text-good'] } as const;

function Name({ r }: { r: Row }) {
  return (
    <a href={compUrl(r.card)} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-3 hover:text-gold-soft">
      <Face id={r.card.units[0]} size={40} />
      <span className="min-w-0"><span className="line-clamp-2 leading-5 font-semibold">{r.card.name}</span><span className="block truncate text-[13px] text-dim">{r.card.offbeat ? 'Bài dị' : r.card.playstyle}{!r.card.listed && ' · đã rời danh sách'}</span></span>
    </a>
  );
}

function Table({ rows, usual }: { rows: Row[]; usual: number }) {
  const [sort, setSort] = useState<'opened' | 'rate'>('opened');
  const [all, setAll] = useState(false);
  const list = useMemo(() => [...rows].sort((a, b) => (sort === 'opened' ? b.opened - a.opened : b.rate - a.rate)).filter((r) => sort === 'opened' || r.opened >= 20), [rows, sort]);
  return (
    <Panel title="Từng đội" note={sort === 'rate' ? 'Chỉ đội có từ 20 người mở' : 'Người mở cộng dồn theo ngày'} right={<Choices label="Sắp theo" value={sort} onChange={setSort} options={[['opened', 'Nhiều người mở'], ['rate', 'Dễ được chép']]} />}>
      <table className="w-full table-fixed text-[14px]">
        <thead><tr className="text-left text-[12px] text-dim"><th className="pb-2 font-medium">Đội</th><th className="hidden w-14 pb-2 text-center font-medium sm:table-cell">Bậc</th><th className="w-16 pb-2 text-right font-medium max-sm:w-12 sm:w-24">Mở</th><th className="hidden w-24 pb-2 text-right font-medium sm:table-cell">Chép</th><th className="w-[74px] pb-2 text-right font-medium sm:w-40">Tỉ lệ chép</th></tr></thead>
        <tbody>
          {(all ? list : list.slice(0, 15)).map((r) => (
            <tr key={r.card.id} className="border-t border-[#1b1f27]">
              <td className="py-2 pr-3"><Name r={r} /></td>
              <td className="hidden text-center sm:table-cell">{r.card.tier ? <Tier tier={r.card.tier} /> : <span className="text-dim">–</span>}</td>
              <td className="text-right font-semibold">{num(r.opened)}</td>
              <td className="hidden text-right sm:table-cell">{num(r.copied)}</td>
              <td className="text-right"><b className={cx(r.verdict && VERDICT[r.verdict][1])}>{pct(r.rate)}</b>{r.verdict && <span className="block text-[12px] text-dim max-sm:hidden">{VERDICT[r.verdict][0]}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {list.length > 15 && <More open={all} onClick={() => setAll(!all)} n={list.length - 15} />}
      <p className="mt-4 text-[13px] leading-5 text-dim">Trung bình {pct(usual)} người mở sẽ chép mã. Đội chỉ được ghi "ít" hoặc "nhiều" khi chênh lệch đủ lớn so với số người mở, không phải do may rủi.</p>
    </Panel>
  );
}

export function Comps() {
  const query = useView('comps', 7);
  const d = query.data;
  const low = d?.rows.filter((r) => r.verdict === 'low') ?? [];
  return (
    <>
      <Head title="Đội hình" answer={d ? (low.length ? `${low.length} đội được mở nhiều mà ít người chép mã, nhiều nhất là ${low[0].card.name}.` : 'Không đội nào có tỉ lệ chép lệch hẳn khỏi mức chung.') : 'Đội nào được mở, đội nào được chép mang vào game.'} />
      <Body>
        <Ready query={query}>
          {(d) => (
            <>
              <Panel title="Mở nhiều có chép nhiều không?" note={d.days.length ? `Cộng ${d.days.length} ngày có số, ${dayMonth(d.days[0])} tới ${dayMonth(d.days.at(-1)!)}. Mỗi hình là một đội có từ 20 người mở.` : undefined}>
                <Field<Row> line={d.usual} lineLabel={`Mức chung ${pct(d.usual)}`} xLabel="Số người mở" yLabel="Tỉ lệ chép mã"
                  points={d.rows.filter((r) => r.opened >= 20).map((r) => ({ key: r.card.name, x: r.opened, y: r.rate, item: r }))}
                  render={(r, on) => <img src={art(r.card.units[0], 'square')} alt="" className={cx('h-full w-full rounded-md object-cover ring-2', on ? 'ring-white' : r.verdict === 'low' ? 'ring-bad' : r.verdict === 'high' ? 'ring-good' : 'ring-[#2c313c]')} />}
                  tip={(r) => <><div className="font-semibold">{r.card.name}</div><div className="text-soft"><b className="text-ink">{num(r.opened)}</b> người mở, <b className="text-ink">{num(r.copied)}</b> người chép ({pct(r.rate)})</div>{r.verdict && <div className={VERDICT[r.verdict][1]}>{VERDICT[r.verdict][0]} hơn hẳn mức chung</div>}</>}
                />
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-soft"><li className="flex items-center gap-2"><i className="size-3 rounded-sm ring-2 ring-bad" />Ít người chép</li><li className="flex items-center gap-2"><i className="size-3 rounded-sm ring-2 ring-good" />Nhiều người chép</li><li className="flex items-center gap-2"><i className="size-3 rounded-sm ring-2 ring-[#4a5160]" />Quanh mức chung</li></ul>
              </Panel>
              <Table rows={d.rows} usual={d.usual} />
            </>
          )}
        </Ready>
      </Body>
    </>
  );
}
