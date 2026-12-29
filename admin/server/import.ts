/** What only the owner's computer can read (Google, video counts, the VietAPI wallet, the patch check): files in, rows out. */
import { addDays, saveDay, saveSnapshot, vnDate, type Db, type Rows } from './store';
import type { GscState, PatchCheck, VideoState } from './views';

type Counted = [string, number, number];
export interface GoogleFile {
  ga: Record<string, { at: number; people: number | null; events: Counted[]; items?: Record<string, Counted[]>; places?: Record<string, Counted[]> }>;
  gsc: { at: number; from: string; to: string; queries: string[][]; pages: string[][]; dates: string[][] } | null;
}
const n = (s: string) => Number(s.replace(/[,%]/g, '')) || 0;
type GscRow = GscState['queries'][number];
const gscRow = ([name, clicks, shown, , position]: string[]): GscRow => ({ name: name.split('\n')[0].trim(), clicks: n(clicks), shown: n(shown), position: n(position) });
/** The cell also holds its menu's words; http, https and www of one page are one page here */
export function gscPages(rows: string[][]): GscRow[] {
  const pages = new Map<string, GscRow>();
  for (const r of rows.map(gscRow)) {
    const name = r.name.split(/\s/)[0].replace(/^https?:\/\/(www\.)?/, 'https://');
    const p = pages.get(name) ?? { name, clicks: 0, shown: 0, position: 0 };
    const shown = p.shown + r.shown;
    pages.set(name, { name, clicks: p.clicks + r.clicks, shown, position: shown ? (p.position * p.shown + r.position * r.shown) / shown : 0 });
  }
  return [...pages.values()].sort((a, b) => b.clicks - a.clicks || b.shown - a.shown);
}

export async function importGoogle(db: Db, file: GoogleFile) {
  for (const [day, v] of Object.entries(file.ga)) {
    if (!v.events?.length) continue;
    const metrics: Record<string, Rows> = {
      'ga.count': v.events.map(([name, count]) => [name, count]),
      'ga.users': v.events.map(([name, , users]) => [name, users]),
    };
    if (v.people) metrics['ga.people'] = [['', v.people]];
    if (v.items) metrics['ga.item.users'] = Object.entries(v.items).flatMap(([event, rows]) => rows.map(([id, , users]): [string, number] => [`${event}|${id}`, users]));
    // Google keeps adding to a day for about two days
    await saveDay(db, 'ga', day, vnDate(v.at) > addDays(day, 1) ? 'full' : 'partial', metrics, v.at);
  }
  if (file.gsc?.queries.length) {
    const { gsc } = file;
    const body: GscState = {
      from: gsc.from, to: gsc.to, queries: gsc.queries.map(gscRow).slice(0, 200), pages: gscPages(gsc.pages).slice(0, 200),
      days: gsc.dates.map((r) => ({ ...gscRow(r), day: vnDate(Date.parse(`${r[0]} 12:00 GMT+7`)) })).map(({ day, clicks, shown, position }) => ({ day, clicks, shown, position })).sort((a, b) => a.day.localeCompare(b.day)),
    };
    await saveSnapshot(db, 'gsc', async () => body, gsc.at);
  }
}

interface ViewsFile {
  at: string;
  kenh: Array<{ id: string; nen: string; theoDoi: number | null; video: Array<{ id: string; tieuDe: string; dang: string; xem: number }> }>;
}
/** One file per reading (22:00 every day), oldest first */
export async function importVideos(db: Db, files: ViewsFile[]) {
  for (const f of files) {
    const channels = f.kenh.filter((k) => k.id.startsWith('meta-'));
    const day = vnDate(Date.parse(f.at));
    const rows: Rows = channels.flatMap((k) => k.video.map((v): [string, number] => [`${k.id}|${v.id}`, v.xem]));
    if (rows.length) await saveDay(db, 'video', day, 'full', { 'video.views': rows }, Date.parse(f.at));
    if (f === files.at(-1)) {
      const body: VideoState = { at: Date.parse(f.at), channels: channels.map((k) => ({ id: k.id, platform: k.nen, followers: k.theoDoi, videos: k.video.map((v) => ({ id: v.id, title: v.tieuDe, at: v.dang, views: v.xem })) })) };
      await saveSnapshot(db, 'videos', async () => body, body.at);
    }
  }
}
export const importWallet = (db: Db, w: { at: number; credits: number }) => saveSnapshot(db, 'vietapi', async () => ({ credits: w.credits }), w.at);
export const importPatch = (db: Db, check: PatchCheck & { at: number }) => saveSnapshot(db, 'patch', async () => ({ patch: check.patch, counts: check.counts, steps: check.steps }), check.at);
