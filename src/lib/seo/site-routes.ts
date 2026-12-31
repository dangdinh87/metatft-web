/**
 * Path-based routing shared by the browser app, the Cloudflare Worker and the Vite dev server.
 * Paths are English for every language; only the locale prefix changes.
 *
 *   /                       comps tier list (vi)     /en, /ko, /ja, /zh-tw, /th, /id, /pt-br, /es
 *   /stats                  stats explorer           /en/stats
 *   /team-builder           team builder             /en/team-builder
 *   /players                player lookup            /en/players
 *   /leaderboards           Challenger ladder        /en/leaderboards
 *   /database               database                 /en/database
 *   /cheat-sheet            odds, XP, gold, recipes  /en/cheat-sheet
 *   /tao-tac                artifact tier list       /en/artifacts
 *   /anh-sang               radiant item tier list   /en/radiant-items
 *   /tools                  tools                    /en/tools
 *   /roll-academy           roll training            /en/roll-academy
 *   /emblem-lab             emblem team planner      /en/emblem-lab
 *   /comps/{compId}         comp detail              /en/comps/{compId}
 *   /champions/{slug}       champion detail          /en/champions/{slug}
 *   /items/{slug}           item detail              /en/items/{slug}
 *   /traits/{slug}          trait detail             /en/traits/{slug}
 *   /augments/{slug}        augment detail           /en/augments/{slug}
 *   /news                   articles list            /en/news (articles are Vietnamese)
 *   /news/{slug}            article                  /en/news/{slug}
 *   /set-19                 Set 19 launch landing    /en/set-19 (alias /mua-19 → 301)
 *
 * Entity slugs come from the English name. Old Vietnamese segments (/thong-ke, /tuong/…) still
 * parse so earlier links keep working; the app rewrites them to the English path.
 * Region / rank filters and builder share codes stay in the query string.
 */
import type { PageTab } from '../../components/Navbar';
import type { DetailEntityKind, DetailRoute } from '../../components/details/detailTypes';
import { ACTIVE_SET } from '../../data/set-registry';
import { entityIdFromSlug, entitySlugFromId, entitySlugFromLooseSlug } from './entity-slugs';
import retiredEntitySlugs from '../../data/retired-entity-slugs.json';
import retiredCompIds from '../../data/retired-comp-ids.json';
import { COMP_ID_SOURCE } from '../comp-id-pattern';
import { ARTICLE_SLUG_PATTERN } from '../../content/articles/articles-index';
import { LANG_PATH_PREFIX, SITE_LANGS, isSiteLang, type SiteLang } from './site-config';

/** A player profile: region code ("VN2") + Riot ID ("Name#TAG"). */
export interface PlayerRef {
  region: string;
  riotId: string;
}

export interface SiteRoute {
  lang: SiteLang;
  tab: PageTab;
  detail: DetailRoute | null;
  /** /players/{region}/{name-tag} profile page (tab is 'players') */
  player?: PlayerRef | null;
  /** /champions, /items, /traits, /augments list pages (tab is 'database') */
  hub?: EntityHub | null;
  /** /pbe: next-set (PBE) tier list hub (tab is 'comps') */
  pbe?: boolean;
  /** /leaderboards: live Challenger ladder per server (tab is 'players') */
  leaderboard?: boolean;
  /** /legal: privacy, terms, data sources, contact (rendered instead of the tab content) */
  legal?: boolean;
  /** /faq: frequently asked questions with live tier-list numbers (rendered instead of the tab content) */
  faq?: boolean;
  /** /lien-he (VI) or /{lang}/contact: contact channels, community links, support (rendered instead of the tab content) */
  contact?: boolean;
  /** /news (slug null) and /news/{slug}: site articles (rendered instead of the tab content) */
  news?: { slug: string | null } | null;
  /** /set-19: Set 19 launch landing page (unlock tracker, bands; tab is 'comps') */
  set19?: boolean;
  /** /bai-di (VI) or /{lang}/offbeat-comps: hand-picked off-meta comps with our guide videos (tab is 'comps') */
  offbeat?: boolean;
}

/**
 * Entity list pages, each a sub-tab of the database page (/artifacts and /radiant-items: tier lists of the two item
 * groups a round offers; /cheat-sheet: odds, XP, gold, recipes on one screen; /universe: tacticians, arenas, booms, portals, game modes).
 */
export type EntityHub = 'champions' | 'items' | 'traits' | 'augments' | 'artifacts' | 'radiant-items' | 'cheat-sheet' | 'universe';
export const ENTITY_HUBS: readonly EntityHub[] = ['champions', 'items', 'traits', 'augments', 'artifacts', 'radiant-items', 'cheat-sheet', 'universe'];

