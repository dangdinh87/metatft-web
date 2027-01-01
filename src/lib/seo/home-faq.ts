/**
 * Data-driven FAQ for the tier-list home page. One source for both the server-rendered HTML /
 * FAQPage JSON-LD (page-seo.ts) and the visible FAQ section in the app (HomeFaq.tsx), so the
 * structured data always matches what users see.
 */
import { augmentById, champById, itemById, tftData } from '../../data/gameData';
import type { EntityStatRow, MetaComp } from '../../types/tft';
import type { SiteLang } from './site-config';

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface HomeFaqContext {
  lang: SiteLang;
  comps: MetaComp[];
  patch: string;
  /** Ranked matches behind the stats (the analysed window), when known */
  matchesSampled?: number;
  /** Days the analysed window covers; null/undefined = whole set */
  windowDays?: number | null;
  /** windowDays is the tier list's recency-weighted window */
  weightedWindow?: boolean;
  /** Ladder players the crawler follows */
  ladderPlayers?: number;
  /** Server the numbers come from ('GLOBAL' = every server), when known */
  region?: string;
  /** ISO time of the latest sync, when known */
  lastSyncAt?: string | null;
  /** Next set shown on /pbe, when one exists */
  pbeSet?: number | null;
  /** Precomputed entity stats (same window as the comps) for the champion / item / augment answers */
  units?: EntityStatRow[];
  items?: EntityStatRow[];
  augments?: EntityStatRow[];
  /** The page language's translation of an English phrase (neither VI nor EN); missing → English */
  phrases?: (en: string) => string | undefined;
  /** Names in the page language where the data still holds English ones (the Worker) */
  compName?: (c: MetaComp) => string;
  entityName?: (e: { apiName?: string; name: string; nameEn?: string }) => string;
}

/** An entity needs this many boards before it can be named "best" */
const MIN_ENTITY_GAMES = 40;
const MIN_COMP_GAMES = 20;

// S+ (daily consensus pick) ranks first: without it S+ comps sorted after D in the FAQ, home lead and llms.txt
const TIER_ORDER: Record<string, number> = { 'S+': -1, S: 0, A: 1, B: 2, C: 3, D: 4 };

/**
 * True while the numbers are still the bundled PBE preview: a provisional set before its first synced
 * ranked games. Same test as the Dataset JSON-LD (page-seo.ts datasetJsonLd).
 */
export function isPbePreview(matchesSampled: number | null | undefined): boolean {
  return Boolean(tftData.provisional) && !((matchesSampled ?? 0) > 0);
}

/** Tier list order: trusted comps first, then tier, then average placement. */
/** Tier-list order, keeping only comps with enough games to quote as "the strongest". */
export function trustedComps(comps: MetaComp[]): MetaComp[] {
  return rankComps(comps).filter((c) => !c.lowSample && (c.gamesSampled == null || c.gamesSampled >= MIN_COMP_GAMES));
}

export function rankComps(comps: MetaComp[]): MetaComp[] {
  return [...comps].sort(
    (a, b) =>
      (a.lowSample ? 1 : 0) - (b.lowSample ? 1 : 0) ||
      (TIER_ORDER[a.tier] ?? 9) - (TIER_ORDER[b.tier] ?? 9) ||
      a.avgPlace - b.avgPlace
  );
}

