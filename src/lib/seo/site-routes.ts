/**
 * Path-based routing shared by the browser app, the Cloudflare Worker and the Vite dev server.
 * Paths are English for every language; only the locale prefix changes.
 *
 *   /                       comps tier list (vi)     /en, /ko, /ja, /zh-tw, /th, /id, /pt-br, /es
 *   /stats                  stats explorer           /en/stats
 *   /team-builder           team builder             /en/team-builder
 *   /players                player lookup            /en/players
 *   /database               database                 /en/database
 *   /tools                  tools                    /en/tools
 *   /comps/{compId}         comp detail              /en/comps/{compId}
 *   /champions/{slug}       champion detail          /en/champions/{slug}
 *   /items/{slug}           item detail              /en/items/{slug}
 *   /traits/{slug}          trait detail             /en/traits/{slug}
 *   /augments/{slug}        augment detail           /en/augments/{slug}
 *
 * Entity slugs come from the English name. Old Vietnamese segments (/thong-ke, /tuong/…) still
 * parse so earlier links keep working; the app rewrites them to the English path.
 * Region / rank filters and builder share codes stay in the query string.
 */
import type { PageTab } from '../../components/Navbar';
import type { DetailEntityKind, DetailRoute } from '../../components/details/detailTypes';
import { entityIdFromSlug, entitySlugFromId } from './entity-slugs';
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
  /** /legal: privacy, terms, data sources, contact (rendered instead of the tab content) */
  legal?: boolean;
}

/** Entity list pages, each a sub-tab of the database page. */
export type EntityHub = 'champions' | 'items' | 'traits' | 'augments';
export const ENTITY_HUBS: readonly EntityHub[] = ['champions', 'items', 'traits', 'augments'];

function isEntityHub(segment: string): segment is EntityHub {
  return (ENTITY_HUBS as readonly string[]).includes(segment);
}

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

const COMP_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/;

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
  if (segments.length === 1 && segments[0] === 'pbe') {
    return { lang, tab: 'comps', detail: null, pbe: true };
  }
  if (segments.length === 1 && isEntityHub(segments[0])) {
    return { lang, tab: 'database', detail: null, hub: segments[0] };
  }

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
  void lang; // slugs are English for every locale
  return entitySlugFromId(detail.kind, detail.id, 'en');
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
  if (route.pbe && route.tab === 'comps') return { pathname: `${prefix}/pbe`, fallbackDetail: false };
  if (route.hub && route.tab === 'database' && !route.detail) {
    return { pathname: `${prefix}/${route.hub}`, fallbackDetail: false };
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

export const ALL_PAGE_TABS: readonly PageTab[] = Object.keys(TAB_SEGMENTS) as PageTab[];
