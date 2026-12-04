/**
 * Public TFT tier lists used as "votes" for the daily S+ pick (owner-approved 2026-12-04).
 * Only the tier each source gives a comp is used — their numbers are never shown on metatft.cc.
 *
 * Every fetcher returns [] on any failure (site down, layout change, bot wall): one missing source
 * only means one fewer vote that day. Scores are normalised to 0..1 (top tier = 1).
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- third-party payloads, read defensively field by field */

export type ExternalSourceId = 'opgg' | 'metatft' | 'tftacademy' | 'lolchess' | 'tftactics';

export interface ExternalComp {
  source: ExternalSourceId;
  /** Source's own comp title (for the Telegram summary / debugging only) */
  title: string;
  /** Source tier label as published (S, A, OP…) */
  tierLabel: string;
  /** Normalised strength: top tier 1, then 0.6 / 0.3 / 0.1 */
  score: number;
  /** Champion tokens (see championToken) */
  units: string[];
}

export interface SourceFetchResult {
  source: ExternalSourceId;
  comps: ExternalComp[];
  error?: string;
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const TIMEOUT_MS = 20_000;

/** "DA_KSante19" / "DA_19_Ahri" / "TFT19_Jhin" / "K'Sante" → "ksante" — one key per champion across sources */
export function championToken(raw: string): string {
  return String(raw || '')
    .replace(/^(DA|TFT\d*)_/i, '')
    .replace(/^\d+_/, '')
    .replace(/\d+$/, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

const LETTER_SCORE: Record<string, number> = { OP: 1, S: 1, A: 0.6, B: 0.3, C: 0.1 };

async function getText(url: string, init?: RequestInit): Promise<string> {
  const res = await fetch(url, {
    ...init,
    headers: { 'user-agent': UA, accept: 'text/html,application/json;q=0.9,*/*;q=0.8', ...(init?.headers || {}) },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function nextData(html: string): any {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('no __NEXT_DATA__');
  return JSON.parse(m[1]);
}

/** OP.GG public MCP server (no key): top meta decks with OP / S / A tiers from ~1M ranked games */
async function fetchOpgg(): Promise<ExternalComp[]> {
  const url = 'https://mcp-api.op.gg/mcp';
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream' };
  const init = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'user-agent': UA },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'metatft-cc', version: '1.0' } },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!init.ok) throw new Error(`init HTTP ${init.status}`);
  const sid = init.headers.get('mcp-session-id');
  const body = await getText(url, {
    method: 'POST',
    headers: { ...headers, ...(sid ? { 'mcp-session-id': sid } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'tft_list_meta_decks', arguments: {} } }),
  });
  // Plain JSON or a single SSE "data:" frame
  const jsonLine = body.trim().startsWith('{') ? body : (body.split('\n').find((l) => l.startsWith('data:')) || '').slice(5);
  const rpc = JSON.parse(jsonLine);
  const decks = JSON.parse(rpc.result.content[0].text).data as any[];
  return decks.map((d) => {
    const label = String(d.stat?.opTier || '').toUpperCase();
    return {
      source: 'opgg' as const,
      title: d.name?.en_US || d.id,
      tierLabel: label,
      // OP.GG's own ladder: OP above S
      score: label === 'OP' ? 1 : label === 'S' ? 0.8 : LETTER_SCORE[label] ?? 0.1,
      units: (d.units || []).map((u: any) => championToken(u.key)).filter(Boolean),
    };
  });
}

/**
 * MetaTFT comps JSON (the data behind metatft.com/comps). No tier letters: grade each cluster by its
 * average placement, and skip rare clusters (< 0.3% of games) the same way their tier list does.
 */
async function fetchMetatft(): Promise<ExternalComp[]> {
  const j = JSON.parse(await getText('https://api-hc.metatft.com/tft-comps-api/comps_data?queue=1100'));
  const clusters = Object.values(j?.results?.data?.cluster_details || {}) as any[];
  const total = clusters.reduce((s, c) => s + Number(c.overall?.count || 0), 0) || 1;
  const out: ExternalComp[] = [];
  for (const c of clusters) {
    const count = Number(c.overall?.count || 0);
    const avg = Number(c.overall?.avg || 9);
    if (count / total < 0.003) continue;
    const label = avg <= 3.95 ? 'S' : avg <= 4.15 ? 'A' : avg <= 4.35 ? 'B' : 'C';
    out.push({
      source: 'metatft',
      title: String(c.name_string || c.Cluster),
      tierLabel: label,
      score: LETTER_SCORE[label],
      units: String(c.units_string || '').split(',').map((u) => championToken(u.trim())).filter(Boolean),
    });
  }
  return out;
}

/** TFT Academy tier list (pro-written guides, S–C; X = unranked fun builds) */
async function fetchTftAcademy(): Promise<ExternalComp[]> {
  const j = JSON.parse(await getText('https://tftacademy.com/api/tierlist/comps?set=19'));
  return ((j?.guides || []) as any[])
    .filter((g) => g.isPublic !== false && LETTER_SCORE[String(g.tier).toUpperCase()] != null)
    .map((g) => ({
      source: 'tftacademy' as const,
      title: String(g.title || g.compSlug),
      tierLabel: String(g.tier).toUpperCase(),
      score: LETTER_SCORE[String(g.tier).toUpperCase()],
      units: ((g.finalComp || []) as any[]).map((u) => championToken(u.apiName)).filter(Boolean),
    }));
}

/** lolchess.gg meta page (Korean high-elo editors, S–C), read from the page's embedded query cache */
async function fetchLolchess(): Promise<ExternalComp[]> {
  const pp = nextData(await getText('https://lolchess.gg/meta')).props.pageProps;
  const q = (pp?.dehydratedState?.queries || []).find((x: any) => x?.queryKey?.[0] === 'getGuideDecks');
  return ((q?.state?.data?.guideDecks || []) as any[])
    .filter((d) => LETTER_SCORE[String(d.tier).toUpperCase()] != null)
    .map((d) => ({
      source: 'lolchess' as const,
      title: String(d.name || d.teamBuilderKey),
      tierLabel: String(d.tier).toUpperCase(),
      score: LETTER_SCORE[String(d.tier).toUpperCase()],
      units: ((d.data?.slots || []) as any[]).map((s) => championToken(s.champion)).filter(Boolean),
    }));
}

/** tftactics.gg team-comp tier list (server-rendered HTML: rank letter, name, champion portraits) */
async function fetchTftactics(): Promise<ExternalComp[]> {
  const html = await getText('https://tftactics.gg/tierlist/team-comps');
  const out: ExternalComp[] = [];
  // Each comp starts at a "team-portrait" block
  for (const block of html.split('class="team-portrait').slice(1)) {
    const rank = block.match(/class="team-rank[^"]*">([^<]+)</)?.[1]?.trim().toUpperCase() || '';
    const title = block.match(/class="team-name-elipsis">([^<]+)</)?.[1]?.trim() || '';
    const units = [...block.matchAll(/href="\/champions\/([a-z0-9-]+)\/"/g)].map((m) => championToken(m[1]));
    if (LETTER_SCORE[rank] == null || units.length < 4) continue;
    out.push({ source: 'tftactics', title, tierLabel: rank, score: LETTER_SCORE[rank], units: [...new Set(units)] });
  }
  return out;
}

const FETCHERS: Record<ExternalSourceId, () => Promise<ExternalComp[]>> = {
  opgg: fetchOpgg,
  metatft: fetchMetatft,
  tftacademy: fetchTftAcademy,
  lolchess: fetchLolchess,
  tftactics: fetchTftactics,
};

export const EXTERNAL_SOURCES = Object.keys(FETCHERS) as ExternalSourceId[];

/** Fetch every source in parallel; never throws */
export async function fetchAllExternalTiers(): Promise<SourceFetchResult[]> {
  return Promise.all(
    EXTERNAL_SOURCES.map(async (source) => {
      try {
        const comps = await FETCHERS[source]();
        return comps.length > 0 ? { source, comps } : { source, comps, error: 'empty' };
      } catch (err) {
        return { source, comps: [], error: (err instanceof Error ? err.message : String(err)).slice(0, 120) };
      }
    })
  );
}
