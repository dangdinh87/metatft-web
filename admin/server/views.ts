/** One function per page: what is stored in, exactly what the page draws out. No request to another service here. */
import SCHEDULE from '../../src/data/tft-schedule.json';
import { ACTIONS, type ActionInfo } from './action-names';
import type { CloudflareState, VitalRow } from './cloudflare';
import type { RivalState } from './rivals';
import type { ChatTurn, CompCard, DeployState, PipelineState, SiteHealth } from './site';
import { buildStatus, projectCost, type StatusInput } from './status';
import { addDays, DAY, dayStart, lastDays, readDaily, readSnapshots, vnDate, vnHour, type Daily, type DayState, type Db, type Snapshot } from './store';

export type Range = 7 | 28;
type Snap<T> = Snapshot<T>;
const snaps = async <T extends Record<string, unknown>>(db: Db, names: Array<keyof T & string>) =>
  (await readSnapshots(db, names)) as unknown as { [K in keyof T]: Snap<T[K]> };

/** Actions come from the site's own counter once it has the whole day, from Google Analytics before that */
export type ActionSource = 'own' | 'ga';
const sourceOn = (d: Daily, day: string): ActionSource | null =>
  d.state('own', day) === 'full' || (d.state('own', day) === 'partial' && !d.state('ga', day)) ? 'own' : d.state('ga', day) && d.state('ga', day) !== 'failed' ? 'ga' : null;
const ACTION_METRICS = ['ga.users', 'ga.count', 'ga.people', 'ga.item.users', 'own.users', 'own.count', 'own.people', 'own.item.users'];

export interface TopComp {
  card: CompCard;
  opened: number;
  copied: number;
}
function compTotals(d: Daily, days: string[], cards: Record<string, CompCard>): TopComp[] {
  const sums = new Map<string, { opened: number; copied: number }>();
  for (const day of days) {
    const src = sourceOn(d, day);
    if (!src) continue;
    for (const [key, people] of d.of(`${src}.item.users`, day)) {
      const [event, id] = key.split('|');
      if (event !== 'comp_open' && event !== 'comp_copy_code') continue;
      const s = sums.get(id) ?? { opened: 0, copied: 0 };
      s[event === 'comp_open' ? 'opened' : 'copied'] += people;
      sums.set(id, s);
    }
  }
  return [...sums]
    .filter(([id]) => cards[id])
    .map(([id, s]) => ({ card: cards[id], ...s }))
    .sort((a, b) => b.opened - a.opened);
}

async function statusInput(db: Db, d: Daily, today: string): Promise<StatusInput> {
  const s = await snaps<{ health: SiteHealth; pipeline: PipelineState; cloudflare: CloudflareState; vitals: VitalRow[]; chats: ChatTurn[]; deploys: DeployState[]; vietapi: { credits: number }; gsc: GscState }>(db, [
    'health', 'pipeline', 'cloudflare', 'vitals', 'chats', 'deploys', 'vietapi', 'gsc',
  ]);
  const ga = d.newest('ga');
  return {
    ...s,
    pageErrors: d.newest('own') ? [...d.of('own.item.users', today)].filter(([k]) => k.startsWith('page_error|')).map(([k, people]) => ({ what: k.slice(11), people })).sort((a, b) => b.people - a.people) : null,
    googleAt: ga ? d.readAt('ga', ga) : null,
    gscAt: s.gsc.at || null,
  };
}

export interface PatchNext {
  patch: string;
  date: string;
  sure: boolean;
  daysLeft: number;
}
export function nextPatch(now: number): PatchNext | null {
  const today = vnDate(now);
  const p = SCHEDULE.patches.find((x) => x.date >= today);
  return p ? { patch: p.patch, date: p.date, sure: p.sure, daysLeft: Math.round((dayStart(p.date) - dayStart(today)) / DAY) } : null;
}
/** The patch played on a day */
const patchOn = (day: string) => SCHEDULE.patches.filter((p) => p.date <= day).at(-1)?.patch ?? '';