/** Vietnamese addresses a video can say out loud; both spellings parse in every locale (like /lien-he, /bai-di) */
const VI_HUB_SEGMENTS: Partial<Record<EntityHub, string>> = { artifacts: 'tao-tac', 'radiant-items': 'anh-sang' };

function hubFromSegment(segment: string): EntityHub | undefined {
  return ENTITY_HUBS.find((hub) => hub === segment || VI_HUB_SEGMENTS[hub] === segment);
}

const hubSegment = (hub: EntityHub, lang: SiteLang): string => (lang === 'vi' && VI_HUB_SEGMENTS[hub]) || hub;

const REGION_SEGMENT = /^[a-z]{2,4}\d?$/;
const TAG_LINE = /^[\p{L}\p{N}]{2,8}$/u;

/** "Asta1 nè#0497" → "Asta1%20n%C3%A8-0497" (Riot game names cannot contain "-" or "#"). */
export function playerSlug(riotId: string): string | null {
  const hash = riotId.lastIndexOf('#');
  if (hash <= 0) return null;
  const name = riotId.slice(0, hash).trim();
  const tag = riotId.slice(hash + 1).trim();
  if (!name || !TAG_LINE.test(tag)) return null;
  return `${encodeURIComponent(name)}-${encodeURIComponent(tag)}`;
}

