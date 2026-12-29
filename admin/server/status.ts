/**
 * The "Tình trạng" page: every service the site stands on, each with how it is, what suffers when it breaks and what
 * to do. Pure: snapshots in, rows out, so every rule is testable. A result measured directly wins over a service's
 * own report: matches that keep arriving outrank an old error row.
 */
import type { CloudflareState, VitalRow } from './cloudflare';
import type { ChatTurn, DeployState, PipelineState, SiteHealth } from './site';
import { DAY, vnDate, type Snapshot } from './store';
import { dayMonth, dec, lasting, num, when } from './words';

export type Level = 'error' | 'warn' | 'recovering' | 'unknown' | 'ok';
export const LEVEL_NAMES: Record<Level, string> = { error: 'Đang lỗi', warn: 'Cần để ý', recovering: 'Đang hồi phục', unknown: 'Chưa đọc được', ok: 'Đang chạy tốt' };
const LEVEL_ORDER: Level[] = ['error', 'warn', 'recovering', 'unknown', 'ok'];

export interface StatusRow {
  id: string;
  name: string;
  level: Level;
  text: string;
  /** What suffers while it is not well */
  impact?: string;
  fix?: string;
  /** 0–1: how much of an allowance is gone */
  used?: number;
  /** Epoch ms it runs out: shown as a countdown */
  until?: number;
  at: number;
}
export interface StatusGroup {
  name: string;
  rows: StatusRow[];
}
export interface StatusInput {
  health: Snapshot<SiteHealth>;
  pipeline: Snapshot<PipelineState>;
  cloudflare: Snapshot<CloudflareState>;
  vitals: Snapshot<VitalRow[]>;
  chats: Snapshot<ChatTurn[]>;
  deploys: Snapshot<DeployState[]>;
  vietapi: Snapshot<{ credits: number }>;
  /** People who met each error today, from the site's own counter; null = the counter has not started */
  pageErrors: Array<{ what: string; people: number }> | null;
  googleAt: number | null;
  gscAt: number | null;
}

const HOUR = 3_600_000;
const MIN = 60_000;
/** Workers Paid: what the monthly 5 USD includes, and what more costs (developers.cloudflare.com, 12/2026) */
export const PLAN = { requests: 10e6, requestsUsd: 0.3, cpuMs: 30e6, cpuUsd: 0.02, rowsRead: 25e9, rowsReadUsd: 0.001, rowsWritten: 50e6, rowsWrittenUsd: 1, storageGb: 5, storageUsd: 0.75, neuronsPerDay: 10_000 };
/** Same span as the reminder the site sends (worker/index.ts, remindRiotKeyExpiry) */
const KEY_LIFE = DAY;

/** What the period will cost beyond the plan if the rest goes like the part so far */
export function projectCost(cf: CloudflareState, now: number) {
  const { from, to } = cf.period;
  const grow = (to - from) / Math.max(now - from, DAY);
  const part = (name: string, used: number, included: number, usdPerMillion: number) => {
    const end = used * grow;
    return { name, used, included, end, usd: (Math.max(0, end - included) / 1e6) * usdPerMillion };
  };
  const parts = [
    part('Lượt gọi', cf.period.accountRequests, PLAN.requests, PLAN.requestsUsd),
    part('Thời gian xử lý (mili giây)', cf.period.accountCpuMs, PLAN.cpuMs, PLAN.cpuUsd),
    part('Dòng đọc từ cơ sở dữ liệu', cf.period.rowsRead, PLAN.rowsRead, PLAN.rowsReadUsd),
    part('Dòng ghi vào cơ sở dữ liệu', cf.period.rowsWritten, PLAN.rowsWritten, PLAN.rowsWrittenUsd),
  ];
  return { parts, usd: parts.reduce((s, p) => s + p.usd, 0) };
}