export async function todayView(db: Db, now: number) {
  const today = vnDate(now);
  const yesterday = addDays(today, -1);
  const d = await readDaily(db, ['rum.visits', 'rum.views', 'rum.visits.hour', 'rum.visits.source', ...ACTION_METRICS], addDays(today, -8), today);
  const { comps } = await snaps<{ comps: Record<string, CompCard> }>(db, ['comps']);
  // Until the first hours of a day are in, the last whole day is the one worth looking at
  const readAt = d.readAt('rum', today);
  const hour = readAt ? vnHour(readAt) : 0;
  const hours = (day: string) => Array.from({ length: 24 }, (_, h) => d.of('rum.visits.hour', day).get(String(h)) ?? 0);
  const upTo = (day: string) => hours(day).slice(0, hour).reduce((a, b) => a + b, 0);
  const has = (day: string) => d.state('rum', day) !== null && d.state('rum', day) !== 'failed';
  // Actions: today's own count when it runs, otherwise the newest day there is
  const actionDay = [today, ...lastDays(yesterday, 7).reverse()].find((day) => sourceOn(d, day)) ?? null;
  const act = (day: string) => {
    const src = sourceOn(d, day);
    if (!src) return null;
    const users = d.of(`${src}.users`, day);
    return { people: d.total(`${src}.people`, day), opened: users.get('comp_open') ?? 0, copied: users.get('comp_copy_code') ?? 0, source: src };
  };
  // Before 6:00 a handful of people decide the order: yesterday's list says more
  const topDay = actionDay === today && vnHour(now) < 6 && sourceOn(d, yesterday) ? yesterday : actionDay;
  const status = buildStatus(await statusInput(db, d, today), now);
  return {
    now, today, patch: nextPatch(now), readAt, hour,
    visits: {
      today: has(today) ? d.total('rum.visits', today) : null,
      sameHours: has(today) && has(yesterday) ? { today: upTo(today), yesterday: upTo(yesterday) } : null,
      yesterday: d.total('rum.visits', yesterday), dayBefore: d.total('rum.visits', addDays(yesterday, -1)),
      viewsYesterday: d.total('rum.views', yesterday), viewsToday: d.total('rum.views', today),
      hoursToday: has(today) ? hours(today).map((v, h) => (h < hour ? v : null)) : [], hoursYesterday: has(yesterday) ? hours(yesterday) : [],
    },
    week: lastDays(today, 8).map((day) => ({ day, visits: d.total('rum.visits', day) })),
    actions: actionDay ? { day: actionDay, at: d.readAt('own', actionDay), ...act(actionDay)!, before: act(addDays(actionDay, -1)) } : null,
    topDay, topComps: topDay ? compTotals(d, [topDay], comps.body ?? {}).slice(0, 6) : [],
    sources: { day: hour >= 6 && has(today) ? today : yesterday, rows: share(d.of('rum.visits.source', hour >= 6 && has(today) ? today : yesterday)).slice(0, 6) },
    status: { counts: status.counts, issues: status.issues },
  };
}

const share = (m: ReadonlyMap<string, number>) => {
  const total = [...m.values()].reduce((a, b) => a + b, 0) || 1;
  return [...m].map(([name, value]) => ({ name, value, share: value / total })).sort((a, b) => b.value - a.value);
};
export interface Compared {
  name: string;
  value: number;
  share: number;
  /** Same thing in the days before; null when those days are not stored */
  before: number | null;
}

export async function visitorsView(db: Db, now: number, range: Range) {
  const last = addDays(vnDate(now), -1);
  const days = lastDays(last, range);
  const prev = lastDays(addDays(last, -range), range);
  const d = await readDaily(db, ['rum.visits', 'rum.views', 'rum.estimate', 'rum.visits.hour', 'rum.visits.source', 'rum.visits.device', 'rum.visits.country', 'rum.views.page', 'ga.people', 'ga.users', 'own.people'], prev[0], last);
  const got = (day: string) => d.state('rum', day) === 'full';
  const prevWhole = prev.filter(got).length >= range * 0.8;
  const sum = (metric: string, list: string[]) => {
    const m = new Map<string, number>();
    for (const day of list) for (const [k, v] of d.of(metric, day)) m.set(k, (m.get(k) ?? 0) + v);
    return m;
  };
  /** Per whole day, so a period with a day missing still compares */
  const daily = (metric: string, list: string[]) => {
    const read = list.filter(got);
    return read.length ? read.reduce((s, day) => s + (d.total(metric, day) ?? 0), 0) / read.length : null;
  };
  const table = (metric: string): Compared[] => {
    const before = sum(metric, prev);
    const scale = days.filter(got).length / Math.max(1, prev.filter(got).length);
    return share(sum(metric, days)).map((r) => ({ ...r, before: prevWhole ? Math.round((before.get(r.name) ?? 0) * scale) : null }));
  };
  const hours = sum('rum.visits.hour', days);
  return {
    now, range, from: days[0], to: last,
    days: days.map((day) => ({ day, visits: got(day) ? d.total('rum.visits', day) : null, views: got(day) ? d.total('rum.views', day) : null, state: d.state('rum', day) as DayState | null, estimate: d.total('rum.estimate', day) !== null, patch: patchOn(day) })),
    average: { visits: daily('rum.visits', days), before: prevWhole ? daily('rum.visits', prev) : null, views: daily('rum.views', days), viewsBefore: prevWhole ? daily('rum.views', prev) : null },
    people: lastDays(last, range).map((day) => ({ day, total: sourceOn(d, day) === 'own' ? d.total('own.people', day) : d.total('ga.people', day), fresh: d.of('ga.users', day).get('first_visit') ?? null })).filter((x) => x.total !== null),
    hours: Array.from({ length: 24 }, (_, h) => (hours.get(String(h)) ?? 0) / Math.max(1, days.filter(got).length)),
    sources: table('rum.visits.source'), pages: table('rum.views.page'), devices: table('rum.visits.device'), countries: table('rum.visits.country'),
  };
}

