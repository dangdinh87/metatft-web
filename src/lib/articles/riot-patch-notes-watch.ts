/**
 * Watches Riot's official TFT patch notes in every site language's Riot locale and reports two kinds of news:
 *   1. a new patch notes article (teamfight-tactics-patch-19-2, ...);
 *   2. a mid-patch update (B/C patch). Riot posts no separate article for these: it appends dated
 *      entries ("DECEMBER 2ND", ...) to the "MID-PATCH UPDATES" section of the current article.
 *      Other locales get that section days after en-us, so each locale is tracked on its own.
 *
 * State is one api_snapshots row. A locale seen for the first time is recorded without reporting, so a
 * deploy (or a newly watched locale) never re-announces old notes. Pure helpers are exported for
 * scripts/test-patch-notes-watch.ts; the cron glue (Telegram, web sections) is in patch-notes-cron.ts.
 */
import type { DbAdapter } from '../db/adapter';
import { readApiSnapshot, writeApiSnapshot } from '../db/api-snapshots';
import { fetchNextData, htmlToText } from '../assistant/riot-official-news';
import type { SiteLang } from '../seo/site-config';
import { patchOutline, type OutlineNode } from './patch-outline';
import { RIOT_NEWS_LOCALE } from './riot-news-locale';

export const PATCH_WATCH_STATE_KEY = 'riot-patch-notes-watch';
const RIOT_ORIGIN = 'https://teamfighttactics.leagueoflegends.com';
const LIST_URL = (locale: string) =>
  `https://content.publishing.riotgames.com/publishing-content/v2.0/public/channel/teamfight_tactics_website/list/tft_news?locale=${locale}&from=0&limit=25`;
