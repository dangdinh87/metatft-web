import { useState } from 'react';
import { useView } from '../lib/api';
import { dayMonth, dec, num, weekday, when } from '../lib/format';
import type { Views } from '../lib/types';
import { ColumnChart } from '../ui/charts';
import { Choices, cx, Empty, More, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Turn = Views['chats']['rows'][number];
const LANGS: Record<string, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh', ko: 'Tiếng Hàn', ja: 'Tiếng Nhật', 'zh-TW': 'Tiếng Trung', th: 'Tiếng Thái', id: 'Tiếng Indonesia', 'pt-BR': 'Tiếng Bồ Đào Nha', es: 'Tiếng Tây Ban Nha' };
const AIS: Record<string, string> = { 'workers-ai': 'Workers AI', vietapi: 'VietAPI', gemini: 'Gemini' };
const odd = (c: Turn) => c.broken || c.unclear || !c.answer.trim() || (c.ms ?? 0) > 20_000;
/** The answer's links as plain words */
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*/g, '');

function Talk({ c, now }: { c: Turn; now: number }) {
  const [open, setOpen] = useState(false);
  const text = plain(c.answer);
  const long = text.length > 260;
  return (
    <li className="py-4 first:pt-0">
      <p className="text-[15px] leading-6 font-semibold break-words">{c.question}</p>
      <p className={cx('mt-1.5 text-[14px] leading-6 break-words whitespace-pre-line text-soft', !open && 'line-clamp-3')}>{(open ? text : text?.replace(/\s*\n\s*/g, ' ')) || 'Không trả lời được'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-dim">
        <span>{when(c.at, now)}</span><span>{LANGS[c.lang] ?? c.lang}</span><span>{AIS[c.source] ?? c.source}{c.ms ? `, ${dec(c.ms / 1000)} giây` : ''}</span>
        {c.broken && <span className="text-bad">Câu trả lời bị cắt</span>}{c.unclear && <span className="text-gold-soft">Không nhận ra thứ được hỏi</span>}
        {long && <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-gold-soft hover:text-gold">{open ? 'Thu gọn' : 'Đọc hết'}</button>}
      </div>
    </li>
  );
}

export function Chats() {
  const query = useView('chats');
  const [show, setShow] = useState<'all' | 'odd'>('all');
  const [n, setN] = useState(15);
  const d = query.data;
  const times = (d?.rows ?? []).map((r) => r.ms ?? 0).filter(Boolean).sort((a, b) => a - b);
  return (
    <>
      <Head title="Choncc" answer={d ? `${num(d.rows.length)} câu hỏi trong 7 ngày, thường trả lời sau ${dec((times[Math.floor(times.length / 2)] ?? 0) / 1000, 0)} giây.` : 'Người chơi hỏi gì, trợ lý trả lời ra sao.'} />
      <Body>
        <Ready query={query}>
          {(d) => {
            const list = show === 'all' ? d.rows : d.rows.filter(odd);
            return (
              <>
                <Panel title="Câu hỏi mỗi ngày"><ColumnChart height={190} unit="câu" columns={d.days.map((x) => ({ label: `${weekday(x.day)} ${dayMonth(x.day)}`, tip: dayMonth(x.day), value: x.n }))} /></Panel>
                <Panel title="Câu hỏi gần đây" note="Chỉ bạn đọc được. Web tự xoá sau một thời gian." right={<Choices label="Hiện câu nào" value={show} onChange={(v) => { setShow(v); setN(15); }} options={[['all', 'Tất cả'], ['odd', `Cần xem lại (${d.rows.filter(odd).length})`]]} />}>
                  {list.length ? <ul className="divide-y divide-[#1b1f27]">{list.slice(0, n).map((c) => <Talk key={c.id} c={c} now={d.now} />)}</ul> : <Empty>Không có câu nào cần xem lại.</Empty>}
                  {list.length > n && <More open={false} onClick={() => setN(n + 30)} n={Math.min(30, list.length - n)} />}
                </Panel>
              </>
            );
          }}
        </Ready>
      </Body>
    </>
  );
}
