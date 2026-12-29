import { useEffect, useState } from 'react';
import { useView } from '../lib/api';
import { clock, dayMonth, dec, longDay, pct, vnDate, when } from '../lib/format';
import type { StatusRow, Views } from '../lib/types';
import { ColumnChart } from '../ui/charts';
import { LEVEL_TEXT, LevelIcon } from '../ui/level';
import { cx, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

const NAMES = { error: 'Đang lỗi', warn: 'Cần để ý', recovering: 'Đang hồi phục', unknown: 'Chưa đọc được', ok: 'Chạy tốt' } as const;

function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = Math.max(0, until - now);
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0');
  return <span className="rounded-md bg-raised px-2 py-1 text-[14px] font-bold">{two(left / 3_600_000)}:{two((left / 60_000) % 60)}:{two((left / 1000) % 60)}</span>;
}

function Service({ r, now }: { r: StatusRow; now: number }) {
  return (
    <li className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[20px_190px_minmax(0,1fr)_auto]">
      <LevelIcon level={r.level} className="mt-0.5" />
      <div className="font-semibold">{r.name}</div>
      <div className="col-start-2 min-w-0 text-[14px] leading-6 text-soft sm:col-start-3">
        {r.text}
        {r.used !== undefined && <div className="mt-1.5 h-1.5 max-w-64 overflow-hidden rounded-full bg-raised"><div className={cx('h-full rounded-full', r.used > 0.8 ? 'bg-bad' : 'bg-gold')} style={{ width: `${Math.min(100, r.used * 100)}%` }} /></div>}
        {r.level !== 'ok' && r.impact && <div className="text-ink">{r.impact}</div>}
        {r.level !== 'ok' && r.fix && <div className="text-dim">{r.fix}</div>}
      </div>
      <div className="col-start-2 mt-1 flex items-center gap-2 text-[13px] sm:col-start-4 sm:mt-0 sm:self-start">
        {r.until && r.until > now && <Countdown until={r.until} />}
        <span className={cx('font-semibold', LEVEL_TEXT[r.level], r.level === 'ok' && 'max-sm:hidden')}>{NAMES[r.level]}</span>
      </div>
    </li>
  );
}

function Cost({ d }: { d: Views['status'] }) {
  if (!d.cost) return null;
  const passed = (d.now - d.cost.from) / (d.cost.to - d.cost.from);
  return (
    <Panel title="Phần có sẵn trong gói Cloudflare" note={`Kỳ ${dayMonth(vnDate(d.cost.from))} tới ${dayMonth(vnDate(d.cost.to - 86_400_000))}, đã qua ${pct(passed)}. Vạch trắng là chỗ đáng lẽ dùng tới hôm nay nếu dùng đều.`}>
      <ul className="space-y-4">
        {d.cost.parts.map((p) => {
          const used = p.used / p.included;
          return (
            <li key={p.name}>
              <div className="flex flex-wrap justify-between gap-x-3 text-[14px]"><span>{p.name}</span><span className="text-dim"><b className="text-ink">{pct(used, 1)}</b>, cuối kỳ khoảng {pct(p.end / p.included)}{p.usd >= 0.05 && <span className="text-gold-soft"> · {dec(p.usd)} USD</span>}</span></div>
              <div className="relative mt-1.5 h-2 rounded-full bg-raised">
                <div className={cx('h-full rounded-full', p.end > p.included ? 'bg-gold' : 'bg-teal')} style={{ width: `${Math.min(100, used * 100)}%` }} />
                <i className="absolute -top-0.5 h-3 w-0.5 rounded-full bg-white" style={{ left: `${passed * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const grade = (v: number | null, good: number, bad: number) => (v === null ? 'text-dim' : v <= good ? 'text-good' : v <= bad ? 'text-gold-soft' : 'text-bad');
function Speed({ d }: { d: Views['status'] }) {
  const phone = d.vitals.filter((v) => v.device === 'Điện thoại').slice(0, 10);
  if (!phone.length) return null;
  return (
    <Panel title="Tốc độ trên điện thoại" note="3 ngày qua, đo ở máy người xem. Cứ 4 lượt thì 3 lượt nhanh bằng hoặc hơn số này.">
      <table className="w-full text-[14px]">
        <thead><tr className="text-left text-[12px] text-dim"><th className="pb-2 font-medium">Trang</th><th className="pb-2 text-right font-medium">Hiện ra sau</th><th className="pb-2 text-right font-medium">Bấm phản hồi</th></tr></thead>
        <tbody>
          {phone.map((v) => (
            <tr key={v.page}><td className="py-1.5 pr-3">{v.page}</td><td className={cx('py-1.5 text-right font-semibold', grade(v.lcp, 2500, 4000))}>{v.lcp === null ? 'ít lượt' : `${dec(v.lcp / 1000)} giây`}</td><td className={cx('py-1.5 text-right font-semibold', grade(v.inp, 200, 500))}>{v.inp === null ? 'ít lượt' : `${dec(v.inp / 1000, 2)} giây`}</td></tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function Status() {
  const query = useView('status');
  const c = query.data?.counts;
  const bad = c ? c.error + c.warn + c.recovering : 0;
  return (
    <>
      <Head title="Tình trạng" answer={c ? `${bad ? `${bad} dịch vụ cần để ý, ` : ''}${c.ok} dịch vụ chạy tốt${c.unknown ? `, ${c.unknown} chưa đọc được` : ''}.` : 'Mọi dịch vụ web đang dựa vào, trên một trang.'} />
      <Body>
        <Ready query={query}>
          {(d) => (
            <>
              {d.groups.map((g) => <Panel key={g.name} title={g.name}><ul className="divide-y divide-[#1b1f27]">{g.rows.map((r) => <Service key={r.id} r={r} now={d.now} />)}</ul></Panel>)}
              <div className="grid items-start gap-4 lg:grid-cols-2"><Cost d={d} /><Speed d={d} /></div>
              <Panel title="Trận lưu mỗi ngày" note="Nguồn của mọi tỉ lệ thắng trên web. Ngày tính theo giờ quốc tế, đổi ngày lúc 7:00 sáng.">
                <ColumnChart unit="trận" color="var(--color-teal)" columns={d.matchDays.map((m) => ({ label: dayMonth(m.day), tip: longDay(m.day), value: m.matches }))} />
              </Panel>
              <Panel title="Những lần đưa bản mới lên web">
                <ul className="space-y-3">
                  {d.deploys.map((x) => (
                    <li key={x.startedAt} className="flex gap-3 text-[14px] leading-6"><LevelIcon level={x.ok === null ? 'recovering' : x.ok ? 'ok' : 'error'} className="mt-0.5" /><div className="min-w-0"><div className="truncate font-medium">{x.title}</div><div className="text-[13px] text-dim">{when(Date.parse(x.finishedAt), d.now)}{x.ok === false && ', bị lỗi, web vẫn chạy bản trước đó'}{x.ok === null && ', đang chạy'}</div></div></li>
                  ))}
                </ul>
              </Panel>
              <p className="text-[13px] text-dim">Số trên trang này lúc {clock(d.now)}. Trang tự làm mới mỗi 2 phút.</p>
            </>
          )}
        </Ready>
      </Body>
    </>
  );
}