/** en-us first: it is the source of our mid-patch sections. "vi-vn" → list API locale "vi_VN". */
export const WATCHED_LOCALES = (Object.entries(RIOT_NEWS_LOCALE) as Array<[SiteLang, string]>)
  .sort(([, a], [, b]) => Number(b === 'en-us') - Number(a === 'en-us'))
  .map(([lang, path]) => ({ lang, path, api: path.replace(/-(\w+)$/, (_, r: string) => `_${r.toUpperCase()}`) }));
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
  opts: { nowIso: string }
): PatchWatchEvent[] {
  const events: PatchWatchEvent[] = [];
  for (const obs of observed) {
    // First time this locale is watched: record silently
    const firstRun = !Object.keys(state.articles).some((k) => k.startsWith(`${obs.locale}/`));
    obs.articles.forEach((article, i) => {
      const akey = `${obs.locale}/${article.key}`;
      if (!state.articles[akey]) {
        state.articles[akey] = opts.nowIso;
        if (i === 0 && !firstRun) events.push({ kind: 'article', locale: obs.locale, article });
      }
      const groups = obs.midpatch.get(article.key);
      if (!groups) return;
      const known = (state.midpatch[akey] ??= {});
      for (const [heading, entries] of groups) {
        const d = digest(entries);
        if (known[heading] === d) continue;
        const edited = heading in known;
        known[heading] = d;
        if (!firstRun) events.push({ kind: 'midpatch', locale: obs.locale, article, heading, edited, entries });
      }
    });
  }
  return events;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Riot's own text of one B/C patch, as plain lines (heading lines start with "»"). */
export function midPatchPlainLines(entries: MidPatchEntry[]): string[] {
  const lines: string[] = [];
  for (const entry of entries) {
    if (entry.heading) lines.push(`» ${entry.heading}`);
    for (const raw of entry.text.split('\n')) {
      const ln = raw.trim();
      if (ln) lines.push(/^[•-]/.test(ln) ? ln : `• ${ln}`);
    }
  }
  return lines;
}

/** What one of Riot's sub-headings inside a B/C patch lists ("TRAITS", "2-COST UNITS", "BUG FIXES"…). */
export type RiotSectionKind = 'trait' | 'champion' | 'item' | 'augment' | 'bugfix' | 'known' | 'other';

export interface RiotSection {
  /** Riot's heading, '' for the lines before the first one */
  title: string;
  kind: RiotSectionKind;
  /** midPatchPlainLines() lines under it: "- …" list items, "• …" paragraphs */
  lines: string[];
}

const SECTION_KINDS: Array<[RegExp, RiotSectionKind]> = [
  [/BUG ?FIX/i, 'bugfix'],
  [/KNOWN ISSUE/i, 'known'],
  [/TRAIT/i, 'trait'],
  [/AUGMENT/i, 'augment'],
  [/ITEM|ARTIFACT|EMBLEM/i, 'item'],
  [/UNIT|CHAMPION/i, 'champion'],
];

/**
 * One B/C patch split at Riot's sub-headings. They come as separate entries ("» BUG FIXES") or as h1–h4
 * inside one entry's HTML ("• ## TRAITS", the 19.1 notes of 8/12/2026). The kind lets the writer tell a
 * trait from the item of the same English name ("Ionic Spark" under TRAITS is not the item Nỏ Sét).
 */
export function midPatchSections(entries: MidPatchEntry[]): RiotSection[] {
  const sections: RiotSection[] = [];
  let cur: RiotSection = { title: '', kind: 'other', lines: [] };
  for (const line of midPatchPlainLines(entries)) {
    const head = /^(?:»|•\s*#{1,4})\s*(.+)$/.exec(line);
    if (!head) {
      cur.lines.push(line);
      continue;
    }
    if (cur.title || cur.lines.length) sections.push(cur);
    const title = head[1].trim();
    cur = { title, kind: SECTION_KINDS.find(([re]) => re.test(title))?.[1] ?? 'other', lines: [] };
  }
  if (cur.title || cur.lines.length) sections.push(cur);
  return sections;
}

/**
 * Number of bug fixes Riot lists for one B/C patch (list items under BUG FIXES); 0 when the patch has
 * headings but no BUG FIXES part; null when it cannot be told (no headings, or fixes written as prose).
 * Our section must list exactly this many: titles and the timeline count its bullets (P2-9, 10/12/2026:
 * the writer kept "at most 5" and the site said "5 sửa lỗi" for Riot's 10).
 */
export function riotBugFixCount(entries: MidPatchEntry[]): number | null {
  const sections = midPatchSections(entries);
  if (!sections.some((s) => s.title)) return null;
  const fixes = sections.filter((s) => s.kind === 'bugfix');
  if (!fixes.length) return 0;
  const items = fixes.flatMap((s) => s.lines.filter((l) => l.startsWith('-')));
  return items.length ? items.length : null;
}

/** Fallback Telegram HTML with Riot's English lines (used when our Vietnamese section can't be written). */
export function formatMidPatchFallback(article: PatchArticle, heading: string, entries: MidPatchEntry[], maxLines = 16): string {
  const lines = midPatchPlainLines(entries).map((ln) => (ln.length > 160 ? `${ln.slice(0, 157)}...` : ln));
  const shown = lines.length > maxLines ? [...lines.slice(0, maxLines), '… (xem bài đầy đủ)'] : lines;
  return `<b>Bản vá nhỏ ${esc(article.title)}: ${esc(heading)}</b>\n(Chưa viết được bản tiếng Việt, đây là ghi chú gốc của Riot.)\n${esc(shown.join('\n'))}\n${article.url}`;
}

async function fetchList(locale: string): Promise<ListItem[]> {
  const res = await fetch(LIST_URL(locale), { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MetaTFT-patch-watch)' } });
  if (!res.ok) throw new Error(`Riot list ${locale} ${res.status}`);
  return ((await res.json()) as { data?: ListItem[] }).data ?? [];
}

export interface PatchWatchRun {
  events: PatchWatchEvent[];
  observed: LocaleObservation[];
  errors: string[];
  /** __NEXT_DATA__ of the newest en-us patch notes page, when it could be read (disabled-augment scan) */
  latestEn?: { article: PatchArticle; nextData: unknown };
  /** Line outline of each language's newest patch notes page that could be read (patch-entity-changes.ts) */
  outlines: Partial<Record<SiteLang, { key: string; nodes: OutlineNode[] }>>;
}

/**
 * One watch run: reads Riot, diffs against D1 state and saves it. A locale whose list fails is skipped
 * (its state is kept); a page that fails is retried next run.
 */
export async function runPatchNotesWatch(db: DbAdapter, now = Date.now()): Promise<PatchWatchRun> {
  const saved = await readApiSnapshot<PatchWatchState>(db, PATCH_WATCH_STATE_KEY);
  const state: PatchWatchState = saved?.body ?? { articles: {}, midpatch: {} };
  state.articles ??= {};
  state.midpatch ??= {};
  const errors: string[] = [];
  const observed: LocaleObservation[] = [];
  let latestEn: PatchWatchRun['latestEn'];
  const outlines: PatchWatchRun['outlines'] = {};

  for (const loc of WATCHED_LOCALES) {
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
        const nextData = await fetchNextData(a.path);
        if (loc.path === 'en-us' && a === articles[0]) latestEn = { article: a, nextData };
        midpatch.set(a.key, groupByDate(extractMidPatchEntries(nextData)));
        // Last: a page shape it cannot read must not cost this language its mid-patch detection
        if (a === articles[0]) outlines[loc.lang] = { key: a.key, nodes: patchOutline(nextData) };
      } catch (err) {
        errors.push(`${loc.path}/${a.key}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    observed.push({ locale: loc.path, articles, midpatch });
  }

  const events = diffPatchWatch(state, observed, { nowIso: new Date(now).toISOString() });
  if (observed.length) await writeApiSnapshot(db, PATCH_WATCH_STATE_KEY, state);
  return { events, observed, errors, latestEn, outlines };
}
