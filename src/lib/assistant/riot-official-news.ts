/**
 * Live "research" for the assistant, restricted to Riot's OFFICIAL TFT site
 * (teamfighttactics.leagueoflegends.com) — patch notes, set overviews, event posts. The project
 * deliberately does not pull from third-party stat sites, so this is the only web source.
 *
 * Pages are Next.js: the article list and article bodies live in the `__NEXT_DATA__` JSON.
 * Results are cached per isolate (list 30 min, article 6 h); every failure degrades to "no news"
 * so the chat never breaks because Riot's site is slow.
 */
import { foldVi, patchNumberIn, setNumberIn } from './official-news-intent';
import type { SiteLang } from '../seo/site-config';
import { RIOT_NEWS_LOCALE } from '../articles/riot-news-locale';

const RIOT_ORIGIN = 'https://teamfighttactics.leagueoflegends.com';
const LIST_TTL_MS = 30 * 60_000;
const ARTICLE_TTL_MS = 6 * 3600_000;
const FETCH_TIMEOUT_MS = 6_000;
/** Total article text handed to the model (keeps the prompt fast). */
const EXCERPT_BUDGET = 12_000;

export interface RiotArticleRef {
  title: string;
  url: string;
  publishedAt: string;
  category: string;
  description: string;
  /** Riot CMS cover (resized to 640 px wide), when the item has one. */
  image?: string;
}

export interface OfficialNews {
  /** Prompt block for the model. */
  block: string;
  /** Shown to the reader under the answer. */
  sources: Array<{ title: string; url: string }>;
}

type Lang = 'vi' | 'en';

const locale = (lang: SiteLang) => RIOT_NEWS_LOCALE[lang];

const listCache = new Map<SiteLang, { at: number; items: RiotArticleRef[] }>();
const articleCache = new Map<string, { at: number; text: string }>();

