import { defaultBoardUnits } from '../../components/comps/comp-default-board';
import { compNamedUnits } from '../../components/comps/comp-lineup';
import { calculateSynergies, tftData } from '../../data/gameData';
import { META_COMPS, OFFBEAT_COMPS } from '../../data/metaComps';
import type { BoardUnit, MetaComp, TierRank } from '../../types/tft';
import { decodeBoardState, decodeRiotTeamCode } from '../../utils/boardCodec';
import { localizeCompEnglishFields } from '../clustering/meta-engine';
import { rerollEndLevel } from '../reroll-end-level';
import { SITE_ENTITY_NAME, langFromPathname } from '../seo/site-config';
import { orderTraits } from '../trait-order';
import { buildCardPath, compCardPath } from './share-card-url';
import { cardCanDraw, drawShareCard, loadCardFonts, type ShareCard, type SiteFileLoader } from './share-card';
import { CARD_WIDTH } from './share-card-layout';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export interface OgCardParams {
  compId?: string;
  build?: string;
  title?: string;
  subtitle?: string;
  tier?: string;
  region?: string;
  patch?: string;
  lang?: 'vi' | 'en';
  format?: 'png' | 'svg';
  compsPool?: MetaComp[];
}

/** Placement numbers shown on a card. Only present when ranked boards back them. */
interface OgStats {
  avgPlace: number;
  top4Rate: number;
  winRate: number;
}

interface ResolvedOgModel {
  title: string;
  subtitle: string;
  /** Null on a board of the visitor's own that was given no grade */
  tier: TierRank | null;
  /** Null when the comp has no observed sample (or the card is a custom build): the card shows no numbers */
  stats: OgStats | null;
  playstyle: string | null;
  region: string;
  patch: string;
  lang: 'vi' | 'en';
  /** The board the site opens the comp on (comp-default-board.ts), so the card and the row show the same units */
  units: BoardUnit[];
  /** The champion the comp is named after */
  carryId?: string;
}

/**
 * A comp's numbers go on a share card only when ranked boards back them. Hand-authored comps with no
 * boards carry placeholder values that must never be presented as observed.
 */
function observedOgStats(comp: MetaComp): OgStats | null {
  if ((comp.gamesSampled ?? 0) <= 0 || comp.lowSample) return null;
  return { avgPlace: comp.avgPlace, top4Rate: comp.top4Rate, winRate: comp.winRate };
}

/** Patch number shown on cards when none is passed, taken from the active dataset label. */
const DEFAULT_OG_PATCH = tftData.patchLabel.match(/\d+\.\d+/)?.[0] ?? `${tftData.setNumber}.1`;

/**
 * Share links put free text on a branded card and in the page preview (`?title=`, audit P3-3). It is kept
 * only on the card of a board the link really carries (a valid `build`), cleaned of control characters and
 * cut to OG_TITLE_MAX characters: `/?comp=x&title=<anything, any length>` was a ready-made phishing preview.
 */
export const OG_TITLE_MAX = 60;
/** Longest `build` read: a 12-unit board with three items each encodes to ~1,200 characters */
export const OG_BUILD_MAX = 2048;
const OG_COMP_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const OG_TIERS: readonly TierRank[] = ['S+', 'S', 'A', 'B', 'C', 'D'];

/** Units of a share link's `build` (board code or Riot Team Planner code); [] when it is not a valid board. */
function decodeShareBuild(build: string | null | undefined): BoardUnit[] {
  if (!build || build.length > OG_BUILD_MAX) return [];
  const board = decodeBoardState(build);
  return board.length > 0 ? board : decodeRiotTeamCode(build);
}

