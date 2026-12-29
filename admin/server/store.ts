/** The admin's own database: daily numbers, how complete each day is, and the latest state of every service. */
export interface Db {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
  batch(statements: Array<[string, unknown[]]>): Promise<void>;
}

/** late = counted, but the counter started hours into the day: its numbers never stand for that day */
export type DayState = 'full' | 'partial' | 'late' | 'failed';
export type Source = 'rum' | 'ga' | 'own' | 'video' | 'gsc';
export type Rows = Array<[key: string, value: number]>;

const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
const VN = 7 * HOUR;
export const vnDate = (ms: number) => new Date(ms + VN).toISOString().slice(0, 10);
export const vnHour = (ms: number) => new Date(ms + VN).getUTCHours();
export const dayStart = (day: string) => Date.parse(`${day}T00:00:00+07:00`);
export const addDays = (day: string, n: number) => vnDate(dayStart(day) + n * DAY + HOUR);
/** `n` days ending with `last`, oldest first */
export const lastDays = (last: string, n: number) => Array.from({ length: n }, (_, i) => addDays(last, i - n + 1));

/** Replaces a source's numbers of one day. A failed day only changes its state: older good numbers stay. */
export async function saveDay(db: Db, source: Source, day: string, state: DayState, metrics: Record<string, Rows>, at = Date.now()) {
  const statements: Array<[string, unknown[]]> = [];
  if (state !== 'failed') {
    for (const [metric, rows] of Object.entries(metrics)) {
      statements.push(['DELETE FROM daily WHERE metric = ? AND day = ?', [metric, day]]);
      for (let i = 0; i < rows.length; i += 20) {
        const part = rows.slice(i, i + 20);
        statements.push([`INSERT OR REPLACE INTO daily (metric, day, key, value) VALUES ${part.map(() => '(?,?,?,?)').join(',')}`, part.flatMap(([k, v]) => [metric, day, k, v])]);
      }
    }
  }
  // A read that failed says nothing about a day already stored whole
  statements.push([
    `INSERT INTO days (source, day, state, at) VALUES (?, ?, ?, ?) ON CONFLICT(source, day) DO UPDATE SET state = excluded.state, at = excluded.at WHERE excluded.state <> 'failed' OR days.state = 'failed'`,
    [source, day, state, at],
  ]);
  await db.batch(statements);
}

export async function saveSnapshot(db: Db, name: string, read: () => Promise<unknown>, at = Date.now()): Promise<boolean> {
  try {
    const body = JSON.stringify(await read());
    await db.batch([[`INSERT INTO snapshots (name, body, at) VALUES (?, ?, ?) ON CONFLICT(name) DO UPDATE SET body = excluded.body, at = excluded.at, error = NULL, error_at = NULL`, [name, body, at]]]);
    return true;
  } catch (e) {
    const error = String(e instanceof Error ? e.message : e).slice(0, 200);
    await db.batch([[`INSERT INTO snapshots (name, body, at, error, error_at) VALUES (?, 'null', 0, ?, ?) ON CONFLICT(name) DO UPDATE SET error = excluded.error, error_at = excluded.error_at`, [name, error, at]]]);
    return false;
  }
}

export interface Snapshot<T> {
  body: T | null;
  /** 0 = never read */
  at: number;
  error: string | null;
}

export async function readSnapshots(db: Db, names: string[]): Promise<Record<string, Snapshot<never>>> {
  const rows = await db.all<{ name: string; body: string; at: number; error: string | null }>(`SELECT name, body, at, error FROM snapshots WHERE name IN (${names.map(() => '?').join(',')})`, names);
  const found = new Map(rows.map((r) => [r.name, { body: JSON.parse(r.body) as never, at: r.at, error: r.error }]));
  return Object.fromEntries(names.map((n) => [n, found.get(n) ?? { body: null, at: 0, error: null }]));
}

export interface DailyRow {
  metric: string;
  day: string;
  key: string;
  value: number;
}

/** Everything a page needs in one read: these metrics between two days */
export async function readDaily(db: Db, metrics: string[], from: string, to: string) {
  const [rows, days] = await Promise.all([
    db.all<DailyRow>(`SELECT metric, day, key, value FROM daily WHERE metric IN (${metrics.map(() => '?').join(',')}) AND day BETWEEN ? AND ?`, [...metrics, from, to]),
    db.all<{ source: Source; day: string; state: DayState; at: number }>('SELECT source, day, state, at FROM days WHERE day BETWEEN ? AND ?', [from, to]),
  ]);
  const index = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const id = `${r.metric}|${r.day}`;
    if (!index.has(id)) index.set(id, new Map());
    index.get(id)!.set(r.key, r.value);
  }
  const states = new Map(days.map((d) => [`${d.source}|${d.day}`, d]));
  return {
    of: (metric: string, day: string): ReadonlyMap<string, number> => index.get(`${metric}|${day}`) ?? new Map(),
    /** null when the day was not read: the caller shows "Chưa đọc được", not 0 */
    total: (metric: string, day: string, key = ''): number | null => index.get(`${metric}|${day}`)?.get(key) ?? null,
    state: (source: Source, day: string): DayState | null => states.get(`${source}|${day}`)?.state ?? null,
    readAt: (source: Source, day: string): number => states.get(`${source}|${day}`)?.at ?? 0,
    /** Newest day this source has numbers for */
    newest: (source: Source): string | null => days.filter((d) => d.source === source && d.state !== 'failed').map((d) => d.day).sort().at(-1) ?? null,
  };
}
export type Daily = Awaited<ReturnType<typeof readDaily>>;
