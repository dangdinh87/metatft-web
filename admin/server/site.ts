/** What metatft.cc says about itself: its health, its comps, its database (read only) and its deploys. */
import OFFBEAT from '../../src/data/offbeat-comps-set19.json';
import type { Db } from './store';

/** The site's database. Only SELECTs on small, indexed rows: its reads are billed */
export interface SiteDb {
  all<T>(sql: string, params?: unknown[]): Promise<T[]>;
}
export const SITE = 'https://metatft.cc';

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'metatft-admin', accept: 'application/json', ...init?.headers } });
  if (!res.ok && res.status !== 503) throw new Error(`${new URL(url).hostname} trả lỗi ${res.status}`);
  return (await res.json()) as T;
}

/** /api/health answers 503 with the same body when something is wrong */
export interface SiteHealth {
  ok: boolean;
  checks: {
    newestMatch: { ok: boolean; ageMin: number | null; crawlAgeMin: number | null };
    aggregates: { ok: boolean; lagMin: number | null };
    rebuilds: { ok: boolean; oldestAgeMin: number | null; neverBuilt: string[] };
    riotKey: { ok: boolean; rejected: string[] };
  };
}
export const readHealth = () => getJson<SiteHealth>(`${SITE}/api/health`);

export interface CompCard {
  id: string;
  name: string;
  tier: string | null;
  playstyle: string;
  offbeat: boolean;
  /** Main carry first */
  units: string[];
  avgPlace: number | null;
  pickRate: number | null;
  games: number;
  listed: boolean;
}
interface ApiComp {
  id: string;
  name: string;
  nameEn?: string;
  tier: string;
  playstyle: string;
  avgPlace: number;
  pickRate: number;
  gamesSampled: number;
  units: Array<{ champId: string; items?: string[]; stars?: number }>;
}

/** The unit a comp is named after, then those that carry three items, then the rest */
export function unitOrder(comp: Pick<ApiComp, 'nameEn' | 'units'>): string[] {
  const token = (id: string) => id.replace(/^DA_|(_TrueDamage)?\d*$/g, '').toLowerCase();
  const name = (comp.nameEn ?? '').toLowerCase().replace(/[^a-z ]/g, '');
  const weight = (u: ApiComp['units'][number]) => (name.split(' ').includes(token(u.champId)) ? 100 : 0) + (u.items?.length ?? 0) * 10 + (u.stars ?? 0);
  return [...comp.units].sort((a, b) => weight(b) - weight(a)).map((u) => u.champId);
}

const card = (c: ApiComp, offbeat: boolean): CompCard => ({
  id: c.id, name: c.name, tier: offbeat ? null : c.tier, playstyle: c.playstyle, offbeat, units: [...new Set(unitOrder(c))],
  avgPlace: offbeat ? null : c.avgPlace, pickRate: offbeat ? null : c.pickRate, games: c.gamesSampled, listed: true,
});

/** Comps leave the list from one day to the next; their past counts still need a name, so cards are kept */
export async function readCompCards(previous: Record<string, CompCard> | null): Promise<Record<string, CompCard>> {
  const { comps } = await getJson<{ comps: ApiComp[] }>(`${SITE}/api/tft/comps`);
  if (!comps?.length) throw new Error('Danh sách đội hình rỗng');
  const kept = Object.fromEntries(Object.entries(previous ?? {}).map(([id, c]) => [id, { ...c, listed: false }]));
  const now = [...comps.map((c) => card(c, false)), ...(OFFBEAT as unknown as { comps: ApiComp[] }).comps.map((c) => card(c, true))];
  return { ...kept, ...Object.fromEntries(now.map((c) => [c.id, c])) };
}

