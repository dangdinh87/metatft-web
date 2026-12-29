/**
 * Cloudflare's numbers. What was learned on 28–29/12/2026 and is built in here:
 * - Visits are kept whole for about 8 days, after that only one in ten (later one in a hundred). The answer says so
 *   in `sampleInterval`: 1 matched a count by hand to the visit, 10 was up to 6% off. So every day is stored while it
 *   is still whole, and a day stored later is marked as an estimate.
 * - The same question can come back sampled or empty although the whole numbers are there. Asked again in slightly
 *   other words it answers properly. An empty answer is never stored as zero.
 */
import { DAY, dayStart, saveDay, vnHour, type Db, type Rows } from './store';

export interface CloudflareAccess {
  token: string;
  account: string;
}
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const HOST = 'metatft.cc';
const SCRIPT = 'metatft-web';
export const SITE_DB_ID = 'b1866522-82d7-44f2-aea9-9d89587403a2';
const iso = (t: number) => `${new Date(t).toISOString().slice(0, 19)}Z`;

export async function gql(cf: CloudflareAccess, query: string, variables: Json): Promise<Json> {
  for (let i = 0; ; i++) {
    try {
      const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
        method: 'POST',
        headers: { authorization: `Bearer ${cf.token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ query, variables: { a: cf.account, ...variables } }),
        signal: AbortSignal.timeout(25_000),
      });
      const body = (await res.json()) as Json;
      if (!res.ok || body.errors?.length) throw new Error(`Cloudflare trả lỗi: ${String(body.errors?.[0]?.message ?? res.status).slice(0, 140)}`);
      return body.data.viewer.accounts[0];
    } catch (e) {
      if (i >= 2) throw e;
      await new Promise((r) => setTimeout(r, 1_500 * (i + 1)));
    }
  }
}

const RUM_PARTS = {
  t: [1, 'count sum{visits}'],
  h: [24, 'count sum{visits} dimensions{datetimeHour}'],
  p: [900, 'count dimensions{requestPath}'],
  r: [200, 'count sum{visits} dimensions{refererHost}'],
  d: [6, 'count sum{visits} dimensions{deviceType}'],
  c: [90, 'count sum{visits} dimensions{countryName}'],
} as const;
type Part = keyof typeof RUM_PARTS;
/** Below this the numbers are whole */
const WHOLE = 1.5;
/** How many real page views one counted row stands for */
export function sampling(rows: Json[]): number {
  const seen = rows.reduce((s, r) => s + r.count / r.avg.sampleInterval, 0);
  return seen ? rows.reduce((s, r) => s + r.count, 0) / seen : 1;
}

async function readRum(cf: CloudflareAccess, from: number, to: number, tries: number): Promise<{ parts: Record<Part, Json[]>; interval: number }> {
  const got = {} as Record<Part, Json[]>;
  const all = Object.keys(RUM_PARTS) as Part[];
  const open = () => all.filter((k) => !got[k] || sampling(got[k]) >= WHOLE);
  for (let attempt = 0; attempt < tries && open().length; attempt++) {
    // The same question gets the same answer: a limit one higher makes it a new one
    const parts = open().map((k) => `${k}:rumPageloadEventsAdaptiveGroups(limit:${RUM_PARTS[k][0] + attempt},filter:$f){avg{sampleInterval} ${RUM_PARTS[k][1]}}`).join(' ');
    const f = { requestHost: HOST, userAgentBrowser_neq: 'ChromeHeadless', datetime_geq: iso(from), datetime_lt: iso(to) };
    const answer = await gql(cf, `query($a:string!,$f:AccountRumPageloadEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$a}){${parts}}}}`, { f });
    for (const k of open()) if (answer[k]?.length && (!got[k] || sampling(answer[k]) < sampling(got[k]))) got[k] = answer[k];
  }
  const missing = all.filter((k) => !got[k]);
  if (missing.length) throw new Error(`Cloudflare trả rỗng: ${missing.join(', ')}`);
  return { parts: got, interval: Math.max(...all.map((k) => sampling(got[k]))) };
}

export function sourceName(host: string): string {
  const known: Array<[RegExp, string]> = [
    [/google/, 'Google'], [/facebook|fb\.|instagram/, 'Facebook'], [/tiktok/, 'TikTok'], [/zalo/, 'Zalo'], [/youtu/, 'YouTube'],
    [/coccoc/, 'Cốc Cốc'], [/bing/, 'Bing'], [/duckduckgo/, 'DuckDuckGo'], [/yahoo/, 'Yahoo'], [/baidu/, 'Baidu'], [/yandex/, 'Yandex'], [/naver/, 'Naver'], [/chatgpt|openai/, 'ChatGPT'], [/metatft\.cc/, 'Trang link ở bio'],
  ];
  return !host || host === HOST ? 'Vào thẳng' : (known.find(([re]) => re.test(host))?.[1] ?? host);
}

const LANG = /^\/(en|ko|ja|zh-tw|th|id|pt-br|es)(?=\/|$)/;
const PAGE_NAMES: Array<[RegExp, string]> = [
  [/^\/$/, 'Trang chủ (đội hình)'], [/^\/comps\//, 'Trang từng đội hình'], [/^\/bai-di/, 'Bài dị'], [/^\/champions/, 'Tướng'], [/^\/items/, 'Trang bị'],
  [/^\/traits/, 'Tộc và hệ'], [/^\/(augments|loi)/, 'Lõi Nâng Cấp'], [/^\/emblem-lab/, 'Ghép Ấn'], [/^\/team-builder/, 'Xếp đội hình'], [/^\/stats/, 'Thống kê'],
  [/^\/players/, 'Tra người chơi'], [/^\/leaderboards?/, 'Bảng xếp hạng'], [/^\/roll/, 'Luyện roll'], [/^\/(news|patch|tin)/, 'Tin tức'], [/^\/cheat-sheet/, 'Sổ Tay'],
  [/^\/set-19/, 'Giới thiệu Mùa 19'], [/^\/universe/, 'Linh thú và sân đấu'], [/^\/(legal|contact|support)/, 'Liên hệ và pháp lý'], [/^\/(tao-tac|artifacts)/, 'Xếp hạng Tạo tác'], [/^\/(anh-sang|radiant)/, 'Xếp hạng Ánh Sáng'],
];
export function pageName(path: string): string {
  const p = path.replace(LANG, '') || '/';
  return PAGE_NAMES.find(([re]) => re.test(p))?.[1] ?? p;
}

const DEVICES: Record<string, string> = { mobile: 'Điện thoại', desktop: 'Máy tính', tablet: 'Máy tính bảng' };

export function sumBy(rows: Json[], key: (r: Json) => string, value: (r: Json) => number): Rows {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + value(r));
  return [...m].sort((a, b) => b[1] - a[1]);
}

/** Days Cloudflare still has whole */
const WHOLE_DAYS = 7;

/** Visits and page views of one Vietnamese day (up to `now` when it is today) */
export async function collectRumDay(cf: CloudflareAccess, db: Db, day: string, now = Date.now()) {
  const start = dayStart(day);
  const end = Math.min(start + DAY, now);
  const recent = now - start < (WHOLE_DAYS + 1) * DAY;
  try {
    const { parts, interval } = await readRum(cf, start, end, recent ? 6 : 3);
    const whole = interval < WHOLE;
    // The whole numbers exist: better to ask again later than to keep an estimate over them
    if (recent && !whole) throw new Error('Cloudflare chỉ trả số lấy mẫu');
    const visits = (r: Json) => r.sum.visits as number;
    await saveDay(db, 'rum', day, end < start + DAY ? 'partial' : 'full', {
      'rum.visits': [['', visits(parts.t[0])]],
      'rum.views': [['', parts.t[0].count]],
      'rum.estimate': whole ? [] : [['', Math.round(interval)]],
      'rum.visits.hour': sumBy(parts.h, (r) => String(vnHour(Date.parse(r.dimensions.datetimeHour))), visits),
      'rum.visits.source': sumBy(parts.r, (r) => sourceName(r.dimensions.refererHost || ''), visits).slice(0, 40),
      'rum.views.page': sumBy(parts.p, (r) => pageName(r.dimensions.requestPath), (r) => r.count).slice(0, 60),
      'rum.visits.device': sumBy(parts.d, (r) => DEVICES[r.dimensions.deviceType] ?? 'Khác', visits),
      'rum.visits.country': sumBy(parts.c, (r) => r.dimensions.countryName || '?', visits).slice(0, 40),
    }, now);
    return true;
  } catch {
    await saveDay(db, 'rum', day, 'failed', {}, now);
    return false;
  }
}

/** The billing period runs from the 27th to the 26th */
export function billingStart(now: number, billingDay = 27): number {
  const d = new Date(now);
  const month = d.getUTCDate() >= billingDay ? d.getUTCMonth() : d.getUTCMonth() - 1;
  return Date.UTC(d.getUTCFullYear(), month, billingDay);
}

export interface CloudflareState {
  requests24h: number;
  errors24h: number;
  /** This site's share of the period; the allowance is the account's, so `accountCpuMs` is what bills */
  period: { from: number; to: number; requests: number; cpuMs: number; accountCpuMs: number; accountRequests: number; rowsRead: number; rowsWritten: number };
  dbBytes: number | null;
  rowsRead24h: number;
  cron: { runs: number; failed: number; heaviestMs: number };
  neurons: { used: number; site: number | null };
}

export async function readCloudflareState(cf: CloudflareAccess, now = Date.now()): Promise<CloudflareState> {
  const from = billingStart(now);
  const next = new Date(from);
  const ago = iso(now - DAY);
  const to = iso(now);
  const db = `databaseId:"${SITE_DB_ID}"`;
  const a = await gql(
    cf,
    `query($a:string!){viewer{accounts(filter:{accountTag:$a}){
      day:workersInvocationsAdaptive(limit:1,filter:{scriptName:"${SCRIPT}",datetime_geq:"${ago}",datetime_leq:"${to}"}){sum{requests errors}}
      period:workersInvocationsAdaptive(limit:50,filter:{datetime_geq:"${iso(from)}",datetime_leq:"${to}"}){sum{requests cpuTimeUs} dimensions{scriptName}}
      cron:workersInvocationsScheduled(limit:300,filter:{scriptName:"${SCRIPT}",datetime_geq:"${ago}",datetime_leq:"${to}"}){status cpuTimeUs}
      dbPeriod:d1AnalyticsAdaptiveGroups(limit:1,filter:{${db},datetime_geq:"${iso(from)}",datetime_leq:"${to}"}){sum{rowsRead rowsWritten}}
      dbDay:d1AnalyticsAdaptiveGroups(limit:1,filter:{${db},datetime_geq:"${ago}",datetime_leq:"${to}"}){sum{rowsRead}}
      dbSize:d1StorageAdaptiveGroups(limit:1,filter:{${db},datetime_geq:"${ago}",datetime_leq:"${to}"},orderBy:[datetime_DESC]){max{databaseSizeBytes} dimensions{datetime}}
      ai:aiInferenceAdaptiveGroups(limit:50,filter:{datetime_geq:"${iso(Math.floor(now / DAY) * DAY)}",datetime_leq:"${to}"}){sum{totalNeurons}}
    }}}`,
    {}
  );
  const site = a.period.find((r: Json) => r.dimensions.scriptName === SCRIPT)?.sum;
  const sum = (rows: Json[], k: string) => rows.reduce((s, r) => s + (r.sum[k] ?? 0), 0);
  if (!a.day.length || !site) throw new Error('Cloudflare trả rỗng: lượt gọi');
  return {
    requests24h: sum(a.day, 'requests'),
    errors24h: sum(a.day, 'errors'),
    period: {
      from,
      to: Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate()),
      requests: site.requests,
      cpuMs: Math.round(site.cpuTimeUs / 1000),
      accountCpuMs: Math.round(sum(a.period, 'cpuTimeUs') / 1000),
      accountRequests: sum(a.period, 'requests'),
      rowsRead: sum(a.dbPeriod, 'rowsRead'),
      rowsWritten: sum(a.dbPeriod, 'rowsWritten'),
    },
    dbBytes: a.dbSize[0]?.max.databaseSizeBytes ?? null,
    rowsRead24h: sum(a.dbDay, 'rowsRead'),
    cron: {
      runs: a.cron.length,
      failed: a.cron.filter((r: Json) => r.status !== 'success').length,
      heaviestMs: Math.round(Math.max(0, ...a.cron.map((r: Json) => r.cpuTimeUs)) / 1000),
    },
    neurons: { used: Math.round(sum(a.ai, 'totalNeurons')), site: null },
  };
}

export interface VitalRow {
  page: string;
  device: string;
  samples: number;
  /** ms, ms, score: 75th percentile weighted over addresses; null = too few */
  lcp: number | null;
  inp: number | null;
  cls: number | null;
}

/** How fast pages feel, last 3 days, by kind of page */
export async function readVitals(cf: CloudflareAccess, now = Date.now()): Promise<VitalRow[]> {
  const f = { requestHost: HOST, userAgentBrowser_neq: 'ChromeHeadless', datetime_geq: iso(now - 3 * DAY), datetime_lt: iso(now) };
  const a = await gql(
    cf,
    `query($a:string!,$f:AccountRumWebVitalsEventsAdaptiveGroupsFilter_InputObject){viewer{accounts(filter:{accountTag:$a}){v:rumWebVitalsEventsAdaptiveGroups(limit:900,filter:$f,orderBy:[count_DESC]){count quantiles{largestContentfulPaintP75 interactionToNextPaintP75 cumulativeLayoutShiftP75} dimensions{requestPath deviceType}}}}}`,
    { f }
  );
  const groups = new Map<string, { page: string; device: string; samples: number; sums: Record<string, [number, number]> }>();
  for (const x of a.v as Json[]) {
    const page = pageName(x.dimensions.requestPath);
    const device = DEVICES[x.dimensions.deviceType] ?? 'Khác';
    const g = groups.get(`${page}|${device}`) ?? { page, device, samples: 0, sums: { lcp: [0, 0], inp: [0, 0], cls: [0, 0] } };
    g.samples += x.count;
    const q = x.quantiles;
    // −1 = no sample for that measure at that address
    for (const [k, v] of [['lcp', q.largestContentfulPaintP75 / 1000], ['inp', q.interactionToNextPaintP75 / 1000], ['cls', q.cumulativeLayoutShiftP75]] as Array<[string, number]>) {
      if (v >= 0) g.sums[k] = [g.sums[k][0] + v * x.count, g.sums[k][1] + x.count];
    }
    groups.set(`${page}|${device}`, g);
  }
  const mean = ([s, n]: [number, number], digits: number) => (n >= 20 ? Number((s / n).toFixed(digits)) : null);
  return [...groups.values()]
    .filter((g) => g.samples >= 50)
    .sort((x, y) => y.samples - x.samples)
    .map((g) => ({ page: g.page, device: g.device, samples: g.samples, lcp: mean(g.sums.lcp, 0), inp: mean(g.sums.inp, 0), cls: mean(g.sums.cls, 3) }));
}
