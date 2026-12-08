/**
 * Public TFT tier lists used as "votes" for the daily S+ pick (owner-approved 2026-12-04).
 * Only the tier each source gives a comp is used — their numbers are never shown on metatft.cc.
 *
 * Every fetcher returns [] on any failure (site down, layout change, bot wall): one missing source
 * only means one fewer vote that day. Scores are normalised to 0..1 (top tier = 1).
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- third-party payloads, read defensively field by field */

export type ExternalSourceId =
  | 'opgg'
  | 'metatft'
  | 'tftacademy'
  | 'lolchess'
  | 'tftactics'
  | 'blitz'
  | 'tencent'
  | 'tftflow'
  | 'tftcoach'
  | 'tacticstools';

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
/**
 * MetaTFT.com's own tier letter for an average placement on its Platinum+ scale (`overall.avg` is the
 * number the site shows). Cut-offs read off metatft.com/comps on 08/12/2026: S ≤ 4.25, A ≤ 4.50,
 * B ≤ 4.75, C ≤ 5.0. The old 3.95 / 4.15 / 4.35 cut-offs were from our own scale, where no MetaTFT comp
 * reaches S, so the site voted B/C for its own S/A comps (Classical Jhin, S there, counted as B).
 */
export function metatftTierLabel(avg: number): 'S' | 'A' | 'B' | 'C' | 'D' {
  if (!Number.isFinite(avg)) return 'D';
  if (avg <= 4.25) return 'S';
  if (avg <= 4.5) return 'A';
  if (avg <= 4.75) return 'B';
  if (avg <= 5.0) return 'C';
  return 'D';
}

async function fetchMetatft(): Promise<ExternalComp[]> {
  const j = JSON.parse(await getText('https://api-hc.metatft.com/tft-comps-api/comps_data?queue=1100'));
  const clusters = Object.values(j?.results?.data?.cluster_details || {}) as any[];
  const total = clusters.reduce((s, c) => s + Number(c.overall?.count || 0), 0) || 1;
  const out: ExternalComp[] = [];
  for (const c of clusters) {
    const count = Number(c.overall?.count || 0);
    const avg = Number(c.overall?.avg || 9);
    if (count / total < 0.003) continue;
    const label = metatftTierLabel(avg);
    if (label === 'D') continue;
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


/** Grade comps of a stats-only source by average placement quantiles: top 15% S, next 30% A, next 30% B */
function gradeByPlacement<T extends { place: number }>(rows: T[]): Array<T & { label: string }> {
  const sorted = [...rows].sort((a, b) => a.place - b.place);
  return sorted.map((r, i) => {
    const q = i / Math.max(1, sorted.length);
    return { ...r, label: q < 0.15 ? 'S' : q < 0.45 ? 'A' : q < 0.75 ? 'B' : 'C' };
  });
}

/** Blitz.gg analysed comps (Plat+, ranked), stats tier 1–5 (1 = S) */
async function fetchBlitz(): Promise<ExternalComp[]> {
  const base = 'https://data.v2.iesdev.com/api/v1/query_objects/prod/tft';
  const info = JSON.parse(await getText(`${base}/patch_info?patch_type=latest`));
  const patch = String(info?.data?.[0]?.patch || '');
  if (!patch) throw new Error('no patch');
  const j = JSON.parse(
    await getText(`${base}/analyzed_comps?region=WORLD&rank=PLATINUM%2B&mode=RANKED&portal=ALL&patch=${encodeURIComponent(patch)}`)
  );
  const labels = ['', 'S', 'A', 'B', 'C', 'C'];
  return ((j?.data || []) as any[])
    .filter((c) => c.status === 'live' && labels[Number(c.stats?.tier)])
    .map((c) => {
      const label = labels[Number(c.stats.tier)];
      return {
        source: 'blitz' as const,
        title: String(c.slug || c.name),
        tierLabel: label,
        score: LETTER_SCORE[label],
        units: ((c.units || []) as any[]).map((u) => championToken(u.name || u.api_name)).filter(Boolean),
      };
    });
}

/** Tencent's official 云顶之弈 lineup guides (editorial; SS above S) */
async function fetchTencent(): Promise<ExternalComp[]> {
  const j = JSON.parse(
    await getText('https://game.gtimg.cn/images/lol/act/tftzlkauto/json/lineupJson/s19/6/lineup_detail_total.json')
  );
  const score: Record<string, number> = { SS: 1, S: 0.8, A: 0.6, B: 0.3, C: 0.1 };
  const out: ExternalComp[] = [];
  for (const l of (j?.lineup_list || []) as any[]) {
    const label = String(l.quality || '').toUpperCase();
    if (score[label] == null) continue;
    try {
      // `detail` is a JSON string with raw control characters
      const d = JSON.parse(String(l.detail).replace(/[\u0000-\u001f]/g, ' '));
      const units = ((d.hero_location || []) as any[]).map((h) => championToken(h.hero_id)).filter(Boolean);
      out.push({ source: 'tencent', title: String(d.line_name || l.id), tierLabel: label, score: score[label], units });
    } catch {
      // one malformed guide never drops the rest
    }
  }
  return out;
}

/** TFT Flow tier list (editorial base tier S+…D); boards come from each comp page */
async function fetchTftFlow(): Promise<ExternalComp[]> {
  const html = await getText('https://tftflow.com/tier-list');
  const cards = new Map<string, { tier: string; url: string; title: string }>();
  for (const m of html.matchAll(
    /data-comp-id="(\d+)"[^>]*?data-current-base-tier="([^"]*)"[\s\S]*?href="([^"]*composition\/set19\/[^"]+)"[\s\S]*?tier-comp-name">([^<]*)/g
  )) {
    if (!cards.has(m[1])) cards.set(m[1], { tier: m[2].toUpperCase(), url: m[3], title: m[4].trim() });
  }
  const score: Record<string, number> = { 'S+': 1, S: 1, A: 0.6, B: 0.3, C: 0.1, D: 0 };
  const list = [...cards.values()].filter((c) => score[c.tier] != null);
  const out: ExternalComp[] = [];
  // A few pages at a time: polite to a small site, and well inside the Worker's subrequest allowance
  for (let i = 0; i < list.length; i += 6) {
    const pages = await Promise.all(list.slice(i, i + 6).map((c) => getText(c.url).catch(() => '')));
    pages.forEach((page, k) => {
      const c = list[i + k];
      const units = [
        ...new Set(
          [...page.matchAll(/<image href="[^"]*teamplanner_portrait[^>]*data-champion-apiname="([^"]+)"/g)].map((m) =>
            championToken(m[1])
          )
        ),
      ];
      if (units.length >= 4) out.push({ source: 'tftflow', title: c.title, tierLabel: c.tier, score: score[c.tier], units });
    });
  }
  return out;
}

