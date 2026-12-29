import { useState } from 'react';
import { useView } from '../lib/api';
import { dayMonth, num, short, vnDate, when } from '../lib/format';
import type { Views } from '../lib/types';
import { Choices, More, Panel, Ready } from '../ui/parts';
import { Body, Head } from '../ui/shell';

type Channel = Views['videos']['channels'][number];

function ChannelCard({ c, since }: { c: Channel; since: string | null }) {
  const [sort, setSort] = useState<'new' | 'top'>('new');
  const [all, setAll] = useState(false);
  const list = [...c.videos].sort((a, b) => (sort === 'new' ? b.at.localeCompare(a.at) : b.views - a.views));
  return (
    <Panel title={c.platform} note={c.followers ? `${num(c.followers)} người theo dõi` : `${c.videos.length} video gần đây`} right={<Choices small label="Sắp theo" value={sort} onChange={setSort} options={[['new', 'Mới nhất'], ['top', 'Xem nhiều']]} />}>
      <dl className="mb-4 grid grid-cols-3 gap-2 text-[12px] whitespace-nowrap text-dim">
        <div><dt>Lượt xem</dt><dd className="mt-0.5 text-[22px] leading-7 font-extrabold text-ink">{short(c.views)}</dd></div>
        <div><dt>{since ? `Thêm từ ${dayMonth(since)}` : 'Thêm'}</dt><dd className="mt-0.5 text-[22px] leading-7 font-extrabold text-ink">{c.gained === null ? '–' : `+${short(Math.max(0, c.gained))}`}</dd></div>
        <div><dt>Vào web 7 ngày</dt><dd className="mt-0.5 text-[22px] leading-7 font-extrabold text-ink">{num(c.visits)}</dd></div>
      </dl>
      <ul className="divide-y divide-[#1b1f27]">
        {(all ? list : list.slice(0, 6)).map((v) => (
          <li key={v.id} className="flex items-start justify-between gap-4 py-2.5">
            <div className="min-w-0"><div className="line-clamp-2 text-[14px] leading-5">{v.title}</div><div className="mt-0.5 text-[12px] text-dim">{dayMonth(vnDate(Date.parse(v.at)))}</div></div>
            <div className="shrink-0 text-right"><b className="text-[15px]">{num(v.views)}</b>{!!v.gained && v.gained > 0 && v.gained !== v.views && <div className="text-[12px] text-good">+{num(v.gained)}</div>}</div>
          </li>
        ))}
      </ul>
      {list.length > 6 && <More open={all} onClick={() => setAll(!all)} n={list.length - 6} />}
    </Panel>
  );
}

export function Videos() {
  const query = useView('videos');
  const d = query.data;
  const views = d?.channels.reduce((s, c) => s + Math.max(0, c.gained ?? 0), 0) ?? 0;
  const visits = d?.channels.reduce((s, c) => s + c.visits, 0) ?? 0;
  return (
    <>
      <Head title="Video" answer={d?.newest ? `Ba kênh có thêm ${num(views)} lượt xem ở lần đọc gần nhất, đưa ${num(visits)} lượt vào web trong 7 ngày.` : 'Mỗi video được xem bao nhiêu và đưa bao nhiêu người vào web.'} />
      <Body>
        <Ready query={query}>
          {(d) => (
            <>
              <div className="grid items-start gap-4 xl:grid-cols-3">{d.channels.map((c) => <ChannelCard key={c.id} c={c} since={d.before} />)}</div>
              <Panel title="Video nào đưa người vào web">
                {d.links.length ? (
                  <ul className="divide-y divide-[#1b1f27] text-[14px]">{d.links.map((l) => <li key={`${l.day}${l.slug}${l.source}`} className="flex justify-between gap-3 py-2"><span className="min-w-0 truncate">{l.slug} <span className="text-dim">· {l.source} · {dayMonth(l.day)}</span></span><b>{num(l.n)}</b></li>)}</ul>
                ) : <p className="text-[14px] leading-6 text-soft">Chưa video nào có link riêng. Từ video tới, link gắn dưới bài có dạng <span className="font-mono text-ink">metatft.cc/v/ten-video</span>, ai bấm vào sẽ được đếm ở đây.</p>}
                <p className="mt-3 text-[13px] leading-5 text-dim">Số "vào web" ở trên thấp hơn thực tế: người mở link trong app TikTok, Facebook thường bị tính là vào thẳng.</p>
              </Panel>
              {d.at > 0 && <p className="text-[13px] text-dim">Lượt xem đọc lúc {when(d.at, d.now)}, mỗi tối một lần từ máy của bạn.</p>}
            </>
          )}
        </Ready>
      </Body>
    </>
  );
}