export async function fetchNextData(path: string): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${RIOT_ORIGIN}${path}`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MetaTFT-assistant)', Accept: 'text/html' },
    });
    if (!res.ok) throw new Error(`Riot ${res.status}`);
    const html = await res.text();
    const json = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
    if (!json) throw new Error('Riot page without __NEXT_DATA__');
    return JSON.parse(json);
  } finally {
    clearTimeout(timer);
  }
}

interface Blade {
  type?: string;
  items?: Array<{
    title?: string;
    publishedAt?: string;
    description?: { body?: string } | string;
    category?: { machineName?: string; title?: string };
    media?: { type?: string; url?: string };
    action?: { type?: string; payload?: { url?: string } };
  }>;
  richText?: { body?: string };
}
const bladesOf = (data: unknown): Blade[] =>
  ((data as { props?: { pageProps?: { page?: { blades?: Blade[] } } } })?.props?.pageProps?.page?.blades ?? []);

/** Minimal HTML → text: keeps headings and list items as their own lines. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
    // Table rows → "| a | b |" lines (patch notes put stat changes in tables)
    .replace(/<tr[^>]*>/gi, '\n|')
    .replace(/<\/t[dh]>/gi, ' |')
    .replace(/<h[1-4][^>]*>/gi, '\n## ')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .replace(/^## \s*$/gm, '')
    .trim();
}

/** Riot's image CDN resizes on `w`; only its own https host is kept. */
function coverUrl(raw: string | undefined): string | undefined {
  if (!raw || !/^https:\/\/cmsassets\.rgpub\.io\//.test(raw)) return undefined;
  const url = new URL(raw);
  url.searchParams.set('w', '640');
  return url.toString();
}

/** Newest official articles for the /news page (links out to Riot; nothing is copied). */
export async function listOfficialNews(lang: SiteLang, limit = 8): Promise<RiotArticleRef[]> {
  const items = await listArticles(lang);
  return [...items]
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, limit)
    .map(({ description, ...rest }) => ({ ...rest, description: description.slice(0, 160) }));
}

async function listArticles(lang: SiteLang): Promise<RiotArticleRef[]> {
  const hit = listCache.get(lang);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) return hit.items;
  const data = await fetchNextData(`/${locale(lang)}/news/`);
  const items: RiotArticleRef[] = [];
  for (const blade of bladesOf(data)) {
    for (const it of blade.items ?? []) {
      const path = it.action?.payload?.url;
      if (it.action?.type !== 'weblink' || !path?.startsWith(`/${locale(lang)}/news/`) || !it.title) continue;
      const desc = typeof it.description === 'string' ? it.description : it.description?.body ?? '';
      items.push({
        title: it.title,
        url: `${RIOT_ORIGIN}${path}`,
        publishedAt: it.publishedAt ?? '',
        category: it.category?.machineName ?? '',
        description: htmlToText(desc).slice(0, 300),
        image: coverUrl(it.media?.url),
      });
    }
  }
  listCache.set(lang, { at: Date.now(), items });
  return items;
}

async function articleText(url: string): Promise<string> {
  const hit = articleCache.get(url);
  if (hit && Date.now() - hit.at < ARTICLE_TTL_MS) return hit.text;
  if (!url.startsWith(`${RIOT_ORIGIN}/`)) throw new Error('not an official Riot URL');
  const data = await fetchNextData(url.slice(RIOT_ORIGIN.length));
  const text = htmlToText(
    bladesOf(data)
      .map((b) => b.richText?.body ?? '')
      .filter(Boolean)
      .join('\n')
  );
  articleCache.set(url, { at: Date.now(), text });
  return text;
}

/** Picks the articles a question is about: a named patch, a named set, else the latest patch notes. */
function pickArticles(question: string, items: RiotArticleRef[]): RiotArticleRef[] {
  const patch = patchNumberIn(question);
  if (patch) {
    const slug = `patch-${patch.replace('.', '-')}`;
    const hit = items.find((a) => a.url.endsWith(slug) || foldVi(a.title).includes(patch));
    if (hit) return [hit];
  }
  const set = setNumberIn(question);
  if (set) {
    const hits = items.filter((a) => new RegExp(`\\b(mua|set) ${set}\\b`).test(foldVi(a.title))).slice(0, 2);
    if (hits.length) return hits;
  }
  const latestPatch = items.find((a) => a.category === 'game-updates');
  return latestPatch ? [latestPatch] : items.slice(0, 1);
}

/** Which section headings a question is about (folded text). */
const TOPICS: Array<[question: RegExp, heading: RegExp]> = [
  [/\b(tuong|champion|unit|carry)\b/, /\b(tuong|champion)/],
  [/\b(trang bi|item|do|ghep)\b/, /\b(trang bi|item)\b/],
  [/\b(toc|he|toc he|trait)\b/, /\b(toc|he|trait)\b/],
  [/\b(loi|augment|nang cap)\b/, /\b(nang cap|augment)\b/],
  [/\b(he thong|system|co che|bua ren|forge)\b/, /\b(he thong|system|thay doi lon|tieu diem)\b/],
];
/** Balance questions (buff/nerf/changes) pull every gameplay section. */
const BALANCE = /\b(buff|nerf|tang suc manh|giam suc manh|thay doi|dieu chinh|can bang|balance|changes?)\b/;
const GAMEPLAY_HEADING = /\b(tuong|champion|toc|he|trait|nang cap|augment|trang bi|item|thay doi lon|he thong)\b/;
/** Housekeeping sections never worth prompt space unless asked by name. */
const NOISE_HEADING = /\b(sua loi|follow the fix|hieu nang|cai dat|trang tri|macos|cosmetic|bug)\b/;
const STOP = new Set(['ban', 'nhung', 'nao', 'cua', 'cho', 'the', 'what', 'which', 'tuong', 'patch', 'nerf', 'buff', 'co', 'gi', 'la', 'nhat', 'moi', 'trong']);

/**
 * Picks whole sections ("## …" blocks) of a long article for the question, best first, within the
 * budget: sections whose heading matches the question's topic, sections naming something the
 * reader asked about (a champion, an item), and the intro. Housekeeping sections are skipped.
 */
function excerpt(text: string, question: string, budget: number): string {
  if (text.length <= budget) return text;
  const q = foldVi(question);
  const names = q.split(/[^a-z0-9.]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  const wantHeading = TOPICS.filter(([qt]) => qt.test(q)).map(([, h]) => h);
  const balance = BALANCE.test(q);

  // Split into sections; the text before the first heading is the intro
  const sections: Array<{ heading: string; body: string; order: number }> = [];
  let current = { heading: '', body: '', order: 0 };
  for (const line of text.split('\n')) {
    if (line.startsWith('## ')) {
      if (current.heading || current.body) sections.push(current);
      current = { heading: line, body: '', order: sections.length + 1 };
    } else {
      current.body += `${line}\n`;
    }
  }
  sections.push(current);

  const scored = sections.map((sec) => {
    const h = foldVi(sec.heading);
    const b = foldVi(sec.body);
    let score = 0;
    if (!sec.heading) score += 3; // intro
    if (wantHeading.some((re) => re.test(h))) score += 5;
    if (balance && GAMEPLAY_HEADING.test(h)) score += 4;
    for (const n of names) if (b.includes(n) || h.includes(n)) score += 2;
    if (NOISE_HEADING.test(h)) score -= 10;
    return { ...sec, score };
  });

  const picked: typeof scored = [];
  let used = 0;
  for (const sec of [...scored].filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.order - b.order)) {
    const size = sec.heading.length + sec.body.length + 1;
    if (used + size > budget) continue;
    picked.push(sec);
    used += size;
  }
  if (!picked.length) return text.slice(0, budget);
  return picked
    .sort((a, b) => a.order - b.order)
    .map((sec) => `${sec.heading ? `${sec.heading}\n` : ''}${sec.body.trim()}`)
    .join('\n');
}

/** Fetches what Riot officially said about the question. Null when nothing relevant / site down. */
export async function loadOfficialNews(question: string, lang: Lang): Promise<OfficialNews | null> {
  const items = await listArticles(lang);
  if (!items.length) return null;
  const picked = pickArticles(question, items);
  const perArticle = Math.floor(EXCERPT_BUDGET / Math.max(1, picked.length));

  const parts: string[] = [];
  for (const a of picked) {
    const body = await articleText(a.url).catch(() => '');
    const date = a.publishedAt ? a.publishedAt.slice(0, 10) : '';
    parts.push(`### ${a.title}${date ? ` (${date})` : ''}\n${body ? excerpt(body, question, perArticle) : a.description}`);
  }
  const recent = items
    .slice(0, 5)
    .map((a) => `- ${a.title}${a.publishedAt ? ` (${a.publishedAt.slice(0, 10)})` : ''}`)
    .join('\n');

  return {
    block: `${parts.join('\n\n')}\n\nLatest official posts:\n${recent}`,
    sources: picked.map((a) => ({ title: a.title, url: a.url })),
  };
}