export interface PipelineState {
  /** Matches stored in the last 30 minutes: proof the Riot key works, whatever older error rows say */
  matches30m: number;
  regions: Array<{ region: string; lastSyncAt: string | null; error: string | null }>;
  /** Epoch ms the current key was installed; null until the site has written it */
  keySetAt: number | null;
  lastArticle: { slug: string; status: string; at: number; error: string } | null;
  /** The last problem the site told Telegram about */
  lastAlert: { text: string; at: number } | null;
  /** Matches stored per day, oldest first */
  matchDays: Array<{ day: string; matches: number }>;
}
export async function readPipeline(site: SiteDb, now = Date.now()): Promise<PipelineState> {
  const [matches, regions, key, articles, alerts, crawl] = await Promise.all([
    site.all<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE ingested_at > ?', [now - 30 * 60_000]),
    site.all<{ region: string; last_sync_at: string | null; last_error: string | null }>("SELECT region, last_sync_at, last_error FROM sync_state WHERE region <> 'GLOBAL'"),
    site.all<{ body_json: string }>("SELECT body_json FROM api_snapshots WHERE key = 'riot-key-set-at'"),
    site.all<{ slug: string; status: string; updated_at: number; last_error: string | null }>('SELECT slug, status, updated_at, last_error FROM auto_articles ORDER BY updated_at DESC LIMIT 1'),
    site.all<{ body_json: string; updated_at: number }>("SELECT body_json, updated_at FROM api_snapshots WHERE key LIKE 'cron-alert:%' ORDER BY updated_at DESC LIMIT 1"),
    site.all<{ key: string; body_json: string }>("SELECT key, body_json FROM api_snapshots WHERE key LIKE 'crawl-day:%' ORDER BY key DESC LIMIT 29"),
  ]);
  const a = articles[0];
  return {
    matches30m: matches[0]?.n ?? 0,
    regions: regions.map((r) => ({ region: r.region, lastSyncAt: r.last_sync_at, error: r.last_error ? r.last_error.slice(0, 120) : null })),
    keySetAt: key[0] ? (JSON.parse(key[0].body_json) as { at: number }).at : null,
    lastArticle: a ? { slug: a.slug, status: a.status, at: a.updated_at, error: (a.last_error ?? '').slice(0, 160) } : null,
    lastAlert: alerts[0] ? { text: String((JSON.parse(alerts[0].body_json) as { text?: string }).text ?? '').slice(0, 200), at: alerts[0].updated_at } : null,
    matchDays: crawl.map((r) => ({ day: r.key.slice(10), matches: Number(Object.values(JSON.parse(r.body_json) as Record<string, number>)[0]) || 0 })).reverse(),
  };
}

export interface ChatTurn {
  id: number;
  at: number;
  conv: string;
  turn: number;
  lang: string;
  path: string;
  question: string;
  answer: string;
  source: string;
  /** The site did not recognise something in the question */
  unclear: boolean;
  /** The answer was cut off */
  broken: boolean;
  ms: number | null;
}
/** Last 7 days, newest first; a `reserved` row only holds the place of an answer being written. The site deletes chats after a while, so they are never copied into `daily` */
export async function readChats(site: SiteDb, now = Date.now()): Promise<ChatTurn[]> {
  const rows = await site.all<Record<string, unknown>>("SELECT * FROM assistant_chats WHERE created_at > ? AND source <> 'reserved' ORDER BY created_at DESC LIMIT 300", [now - 7 * 86_400_000]);
  return rows.map((r) => ({
    id: Number(r.id), at: Number(r.created_at), conv: String(r.conv).slice(0, 12), turn: Number(r.turn), lang: String(r.lang), path: String(r.path),
    question: String(r.question), answer: String(r.answer), source: String(r.source), unclear: Boolean(r.unclear),
    broken: r.complete === 0, ms: Number(r.ms) || null,
  }));
}

export interface DeployState {
  title: string;
  ok: boolean | null;
  startedAt: string;
  finishedAt: string;
}
export async function readDeploys(): Promise<DeployState[]> {
  const { workflow_runs } = await getJson<{ workflow_runs: Array<{ display_title: string; status: string; conclusion: string | null; created_at: string; updated_at: string }> }>(
    'https://api.github.com/repos/dangdinh87/metatft-web/actions/runs?branch=main&per_page=6'
  );
  return workflow_runs.map((r) => ({ title: r.display_title, ok: r.status === 'completed' ? r.conclusion === 'success' : null, startedAt: r.created_at, finishedAt: r.updated_at }));
}

export const readCardsBefore = async (db: Db) =>
  JSON.parse((await db.all<{ body: string }>("SELECT body FROM snapshots WHERE name = 'comps'"))[0]?.body ?? 'null') as Record<string, CompCard> | null;