/** TFT Coach comps (stats tiers S/A/B/C by smoothed placement; boards include flex units) */
async function fetchTftCoach(): Promise<ExternalComp[]> {
  const html = await getText('https://tftcoach.com/comps');
  let stream = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)) stream += JSON.parse(`"${m[1]}"`);
  const key = '"entries":[';
  const at = stream.indexOf(key);
  if (at < 0) throw new Error('no entries');
  let depth = 0;
  let end = at + key.length - 1;
  for (; end < stream.length; end++) {
    if (stream[end] === '[') depth++;
    else if (stream[end] === ']' && --depth === 0) break;
  }
  const entries = JSON.parse(stream.slice(at + key.length - 1, end + 1)) as any[];
  return entries
    .filter((e) => LETTER_SCORE[String(e.tier).toUpperCase()] != null)
    .map((e) => ({
      source: 'tftcoach' as const,
      title: String(e.id),
      tierLabel: String(e.tier).toUpperCase(),
      score: LETTER_SCORE[String(e.tier).toUpperCase()],
      units: ((e.units || []) as string[]).map(championToken).filter(Boolean),
    }));
}

/** tactics.tools comp groups (stats only, no tiers: graded by placement among groups with ≥ 100 games) */
async function fetchTacticsTools(): Promise<ExternalComp[]> {
  const page = nextData(await getText('https://tactics.tools/team-compositions'));
  const patch = Number(page?.props?.pageProps?.aperture?.patch?._0);
  if (!patch) throw new Error('no patch');
  const j = JSON.parse(await getText(`https://api.tft.tools/team-compositions/1/${patch}`, { headers: { 'accept-encoding': 'gzip' } }));
  const groups = ((j?.groups || []) as any[])
    .map((g) => g.full)
    .filter((f) => f && Number(f.count) >= 100)
    .map((f) => ({
      place: Number(f.place),
      units: ((f.units || []) as any[]).filter((u) => Number(u[2]) / Number(f.count) > 0.5).map((u) => championToken(u[0])),
    }));
  return gradeByPlacement(groups).map((g, i) => ({
    source: 'tacticstools' as const,
    title: `group ${i + 1}`,
    tierLabel: g.label,
    score: LETTER_SCORE[g.label],
    units: g.units,
  }));
}

const FETCHERS: Record<ExternalSourceId, () => Promise<ExternalComp[]>> = {
  opgg: fetchOpgg,
  metatft: fetchMetatft,
  tftacademy: fetchTftAcademy,
  lolchess: fetchLolchess,
  tftactics: fetchTftactics,
  blitz: fetchBlitz,
  tencent: fetchTencent,
  tftflow: fetchTftFlow,
  tftcoach: fetchTftCoach,
  tacticstools: fetchTacticsTools,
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
