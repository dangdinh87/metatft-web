/**
 * The site's own counter (worker/event-counter.ts writes it, dataset `metatft_events`).
 * blob1 name · 2 item · 3 place · 4 detail · 5 person · 6 country · 7 device · 8 language · 9 path · 10 source · 11 day (VN)
 * Rows are sampled when there are many: a count is SUM(_sample_interval), never COUNT().
 */
import type { CloudflareAccess } from './cloudflare';
import { DAY, dayStart, saveDay, type Db, type Rows } from './store';

async function sql(cf: CloudflareAccess, query: string): Promise<Array<Record<string, string | number>>> {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${cf.account}/analytics_engine/sql`, {
    method: 'POST', headers: { authorization: `Bearer ${cf.token}` }, body: query, signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`Bộ đếm trả lỗi ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { data: Array<Record<string, string | number>> }).data;
}

const N = 'SUM(_sample_interval) AS n';
// Rows without a person hold '' in blob5: that value is not a person. IF(…, NULL, blob5) is refused by Analytics Engine (422, mixed types).
const PEOPLE = "COUNT(DISTINCT blob5) - MAX(IF(blob5 = '', 1, 0)) AS people";
const day_ = (day: string) => `blob11 = '${day}'`;

/** The day the counter went live has only its later hours: such a day never counts as whole, Google Analytics keeps it. */
export const countedWholeDay = (day: string, firstVisit: number, now: number): boolean =>
  dayStart(day) + DAY <= now && firstVisit > 0 && firstVisit < dayStart(day) + 2 * 3_600_000;

/** One day of actions. Nothing counted at all = the counter is not live yet, or broke: never stored as zeros. */
export async function collectOwnDay(cf: CloudflareAccess, db: Db, day: string, now = Date.now()): Promise<boolean> {
  try {
    const [names, all, items, errors, videos] = await Promise.all([
      sql(cf, `SELECT blob1 AS name, ${N}, ${PEOPLE} FROM metatft_events WHERE ${day_(day)} GROUP BY name`),
      sql(cf, `SELECT ${PEOPLE}, ${N}, toUnixTimestamp(MIN(timestamp)) AS first FROM metatft_events WHERE ${day_(day)} AND blob1 = 'visit'`),
      sql(cf, `SELECT blob1 AS name, blob2 AS item, ${N}, ${PEOPLE} FROM metatft_events WHERE ${day_(day)} AND blob2 <> '' AND blob1 <> 'video_open' AND blob1 <> 'page_error' GROUP BY name, item ORDER BY n DESC LIMIT 900`),
      sql(cf, `SELECT blob1 AS name, blob2 AS item, ${N}, ${PEOPLE} FROM metatft_events WHERE ${day_(day)} AND blob1 = 'page_error' GROUP BY name, item ORDER BY n DESC LIMIT 60`),
      sql(cf, `SELECT blob2 AS slug, blob10 AS source, ${N} FROM metatft_events WHERE ${day_(day)} AND blob1 = 'video_open' GROUP BY slug, source ORDER BY n DESC LIMIT 300`),
    ]);
    if (!names.length) return false;
    const whole = countedWholeDay(day, Number(all[0]?.first ?? 0) * 1000, now);
    const pick = (rows: Array<Record<string, string | number>>, key: (r: Record<string, string | number>) => string, v: string): Rows => rows.map((r) => [key(r), Number(r[v])]);
    const item = (r: Record<string, string | number>) => `${r.name}|${r.item}`;
    await saveDay(db, 'own', day, whole ? 'full' : 'partial', {
      'own.count': pick(names, (r) => String(r.name), 'n'),
      'own.users': pick(names, (r) => String(r.name), 'people'),
      'own.people': [['', Number(all[0]?.people ?? 0)]],
      'own.item.users': pick([...items, ...errors], item, 'people'),
      'own.item.count': pick([...items, ...errors], item, 'n'),
      'own.video': pick(videos, (r) => `${r.slug}|${r.source || 'khác'}`, 'n'),
    }, now);
    return true;
  } catch (e) {
    console.error('[admin] own', day, e instanceof Error ? e.message : e);
    await saveDay(db, 'own', day, 'failed', {}, now);
    return false;
  }
}