export function buildStatus(input: StatusInput, now: number): { groups: StatusGroup[]; issues: StatusRow[]; counts: Record<Level, number> } {
  /** A row from a snapshot: unknown when it was never read or is older than `maxAge` */
  const row = <T>(id: string, name: string, snap: Snapshot<T>, maxAge: number, judge: (body: T) => Omit<StatusRow, 'id' | 'name' | 'at'>): StatusRow => {
    if (!snap.body || now - snap.at > maxAge) {
      const last = snap.at ? `Số gần nhất lúc ${when(snap.at, now)}.` : 'Chưa đọc được lần nào.';
      return { id, name, level: 'unknown', text: `${last}${snap.error ? ` ${snap.error}.` : ''}`, at: snap.at };
    }
    return { id, name, at: snap.at, ...judge(snap.body) };
  };
  const { health, pipeline, cloudflare, chats, deploys, vietapi, vitals } = input;
  const flowing = (pipeline.body?.matches30m ?? 0) > 0 && now - pipeline.at < 30 * MIN;

  const riotKey = row('riot-key', 'Khoá Riot', pipeline, 40 * MIN, (p) => {
    const rejected = health.body?.checks.riotKey.rejected ?? [];
    const until = p.keySetAt ? p.keySetAt + KEY_LIFE : undefined;
    const set = p.keySetAt ? `Thay lúc ${when(p.keySetAt, now)}.` : '';
    if (rejected.length && !flowing) return { level: 'error', text: `Riot từ chối khoá ở ${rejected.join(', ')}. ${set}`.trim(), impact: 'Không có trận mới, số liệu đội hình đứng yên. Tra người chơi không chạy.', fix: 'Cập nhật khoá mới cho web.', until };
    if (until && until - now < 3 * HOUR && until > now) return { level: 'warn', text: `Còn ${lasting(until - now)} là hết hạn. ${set}`, impact: 'Hết hạn thì trận mới ngừng về.', fix: 'Cập nhật khoá mới cho web.', until };
    if (rejected.length) return { level: 'recovering', text: `Trận mới đã về lại, ${rejected.join(', ')} sẽ hết báo lỗi ở lượt lấy kế tiếp. ${set}`.trim(), until };
    return { level: 'ok', text: set || (flowing ? 'Trận mới vẫn đang về. Chưa ghi được giờ thay khoá.' : 'Chưa bị từ chối ở máy chủ nào.'), until };
  });
  const matches = row('matches', 'Trận mới', pipeline, 40 * MIN, (p) => {
    const today = p.matchDays.at(-1);
    const more = today ? ` Hôm nay (giờ Riot) đã lưu ${num(today.matches)} trận.` : '';
    if (p.matches30m > 0) return { level: 'ok', text: `${num(p.matches30m)} trận trong 30 phút qua.${more}` };
    const age = health.body?.checks.newestMatch.ageMin ?? null;
    return { level: age !== null && age >= 120 ? 'error' : 'warn', text: `Không có trận nào trong 30 phút qua.${more}`, impact: 'Số liệu đội hình sẽ cũ dần.', fix: 'Xem khoá Riot trước, rồi tới việc chạy nền.' };
  });
  const stats = row('stats', 'Số liệu đội hình', health, 40 * MIN, (h) => {
    const lag = Math.max(h.checks.aggregates.lagMin ?? 0, h.checks.rebuilds.oldestAgeMin ?? 0);
    if (h.checks.rebuilds.neverBuilt.length) return { level: 'error', text: `Chưa có số liệu cho ${h.checks.rebuilds.neverBuilt.join(', ')}.`, impact: 'Người chơi chọn máy chủ hoặc rank đó sẽ thấy trang trống.' };
    if (lag <= 180) return { level: 'ok', text: `Bảng cũ nhất được tính lại ${lasting(lag * MIN)} trước.` };
    return flowing
      ? { level: 'recovering', text: `Chậm ${lasting(lag * MIN)}, sẽ tự cập nhật khi đủ trận mới.`, impact: 'Tỉ lệ thắng trên web chưa tính các trận mới nhất.' }
      : { level: 'error', text: `Chậm ${lasting(lag * MIN)} và chưa có trận mới.`, impact: 'Tỉ lệ thắng trên web đang là số cũ.', fix: 'Xem khoá Riot trước.' };
  });

  const dayChats = (chats.body ?? []).filter((c) => c.at > now - DAY);
  const choncc = row('choncc', 'Choncc trả lời', chats, 90 * MIN, () => {
    if (!dayChats.length) return { level: 'ok', text: 'Chưa ai hỏi trong 24 giờ qua.' };
    const broken = dayChats.filter((c) => c.broken || !c.answer.trim()).length;
    const times = dayChats.map((c) => c.ms ?? 0).filter(Boolean).sort((a, b) => a - b);
    const typical = times[Math.floor(times.length / 2)] ?? 0;
    const text = `${num(dayChats.length)} câu trong 24 giờ, thường mất ${dec(typical / 1000, 0)} giây.${broken ? ` ${broken} câu bị lỗi.` : ''}`;
    return broken >= 2 && broken / dayChats.length > 0.05
      ? { level: 'warn', text, impact: 'Người hỏi nhận câu trả lời cụt hoặc trống.', fix: 'Mở trang Choncc, xem các câu bị lỗi.' }
      : { level: 'ok', text };
  });
  const neurons = row('workers-ai', 'Workers AI', cloudflare, 2 * HOUR, (c) => {
    const used = c.neurons.used / PLAN.neuronsPerDay;
    const text = `Đã dùng ${dec(used * 100, 0)}% phần miễn phí hôm nay, đặt lại lúc 7:00.`;
    return used >= 0.8
      ? { level: 'warn', text, used, impact: 'Hết phần miễn phí thì Choncc chuyển sang VietAPI, trả lời chậm hơn.' }
      : { level: 'ok', text, used };
  });
  const wallet = row('vietapi', 'Ví VietAPI', vietapi, 26 * HOUR, ({ credits }) => {
    const text = `Còn ${dec(credits)} credit.`;
    if (credits < 3) return { level: 'error', text, impact: 'Hết credit thì AI viết tin và phần trả lời dự phòng của Choncc ngừng.', fix: 'Nạp thêm ở vietapi.tech.' };
    if (credits < 10) return { level: 'warn', text, impact: 'Hết credit thì AI viết tin và phần trả lời dự phòng của Choncc ngừng.', fix: 'Nạp thêm ở vietapi.tech.' };
    return { level: 'ok', text: `${text} Dưới 10 sẽ nhắc.` };
  });
  const gemini = row('gemini', 'Gemini (dự phòng)', chats, 90 * MIN, (all) => {
    const used = all.filter((c) => /gemini|google/i.test(c.source)).length;
    return { level: 'ok', text: used ? `7 ngày qua phải dùng tới ${used} lần.` : '7 ngày qua chưa lần nào phải dùng tới.' };
  });
  const writer = row('writer', 'AI viết tin', pipeline, 40 * MIN, ({ lastArticle: a }) => {
    if (!a) return { level: 'ok', text: 'Chưa viết bài nào.' };
    if (a.status !== 'published' && a.error) return { level: 'warn', text: `Bài "${a.slug}" chưa lên được: ${a.error}`, impact: 'Trang Tin Tức thiếu bài của bản mới.' };
    return { level: 'ok', text: `Bài gần nhất lên lúc ${when(a.at, now)}.` };
  });

  const web = row('web', 'Web', cloudflare, 2 * HOUR, (c) => {
    const share = c.errors24h / Math.max(1, c.requests24h);
    const text = `${num(c.requests24h)} lượt gọi trong 24 giờ, ${c.errors24h ? `${num(c.errors24h)} lượt lỗi` : 'không lượt nào lỗi'}.`;
    return share > 0.01 ? { level: 'error', text, impact: 'Một phần người xem gặp trang lỗi.' } : { level: 'ok', text };
  });
  const cron = row('cron', 'Việc chạy nền', cloudflare, 2 * HOUR, ({ cron: c }) => {
    const text = `${num(c.runs)} lượt trong 24 giờ, ${c.failed ? `${c.failed} lượt lỗi` : 'không lượt nào lỗi'}. Lượt nặng nhất ${dec(c.heaviestMs / 1000)} giây.`;
    if (c.runs < 100) return { level: 'warn', text: `${text} Bình thường có 144 lượt.`, impact: 'Trận mới và bảng số liệu về chậm.' };
    if (c.failed) return { level: 'warn', text, impact: 'Lượt lỗi sẽ được làm lại sau 10 phút.' };
    return c.heaviestMs > 60_000 ? { level: 'warn', text: `${text} Quá 120 giây là bị ngắt.` } : { level: 'ok', text };
  });
  const database = row('database', 'Cơ sở dữ liệu', cloudflare, 2 * HOUR, (c) => {
    const gb = (c.dbBytes ?? 0) / 1e9;
    const text = `${dec(gb)} trên ${PLAN.storageGb} GB có sẵn. 24 giờ qua đọc ${num(c.rowsRead24h / 1e6)} triệu dòng.`;
    return gb > PLAN.storageGb * 0.9 ? { level: 'warn', text, used: gb / PLAN.storageGb, impact: 'Quá 5 GB bắt đầu tính tiền, quá 10 GB không ghi được nữa.' } : { level: 'ok', text, used: gb / PLAN.storageGb };
  });
  const cost = row('cost', 'Tiền phát sinh', cloudflare, 2 * HOUR, (c) => {
    const { usd, parts } = projectCost(c, now);
    const top = [...parts].sort((a, b) => b.usd - a.usd)[0];
    const until = dayMonth(vnDate(c.period.to - DAY));
    const text = usd < 0.05 ? `Kỳ này tới ${until}, chưa thấy khoản nào vượt gói.` : `Dự kiến khoảng ${dec(usd)} USD tới ${until}, do ${top.name.toLowerCase().replace(/ \(.*/, '')}.`;
    return usd > 5 ? { level: 'warn', text, impact: 'Cộng thêm vào 5 USD tiền gói mỗi tháng.' } : { level: 'ok', text };
  });
  const speed = row('speed', 'Tốc độ trang', vitals, 6 * HOUR, (v) => {
    const phone = v.filter((x) => x.device === 'Điện thoại' && x.lcp !== null);
    if (!phone.length) return { level: 'ok', text: 'Chưa đủ lượt vào để tính.' };
    const total = phone.reduce((s, x) => s + x.samples, 0);
    const lcp = phone.reduce((s, x) => s + x.lcp! * x.samples, 0) / total;
    const inpRows = phone.filter((x) => x.inp !== null);
    const slow = inpRows.filter((x) => x.inp! > 200).map((x) => x.page);
    const text = `Trên điện thoại, trang hiện ra sau ${dec(lcp / 1000)} giây.${slow.length ? ` Bấm còn chậm ở ${slow.slice(0, 2).join(', ')}.` : ' Bấm là phản hồi ngay.'}`;
    return lcp > 2500 ? { level: 'warn', text, impact: 'Trang hiện chậm thì người vào từ video bỏ đi.' } : { level: 'ok', text };
  });
  const errors: StatusRow =
    input.pageErrors === null
      ? { id: 'errors', name: 'Lỗi người dùng gặp', level: 'unknown', text: 'Bắt đầu đếm khi bản web mới lên.', at: 0 }
      : (() => {
          const worst = input.pageErrors[0];
          const base = { id: 'errors', name: 'Lỗi người dùng gặp', at: now };
          if (!worst) return { ...base, level: 'ok' as const, text: 'Hôm nay chưa ai gặp trang vỡ.' };
          const text = `${num(worst.people)} người gặp "${worst.what}" hôm nay.${input.pageErrors.length > 1 ? ` Còn ${input.pageErrors.length - 1} lỗi khác.` : ''}`;
          return worst.people >= 10 ? { ...base, level: 'error' as const, text, impact: 'Trang đứng lại, người dùng phải tải lại.' } : { ...base, level: 'ok' as const, text };
        })();

  const deploy = row('deploy', 'Đưa bản mới lên web', deploys, 6 * HOUR, ([d]) => {
    if (!d) return { level: 'unknown', text: 'GitHub không trả về lần nào.' };
    const at = when(Date.parse(d.finishedAt), now);
    if (d.ok === null) return { level: 'ok', text: `Đang đưa lên: ${d.title}` };
    return d.ok ? { level: 'ok', text: `Lần cuối ${at}: ${d.title}` } : { level: 'error', text: `Lần cuối bị lỗi lúc ${at}: ${d.title}`, impact: 'Web vẫn chạy bản cũ.', fix: 'Mở GitHub Actions xem bước nào lỗi.' };
  });
  const google = (id: string, name: string, at: number | null, maxDays: number): StatusRow =>
    at && now - at < maxDays * DAY
      ? { id, name, level: 'ok', text: `Đọc lần cuối ${when(at, now)}.`, at }
      : { id, name, level: 'unknown', text: at ? `Đọc lần cuối ${when(at, now)}, cần đọc lại từ máy của bạn.` : 'Chưa đọc được lần nào.', at: at ?? 0 };
  const telegram = row('telegram', 'Cảnh báo Telegram', pipeline, 40 * MIN, ({ lastAlert }) => ({ level: 'ok', text: lastAlert ? `Tin gần nhất lúc ${when(lastAlert.at, now)}.` : '7 ngày qua chưa phải báo gì.' }));

  const groups: StatusGroup[] = [
    { name: 'Riot và số liệu trận', rows: [riotKey, matches, stats] },
    { name: 'AI', rows: [choncc, neurons, wallet, gemini, writer] },
    { name: 'Cloudflare', rows: [web, cron, database, cost] },
    { name: 'Người dùng đang gặp gì', rows: [errors, speed] },
    { name: 'Dịch vụ khác', rows: [deploy, google('ga', 'Google Analytics', input.googleAt, 2), google('gsc', 'Search Console', input.gscAt, 4), telegram] },
  ];
  const order = (a: StatusRow, b: StatusRow) => LEVEL_ORDER.indexOf(a.level) - LEVEL_ORDER.indexOf(b.level);
  const all = groups.flatMap((g) => g.rows);
  for (const g of groups) g.rows.sort(order);
  const counts = Object.fromEntries(LEVEL_ORDER.map((l) => [l, all.filter((r) => r.level === l).length])) as Record<Level, number>;
  return { groups, issues: all.filter((r) => r.level === 'error' || r.level === 'warn' || r.level === 'recovering').sort(order), counts };
}