export interface ActionRow extends ActionInfo {
  /** Average people a day over the days that were read */
  people: number;
  count: number;
  /** People per day, oldest first; null = not read, or before anybody ever used it (it may not have been counted yet) */
  daily: Array<number | null>;
  since: string | null;
}
export async function actionsView(db: Db, now: number, range: Range) {
  const today = vnDate(now);
  const all = lastDays(today, range + 1);
  const d = await readDaily(db, ACTION_METRICS, all[0], today);
  const read = all.filter((day) => sourceOn(d, day));
  const first = read[0];
  const days = first ? all.filter((day) => day >= first && (day < today || sourceOn(d, day))) : [];
  const value = (kind: 'users' | 'count', day: string, id: string) => {
    const src = sourceOn(d, day);
    return src ? (d.of(`${src}.${kind}`, day).get(id) ?? 0) : null;
  };
  const whole = read.filter((day) => day < today);
  const people = (day: string) => {
    const src = sourceOn(d, day);
    return src ? d.total(`${src}.people`, day) : null;
  };
  const meanPeople = whole.reduce((s, day) => s + (people(day) ?? 0), 0) / Math.max(1, whole.length);
  const rows: ActionRow[] = ACTIONS.map((a) => {
    const since = days.find((day) => value('users', day, a.id)) ?? null;
    const counted = whole.filter((day) => since && day >= since);
    return {
      ...a, since,
      people: counted.reduce((s, day) => s + (value('users', day, a.id) ?? 0), 0) / Math.max(1, counted.length),
      count: counted.reduce((s, day) => s + (value('count', day, a.id) ?? 0), 0),
      daily: days.map((day) => (since && day >= since ? value('users', day, a.id) : null)),
    };
  });
  return { now, days, sources: days.map((day) => sourceOn(d, day)), wholeDays: whole.length, meanPeople, peopleDaily: days.map(people), rows };
}

export async function statusView(db: Db, now: number) {
  const today = vnDate(now);
  const d = await readDaily(db, ['own.item.users'], addDays(today, -7), today);
  const input = await statusInput(db, d, today);
  const cf = input.cloudflare.body;
  return {
    now, ...buildStatus(input, now),
    matchDays: input.pipeline.body?.matchDays ?? [], regions: input.pipeline.body?.regions ?? [],
    cost: cf ? { from: cf.period.from, to: cf.period.to, ...projectCost(cf, now) } : null,
    vitals: input.vitals.body ?? [], deploys: input.deploys.body ?? [],
  };
}

export async function compsView(db: Db, now: number, range: Range) {
  const today = vnDate(now);
  const days = lastDays(today, range + 1);
  const d = await readDaily(db, ACTION_METRICS, days[0], today);
  const { comps } = await snaps<{ comps: Record<string, CompCard> }>(db, ['comps']);
  // Google Analytics only knows which comp since 26/12
  const read = days.filter((day) => { const src = sourceOn(d, day); return src && d.of(`${src}.item.users`, day).size > 0; });
  const rows = compTotals(d, read, comps.body ?? {});
  const opened = rows.reduce((s, r) => s + r.opened, 0);
  const copied = rows.reduce((s, r) => s + r.copied, 0);
  const usual = opened ? copied / opened : 0;
  return {
    now, days: read, usual,
    rows: rows.map((r) => {
      const rate = r.opened ? r.copied / r.opened : 0;
      // Two standard errors away from the usual share: below that a difference is chance
      const far = r.opened >= 30 ? (rate - usual) / Math.sqrt((usual * (1 - usual)) / r.opened) : 0;
      return { ...r, rate, verdict: far <= -2 ? ('low' as const) : far >= 2 ? ('high' as const) : null };
    }),
  };
}