export function formatSyncTime(iso: string | null | undefined, lang: SiteLang): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : lang === 'vi' ? 'vi-VN' : lang, {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

/** Minutes between crawl ticks (the wrangler.jsonc cron runs every 10 minutes): how often new ranked games come in. */
export const CRAWL_INTERVAL_MINUTES = 10;

/**
 * The headline numbers' half-life (HALF_LIFE_DAYS in src/lib/stats/comp-day-aggregates.ts, not imported:
 * this module ships to the browser), quoted in the sample sentence of the weighted window.
 */
const WEIGHT_HALF_LIFE_DAYS = 1;

/**
 * "Based on 127,310 ranked matches from the last 7 days": the total sample behind the numbers, the
 * easiest trust signal for readers and answer engines (SEO audit 10/12/2026). Per-comp, per-entity
 * and per-player counts stay private. '' when the count is unknown or zero (PBE preview): never a guess.
 */
export function sampleSentence(
  lang: 'vi' | 'en',
  matchesSampled: number | null | undefined,
  windowDays?: number | null,
  region?: string,
  /** The tier list's recency-weighted window (the sentence says newer games count for more) */
  weighted = false
): string {
  if (!matchesSampled || matchesSampled <= 0) return '';
  const n = new Intl.NumberFormat(lang === 'vi' ? 'vi-VN' : 'en-US').format(matchesSampled);
  const days = windowDays && windowDays > 0 ? windowDays : null;
  // The recency-weighted window (audit P2-3): say that newer games count for more. Passed in, not read off
  // the day count: since 12/12/2026 the weighted window and the board sample are both 7 days
  if (lang === 'vi') {
    const where = region ? (region === 'GLOBAL' ? ' trên mọi máy chủ' : ` ở máy chủ ${region}`) : '';
    const weight = weighted
      ? `, trận mới được tính nặng hơn (trọng số giảm một nửa sau mỗi ${WEIGHT_HALF_LIFE_DAYS === 1 ? 'ngày' : `${String(WEIGHT_HALF_LIFE_DAYS).replace('.', ',')} ngày`}, trận trước bản cân bằng gần nhất chỉ tính 1/4)`
      : '';
    return `Dựa trên ${n} trận xếp hạng${where}${days ? ` trong ${days} ngày gần nhất` : ''}${weight}.`;
  }
  const where = region ? (region === 'GLOBAL' ? ' across all servers' : ` on the ${region} server`) : '';
  const weight = weighted
    ? `, newer games counting for more (the weight halves every ${WEIGHT_HALF_LIFE_DAYS === 1 ? 'day' : `${WEIGHT_HALF_LIFE_DAYS} days`}, and games before the latest balance mid-patch count for a quarter)`
    : '';
  return `Based on ${n} ranked matches${where}${days ? ` from the last ${days} days` : ''}${weight}.`;
}


/**
 * Champions a "best champion" answer may name. 7-cost units (Rakan, Sona, Baron Nashor) and every
 * unlock-only unit reach the board only once their unlock condition is met, mostly by boards that are
 * already winning, so their average placement says more about the condition than the unit (audit P2-25).
 */
export function isShopChampion(id: string): boolean {
  const c = champById.get(id);
  return Boolean(c && !c.isSummon && c.cost < 7 && !c.unlockCondition);
}

/** Best-placing entities with a real sample, best first */
function bestEntities(
  rows: EntityStatRow[] | undefined,
  count: number,
  keep: (r: EntityStatRow) => boolean = () => true
): EntityStatRow[] {
  return (rows ?? [])
    .filter((r) => r.games >= MIN_ENTITY_GAMES && keep(r))
    .sort((a, b) => a.avgPlace - b.avgPlace)
    .slice(0, count);
}

/** One phrase in the page's language; `{placeholders}` filled from `params` (same contract as tx() in i18n/tx.ts) */
type Say = (en: string, vi: string, params?: Record<string, string | number>) => string;

/**
 * The questions and answers in the page's language. The sentences are `tx(en, vi)` calls, so the phrase collector
 * (scripts/extract-tx-phrases.mjs) finds them: the browser passes the app's tx(), the Worker reads the same
 * translations from src/data/i18n/home-faq.json (written by that script's --faq mode, checked by test:phrasebook).
 */
export function buildHomeFaq(ctx: HomeFaqContext): FaqEntry[] {
  const vi = ctx.lang === 'vi';
  const tx: Say = (enText, viText, params = {}) => {
    const text = vi ? viText : ctx.lang === 'en' ? enText : ctx.phrases?.(enText) ?? enText;
    return text.replace(/\{(\w+)\}/g, (match, key: string) => (params[key] === undefined ? match : String(params[key])));
  };
  const nameOf = (e: { apiName?: string; name: string; nameEn?: string } | undefined, id: string) =>
    (e && (ctx.entityName?.(e) ?? (vi ? e.name : e.nameEn || e.name))) || id;
  const name = (c: MetaComp) => ctx.compName?.(c) ?? (vi ? c.name : c.nameEn || c.name);
  // Labelled, no "#" before the average placement (DESIGN.md: "TB 3.89")
  const avg = (n: number) => tx('avg {n}', 'TB {n}', { n: n.toFixed(2) });
  const pct = (n: number) => `${n.toFixed(1)}%`;

  const time = formatSyncTime(ctx.lastSyncAt, ctx.lang);
  const trusted = trustedComps(ctx.comps);
  const [c1, c2, c3] = trusted;
  const patch = ctx.patch;

  // Only the total match count of the window is public (sampleSentence); player counts and thresholds are not
  const preview = isPbePreview(ctx.matchesSampled);

  const faq: FaqEntry[] = [];

  if (c1) {
    const compLine = (c: MetaComp) => `${name(c)} (${avg(c.avgPlace)}, Top 4 ${pct(c.top4Rate)})`;
    const others = [c2, c3].filter((c): c is MetaComp => Boolean(c)).map(compLine);
    const first = { comp: compLine(c1), tier: c1.tier, win: pct(c1.winRate) };
    faq.push({
      question: tx('What is the strongest TFT comp on MetaTFT.cc for patch {patch} today?', 'Đội hình nào mạnh nhất ĐTCL bản {patch} hôm nay trên MetaTFT.cc?', { patch }),
      answer: [
        preview
          ? tx('In the PBE preview numbers, {comp} leads at tier {tier}, winning {win} of its games.', 'Theo số liệu xem trước từ PBE, {comp} đang dẫn đầu với bậc {tier}, tỉ lệ về nhất {win}.', first)
          : tx('In recent ranked games, {comp} leads at tier {tier}, winning {win} of its games.', 'Theo các trận xếp hạng gần đây, {comp} đang dẫn đầu với bậc {tier}, tỉ lệ về nhất {win}.', first),
        ...(others.length === 2 ? [tx('Next are {a} and {b}.', 'Tiếp theo là {a} và {b}.', { a: others[0], b: others[1] })] : []),
        ...(others.length === 1 ? [tx('Next are {a}.', 'Tiếp theo là {a}.', { a: others[0] })] : []),
      ].join(' '),
    });
  }

  // Most played comp — what you will run into most in a VN lobby
  const popular = [...trusted].sort((a, b) => b.pickRate - a.pickRate)[0];
  if (popular && popular.pickRate > 0) {
    const params = { comp: name(popular), pick: pct(popular.pickRate), avg: avg(popular.avgPlace), tier: popular.tier };
    faq.push({
      question: preview
        ? tx('Which comp is played the most right now?', 'Đội hình nào đang được chơi nhiều nhất hiện nay?')
        : tx('Which comp is played the most in ranked right now?', 'Đội hình nào đang được chơi nhiều nhất hiện nay?'),
      answer: preview
        ? tx(
            '{comp} shows up on {pick} of PBE preview boards ({avg}, tier {tier}). Expect it to be contested; if two players in your lobby already go for it, pivot to another top comp.',
            '{comp} xuất hiện ở {pick} số bàn cờ PBE ({avg}, bậc {tier}). Đội hình này dễ bị tranh tướng; nếu sảnh đã có 2 người theo thì nên chuyển sang đội hình mạnh khác.',
            params
          )
        : tx(
            '{comp} shows up on {pick} of ranked boards ({avg}, tier {tier}). Expect it to be contested; if two players in your lobby already go for it, pivot to another top comp.',
            '{comp} xuất hiện ở {pick} số bàn cờ xếp hạng ({avg}, bậc {tier}). Đội hình này dễ bị tranh tướng; nếu sảnh đã có 2 người theo thì nên chuyển sang đội hình mạnh khác.',
            params
          ),
    });
  }

  const topUnits = bestEntities(ctx.units, 3, (r) => isShopChampion(r.id));
  if (topUnits.length) {
    const list = topUnits.map((r) => `${nameOf(champById.get(r.id), r.id)} (${avg(r.avgPlace)}, Top 4 ${pct(r.top4Rate)})`).join(', ');
    faq.push({
      question: tx('Which TFT champions perform best in patch {patch}?', 'Tướng nào mạnh nhất ĐTCL bản {patch}?', { patch }),
      answer: tx(
        'Among champions bought from the shop (unlockable champions left out), by average placement of the boards fielding them: {list}. Open the Champions tab for items, star levels and best pairings per champion.',
        'Trong các tướng mua ở cửa hàng (không tính tướng mở khóa), xếp theo hạng trung bình của các bàn cờ có tướng đó: {list}. Xem tab Tướng để biết trang bị, cấp sao và tướng đi kèm tốt nhất.',
        { list }
      ),
    });
  }

  const topItems = bestEntities(ctx.items, 3, (r) => {
    const it = itemById.get(r.id);
    return Boolean(it && it.category !== 'component');
  });
  if (topItems.length) {
    const list = topItems.map((r) => `${nameOf(itemById.get(r.id), r.id)} (${avg(r.avgPlace)})`).join(', ');
    faq.push({
      question: tx('What are the best items in TFT patch {patch}?', 'Trang bị nào mạnh nhất ĐTCL bản {patch}?', { patch }),
      answer: tx(
        "Completed items with the best average placement in ranked games: {list}. The best item always depends on the carry, so check each comp's item table for its BiS combos.",
        'Các trang bị hoàn chỉnh có hạng trung bình tốt nhất ở các trận xếp hạng: {list}. Trang bị tốt nhất còn tùy tướng chủ lực, nên xem bảng trang bị của từng đội hình để biết bộ đồ hợp nhất.',
        { list }
      ),
    });
  }

  const topAugs = bestEntities(ctx.augments, 3);
  if (topAugs.length) {
    const list = topAugs.map((r) => `${nameOf(augmentById.get(r.id), r.id)} (${avg(r.avgPlace)})`).join(', ');
    faq.push({
      question: tx('Which augments are strongest in TFT patch {patch}?', 'Lõi nâng cấp nào mạnh nhất ĐTCL bản {patch}?', { patch }),
      answer: tx(
        'Highest-placing augments right now: {list}. Augment strength swings with the comp you are playing, so compare them inside the Augments tab.',
        'Các lõi có hạng trung bình tốt nhất hiện tại: {list}. Sức mạnh của lõi phụ thuộc đội hình bạn chơi, hãy so sánh trong tab Lõi nâng cấp.',
        { list }
      ),
    });
  }

  const set = tftData.setNumber;
  const n = CRAWL_INTERVAL_MINUTES;
  const dataQuestion = tx('Where does MetaTFT.cc get its data and how are tiers decided?', 'MetaTFT.cc lấy dữ liệu ở đâu và xếp hạng đội hình thế nào?');
  if (preview) {
    faq.push({
      question: dataQuestion,
      answer: tx(
        'Until Set {set} ranked games come in, the tier list shows preview numbers from the PBE test server. Then every {n} minutes we pull ranked games of every rank, Iron to Challenger, from the Riot Games API. Tiers rank comps on average placement adjusted for how often they are played.',
        'Cho tới khi có trận xếp hạng Mùa {set}, tier list dùng số liệu xem trước từ máy chủ thử nghiệm (PBE). Sau đó, cứ {n} phút hệ thống lấy trận xếp hạng mọi rank, từ Sắt đến Thách Đấu, từ Riot Games API. Bậc đội hình dựa trên hạng trung bình có hiệu chỉnh theo độ phổ biến.',
        { set, n }
      ),
    });
  } else {
    // The other languages get the same facts in two plain sentences: server or all servers, then the weighting
    const count = { n: new Intl.NumberFormat(ctx.lang).format(ctx.matchesSampled ?? 0), days: ctx.windowDays ?? 0, region: ctx.region ?? '' };
    const sample =
      vi || ctx.lang === 'en'
        ? sampleSentence(vi ? 'vi' : 'en', ctx.matchesSampled, ctx.windowDays, ctx.region, ctx.weightedWindow)
        : count.days > 0 && ctx.region
          ? ctx.region === 'GLOBAL'
            ? tx('Based on {n} ranked matches across all servers from the last {days} days.', 'Dựa trên {n} trận xếp hạng trên mọi máy chủ trong {days} ngày gần nhất.', count)
            : tx('Based on {n} ranked matches on the {region} server from the last {days} days.', 'Dựa trên {n} trận xếp hạng ở máy chủ {region} trong {days} ngày gần nhất.', count)
          : '';
    faq.push({
      question: dataQuestion,
      answer: [
        time
          ? tx(
              'Every {n} minutes we pull ranked games from the Riot Games API for players of every rank, from Iron to Challenger; the latest update was at {time} (Vietnam time).',
              'Cứ {n} phút, hệ thống lấy trận xếp hạng từ Riot Games API của người chơi mọi rank, từ Sắt đến Thách Đấu; lần cập nhật gần nhất lúc {time} (giờ Việt Nam).',
              { n, time }
            )
          : tx(
              'Every {n} minutes we pull ranked games from the Riot Games API for players of every rank, from Iron to Challenger.',
              'Cứ {n} phút, hệ thống lấy trận xếp hạng từ Riot Games API của người chơi mọi rank, từ Sắt đến Thách Đấu.',
              { n }
            ),
        ...(sample ? [sample] : []),
        tx(
          'Only Ranked TFT games of the current set count (no Normal or Hyper Roll). The tier list counts Gold to Challenger by default; tick ranks in the rank selector to see others, from every rank down to Challenger only. Tiers rank comps on average placement adjusted for how often they are played, so a comp needs consistent results, not a lucky streak, to reach S.',
          'Chỉ tính trận Xếp hạng của mùa hiện tại (không tính Thường hay Siêu Tốc). Tier list mặc định tính từ Vàng đến Thách Đấu; tích chọn rank để xem mức khác, từ mọi rank đến chỉ Thách Đấu. Bậc đội hình dựa trên hạng trung bình có hiệu chỉnh theo độ phổ biến, nên đội hình phải ổn định chứ không chỉ vài ván may mắn mới lên được bậc S.'
        ),
      ].join(' '),
    });
  }

  if (ctx.pbeSet) {
    faq.push({
      question: tx('Where can I see TFT Set {set} PBE comps?', 'Cách xem đội hình PBE Mùa {set}?', { set: ctx.pbeSet }),
      answer: tx(
        'Open metatft.cc/pbe for Set {set} PBE comps, champions and traits. PBE data is provisional and may change before the set goes live.',
        'Mở trang metatft.cc/pbe để xem đội hình, tướng và tộc hệ Mùa {set} trên PBE. Dữ liệu PBE là tạm thời và có thể thay đổi trước khi mùa mới ra mắt.',
        { set: ctx.pbeSet }
      ),
    });
  }

  faq.push({
    question: tx('Is MetaTFT.cc an official Riot Games site?', 'MetaTFT.cc có phải trang chính thức của Riot Games không?'),
    answer: tx(
      'No. MetaTFT.cc is an independent TFT stats site built on public Riot Games API data. It is not endorsed by Riot Games.',
      'Không. MetaTFT.cc là trang thống kê ĐTCL độc lập, dùng dữ liệu công khai từ Riot Games API. MetaTFT.cc không được Riot Games bảo trợ.'
    ),
  });

  return faq;
}
