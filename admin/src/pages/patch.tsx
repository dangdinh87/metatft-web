import { CopyIcon } from '@solar-icons/react/line-duotone/copy';
import { useState } from 'react';
import { useView } from '../lib/api';
import { dayMonth, longDay, weekday, when } from '../lib/format';
import type { Views } from '../lib/types';
import { LevelIcon } from '../ui/level';
import { ClockCircleIcon } from '@solar-icons/react/bold-duotone/clock-circle';
import { cx, Empty, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Step = NonNullable<Views['patch']['check']>['steps'][number];
const GROUPS: Record<string, [string, string]> = {
  gate: ['Chờ Riot', 'Chưa xong hai việc này thì chưa làm gì được'],
  day: ['Làm ngay trong ngày', 'Đổi số phiên bản trước, các việc sau theo thứ tự'],
  data: ['Khoảng 4 ngày sau', 'Phải có đủ trận của bản mới'],
};

function Command({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" onClick={() => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })} className="mt-2 inline-flex max-w-full items-center gap-2 rounded-md bg-raised px-2.5 py-1.5 text-left font-mono text-[12px] text-soft hover:text-ink">
      <CopyIcon className="size-4 shrink-0" aria-hidden /><span className="min-w-0 truncate">{done ? 'Đã chép' : text}</span>
    </button>
  );
}

function Steps({ steps, now }: { steps: Step[]; now: string }) {
  return (
    <ol className="space-y-4">
      {steps.map((s) => {
        // Before its day a step can only say what is not there yet: what it is for is enough
        const early = s.status !== 'done' && !!s.from && s.from > now;
        return (
        <li key={s.id} className="grid grid-cols-[20px_minmax(0,1fr)] gap-x-3">
          {early ? <ClockCircleIcon className="mt-0.5 size-5 text-dim" aria-hidden /> : <LevelIcon level={s.status === 'done' ? 'ok' : s.status === 'unknown' ? 'unknown' : 'warn'} className="mt-0.5" />}
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3"><span className={cx('font-semibold', s.status === 'done' && 'text-soft')}>{s.title}</span>{early && <span className="text-[13px] text-dim">từ {dayMonth(s.from!)}</span>}</div>
            {!early && <p className="text-[14px] leading-6 text-soft">{s.detail}</p>}
            {s.status !== 'done' && <><p className="text-[13px] leading-5 text-dim">{s.why}</p>{s.command && <Command text={s.command} />}{!s.command && s.url && <a href={s.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[13px] font-semibold text-gold-soft hover:text-gold">Mở trang</a>}</>}
          </div>
        </li>
        );
      })}
    </ol>
  );
}

export function Patch() {
  const query = useView('patch');
  const d = query.data;
  return (
    <>
      <Head art="https://metatft.cc/art/set19-key-1280.webp" title={d?.next ? `Bản ${d.next.patch} ${d.next.daysLeft ? `còn ${d.next.daysLeft} ngày` : 'lên hôm nay'}` : 'Bản cập nhật'} answer={d?.next ? `${d.next.sure ? 'Riot đã chốt' : 'Dự kiến'} ${longDay(d.next.date).toLowerCase()}. Web đang chạy số của bản ${d.current}.` : 'Lịch của game và việc phải làm mỗi lần đổi bản.'} />
      <Body>
        <Ready query={query}>
          {(d) => {
            const steps = d.check?.steps ?? [];
            const order = [...new Set(steps.map((s) => s.group))];
            return (
              <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
                <div className="grid gap-4">
                  {steps.length ? order.map((g) => {
                    const list = steps.filter((s) => s.group === g);
                    const done = list.filter((s) => s.status === 'done').length;
                    return <Panel key={g} title={GROUPS[g]?.[0] ?? 'Sau khi có đủ trận'} note={GROUPS[g]?.[1] ?? 'Phải có đủ trận của bản mới'} right={<span className="text-[14px] text-dim"><b className="text-ink">{done}</b>/{list.length} xong</span>}><Steps steps={list} now={d.today} /></Panel>;
                  }) : <Panel><Empty>Chưa chạy lệnh kiểm việc cho bản này.</Empty></Panel>}
                  {d.checkedAt > 0 && <p className="text-[13px] text-dim">Máy kiểm lúc {when(d.checkedAt, d.now)}. Chạy lại bằng lệnh <span className="font-mono">npm run patch:check</span>.</p>}
                </div>
                <Panel title="Lịch sắp tới" className="xl:sticky xl:top-4">
                  <ol className="space-y-4">
                    {d.timeline.map((t) => {
                      const past = (t.end ?? t.date) < d.today;
                      return (
                        <li key={t.id} className={cx('grid grid-cols-[72px_minmax(0,1fr)] gap-x-3', past && 'opacity-55')}>
                          <div className={cx('text-[14px] font-semibold', t.id === d.next?.patch ? 'text-gold' : 'text-soft')}>{weekday(t.date)} {dayMonth(t.date)}</div>
                          <div><div className={cx('text-[14px] leading-5', t.patch ? 'font-bold' : 'font-medium')}>{t.title}</div><div className="text-[13px] leading-5 text-dim">{[t.end && `tới ${dayMonth(t.end)}`, !t.sure && 'dự kiến', past && 'đã qua'].filter(Boolean).join(', ')}{t.note && !/^Dự kiến/.test(t.note) && <span className="block">{t.note}</span>}</div></div>
                        </li>
                      );
                    })}
                  </ol>
                </Panel>
              </div>
            );
          }}
        </Ready>
      </Body>
    </>
  );
}