/** Decoded "Asta1 nè-0497" → "Asta1 nè#0497". */
function riotIdFromSegment(segment: string): string | null {
  const dash = segment.lastIndexOf('-');
  if (dash <= 0) return null;
  const name = segment.slice(0, dash).trim();
  const tag = segment.slice(dash + 1).trim();
  if (!name || name.length > 24 || /[#/\\<>]/.test(name) || !TAG_LINE.test(tag)) return null;
  return `${name}#${tag}`;
}

const PATH_TAB_SEGMENTS: Record<PageTab, string> = {
  comps: '',
  explorer: 'stats',
  builder: 'team-builder',
  players: 'players',
  database: 'database',
  tools: 'tools',
  rollAcademy: 'roll-academy',
  emblemLab: 'emblem-lab',
};

const PATH_DETAIL_SEGMENTS: Record<DetailEntityKind, string> = {
  comp: 'comps',
  unit: 'champions',
  item: 'items',
  trait: 'traits',
  augment: 'augments',
};

/** Same English segments for every locale (only the /{locale} prefix changes). */
const TAB_SEGMENTS = PATH_TAB_SEGMENTS;
const DETAIL_SEGMENTS = PATH_DETAIL_SEGMENTS;

/** Vietnamese segments from the first URL scheme, accepted on input only. */
const LEGACY_TAB_SEGMENTS: Record<string, PageTab> = {
  'thong-ke': 'explorer',
  'xep-doi-hinh': 'builder',
  'ky-thu': 'players',
  'du-lieu': 'database',
  'cong-cu': 'tools',
};
const LEGACY_DETAIL_SEGMENTS: Record<string, DetailEntityKind> = {
  'doi-hinh': 'comp',
  tuong: 'unit',
  'trang-bi': 'item',
  'toc-he': 'trait',
  'loi-nang-cap': 'augment',
};

/** Which tab a detail page belongs to (used for nav highlighting / breadcrumbs). */
export const DETAIL_PARENT_TAB: Record<DetailEntityKind, PageTab> = {
  comp: 'comps',
  unit: 'database',
  item: 'database',
  trait: 'database',
  augment: 'database',
};

const COMP_ID_PATTERN = new RegExp(`^${COMP_ID_SOURCE}$`);

function findKey<K extends string>(map: Record<K, string>, segment: string): K | undefined {
  return (Object.keys(map) as K[]).find((k) => map[k] === segment);
}

export { langFromPathname } from './site-config';

/**
 * Parses a URL pathname into a site route.
 * Returns null for unknown paths and unknown entity slugs (→ 404).
 * Comp ids are only format-checked here; existence is checked by the caller with live data.
 */
export function parseSitePath(rawPathname: string): SiteRoute | null {
  let pathname: string;
  try {
    pathname = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  const segments = pathname.split('/').filter(Boolean);
  let lang: SiteLang = 'vi';
  const first = segments[0]?.toLowerCase();
  if (first && first !== 'vi' && isSiteLang(first)) {
    lang = first;
    segments.shift();
  }

  if (segments.length === 0) return { lang, tab: 'comps', detail: null };

  // /privacy and /terms are common guesses; both land on /legal (canonical)
  if (segments.length === 1 && ['legal', 'privacy', 'terms'].includes(segments[0])) {
    return { lang, tab: 'comps', detail: null, legal: true };
  }
  if (segments.length === 1 && segments[0] === 'faq') {
    return { lang, tab: 'comps', detail: null, faq: true };
  }
  // Either spelling parses in every locale; buildSitePath picks the canonical one per language
  if (segments.length === 1 && CONTACT_SEGMENTS.has(segments[0])) {
    return { lang, tab: 'comps', detail: null, contact: true };
  }
  if (segments[0] === 'news' && segments.length <= 2) {
    if (segments.length === 1) return { lang, tab: 'comps', detail: null, news: { slug: null } };
    const slug = segments[1].toLowerCase();
    // Existence is checked by the caller: auto-written articles live in D1, not in the bundle
    return ARTICLE_SLUG_PATTERN.test(slug) ? { lang, tab: 'comps', detail: null, news: { slug } } : null;
  }
  // Either spelling parses in every locale; buildSitePath picks the canonical one per language
  if (segments.length === 1 && OFFBEAT_SEGMENTS.has(segments[0])) {
    return { lang, tab: 'comps', detail: null, offbeat: true };
  }
  if (segments.length === 1 && segments[0] === 'set-19') {
    return { lang, tab: 'comps', detail: null, set19: true };
  }
  if (segments.length === 1 && segments[0] === 'pbe') {
    return { lang, tab: 'comps', detail: null, pbe: true };
  }
  if (segments.length === 1 && segments[0] === 'leaderboards') {
    return { lang, tab: 'players', detail: null, leaderboard: true };
  }
  const hub = segments.length === 1 ? hubFromSegment(segments[0]) : undefined;
  if (hub) return { lang, tab: 'database', detail: null, hub };

  if (segments.length === 1) {
    const tab = findKey(TAB_SEGMENTS, segments[0]) ?? LEGACY_TAB_SEGMENTS[segments[0]];
    return tab ? { lang, tab, detail: null } : null;
  }

  if (segments.length === 3 && (segments[0] === 'players' || segments[0] === 'ky-thu')) {
    const region = segments[1].toLowerCase();
    const riotId = riotIdFromSegment(segments[2]);
    return REGION_SEGMENT.test(region) && riotId
      ? { lang, tab: 'players', detail: null, player: { region: region.toUpperCase(), riotId } }
      : null;
  }

  if (segments.length === 2) {
    const kind = findKey(DETAIL_SEGMENTS, segments[0]) ?? LEGACY_DETAIL_SEGMENTS[segments[0]];
    if (!kind) return null;
    const slug = segments[1].toLowerCase();
    if (kind === 'comp') {
      return COMP_ID_PATTERN.test(slug)
        ? { lang, tab: DETAIL_PARENT_TAB.comp, detail: { kind, id: slug } }
        : null;
    }
    // English slug first; fall back to the old Vietnamese slug so earlier links still resolve.
    const id = entityIdFromSlug(kind, slug, 'en') ?? entityIdFromSlug(kind, slug, 'vi');
    return id ? { lang, tab: DETAIL_PARENT_TAB[kind], detail: { kind, id } } : null;
  }

  return null;
}

/** Pretty slug for a detail entity, or undefined when the id has no public page. */
export function detailSlug(detail: DetailRoute, lang: SiteLang): string | undefined {
  if (detail.kind === 'comp') {
    return COMP_ID_PATTERN.test(detail.id) ? detail.id : undefined;
  }
  // Server slugs only know the live roster. Archived units use the set-qualified query route.
  if (detail.kind === 'unit' && ACTIVE_SET.status === 'archive') return undefined;
  void lang; // slugs are English for every locale
  const slug = entitySlugFromId(detail.kind, detail.id, 'en');
  // Keep the exact ID in the query for a secondary champion form that shares a public name.
  if (slug && detail.kind === 'unit' && entityIdFromSlug('unit', slug, 'en') !== detail.id) return undefined;
  return slug;
}

/**
 * Builds the pathname for a route. When a detail entity has no slug (e.g. summon units),
 * returns the parent tab path and `fallbackDetail: true` so the caller keeps ?detail=&id=.
 */
export function buildSitePath(route: SiteRoute): { pathname: string; fallbackDetail: boolean } {
  const prefix = LANG_PATH_PREFIX[route.lang];
  if (route.player) {
    const slug = playerSlug(route.player.riotId);
    if (slug) {
      return {
        pathname: `${prefix}/players/${route.player.region.toLowerCase()}/${slug}`,
        fallbackDetail: false,
      };
    }
  }
  if (route.detail) {
    const slug = detailSlug(route.detail, route.lang);
    if (slug) {
      return {
        pathname: `${prefix}/${DETAIL_SEGMENTS[route.detail.kind]}/${slug}`,
        fallbackDetail: false,
      };
    }
  }
  if (route.legal) return { pathname: `${prefix}/legal`, fallbackDetail: false };
  if (route.faq) return { pathname: `${prefix}/faq`, fallbackDetail: false };
  if (route.contact) return { pathname: `${prefix}/${route.lang === 'vi' ? 'lien-he' : 'contact'}`, fallbackDetail: false };
  if (route.set19) return { pathname: `${prefix}/set-19`, fallbackDetail: false };
  if (route.offbeat) return { pathname: `${prefix}/${route.lang === 'vi' ? 'bai-di' : 'offbeat-comps'}`, fallbackDetail: false };
  if (route.news) {
    return { pathname: `${prefix}/news${route.news.slug ? `/${route.news.slug}` : ''}`, fallbackDetail: false };
  }
  if (route.pbe && route.tab === 'comps') return { pathname: `${prefix}/pbe`, fallbackDetail: false };
  if (route.leaderboard && route.tab === 'players' && !route.detail) {
    return { pathname: `${prefix}/leaderboards`, fallbackDetail: false };
  }
  if (route.hub && route.tab === 'database' && !route.detail) {
    return { pathname: `${prefix}/${hubSegment(route.hub, route.lang)}`, fallbackDetail: false };
  }
  const tabSeg = TAB_SEGMENTS[route.tab];
  const pathname = tabSeg ? `${prefix}/${tabSeg}` : prefix || '/';
  return { pathname, fallbackDetail: Boolean(route.detail) };
}

/** Same route in every locale — used for hreflang alternates and the language picker. */
export function alternatePaths(route: SiteRoute): Record<SiteLang, string> {
  return Object.fromEntries(
    SITE_LANGS.map((l) => [l, buildSitePath({ ...route, lang: l }).pathname])
  ) as Record<SiteLang, string>;
}

/**
 * Path names other TFT sites use (and people type from habit), mapped to ours.
 * A single "/comps" (or "/tier-list") is the tier list, which lives at the locale root.
 */
const SEGMENT_ALIASES: Record<string, string> = {
  units: 'champions',
  unit: 'champions',
  champion: 'champions',
  item: 'items',
  trait: 'traits',
  augment: 'augments',
  explorer: 'stats',
  builder: 'team-builder',
  player: 'players',
  articles: 'news',
  article: 'news',
  blog: 'news',
  'bai-viet': 'news',
  'mua-19': 'set-19',
  set19: 'set-19',
  faqs: 'faq',
  'hoi-dap': 'faq',
  'cau-hoi-thuong-gap': 'faq',
  lienhe: 'lien-he',
  'contact-us': 'contact',
  baidi: 'bai-di',
  'giao-an-di': 'bai-di',
  offbeat: 'offbeat-comps',
  taotac: 'tao-tac',
  artifact: 'artifacts',
  'do-anh-sang': 'anh-sang',
  'trang-bi-anh-sang': 'anh-sang',
  anhsang: 'anh-sang',
  radiant: 'radiant-items',
  radiants: 'radiant-items',
  'season-19': 'set-19',
  'tin-tuc': 'news',
  leaderboard: 'leaderboards',
  ladder: 'leaderboards',
  'bang-xep-hang': 'leaderboards',
  bxh: 'leaderboards',
};
/** Contact page segments: "lien-he" is canonical for Vietnamese (root), "contact" for other locales. */
const CONTACT_SEGMENTS = new Set(['lien-he', 'contact']);
/** Bài dị page segments: "bai-di" is canonical for Vietnamese (root), "offbeat-comps" for other locales. */
const OFFBEAT_SEGMENTS = new Set(['bai-di', 'offbeat-comps']);
const TIER_LIST_ALIASES = new Set(['comps', 'tier-list', 'tierlist', 'meta']);

/**
 * The canonical pathname for a request path when it differs only in form (an alias such as
 * /units/ahri, a legacy Vietnamese segment, a "/vi" prefix or letter case), so the Worker can
 * answer with a 301 instead of a 404 or a duplicate 200. Returns null when the path is unknown,
 * already canonical, or only reachable through ?detail= (no pretty slug).
 */
export function canonicalRedirectPath(rawPathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  const segments = decoded.split('/').filter(Boolean);
  if (segments[0]?.toLowerCase() === 'vi') segments.shift();
  const base = segments[0] && isSiteLang(segments[0].toLowerCase()) ? 1 : 0;
  if (base === 1) segments[0] = segments[0].toLowerCase();
  const head = segments[base]?.toLowerCase();
  if (head !== undefined) {
    if (segments.length === base + 1 && TIER_LIST_ALIASES.has(head)) segments.splice(base, 1);
    // Path segments are English and lowercase; only player names (3rd segment) keep their case
    else segments[base] = SEGMENT_ALIASES[head] ?? head;
  }
  let route = parseSitePath(`/${segments.map(encodeURIComponent).join('/')}`);
  // "/champions/leesin": a known name typed without its hyphens
  if (!route && segments.length === base + 2) {
    const kind = findKey(DETAIL_SEGMENTS, segments[base]);
    const slug = kind && kind !== 'comp' ? entitySlugFromLooseSlug(kind, segments[base + 1]) : undefined;
    if (slug) {
      segments[base + 1] = slug;
      route = parseSitePath(`/${segments.join('/')}`);
    }
  }
  if (!route) return null;
  const { pathname, fallbackDetail } = buildSitePath(route);
  if (fallbackDetail) return null;
  let target: string;
  try {
    target = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  return target === decoded ? null : pathname;
}

/** Ids the clustering engine gives a board no guide matches: "live-{trait}-{carry}" (meta-engine.ts) */
const LIVE_COMP_ID = /^live-[a-z0-9_]+(?:-[a-z0-9_]+)?$/;
const PUBLISHED_COMP_IDS: ReadonlySet<string> = new Set((retiredCompIds as { comp: string[] }).comp);

/**
 * A comp id that once had a page: a bundled guide (src/data/retired-comp-ids.json, from git history) or
 * an engine-made live id. Live ids can't be listed (they come and go with the data); the "live-" form
 * is our own, so a typo or a made-up link practically never has it.
 */
function wasPublishedCompId(id: string): boolean {
  return PUBLISHED_COMP_IDS.has(id) || LIVE_COMP_ID.test(id);
}

/**
 * Where a detail URL that no longer resolves should go. Champions, traits and augments rotate out
 * every set and comps drop out of the meta, but their old URLs keep backlinks and rankings: a 301
 * to the closest list page (the tier list for comps, the hub for entities) passes those on instead
 * of throwing them away with a 404. Returns null for paths that are not "/{kind}/{slug}".
 * `permanent` picks 301 (gone with its set) over 302 (a comp of this set may come back).
 * Slugs that never existed (typos, made-up links) are NOT redirected: a redirect of every unknown
 * slug to a list page is what Google reports as a soft 404 (seen for /comps/* on 10/12). Only slugs of
 * a past set (src/data/retired-entity-slugs.json) and comp ids that once had a page (wasPublishedCompId)
 * are passed on; the rest get the real 404 page. (A guide folded into a live comp is no 404: page-seo
 * renders it with that comp as canonical.)
 */
export function retiredDetailFallbackPath(rawPathname: string): { path: string; permanent: boolean } | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return null;
  }
  const segments = decoded.split('/').filter(Boolean);
  let lang: SiteLang = 'vi';
  const first = segments[0]?.toLowerCase();
  if (first && isSiteLang(first)) {
    lang = first;
    segments.shift();
  }
  if (segments.length !== 2) return null;
  const head = segments[0].toLowerCase();
  const segment = SEGMENT_ALIASES[head] ?? head;
  const kind = findKey(DETAIL_SEGMENTS, segment) ?? LEGACY_DETAIL_SEGMENTS[segment];
  if (!kind) return null;
  if (kind === 'comp') {
    const id = segments[1].toLowerCase();
    if (!wasPublishedCompId(id)) return null;
    // A comp of this set can return with the next data (temporary); a past set's never will (permanent)
    const thisSet = id.startsWith(`s${ACTIVE_SET.setNumber}-`) || LIVE_COMP_ID.test(id);
    return { path: buildSitePath({ lang, tab: 'comps', detail: null }).pathname, permanent: !thisSet };
  }
  const retired = (retiredEntitySlugs as unknown as Record<string, readonly string[] | undefined>)[kind];
  if (!retired?.includes(segments[1].toLowerCase())) return null;
  const hub = PATH_DETAIL_SEGMENTS[kind] as EntityHub;
  return { path: buildSitePath({ lang, tab: 'database', detail: null, hub }).pathname, permanent: true };
}

export const ALL_PAGE_TABS: readonly PageTab[] = Object.keys(TAB_SEGMENTS) as PageTab[];
