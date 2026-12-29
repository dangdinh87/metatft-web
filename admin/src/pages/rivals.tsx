import { useState } from 'react';
import { useView } from '../lib/api';
import { num, when } from '../lib/format';
import type { Views } from '../lib/types';
import { Choices, cx, Empty, Face, Panel, Ready, Tier } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Data = Views['rivals'];
type Ours = Data['ours'][number];
const RANK: Record<string, number> = { 'S+': 0, S: 1, A: 2, B: 3, C: 4, D: 5 };
/** Their letters as one step of S to D; "OP" and "SS" mean the top */
const step = (t: string) => RANK[t] ?? ({ OP: 0, SS: 0, X: 0, 'S-': 1, 'A+': 2, 'A-': 2, 'B+': 3, 'B-': 3 } as Record<string, number>)[t] ?? null;
/** How far the other sites sit from us: positive = they rate it higher */
function gap(c: Ours): number | null {
  const theirs = Object.values(c.votes).map((t) => step(t!)).filter((v): v is number => v !== null);
  if (theirs.length < 3) return null;
  return Math.max(1, RANK[c.tier] ?? 5) - theirs.map((v) => Math.max(1, v)).reduce((a, b) => a + b, 0) / theirs.length;
}

function Matrix({ d, rows }: { d: Data; rows: Ours[] }) {
  const sites = d.sources.filter((s) => s.comps > 0);
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
      <table className="w-full min-w-[640px] text-[14px]">
        <thead><tr className="text-[12px] text-dim"><th className="sticky left-0 z-10 bg-panel pb-2 text-left font-medium">Đội</th><th className="w-20 pb-2 font-medium text-gold-soft">metatft.cc</th>{sites.map((s) => <th key={s.id} className="w-20 pb-2 font-medium">{s.name}</th>)}</tr></thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id} className="border-t border-[#1b1f27]">
              <td className="sticky left-0 z-10 max-w-40 bg-panel py-2 pr-3 sm:max-w-none"><div className="flex items-center gap-2.5"><Face id={c.units[0]} size={32} /><span className="line-clamp-2 leading-5 font-medium">{c.name}</span></div></td>
              <td className="text-center"><Tier tier={c.tier} /></td>
              {sites.map((s) => {
                const now = c.votes[s.id];
                const was = c.was?.[s.id];
                return <td key={s.id} className="text-center">{now ? <span className="inline-flex items-center gap-1"><Tier tier={now} />{was && was !== now && <span className="text-[11px] text-dim">từ {was}</span>}</span> : <span className="text-[#3a404c]">–</span>}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Rivals() {
  const query = useView('rivals');
  const [show, setShow] = useState<'gap' | 'all'>('gap');
  const d = query.data;
  const odd = (d?.ours ?? []).map((c) => ({ c, g: gap(c) })).filter((x) => x.g !== null && Math.abs(x.g) >= 1).sort((a, b) => Math.abs(b.g!) - Math.abs(a.g!));
  const gone = d?.missing.filter((m) => !m.near).length ?? 0;
  return (
    <>
      <Head title="Web khác" answer={d ? `Mình lệch từ một bậc trở lên ở ${odd.length} đội. ${gone ? `Có ${gone} đội mạnh ở web khác mà mình chưa có.` : 'Đội nào mạnh ở web khác mình cũng có.'}` : 'Các web lớn xếp hạng khác mình ở đâu.'} />
      <Body>
        <Ready query={query}>
          {(d) => (
            <>
              {d.missing.length > 0 && (
                <Panel title={gone ? 'Họ có, mình chưa có' : 'Cùng đội, họ xếp tướng khác'} note="Được ít nhất hai web xếp từ bậc A trở lên">
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {d.missing.map((m) => (
                      <li key={m.title} className="rounded-lg bg-raised p-3">
                        <div className="font-semibold">{m.title}</div>
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-soft">{Object.entries(m.votes).map(([id, t]) => <span key={id} className="inline-flex items-center gap-1.5">{d.sources.find((s) => s.id === id)?.name}<Tier tier={t!} size={18} /></span>)}</div>
                        {m.near && <div className="mt-2 text-[13px] leading-5 text-soft">Mình có {m.near} rồi, nhưng các tướng quanh chủ lực xếp khác.</div>}
                        <div className="mt-2 text-[13px] leading-5 text-dim">{m.units.map((u) => u.replace(/^./, (x) => x.toUpperCase())).join(', ')}</div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              <Panel title="So bậc từng đội" note={`${d.ours.length} đội trên web. Đọc lúc ${when(d.at, d.now)}, mỗi ngày một lần.${d.beforeAt ? ` Chữ "từ" là bậc lần đọc trước.` : ''}`} right={<Choices label="Hiện đội nào" value={show} onChange={setShow} options={[['gap', `Lệch bậc (${odd.length})`], ['all', 'Tất cả']]} />}>
                {show === 'all' || odd.length ? <Matrix d={d} rows={show === 'all' ? d.ours : odd.map((x) => x.c)} /> : <Empty>Không đội nào lệch từ một bậc trở lên.</Empty>}
              </Panel>
              <Panel title="Đọc được web nào">
                <ul className="grid gap-x-8 gap-y-2 text-[14px] sm:grid-cols-2 lg:grid-cols-3">{d.sources.map((s) => <li key={s.id} className="flex justify-between gap-3"><span className={cx(!s.comps && 'text-dim')}>{s.name}</span><span className={s.comps ? 'text-soft' : 'text-bad'}>{s.comps ? `${num(s.comps)} đội` : 'Không đọc được'}</span></li>)}</ul>
              </Panel>
            </>
          )}
        </Ready>
      </Body>
    </>
  );
}
