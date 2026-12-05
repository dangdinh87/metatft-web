/**
 * Watches Riot's official TFT patch notes (en-us + vi-vn) and reports two kinds of news:
 *   1. a new patch notes article (teamfight-tactics-patch-19-2, ...);
 *   2. a mid-patch update (B/C patch). Riot posts no separate article for these: it appends dated
 *      entries ("DECEMBER 2ND", ...) to the "MID-PATCH UPDATES" section of the current article.
 *      The vi-vn copy usually gets that section days after en-us, so both locales are tracked.
 *
 * State is one api_snapshots row. The first run (no row yet) records what exists without reporting,
 * so a deploy never re-announces old notes. Pure helpers are exported for scripts/test-patch-notes-watch.ts.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import { fetchNextData, htmlToText } from '../assistant/riot-official-news';

export const PATCH_WATCH_STATE_KEY = 'riot-patch-notes-watch';
const RIOT_ORIGIN = 'https://teamfighttactics.leagueoflegends.com';
const LIST_URL = (locale: string) =>
  `https://content.publishing.riotgames.com/publishing-content/v2.0/public/channel/teamfight_tactics_website/list/tft_news?locale=${locale}&from=0&limit=25`;
const LOCALES = [
  { api: 'en_US', path: 'en-us', label: 'EN' },
  { api: 'vi_VN', path: 'vi-vn', label: 'VN' },
] as const;
const PATCH_KEY = /^teamfight-tactics-patch-\d+-\d+[a-z]?$/;
const MIDPATCH = /mid[- ]?patch|giữa phiên bản/i;
/** Headings that open one B/C patch inside the mid-patch section ("DECEMBER 2ND", "NGÀY 2/12"). */
const DATE_HEAD =
  /^(JANUARY|FEBRUARY|MARCH|APRIL|MAY|JUNE|JULY|AUGUST|SEPTEMBER|OCTOBER|NOVEMBER|DECEMBER)\b|^NG[AÀ]Y\s+\d|^\d{1,2}[/.-]\d{1,2}|TH[AÁ]NG\s+\d/i;
/** Current patch + the one before (a late mid-patch on the old notes is still news). */
const ARTICLES_PER_LOCALE = 2;

export interface PatchArticle {
  key: string;
  title: string;
  url: string;
  path: string;
}
export interface MidPatchEntry {
  heading: string;
  text: string;
}
export interface PatchWatchState {
  /** "vi-vn/teamfight-tactics-patch-19-1" → first seen (ISO) */
  articles: Record<string, string>;
  /** same key → { date heading → content digest } */
  midpatch: Record<string, Record<string, string>>;
}
export type PatchWatchEvent =
  | { kind: 'article'; locale: string; article: PatchArticle }
  | { kind: 'midpatch'; locale: string; article: PatchArticle; heading: string; edited: boolean; entries: MidPatchEntry[] };

interface ListItem {
  title?: string;
  action?: { payload?: { url?: string } };
}

/** Patch notes articles of one locale from Riot's list API, newest first. */
export function pickPatchArticles(items: ListItem[], localePath: string): PatchArticle[] {
  const out: PatchArticle[] = [];
  for (const it of items) {
    let path = it.action?.payload?.url ?? '';
    if (path.startsWith(RIOT_ORIGIN)) path = path.slice(RIOT_ORIGIN.length);
    if (!path.startsWith(`/${localePath}/news/game-updates/`)) continue;
    path = path.replace(/\/+$/, '') + '/';
    const key = path.slice(0, -1).split('/').pop() ?? '';
    if (PATCH_KEY.test(key)) out.push({ key, title: it.title || key, path, url: `${RIOT_ORIGIN}${path}` });
  }
  return out;
}

type Json = unknown;
interface Fragment {
  fragmentId?: string;
  title?: string;
  body?: string;
  characters?: Array<{ changes?: Array<{ title?: string; description?: { body?: string } }> }>;
}