/** Control, zero-width and bidi-override characters: they hide or reorder text in a link preview */
function isHiddenChar(cp: number): boolean {
  return cp < 0x20 || (cp >= 0x7f && cp <= 0x9f) || (cp >= 0x200b && cp <= 0x200f) || (cp >= 0x2028 && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
}

function cleanOgTitle(title: string | null | undefined): string | undefined {
  const clean = Array.from(String(title ?? ''), (ch) => (isHiddenChar(ch.codePointAt(0) ?? 0) ? ' ' : ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  // By code point, so a cut never splits an emoji or a surrogate pair
  return clean ? Array.from(clean).slice(0, OG_TITLE_MAX).join('').trim() : undefined;
}

/** A tier letter the card can draw, else undefined (the comp's own tier is used). */
export function acceptedOgTier(tier: string | null | undefined): TierRank | undefined {
  const up = String(tier ?? '').trim().toUpperCase();
  return (OG_TIERS as readonly string[]).includes(up) ? (up as TierRank) : undefined;
}

/**
 * The share parameters a card or a share page actually uses, normalized: a malformed comp id, a build that
 * is not a board and a title without a valid build are dropped. Edge cache keys are built from this, so
 * junk variants of a link render (and are stored) once.
 */
export function normalizeOgShareParams(raw: {
  compId?: string | null;
  build?: string | null;
  title?: string | null;
}): { compId?: string; build?: string; title?: string } {
  const compId = String(raw.compId ?? '').trim();
  const build = String(raw.build ?? '').trim();
  const validBuild = decodeShareBuild(build).length > 0;
  const title = validBuild ? cleanOgTitle(raw.title) : undefined;
  return {
    ...(OG_COMP_ID_RE.test(compId) ? { compId } : {}),
    ...(validBuild ? { build } : {}),
    ...(title ? { title } : {}),
  };
}

/** The comp a share link names: live, bundled, or a bài dị row (/bai-di?comp=baidi-…). */
export function findShareComp(compId: string | undefined, pool: readonly MetaComp[]): MetaComp | undefined {
  if (!compId) return undefined;
  const byId = (c: MetaComp) => c.id === compId;
  return pool.find(byId) ?? META_COMPS.find(byId) ?? OFFBEAT_COMPS.find(byId);
}

/** The playstyle in the words of the site's badge (comp-badges.tsx), for a card that has no active UI language. */
function cardPlaystyle(comp: MetaComp, lang: 'vi' | 'en'): string | null {
  const style = comp.playstyle;
  if (!style) return null;
  if (style === 'Standard') return lang === 'vi' ? 'Tiêu chuẩn' : style;
  if (!style.startsWith('Slow Roll ')) return style;
  const level = style.slice('Slow Roll '.length);
  const end = rerollEndLevel(style, comp.levelBoards);
  // The badge's arrow is not in the card's fonts
  if (end) return lang === 'vi' ? `Cấp ${level} đến ${end}` : `Lv ${level} to ${end}`;
  return lang === 'vi' ? `Cấp ${level}` : `Lv ${level} reroll`;
}

function compCardFields(
  comp: MetaComp,
  lang: 'vi' | 'en',
  tier: TierRank | undefined
): Pick<ResolvedOgModel, 'tier' | 'stats' | 'playstyle' | 'units' | 'carryId'> {
  return {
    // A "bài dị" is not on the tier list: its `tier` is a placeholder
    tier: comp.offbeat ? null : (tier ?? comp.tier),
    stats: observedOgStats(comp),
    playstyle: comp.offbeat ? (lang === 'vi' ? 'Bài dị' : 'Off-meta') : cardPlaystyle(comp, lang),
    units: defaultBoardUnits(comp),
    carryId: compNamedUnits(comp)[0],
  };
}

export function resolveOgCardModel(params: OgCardParams): ResolvedOgModel {
  const lang = params.lang === 'en' ? 'en' : 'vi';
  const region = (params.region || 'VN2').toUpperCase();
  const patch = params.patch || DEFAULT_OG_PATCH;
  const pool = params.compsPool && params.compsPool.length > 0 ? params.compsPool : META_COMPS;
  const decoded = decodeShareBuild(params.build);
  // Free text only rides on a card for a real board (P3-3); every other card names the comp itself
  const freeTitle = decoded.length > 0 ? cleanOgTitle(params.title) : undefined;
  // A translated name the card has no letters for (Japanese, Thai…) would be drawn as gaps
  const customTitle = freeTitle && cardCanDraw(freeTitle) ? freeTitle : undefined;
  const tier = acceptedOgTier(params.tier);

  if (params.compId) {
    const hit = findShareComp(params.compId, pool);
    if (hit) {
      const en = localizeCompEnglishFields(hit);
      return {
        title: customTitle || (lang === 'en' ? en.nameEn : hit.name),
        subtitle: params.subtitle || (lang === 'en' ? en.subtitleEn : hit.subtitle),
        region,
        patch,
        lang,
        ...compCardFields(hit, lang, tier),
      };
    }
  }

  if (params.build) {
    if (decoded.length > 0) {
      const syns = orderTraits(calculateSynergies(decoded)).filter((s) => s.style > 0);
      const traitLine = syns
        .slice(0, 3)
        .map((s) => `${s.count} ${lang === 'en' ? s.trait.nameEn || s.trait.name : s.trait.name}`)
        .join(' • ');
      return {
        title:
          customTitle ||
          (lang === 'en'
            ? `My Set ${tftData.setNumber} board`
            : `Đội hình tự xếp Mùa ${tftData.setNumber}`),
        subtitle:
          params.subtitle ||
          traitLine ||
          (lang === 'en'
            ? `MetaTFT Team Builder • Set ${tftData.setNumber}`
            : `Công Cụ Xếp Bài MetaTFT • Mùa ${tftData.setNumber}`),
        tier: tier ?? null,
        // A custom build has no ranked sample of its own
        stats: null,
        playstyle: null,
        region,
        patch,
        lang,
        units: decoded,
      };
    }
  }

  const fallbackComp = pool[0] || META_COMPS[0];
  const en = localizeCompEnglishFields(fallbackComp);
  return {
    title: customTitle || (lang === 'en' ? en.nameEn : fallbackComp.name),
    subtitle:
      params.subtitle ||
      (lang === 'en'
        ? `${en.subtitleEn} • Set ${tftData.setNumber} Challenger Meta`
        : `${fallbackComp.subtitle} • Phân Tích Meta Thách Đấu Mùa ${tftData.setNumber}`),
    region,
    patch,
    lang,
    ...compCardFields(fallbackComp, lang, tier),
  };
}

const SERVER_NAMES: Record<string, { vi: string; en: string }> = {
  GLOBAL: { vi: 'Toàn cầu', en: 'All servers' },
  VN2: { vi: 'Máy chủ Việt Nam', en: 'Vietnam server' },
  KR: { vi: 'Máy chủ Hàn Quốc', en: 'Korea server' },
  NA1: { vi: 'Máy chủ Bắc Mỹ', en: 'North America server' },
  EUW1: { vi: 'Máy chủ Tây Âu', en: 'EU West server' },
  OC1: { vi: 'Máy chủ Châu Đại Dương', en: 'Oceania server' },
  JP1: { vi: 'Máy chủ Nhật Bản', en: 'Japan server' },
};

/** What is drawn for a model. The server is named only next to numbers it measured. */
function toShareCard(model: ResolvedOgModel): ShareCard {
  const vi = model.lang === 'vi';
  const server = model.stats ? SERVER_NAMES[model.region]?.[model.lang] : undefined;
  return {
    title: model.title,
    tier: model.tier,
    playstyle: model.playstyle,
    stats: model.stats,
    context: [`${vi ? 'Bản' : 'Patch'} ${model.patch}`, server ?? `${vi ? 'Mùa' : 'Set'} ${tftData.setNumber}`].join(' · '),
    lang: model.lang,
    patch: model.patch,
    units: model.units,
    carryId: model.carryId,
  };
}

/* ==================== 4. @resvg/resvg-wasm PNG RENDERER WITH GRACEFUL SVG FALLBACK ==================== */

let wasmState: 'idle' | 'loading' | 'ready' | 'unavailable' = 'idle';
let wasmLoadPromise: Promise<boolean> | null = null;
let cachedResvgCtor: (typeof import('@resvg/resvg-wasm'))['Resvg'] | null = null;

export async function ensureResvgWasmInitialized(customWasmSource?: unknown): Promise<boolean> {
  if (wasmState === 'ready' && cachedResvgCtor) return true;
  if (wasmState === 'unavailable' && !customWasmSource) return false;
  if (wasmLoadPromise) return wasmLoadPromise;

  wasmLoadPromise = (async () => {
    try {
      const mod = await import('@resvg/resvg-wasm');
      cachedResvgCtor = mod.Resvg;

      if (customWasmSource) {
        await mod.initWasm(customWasmSource as Parameters<typeof mod.initWasm>[0]);
        wasmState = 'ready';
        return true;
      }

      // Node (dev server, tests): the package's own wasm file
      const isNode =
        typeof globalThis !== 'undefined' &&
        Boolean((globalThis as { process?: { versions?: { node?: string } } }).process?.versions?.node);
      if (isNode) {
        const fsMod = await import('node:fs');
        const pathMod = await import('node:path');
        const file = 'node_modules/@resvg/resvg-wasm/index_bg.wasm';
        // Looked up like an import: a git worktree borrows its parent folder's packages
        let dir = process.cwd();
        while (!fsMod.existsSync(pathMod.join(dir, file)) && dir !== pathMod.dirname(dir)) dir = pathMod.dirname(dir);
        const wasmPath = pathMod.join(dir, file);
        const wasmBytes = fsMod.readFileSync(wasmPath);
        await mod.initWasm(wasmBytes);
        wasmState = 'ready';
        return true;
      }

      wasmState = 'unavailable';
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/Already initialized/i.test(msg) && cachedResvgCtor) {
        wasmState = 'ready';
        return true;
      }
      wasmState = 'unavailable';
      return false;
    } finally {
      wasmLoadPromise = null;
    }
  })();

  return wasmLoadPromise;
}

const OG_REGIONS: readonly string[] = ['VN2', 'KR', 'NA1', 'EUW1', 'OC1', 'JP1'];

export function injectDynamicOgMeta(
  html: string,
  requestUrl: string,
  compsPool?: MetaComp[]
): string {
  let urlObj: URL;
  try {
    urlObj = new URL(requestUrl, 'http://127.0.0.1:5174');
  } catch {
    return html;
  }

  const rawCompId = urlObj.searchParams.get('comp') || urlObj.searchParams.get('compId') || '';
  const rawBuild = urlObj.searchParams.get('build') || '';
  if (!rawCompId && !rawBuild) {
    return html;
  }

  // Title only with a valid build, ≤ OG_TITLE_MAX characters (audit P3-3)
  const share = normalizeOgShareParams({
    compId: rawCompId,
    build: rawBuild,
    title: urlObj.searchParams.get('title'),
  });
  // A known server only: the region is printed in the description
  const rawRegion = (urlObj.searchParams.get('region') || 'VN2').trim().toUpperCase();
  const region = rawRegion === 'ALL' || rawRegion === 'GLOBAL' ? 'GLOBAL' : OG_REGIONS.includes(rawRegion) ? rawRegion : 'VN2';
  // The card speaks the page's language: VI on root URLs, English under every other prefix
  const lang = urlObj.searchParams.get('lang') === 'en' || langFromPathname(urlObj.pathname) !== 'vi' ? 'en' : 'vi';

  // A comp that is gone (or never was) keeps the page's own head. The card model falls back to the first
  // comp of the list, so /bai-di?comp=baidi-… was shared as "Ngoại Đạo Qiyana · Bậc S" (26/12/2026).
  const sharedComp = findShareComp(share.compId, compsPool ?? []);
  if (!sharedComp && !share.build) return html;

  const model = resolveOgCardModel({
    compId: share.compId,
    build: share.build,
    title: share.title,
    region,
    lang,
    compsPool,
  });

  const originPrefix =
    urlObj.origin && urlObj.origin !== 'null' && !urlObj.origin.startsWith('http://127.0.0.1')
      ? urlObj.origin
      : '';
  const cardPath = sharedComp
    ? compCardPath(sharedComp.id, region, lang)
    : buildCardPath(share.build as string, share.title, lang);
  const ogImageUrl = `${originPrefix}${cardPath}`;

  // Numbers only for comps with an observed sample; the rest is shared with the title and lineup alone
  const st = model.stats;
  const fullTitle = st
    ? lang === 'en'
      ? `${model.title} · ${model.tier} Tier · Avg ${st.avgPlace.toFixed(2)} · ${SITE_ENTITY_NAME}`
      : `${model.title} · Bậc ${model.tier} · TB ${st.avgPlace.toFixed(2)} · ${SITE_ENTITY_NAME}`
    : `${model.title} · ${SITE_ENTITY_NAME}`;
  // <title> carries no live number: the average moves every rebuild, and analytics counted one page as
  // 357 different ones in a week (GA4, 19–25/12/2026). The link card keeps the numbers.
  const pageTitle = `${model.title} | ${SITE_ENTITY_NAME}`;
  const where = `${model.region} Patch ${model.patch}`;
  const fullDesc = st
    ? lang === 'en'
      ? `${model.subtitle} • Avg place ${st.avgPlace.toFixed(2)} • Top 4 ${st.top4Rate.toFixed(
          1
        )}% • Win ${st.winRate.toFixed(1)}% (${where})`
      : `${model.subtitle} • Hạng TB ${st.avgPlace.toFixed(2)} • Top 4 ${st.top4Rate.toFixed(
          1
        )}% • Top 1 ${st.winRate.toFixed(1)}% (${where})`
    : `${(lang === 'en' ? sharedComp?.offbeat?.hookEn : sharedComp?.offbeat?.hook) ?? model.subtitle} (${where})`;

  const safeTitle = escapeXml(fullTitle);
  const safeDesc = escapeXml(fullDesc);
  const safeImg = escapeXml(ogImageUrl);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeXml(pageTitle)}</title>`)
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"[\s\S]*?\/>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
}

/** The site's own files from the public folder (dev server, tests); the Worker passes its static assets instead. */
const readPublicFile: SiteFileLoader = async (path) => {
  const [fs, nodePath] = await Promise.all([import('node:fs'), import('node:path')]);
  try {
    return new Uint8Array(fs.readFileSync(nodePath.join(process.cwd(), 'public', path)));
  } catch {
    return null;
  }
};

/**
 * The share card of a comp or a board. A PNG that cannot be drawn throws: link previews then fall back to the
 * site's static image, and nothing half-drawn is cached for a day.
 */
export async function renderOgCard(
  params: OgCardParams,
  options?: { wasmSource?: unknown; readFile?: SiteFileLoader }
): Promise<{ body: Uint8Array; contentType: 'image/png' | 'image/svg+xml; charset=utf-8' }> {
  const readFile = options?.readFile ?? readPublicFile;
  const svg = await drawShareCard(toShareCard(resolveOgCardModel(params)), readFile);
  if (params.format === 'svg') return { body: new TextEncoder().encode(svg), contentType: 'image/svg+xml; charset=utf-8' };

  const [ready, fontBuffers] = await Promise.all([ensureResvgWasmInitialized(options?.wasmSource), loadCardFonts(readFile)]);
  if (!ready || !cachedResvgCtor) throw new Error('Share card renderer unavailable');
  const resvg = new cachedResvgCtor(svg, {
    fitTo: { mode: 'width', value: CARD_WIDTH },
    font: { fontBuffers, loadSystemFonts: false, defaultFontFamily: 'Card Text' },
  });
  try {
    const rendered = resvg.render();
    const body = rendered.asPng();
    rendered.free();
    return { body, contentType: 'image/png' };
  } finally {
    resvg.free();
  }
}
