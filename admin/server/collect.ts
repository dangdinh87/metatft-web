/** What is read when. The Worker's cron and the local server both call `collectDue` every 5 minutes. */
import { collectRumDay, readCloudflareState, readVitals, type CloudflareAccess } from './cloudflare';
import { readRivals } from './rivals';
import { readCardsBefore, readChats, readCompCards, readDeploys, readHealth, readPipeline, type SiteDb } from './site';
import { collectOwnDay } from './site-events';
import { addDays, lastDays, saveSnapshot, vnDate, type Db } from './store';

export interface Sources {
  db: Db;
  site: SiteDb;
  cf: CloudflareAccess;
}
const MIN = 60_000;
/** Cloudflare still had whole days from here when this was written; days before are not asked for */
export const FIRST_DAY = '2026-11-28';

/** Numbers and states that are old enough to be read again. Returns what was read, for the log. */
export async function collectDue({ db, site, cf }: Sources, now = Date.now(), force = false): Promise<string[]> {
  const today = vnDate(now);
  const [snapshots, days] = await Promise.all([
    db.all<{ name: string; at: number; error_at: number | null }>('SELECT name, at, error_at FROM snapshots'),
    db.all<{ source: string; day: string; state: string; at: number }>('SELECT source, day, state, at FROM days WHERE day >= ?', [FIRST_DAY]),
  ]);
  const lastTry = new Map(snapshots.map((s) => [s.name, Math.max(s.at, s.error_at ?? 0)]));
  const due = (name: string, minutes: number) => force || now - (lastTry.get(name) ?? 0) > (minutes - 1) * MIN;
  const jobs: Array<[string, () => Promise<unknown>]> = [];
  const snapshot = (name: string, minutes: number, read: () => Promise<unknown>) => {
    if (due(name, minutes)) jobs.push([name, () => saveSnapshot(db, name, read, now)]);
  };
  snapshot('health', 5, readHealth);
  snapshot('pipeline', 5, () => readPipeline(site, now));
  snapshot('chats', 15, () => readChats(site, now));
  snapshot('deploys', 15, readDeploys);
  snapshot('cloudflare', 15, () => readCloudflareState(cf, now));
  snapshot('comps', 60, async () => readCompCards(await readCardsBefore(db)));
  snapshot('vitals', 180, () => readVitals(cf, now));
  if (due('rivals', 24 * 60)) {
    jobs.push(['rivals', async () => {
      // Yesterday's answer stays next to today's, so the page can say what moved
      const old = (await db.all<{ body: string; at: number }>("SELECT body, at FROM snapshots WHERE name = 'rivals' AND at > 0"))[0];
      const read = await saveSnapshot(db, 'rivals', readRivals, now);
      if (read && old && vnDate(old.at) !== today) await saveSnapshot(db, 'rivals.before', async () => JSON.parse(old.body), old.at);
    }]);
  }

  const known = new Map(days.map((d) => [`${d.source}|${d.day}`, d]));
  const dayAge = (source: string, day: string) => now - (known.get(`${source}|${day}`)?.at ?? 0);
  if (force || dayAge('rum', today) > 14 * MIN) jobs.push(['rum hôm nay', () => collectRumDay(cf, db, today, now)]);
  if (force || dayAge('own', today) > 4 * MIN) jobs.push(['own hôm nay', () => collectOwnDay(cf, db, today, now)]);
  // Days not stored whole: newest first, eight at a time, a failed one again after half an hour
  const count = Math.round((Date.parse(today) - Date.parse(FIRST_DAY)) / 86_400_000);
  const open = lastDays(addDays(today, -1), count).reverse().filter((day) => known.get(`rum|${day}`)?.state !== 'full' && dayAge('rum', day) > 30 * MIN);
  for (const day of open.slice(0, 8)) jobs.push([`rum ${day}`, () => collectRumDay(cf, db, day, now)]);
  const yesterday = addDays(today, -1);
  if (known.has(`own|${yesterday}`) && known.get(`own|${yesterday}`)?.state !== 'full') jobs.push([`own ${yesterday}`, () => collectOwnDay(cf, db, yesterday, now)]);

  const done: string[] = [];
  await Promise.all(Array.from({ length: 5 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const ok = await job[1]().catch(() => false);
      done.push(ok === false ? `${job[0]} (lỗi)` : job[0]);
    }
  }));
  return done;
}