function findMidPatchFragments(node: Json, out: Fragment[]): void {
  if (Array.isArray(node)) {
    for (const x of node) findMidPatchFragments(x, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  const f = node as Fragment & Record<string, Json>;
  const id = typeof f.fragmentId === 'string' ? f.fragmentId : typeof f.title === 'string' ? f.title : '';
  if (id && MIDPATCH.test(id) && ('characters' in f || 'body' in f)) {
    out.push(f);
    return;
  }
  for (const v of Object.values(f)) findMidPatchFragments(v, out);
}

/** The "MID-PATCH UPDATES" section of a patch notes page (its __NEXT_DATA__), in page order. */
export function extractMidPatchEntries(nextData: Json): MidPatchEntry[] {
  const frags: Fragment[] = [];
  findMidPatchFragments(nextData, frags);
  const entries: MidPatchEntry[] = [];
  for (const frag of frags) {
    for (const ch of frag.characters ?? []) {
      for (const c of ch.changes ?? []) {
        entries.push({ heading: (c.title ?? '').trim(), text: htmlToText(c.description?.body ?? '') });
      }
    }
    if (typeof frag.body === 'string' && frag.body) entries.push({ heading: '', text: htmlToText(frag.body) });
  }
  return entries;
}

/** One group per dated B/C patch; entries before the first date fall under "(undated)". */
export function groupByDate(entries: MidPatchEntry[]): Map<string, MidPatchEntry[]> {
  const groups = new Map<string, MidPatchEntry[]>();
  let current = '';
  for (const e of entries) {
    if (DATE_HEAD.test(e.heading)) {
      current = e.heading;
      if (!groups.has(current)) groups.set(current, []);
      if (e.text) groups.get(current)!.push({ heading: '', text: e.text });
      continue;
    }
    const k = current || '(undated)';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(e);
  }
  return groups;
}

/** FNV-1a: enough to notice that a section's text changed. */
export function digest(entries: MidPatchEntry[]): string {
  const s = JSON.stringify(entries);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export interface LocaleObservation {
  locale: string;
  articles: PatchArticle[];
  /** article key → mid-patch groups (absent when that page could not be read this run) */
  midpatch: Map<string, Map<string, MidPatchEntry[]>>;
}

/** Compares one run's observations with the saved state. Mutates and returns `state`. */
export function diffPatchWatch(
  state: PatchWatchState,
  observed: LocaleObservation[],
  opts: { firstRun: boolean; nowIso: string }
): PatchWatchEvent[] {
  const events: PatchWatchEvent[] = [];
  for (const obs of observed) {
    obs.articles.forEach((article, i) => {
      const akey = `${obs.locale}/${article.key}`;
      if (!state.articles[akey]) {
        state.articles[akey] = opts.nowIso;
        if (i === 0 && !opts.firstRun) events.push({ kind: 'article', locale: obs.locale, article });
      }
      const groups = obs.midpatch.get(article.key);
      if (!groups) return;
      const known = (state.midpatch[akey] ??= {});
      for (const [heading, entries] of groups) {
        const d = digest(entries);
        if (known[heading] === d) continue;
        const edited = heading in known;
        known[heading] = d;
        if (!opts.firstRun) events.push({ kind: 'midpatch', locale: obs.locale, article, heading, edited, entries });
      }
    });
  }
  return events;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const labelOf = (locale: string) => LOCALES.find((l) => l.path === locale)?.label ?? locale;

/** Telegram HTML for one event; the change list is cut to MAX_LINES. */
export function formatPatchWatchEvent(e: PatchWatchEvent, maxLines = 16): string {
  const label = labelOf(e.locale);
  if (e.kind === 'article') {
    return `<b>Patch notes mới (${label}): ${esc(e.article.title)}</b>\nRiot vừa đăng bài cập nhật.\n${e.article.url}`;
  }
  const lines: string[] = [];
  for (const entry of e.entries) {
    if (entry.heading) lines.push(`» ${entry.heading}`);
    for (const raw of entry.text.split('\n')) {
      const ln = raw.trim();
      if (!ln) continue;
      const cut = ln.length > 160 ? `${ln.slice(0, 157)}...` : ln;
      lines.push(/^[•-]/.test(cut) ? cut : `• ${cut}`);
    }
  }
  const shown = lines.length > maxLines ? [...lines.slice(0, maxLines), '… (xem bài đầy đủ)'] : lines;
  const kind = e.edited ? 'Bản vá nhỏ được sửa' : 'Bản vá nhỏ mới';
  return `<b>${kind} (${label}) ${esc(e.article.title)}: ${esc(e.heading)}</b>\n${esc(shown.join('\n'))}\n${e.article.url}`;
}

async function fetchList(locale: string): Promise<ListItem[]> {
  const res = await fetch(LIST_URL(locale), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MetaTFT-patch-watch)' } });
  if (!res.ok) throw new Error(`Riot list ${locale} ${res.status}`);
  return ((await res.json()) as { data?: ListItem[] }).data ?? [];
}

/**
 * One watch run: reads Riot, diffs against D1 state, sends each event through `notify`, saves state.
 * A locale whose list fails is skipped (its state is kept); a page that fails is retried next run.
 */
export async function runPatchNotesWatch(
  db: DbAdapter,
  notify: (html: string) => Promise<unknown>,
  now = Date.now()
): Promise<{ events: number; firstRun: boolean; errors: string[] }> {
  const saved = await readApiSnapshot<PatchWatchState>(db, PATCH_WATCH_STATE_KEY);
  const firstRun = !saved;
  const state: PatchWatchState = saved?.body ?? { articles: {}, midpatch: {} };
  state.articles ??= {};
  state.midpatch ??= {};
  const errors: string[] = [];
  const observed: LocaleObservation[] = [];

  for (const loc of LOCALES) {
    let articles: PatchArticle[];
    try {
      articles = pickPatchArticles(await fetchList(loc.api), loc.path).slice(0, ARTICLES_PER_LOCALE);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
      continue;
    }
    const midpatch = new Map<string, Map<string, MidPatchEntry[]>>();
    for (const a of articles) {
      try {
        midpatch.set(a.key, groupByDate(extractMidPatchEntries(await fetchNextData(a.path))));
      } catch (err) {
        errors.push(`${loc.path}/${a.key}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    observed.push({ locale: loc.path, articles, midpatch });
  }

  const events = diffPatchWatch(state, observed, { firstRun, nowIso: new Date(now).toISOString() });
  for (const e of events) await notify(formatPatchWatchEvent(e)).catch(() => undefined);
  if (observed.length) await writeApiSnapshot(db, PATCH_WATCH_STATE_KEY, state);
  return { events: events.length, firstRun, errors };
}