export interface VideoState {
  at: number;
  channels: Array<{ id: string; platform: string; followers: number | null; videos: Array<{ id: string; title: string; at: string; views: number }> }>;
}
export async function videosView(db: Db, now: number) {
  const today = vnDate(now);
  const { videos } = await snaps<{ videos: VideoState }>(db, ['videos']);
  const d = await readDaily(db, ['video.views', 'own.video', 'rum.visits.source'], addDays(today, -28), today);
  const readDays = lastDays(today, 29).filter((day) => d.state('video', day));
  const newest = readDays.at(-1);
  const before = readDays.at(-2);
  return {
    now, at: videos.at, newest: newest ?? null, before: before ?? null,
    channels: (videos.body?.channels ?? []).map((c) => ({
      id: c.id, platform: c.platform, followers: c.followers,
      gained: newest && before ? c.videos.reduce((s, v) => s + (v.views - (d.of('video.views', before).get(`${c.id}|${v.id}`) ?? 0)), 0) : null,
      views: c.videos.reduce((s, v) => s + v.views, 0),
      videos: c.videos.map((v) => ({ ...v, gained: before ? v.views - (d.of('video.views', before).get(`${c.id}|${v.id}`) ?? 0) : null })).sort((a, b) => b.at.localeCompare(a.at)),
      visits: lastDays(addDays(today, -1), 7).reduce((s, day) => s + (d.of('rum.visits.source', day).get(c.platform) ?? 0), 0),
    })),
    links: lastDays(today, 28).flatMap((day) => [...d.of('own.video', day)].map(([k, n]) => ({ day, slug: k.split('|')[0], source: k.split('|')[1], n }))),
  };
}

/** What `npm run patch:check -- --json` prints (scripts/patch-check.ts) */
export interface PatchCheck {
  patch: string;
  counts: { done: number; todo: number; unknown: number };
  steps: Array<{ id: string; group: string; title: string; why: string; status: 'done' | 'todo' | 'unknown'; detail: string; next?: string; url?: string; command?: string; file?: string; from?: string }>;
}
export async function patchView(db: Db, now: number) {
  const { patch } = await snaps<{ patch: PatchCheck }>(db, ['patch']);
  const today = vnDate(now);
  return {
    now, today, next: nextPatch(now), current: patchOn(today), checkedAt: patch.at, check: patch.body,
    timeline: [
      ...SCHEDULE.patches.map((p) => ({ id: p.patch, title: `Bản ${p.patch}`, date: p.date, end: null as string | null, sure: p.sure, note: ('noteVi' in p ? p.noteVi : null) ?? null, patch: true })),
      ...SCHEDULE.events.map((e) => ({ id: e.id, title: e.titleVi, date: e.date, end: ('end' in e ? e.end : null) ?? null, sure: e.sure, note: null as string | null, patch: false })),
    ].filter((x) => (x.end ?? x.date) >= addDays(today, -14)).sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export async function rivalsView(db: Db, now: number) {
  const { rivals, 'rivals.before': before, comps } = await snaps<{ rivals: RivalState; 'rivals.before': RivalState; comps: Record<string, CompCard> }>(db, ['rivals', 'rivals.before', 'comps']);
  const old = new Map((before.body?.ours ?? []).map((c) => [c.id, c.votes]));
  return {
    now, at: rivals.at, beforeAt: before.at, sources: rivals.body?.sources ?? [], missing: rivals.body?.missing ?? [],
    ours: (rivals.body?.ours ?? []).map((c) => ({ ...c, card: comps.body?.[c.id] ?? null, was: old.get(c.id) ?? null })),
  };
}

export async function chatsView(db: Db, now: number) {
  const { chats } = await snaps<{ chats: ChatTurn[] }>(db, ['chats']);
  const rows = chats.body ?? [];
  return { now, at: chats.at, days: lastDays(vnDate(now), 7).map((day) => ({ day, n: rows.filter((c) => vnDate(c.at) === day).length })), rows };
}

export interface GscState {
  from: string;
  to: string;
  days: Array<{ day: string; clicks: number; shown: number; position: number }>;
  queries: Array<{ name: string; clicks: number; shown: number; position: number }>;
  pages: Array<{ name: string; clicks: number; shown: number; position: number }>;
}
export async function googleView(db: Db, now: number) {
  const { gsc } = await snaps<{ gsc: GscState }>(db, ['gsc']);
  return { now, at: gsc.at, ...(gsc.body ?? { from: '', to: '', days: [], queries: [], pages: [] }) };
}
