/**
 * Official Riot TFT news (vi-vn) for the auto-article pipeline: the newest list entries from Riot's
 * publishing API and the full text of one article page. Only teamfighttactics.leagueoflegends.com
 * articles are used (videos and other sites are skipped).
 */
import { fetchNextData, htmlToText } from '../assistant/riot-official-news';

const LIST_URL =
  'https://content.publishing.riotgames.com/publishing-content/v2.0/public/channel/teamfight_tactics_website/list/tft_news?locale=vi_VN&from=0&limit=20';
const RIOT_ORIGIN = 'https://teamfighttactics.leagueoflegends.com';

export interface RiotNewsEntry {
  /** Last path segment, e.g. "teamfight-tactics-patch-19-1". Stable id for dedupe. */
  key: string;
  title: string;
  /** Site path, e.g. /vi-vn/news/game-updates/teamfight-tactics-patch-19-1 */
  path: string;
  url: string;
  publishedAt: string;
  category: string;
  image?: string;
}

interface ListItem {
  title?: string;
  action?: { payload?: { url?: string } };
  analytics?: { publishDate?: string };
  publishedAt?: string;
  category?: { machineName?: string };
  media?: { url?: string };
}

export async function fetchRiotNewsList(): Promise<RiotNewsEntry[]> {
  const res = await fetch(LIST_URL, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MetaTFT-news)' } });
  if (!res.ok) throw new Error(`Riot list ${res.status}`);
  const data = (await res.json()) as { data?: ListItem[] };
  const out: RiotNewsEntry[] = [];
  for (const it of data.data ?? []) {
    let path = it.action?.payload?.url ?? '';
    if (path.startsWith(RIOT_ORIGIN)) path = path.slice(RIOT_ORIGIN.length);
    if (!path.startsWith('/vi-vn/news/') || !it.title) continue;
    const key = path.replace(/\/+$/, '').split('/').pop() ?? '';
    if (!/^[a-z0-9-]{3,120}$/.test(key)) continue;
    out.push({
      key,
      title: it.title,
      path,
      url: `${RIOT_ORIGIN}${path.replace(/\/+$/, '')}/`,
      publishedAt: it.analytics?.publishDate || it.publishedAt || '',
      category: it.category?.machineName ?? '',
      image: it.media?.url?.startsWith('https://cmsassets.rgpub.io/') ? it.media.url : undefined,
    });
  }
  return out;
}

/** Every HTML "body" string in the page data, in order (rich text, tables, patch-note blocks). */
function collectBodies(node: unknown, out: string[]): void {
  if (Array.isArray(node)) {
    for (const x of node) collectBodies(x, out);
  } else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'body' && typeof v === 'string' && v.includes('<')) out.push(v);
      else collectBodies(v, out);
    }
  }
}

export async function fetchRiotArticleText(entry: RiotNewsEntry): Promise<string> {
  const data = (await fetchNextData(entry.path.replace(/\/+$/, '') + '/')) as {
    props?: { pageProps?: { page?: { blades?: unknown } } };
  };
  const bodies: string[] = [];
  collectBodies(data?.props?.pageProps?.page?.blades ?? [], bodies);
  return htmlToText(bodies.join('\n'));
}
