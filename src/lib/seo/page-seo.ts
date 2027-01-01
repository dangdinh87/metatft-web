/**
 * Server-side SEO rendering: per-route <head> tags, JSON-LD, crawlable HTML body,
 * sitemap.xml and robots.txt. Pure string functions — runs in the Cloudflare Worker and
 * the Vite dev/preview server alike (no DOM, no HTMLRewriter).
 *
 * Copy only states facts from the dataset (cost, traits, recipes, descriptions) plus the
 * same comp numbers the UI already shows — no invented statistics.
 */
import { generalAugmentComps, isGeneralAugment } from '../augment-fit';
import { holdRollLevelInGuide } from '../comp-level-plan';
import { cleanTraitDescLines } from '../trait-desc-lines';
import { COMP_COACHING_EN, META_COMPS, OFFBEAT_COMPS, compsForSet } from '../../data/metaComps';
import { PBE_SET, onActiveSetChange } from '../../data/set-registry';
import { supportsEmblemLab } from '../../data/set19-verified-rules';
import {
  champById,
  datasetForSet,
  getChampionArtRecordForSet,
  itemById,
  onLivePatchChange,
  playableChampions,
  tftData,
  traitByName,
  traitById,
} from '../../data/gameData';
import type { DetailRoute } from '../../components/details/detailTypes';
import type { PageTab } from '../../components/Navbar';
import { DEFAULT_URL_REGION, type EntityStatRow, type MetaComp } from '../../types/tft';
import type { EntityLocaleTable } from '../i18n/entity-locale';
import { buildNameSwaps, swapNames, type NameSwaps } from '../i18n/localize-comp-name';
import { listCanonicalEntityIds } from './entity-slugs';
import { EMBLEM_LAB_LABEL, EMBLEM_LAB_NAV_LABEL } from './emblem-lab-link';
import { EMBLEM_LAB_SEO } from './emblem-lab-seo';
import homeFaqPhrases from '../../data/i18n/home-faq.json';
import { HUB_COPY, INFO_PAGE_COPY, LEADERBOARD_NAV_LABEL, OFFBEAT_NAV_LABEL, OFFBEAT_PAGE_COPY, PBE_COPY, PLAYER_COPY, ROLL_ACADEMY_SEO, SEO_COPY, type SeoCopy, type SeoCopyContext } from './seo-copy';
import { buildHomeFaq, CRAWL_INTERVAL_MINUTES, formatSyncTime, rankComps, sampleSentence, trustedComps, type FaqEntry } from './home-faq';
import { CONTACT_TELEGRAM_LABEL, CONTACT_TELEGRAM_URL, LEGAL_CONTACT_EMAIL, LEGAL_UPDATED, legalCopy } from '../legal-content';
import { socialChannelsFor } from '../social-channels';
import { absoluteCover, articleBySlug, articleLangs, localizeArticleMeta, mergeArticles } from '../../content/articles/articles-index';
import type { ArticleMeta, LocalizedArticleMeta } from '../../content/articles/article-types';
import { articleCategoryLabel } from '../../content/articles/article-types';
import { renderArticleMarkdown, youtubeThumbUrl } from '../articles/article-markdown';
import { articleEntityIcon } from '../articles/article-entity-icon';
import { localizeArticleHref, localizeArticleSources } from '../articles/article-sources-locale';
import { articlesInLang, midpatchUpdatedOn } from '../articles/midpatch-addendum-merge';
import { homeMetaGuide } from './home-meta-guide';
import { lineupNames, type TopComp } from './home-top-comps';
import { homeWhy } from './home-why';
import { recipeGroups, recipeGuideCopy } from './recipe-guide';
import { traitCompStats } from '../../components/details/trait-page/trait-comp-stats';
import { toolPageGuide, type ToolGuideKey } from './tool-page-guides';
import { ENCOUNTERS, ORBS, STAGE_DAMAGE, rewardText } from '../cheat-sheet/cheat-sheet-data';
import { rankableItems } from '../stats/special-item-tiers';
import { SET19_ECONOMY } from '../roll-academy/rules';
import { POOL_SIZE_BY_COST, SHOP_ODDS_BY_LEVEL, XP_TO_NEXT_LEVEL } from '../tft-shop';
import { getEmblemRules } from '../emblem-lab/emblem-rules';
import { emblemOverview, findEmblemComps } from '../emblem-lab/emblem-finder';
import type { EmblemCompRow } from '../emblem-lab/types';
import { emblemLabPool } from '../../components/comps/emblem-lab-pool';
import { compsForHandedItem } from '../../components/comps/comp-item-signals';
import { SET19_ARTICLE_SLUG, SET19_KEY_ART } from '../set19/set19-art';
import { BAND_MECHANICS, set19SeoCopy } from '../set19/set19-copy';
import { hasObservedSample } from '../observed-stats';
import { buildBands, buildUnlockables, countUnits } from '../set19/set19-data';
import type { PlayerSeoData } from './player-seo-data';
import { augmentCategoryKey, entityPageGuide, type AugmentStage } from './entity-page-guides';
import { findCompOrMergeHome } from '../comp-merge-home';
import { compCardPath, SHARE_CARD_PREFIX } from '../og/share-card-url';
import {
  BRAND_NAME,
  SITE_ALTERNATE_NAMES,
  SITE_DISAMBIGUATION,
  SITE_SAME_AS,
  SITE_ENTITY_NAME,
  INDEXABLE_LANGS,
  PLAYER_INDEX_MIN_GAMES,
  LOCALES,
  contentLangOf,
  langFromPathname,
  type SiteLang,
} from './site-config';
import {
  ALL_PAGE_TABS,
  ENTITY_HUBS,
  alternatePaths,
  buildSitePath,
  parseSitePath,
  type EntityHub,
  type SiteRoute,
} from './site-routes';

export interface PageSeo {
  status: 200 | 404;
  lang: SiteLang;
  title: string;
  description: string;
  canonical: string;
  alternates: Record<SiteLang, string> | null;
  /** Locales this page links via hreflang (empty when the page itself is noindex). */
  hreflangLangs: readonly SiteLang[];
  robots: string;
  ogImage: string;
  /** "article" for /news/{slug}; everything else is "website". */
  ogType?: 'website' | 'article';
  /** ISO dates for article:published_time / article:modified_time. */
  articleTimes?: { published: string; modified: string };
  jsonLd: Record<string, unknown>[];
  bodyHtml: string;
  /**
   * A 404 here that the app may still resolve from its own data (a comp viewed on another server or
   * set, see the Worker's compLeftToApp): the head leaves out the client 404 marker so the app loads
   * the page instead of its 404 view. HTTP status and robots stay as they are.
   */
  clientResolves?: boolean;
}

export interface BuildPageSeoInput {
  /** Request pathname, e.g. "/champions/ahri" */
  pathname: string;
  /** Absolute origin, e.g. "https://example.vn" */
  origin: string;
  /** Live comps (D1/SQLite). Falls back to static META_COMPS when empty. */
  comps?: MetaComp[];
  /**
   * Server-side localized game-data text for locales beyond VI/EN (ko, ja, …). The browser omits
   * it because its dataset is already patched in place (see i18n/entity-locale.ts).
   */
  entityTables?: (lang: SiteLang) => EntityLocaleTable | null;
  /** Server-loaded stats for a /players/{region}/{name-tag} page (null → no games in our DB). */
  player?: PlayerSeoData | null;
  /**
   * False when the profile is not among the PLAYER_INDEX_LIMIT most active players (the sitemap's
   * set): the page renders but stays noindex. Undefined (the browser, which cannot tell) keeps the
   * games-only rule.
   */
  playerIndexable?: boolean;
  /** /leaderboards: most active high-elo players in our DB (crawlable links; the live ladder loads client-side). */
  leaderboardPlayers?: ReadonlyArray<{ region: string; riotId: string }>;
  /** Latest match sync (FAQ freshness, Dataset dateModified, sitemap lastmod). */
  sync?: SeoSyncInfo | null;
  /**
   * Markdown body of the /news/{slug} article. Server-only (bodies are lazy chunks in the browser,
   * whose <head> sync only needs the metadata); without it the crawlable body is the description.
   */
  articleMarkdown?: string | null;
  /** Metadata of an auto-written (D1) article for /news/{slug}; hand-written ones are bundled. */
  articleMeta?: ArticleMeta | null;
  /** Published auto-written articles (server only), merged into /news and its JSON-LD. */
  autoArticles?: ArticleMeta[];
  /**
   * Translated title/description/cover label of every article in the page's language (hand-written
   * and auto-written). The browser registers its lazily loaded ones (registerLocalizedArticleMeta).
   */
  articleLocalizedMeta?: Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>;
  /** articleMarkdown is the translation into the page's language (false: the Vietnamese original). */
  articleTranslated?: boolean;
  /**
   * ISO time of the newest mid-patch section merged into this patch-notes page (loadNewsSsrData):
   * dateModified / article:modified_time move with it, not with the day the notes were first written.
   */
  articleModifiedAt?: string;
}

export interface SeoSyncInfo {
  matchesSampled: number;
  lastSyncAt: string | null;
  /** Days the analysed window covers (null = whole set) */
  windowDays?: number | null;
  /** windowDays is the tier list's recency-weighted window */
  weightedWindow?: boolean;
  /** Ladder players the crawler follows */
  ladderPlayers?: number;
  /**
   * Server the comps, this sync and the entity stats were computed for ('GLOBAL' = every server).
   * When set, comp pages, the home lead and the FAQ name it, since the app shows one server's numbers.
   */
  region?: string;
  /** Precomputed entity stats (same server as the comps) for the data-driven FAQ answers */
  entityStats?: { units: EntityStatRow[]; items: EntityStatRow[]; augments: EntityStatRow[] };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Stored profiles carry the Vietnamese rank name ("Kim Cương III"); English pages printed it as is
const TIER_NAMES_EN: Array<[string, string]> = [
  ['Đại Cao Thủ', 'Grandmaster'],
  ['Thách Đấu', 'Challenger'],
  ['Cao Thủ', 'Master'],
  ['Kim Cương', 'Diamond'],
  ['Lục Bảo', 'Emerald'],
  ['Bạch Kim', 'Platinum'],
  ['Vàng', 'Gold'],
  ['Bạc', 'Silver'],
  ['Đồng', 'Bronze'],
  ['Sắt', 'Iron'],
];

function localizeTierName(name: string, lang: SiteLang): string {
  if (lang === 'vi') return name;
  const hit = TIER_NAMES_EN.find(([vi]) => name.startsWith(vi));
  return hit ? hit[1] + name.slice(hit[0].length) : name;
}

/** "2026-12-02" → "2026-12-02T00:00:00+07:00": Google asks article dates to carry a time zone. */
function withVnZone(date: string | undefined): string | undefined {
  return date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+07:00` : date;
}

function cleanText(raw: string | undefined): string {
  return (
    (raw || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/@[A-Za-z0-9_.*]+@/g, '')
      // CDragon leaves stage-scaled values as a bare "?" ("heal ? of the holder's Armor", "gây thêm ?
      // sát thương phép"): printed as-is it reads as a broken page. Reword the two shapes that need it,
      // then drop the token where the sentence stands without it.
      .replace(/\bheal \? of /g, 'heal based on ')
      .replace(/\breduced by \? for /g, 'reduced for ')
      .replace(/giảm đi \? với /g, 'giảm dần với ')
      .replace(/(\s)\?(?=\s+[\p{L}\p{N}(])/gu, '$1')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–-]+$/, '')}…`;
}

// Live: the browser can switch the active set in place (server/Worker always use the live set)
let PATCH = '';
let SET_NUMBER = 0;
let COPY_CTX: SeoCopyContext;
function bindSetCopy(): void {
  PATCH = /\d+\.\d+/.exec(tftData.patchLabel)?.[0] ?? '';
  SET_NUMBER = tftData.setNumber;
  COPY_CTX = {
    patch: PATCH,
    set: SET_NUMBER,
    champCount: playableChampions.length,
    traitCount: tftData.traits.length,
  };
}
bindSetCopy();
onActiveSetChange(bindSetCopy);
onLivePatchChange(bindSetCopy);

/** True when this locale borrows English entity names (every locale except Vietnamese). */
function usesEn(lang: SiteLang): boolean {
  return contentLangOf(lang) === 'en';
}

function copyOf(lang: SiteLang): SeoCopy {
  return SEO_COPY[lang];
}

/**
 * Localized table for the page being rendered. buildPageSeo is synchronous, so a module-level slot
 * set at entry and cleared in `finally` cannot leak between concurrent Worker requests.
 */
let activeTable: EntityLocaleTable | null = null;

function tableEntry(apiName: string | undefined): { name?: string; desc?: string } | undefined {
  if (!activeTable || !apiName) return undefined;
  return (
    activeTable.champions[apiName] ??
    activeTable.traits[apiName] ??
    activeTable.items[apiName] ??
    activeTable.augments[apiName]
  );
}

function loc(lang: SiteLang, entity: { apiName?: string; name: string; nameEn?: string }): string {
  const localized = tableEntry(entity.apiName)?.name;
  if (localized) return localized;
  return usesEn(lang) ? entity.nameEn || entity.name : entity.name;
}

/** Localized description before cleanText (keeps line breaks for line-based cleaners). */
function locRawDesc(lang: SiteLang, entity: { apiName?: string; desc: string; descEn?: string }): string {
  return tableEntry(entity.apiName)?.desc || (usesEn(lang) ? entity.descEn || entity.desc : entity.desc) || '';
}

function locDesc(lang: SiteLang, entity: { apiName?: string; desc: string; descEn?: string }): string {
  const localized = tableEntry(entity.apiName)?.desc;
  if (localized) return cleanText(localized);
  return cleanText(usesEn(lang) ? entity.descEn || entity.desc : entity.desc);
}

/**
 * Comp names/guides exist only in VI/EN, and player pages are the same numbers in every language,
 * so both page types are indexable in VI/EN only (no 9× duplicate clusters).
 */
const COMP_TEXT_LANGS: readonly SiteLang[] = ['vi', 'en'];

/**
 * An article is indexable in Vietnamese and in each language it has a checked translation in
 * (hand-written: i18n/index.ts; auto-written: meta.langs from D1). Other locales still render it
 * (Vietnamese text) but stay noindex.
 */
function articleIndexLangs(slug: string, autoLangs?: readonly string[]): readonly SiteLang[] {
  const own = articleBySlug(slug) ? articleLangs(slug) : (['vi', ...(autoLangs ?? [])] as SiteLang[]);
  return INDEXABLE_LANGS.filter((l) => own.includes(l));
}

const localizedMetaRegistry = new Map<SiteLang, Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>>();

/** Browser: translated article titles loaded for the page's language, so <head> sync uses them too. */
export function registerLocalizedArticleMeta(
  lang: SiteLang,
  meta: Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>
): void {
  localizedMetaRegistry.set(lang, { ...localizedMetaRegistry.get(lang), ...meta });
}

/**
 * Entity pages and the database (/champions, /items, …) only carry real content in a locale that has an
 * entity table for the live set. Without one (Set 19 tables are names-only until CommunityDragon ships the set) a ko/ja/… entity page is
 * the English page under another hreflang: thousands of near-duplicates. Keep those noindex.
 */
let entityDataProbe: (lang: SiteLang, setNumber: number) => boolean = () => false;
/**
 * Who has localized entity data is answered by the caller: the Worker from its bundled tables, the
 * browser from its lazy loaders (this module must not import every locale's JSON). Unregistered →
 * false, so a forgotten probe errs on noindex.
 */
export function setEntityDataProbe(probe: (lang: SiteLang, setNumber: number) => boolean): void {
  entityDataProbe = probe;
}

function localeHasSetEntities(lang: SiteLang): boolean {
  return COMP_TEXT_LANGS.includes(lang) || entityDataProbe(lang, tftData.setNumber);
}

function routeIndexableLangs(route: SiteRoute, autoArticleLangs?: readonly string[]): readonly SiteLang[] {
  if (route.news) return route.news.slug ? articleIndexLangs(route.news.slug, autoArticleLangs) : INDEXABLE_LANGS;
  // Emblem Lab is only on for the live set; its pre-rendered text is two short sections, indexed in VI and EN.
  if (route.tab === 'emblemLab' && !supportsEmblemLab(tftData.setNumber)) return [];
  // builder / tools / players hub: an app shell with ~20–60 words of pre-rendered text in a locale
  // with no translated copy — indexed in 9 locales they were thin near-duplicates
  if (route.tab === 'emblemLab' || route.tab === 'rollAcademy' || route.tab === 'builder' || route.tab === 'tools' || (route.tab === 'players' && !route.player && !route.leaderboard) || route.detail?.kind === 'comp' || route.player || route.pbe || route.set19 || route.legal || route.faq || route.contact || route.offbeat || route.leaderboard) {
    return INDEXABLE_LANGS.filter((l) => COMP_TEXT_LANGS.includes(l));
  }
  // /universe (tacticians, arenas, booms, portals) carries Riot's own names in every site language (cosmetics-i18n/*.json),
  // its copy and UI are translated too: indexed everywhere, unlike the set-entity pages (owner 21/12/2026)
  if (route.hub === 'universe') return INDEXABLE_LANGS;
  // /cheat-sheet: its drop tables and guide are written in VI and EN
  if (route.hub === 'cheat-sheet') return INDEXABLE_LANGS.filter((l) => COMP_TEXT_LANGS.includes(l));
  if (route.detail || route.hub || route.tab === 'database') return INDEXABLE_LANGS.filter(localeHasSetEntities);
  return INDEXABLE_LANGS;
}

function tabLabel(lang: SiteLang, tab: PageTab): string {
  if (tab === 'emblemLab') return EMBLEM_LAB_LABEL[lang];
  return tab === 'rollAcademy'
    ? ROLL_ACADEMY_SEO[lang].h1
    : copyOf(lang).tabLabel[tab];
}

// ---------------------------------------------------------------------------
// Copy
// ---------------------------------------------------------------------------

// Copy lives in ./seo-copy.ts (one block per locale).

// ---------------------------------------------------------------------------
// Link helpers
// ---------------------------------------------------------------------------

function pathFor(lang: SiteLang, tab: PageTab, detail: DetailRoute | null = null): string {
  return buildSitePath({ lang, tab, detail }).pathname;
}

function link(href: string, text: string): string {
  return `<a href="${escapeHtml(href)}" class="text-[#F5D388] hover:underline">${escapeHtml(text)}</a>`;
}

function linkList(items: Array<{ href: string; text: string; note?: string }>): string {
  if (items.length === 0) return '';
  return `<ul class="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3 text-[13px]">${items
    .map(
      (i) =>
        `<li>${link(i.href, i.text)}${i.note ? ` <span class="text-[#848B98]">· ${escapeHtml(i.note)}</span>` : ''}</li>`
    )
    .join('')}</ul>`;
}

function section(heading: string, inner: string): string {
  if (!inner) return '';
  return `<section class="mt-5"><h2 class="text-[15px] font-semibold text-[#E4E7EC]">${escapeHtml(heading)}</h2>${inner}</section>`;
}

function para(text: string): string {
  return text ? `<p class="mt-2 text-[14px] leading-relaxed text-[#C9CDD4]">${escapeHtml(text)}</p>` : '';
}

function champLink(lang: SiteLang, champId: string) {
  const c = champById.get(champId);
  if (!c) return null;
  return { href: pathFor(lang, 'database', { kind: 'unit', id: c.apiName }), text: loc(lang, c) };
}

function itemLink(lang: SiteLang, itemId: string) {
  const it = itemById.get(itemId);
  if (!it) return null;
  return { href: pathFor(lang, 'database', { kind: 'item', id: it.apiName }), text: loc(lang, it) };
}

function traitLinkByName(lang: SiteLang, traitName: string) {
  const t = traitByName.get(traitName);
  if (!t) return null;
  return { href: pathFor(lang, 'database', { kind: 'trait', id: t.apiName }), text: loc(lang, t) };
}

function nonNull<T>(v: T | null | undefined): v is T {
  return v != null;
}

/** English → localized trait/champion names for the active table (comp titles are built from them). */
const swapsByTable = new WeakMap<EntityLocaleTable, NameSwaps>();
function compSwaps(): NameSwaps | null {
  if (!activeTable) return null;
  let swaps = swapsByTable.get(activeTable);
  if (!swaps) {
    const t = activeTable;
    swaps = buildNameSwaps(tftData, (api) => t.champions[api]?.name ?? t.traits[api]?.name, t.locale);
    swapsByTable.set(t, swaps);
  }
  return swaps;
}

/** An English line of a comp (subtitle, hook, guide): the language's translation, else English with its names swapped */
function compText(text = ''): string {
  const swaps = compSwaps();
  return activeTable?.comps?.[text] ?? (swaps ? swapNames(text, swaps) : text);
}

/** "Leveling", "Item priority" and ", then " of the two guide lines our generator writes for every comp */
const GUIDE_WORDS: Partial<Record<SiteLang, [string, string, string]>> = {
  ko: ['레벨업', '아이템 우선순위', ', 이후 '],
  ja: ['レベル上げ', 'アイテム優先度', '、その後 '],
  'zh-tw': ['升級節奏', '裝備優先順序', '，之後 '],
  th: ['การขึ้นเลเวล', 'ลำดับไอเทม', ' จากนั้น '],
  id: ['Naik level', 'Prioritas item', ', lalu '],
  'pt-br': ['Níveis', 'Prioridade de itens', ', depois '],
  es: ['Niveles', 'Prioridad de objetos', ', luego '],
};

/** A guide line of a comp in the page's language */
function compGuideLine(lang: SiteLang, line: string): string {
  const words = GUIDE_WORDS[lang];
  const m = /^(Leveling|Item priority): (.+)$/.exec(line);
  if (!words || !m) return compText(line);
  if (m[1] === 'Leveling') return `${words[0]}: ${m[2].replace(', then ', words[2])}`;
  const local = (en: string) => {
    const item = tftData.items.find((i) => i.nameEn?.toLowerCase() === en.toLowerCase());
    return item ? loc(lang, item) : en;
  };
  return `${words[1]}: ${m[2].split(', ').map(local).join(', ')}`;
}

function compName(lang: SiteLang, c: MetaComp): string {
  const name = usesEn(lang) ? c.nameEn || c.name : c.name;
  return usesEn(lang) ? compText(name) : name;
}

/**
 * Every comp a /comps/{id} URL opens, as the app merges them (CompDetailPage): the live list, then the
 * bundled guides it does not list or fold in (unseen in ranked), without numbers. No live list (browser,
 * D1 down): the bundled guides alone.
 */
function compUniverse(comps: MetaComp[], live: boolean): MetaComp[] {
  if (!live) return comps;
  const seen = new Set(comps.flatMap((c) => [c.id, ...(c.mergedIds ?? [])]));
  return [...comps, ...META_COMPS.filter((s) => !seen.has(s.id)).map((s) => ({ ...s, gamesSampled: 0 }))];
}

/**
 * Display name per comp id in `lang`, no two alike: a bundled guide missing from the live list printed
 * the same <title> as the live comp of that name (audit P2-14, "Đồ Tể Viego" twice). Same rule as the
 * app's disambiguateCompNames: a same-named comp gets the champion the others do not field, the one
 * holding the most items, then the highest cost. Its "drop the repeat" step is left out: every id keeps
 * its own page here. Live comps (`keep`) are already unique (the engine runs disambiguateCompNames) and
 * the tier list shows them as named, so only the comps beside them are renamed, unless the live ones
 * collide among themselves in this language.
 */
function distinctCompNames(lang: SiteLang, universe: readonly MetaComp[], keep: ReadonlySet<string>): Map<string, string> {
  const names = new Map(universe.map((c) => [c.id, compName(lang, c)]));
  const groups = new Map<string, MetaComp[]>();
  for (const c of universe) {
    const key = names.get(c.id)!.trim().toLocaleLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const kept = group.filter((c) => keep.has(c.id));
    const renamed = kept.length > 1 ? group : group.filter((c) => !keep.has(c.id));
    for (const c of renamed) {
      const others = new Set(group.filter((o) => o !== c).flatMap((o) => o.units.map((u) => u.champId)));
      const own = names.get(c.id)!;
      const pick = c.units
        .filter((u) => !others.has(u.champId))
        .map((u) => ({ u, ch: champById.get(u.champId) }))
        .filter((x): x is { u: (typeof c.units)[number]; ch: NonNullable<typeof x.ch> } =>
          Boolean(x.ch) && !own.toLocaleLowerCase().includes(loc(lang, x.ch!).toLocaleLowerCase())
        )
        .sort((a, b) => b.u.items.length - a.u.items.length || b.ch.cost - a.ch.cost)[0];
      if (pick) names.set(c.id, `${own} ${loc(lang, pick.ch)}`);
    }
  }
  return names;
}

/** Ids on the live list (none without one). */
function liveIds(comps: readonly MetaComp[], live: boolean): ReadonlySet<string> {
  return new Set(live ? comps.map((c) => c.id) : []);
}

/**
 * Comps whose guide picks this augment (bestAugments: bundled with every guide, kept on its live row),
 * tier-list order. A guide folded into a live comp (archetype-merge) counts for that comp.
 */
function compsPickingAugment(apiName: string, comps: MetaComp[], live: boolean): MetaComp[] {
  const found = new Map<string, MetaComp>();
  for (const c of compUniverse(comps, live)) if (c.bestAugments?.includes(apiName)) found.set(c.id, c);
  if (live) {
    for (const s of META_COMPS) {
      const home = s.bestAugments?.includes(apiName) ? findCompOrMergeHome(comps, s.id) : undefined;
      if (home) found.set(home.id, home);
    }
  }
  return sortComps([...found.values()]);
}

const sortComps = rankComps;

/**
 * Augments some comp guide picks: the same rule as compsPickingAugment, for every augment at once.
 * An augment page is indexed only when its augment is in here (audit P2-15): the others are one effect
 * line inside the shared template (median 254 words, 88% of 6-word runs shared with other augment
 * pages). The page and the sitemap both read this, so they never disagree.
 */
function augmentsPickedByComps(comps: MetaComp[], live: boolean): Set<string> {
  const picked = new Set<string>();
  for (const c of compUniverse(comps, live)) for (const id of c.bestAugments ?? []) picked.add(id);
  if (live) {
    for (const s of META_COMPS) {
      if (s.bestAugments?.length && findCompOrMergeHome(comps, s.id)) for (const id of s.bestAugments) picked.add(id);
    }
  }
  return picked;
}

/**
 * The mean of all items an item row is graded against (placeDelta = avgPlace − mean, audit P2-4). Rows
 * built before that change measured against a fixed 4.5: no mean then, so the guide does not call
 * nearly every item "clearly better" than it.
 */
function itemsMeanOf(stat: { avgPlace: number; placeDelta?: number }): number | undefined {
  if (typeof stat.placeDelta !== 'number' || !Number.isFinite(stat.placeDelta)) return undefined;
  const mean = stat.avgPlace - stat.placeDelta;
  return Math.abs(mean - 4.5) < 0.005 ? undefined : mean;
}

/** In our dataset (PBE snapshot) but not in Riot's Data Dragon 16.24.1: possibly not offered in game, so never indexed */
const AUGMENTS_NOT_IN_RIOT_DATA: ReadonlySet<string> = new Set([
  'DA_CognitiveTax', // Cognitive Tax
  'DA_CognitiveTaxPlus', // Cognitive Tax+
  'DA_ComponentBuffet', // Component Buffet
  'DA_LoadedDice', // Loaded Dice
  'DA_StandUnited', // Stand United
  'DA_BronzeForLifeI', // Bronze For Life
  'DA_ChallengersGrace', // Challenger's Grace
  'DA_ClockworkAccelerator', // Clockwork Accelerator
  'DA_ExplosiveGrowth', // Explosive Growth
  'DA_ExplosiveGrowthPlus', // Explosive Growth+
  'DA_KnowYourEnemy', // Know Your Enemy
  'DA_MaliciousMonetization', // Malicious Monetization
  'DA_BronzeForLifeII', // Bronze For Life II
  'DA_GoingLong', // Going Long
  'DA_Retribution', // Retribution
]);

/**
 * "Blind Box", "Blind Box+" and "Blind Box++" share a name and a tier and differ only in the gold they cost at a
 * later stage: one page is enough for Google, so only the base augment is indexed.
 */
function isAugmentStageVariant(apiName: string): boolean {
  const baseId = apiName.replace(/(?:Plus)+$/, '');
  if (baseId === apiName) return false;
  const a = tftData.augments.find((x) => x.apiName === apiName);
  const base = tftData.augments.find((x) => x.apiName === baseId);
  return Boolean(a && base && base.nameEn === a.nameEn && base.tierLevel === a.tierLevel);
}

/**
 * Indexable augment page: a real effect text, and either the rounds it is offered in or a comp guide that picks it.
 * Until 23/12/2026 only picked augments counted (41 of ~360). Players search the rest by name ("lõi tận hưởng nào"),
 * the pages carry ~300 words each (effect, when it is offered, how to use it, what it names, similar augments), and
 * metatft.me ranks with 277 shorter ones.
 */
function isAugmentIndexable(a: { apiName: string; desc: string; stages?: readonly string[] }, picked: ReadonlySet<string>): boolean {
  if (cleanText(a.desc).length < 20 || AUGMENTS_NOT_IN_RIOT_DATA.has(a.apiName) || isAugmentStageVariant(a.apiName)) return false;
  return picked.has(a.apiName) || (a.stages?.length ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Page builders
// ---------------------------------------------------------------------------

interface PageParts {
  title: string;
  description: string;
  h1: string;
  body: string;
  /** false → noindex (thin or missing content) */
  indexable?: boolean;
  extraJsonLd?: Record<string, unknown>[];
  /** Absolute or site-relative share image (defaults to the branded card). */
  ogImage?: string;
  ogType?: 'website' | 'article';
  articleTimes?: { published: string; modified: string };
}

function navLabel(lang: SiteLang, tab: PageTab): string {
  if (tab === 'emblemLab') return EMBLEM_LAB_NAV_LABEL[lang];
  // The home link says what the page is titled, in the words of the app's footer: every page links it, and
  // "Đội hình Meta" named a search nobody makes (owner's goal 26/12/2026: found for "meta tft")
  if (tab === 'comps' && lang === 'vi') return 'Meta TFT: tier list đội hình';
  return tabLabel(lang, tab);
}

function mainNav(lang: SiteLang): string {
  const copy = copyOf(lang);
  const tabs = supportsEmblemLab(tftData.setNumber) ? ALL_PAGE_TABS : ALL_PAGE_TABS.filter((tab) => tab !== 'emblemLab');
  // A menu names Emblem Lab by its short label, as the app's Navbar does; the question is the page's H1
  return `<nav aria-label="${escapeHtml(copy.sectionsLabel)}" class="mt-6 flex flex-wrap gap-3 text-[13px]">${tabs.map(
    (tab) => link(pathFor(lang, tab), navLabel(lang, tab))
  ).join('')}${pagesOutsideTabs(lang)}</nav>`;
}

/**
 * Pages that are no tab of their own. Only the app's footer linked them, so in the served HTML no page led to
 * /bai-di, the second most visited page of the site (crawl 26/12/2026).
 */
function pagesOutsideTabs(lang: SiteLang): string {
  const to = (route: Omit<SiteRoute, 'lang' | 'detail'>, text: string) =>
    link(buildSitePath({ ...route, lang, detail: null }).pathname, text);
  return (
    (OFFBEAT_COMPS.length ? to({ tab: 'comps', offbeat: true }, OFFBEAT_NAV_LABEL[lang]) : '') +
    to({ tab: 'players', leaderboard: true }, LEADERBOARD_NAV_LABEL[lang]) +
    to({ tab: 'database', hub: 'artifacts' }, HUB_COPY[lang](COPY_CTX).artifacts.h1) +
    to({ tab: 'database', hub: 'radiant-items' }, HUB_COPY[lang](COPY_CTX)['radiant-items'].h1) +
    to({ tab: 'database', hub: 'cheat-sheet' }, HUB_COPY[lang](COPY_CTX)['cheat-sheet'].h1) +
    to({ tab: 'database', hub: 'universe' }, HUB_COPY[lang](COPY_CTX).universe.h1) +
    to({ tab: 'comps', contact: true }, INFO_PAGE_COPY[lang].contact.h1) +
    to({ tab: 'comps', legal: true }, INFO_PAGE_COPY[lang].legal.title)
  );
}

function faqHtml(faq: FaqEntry[], heading: string): string {
  return section(
    heading,
    `<dl class="mt-2 space-y-3 text-[13px]">${faq
      .map(
        (f) =>
          `<div><dt class="font-semibold text-[#E4E7EC]">${escapeHtml(f.question)}</dt><dd class="mt-1 text-[#C9CDD4]">${escapeHtml(f.answer)}</dd></div>`
      )
      .join('')}</dl>`
  );
}

function faqJsonLd(faq: FaqEntry[]): Record<string, unknown> {
  return {
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

/**
 * The free in-browser tools (/team-builder, /tools, /roll-academy) as a WebApplication. No rating:
 * there is no review data behind one. (No FAQPage either: Google shows FAQ rich results only for
 * government and health sites since 08/2023.)
 */
function webApplicationJsonLd(
  lang: SiteLang,
  origin: string,
  tab: 'builder' | 'tools' | 'rollAcademy' | 'emblemLab',
  name: string,
  description: string
): Record<string, unknown> {
  const url = `${origin}${pathFor(lang, tab)}`;
  return {
    '@type': 'WebApplication',
    '@id': `${url}#app`,
    name,
    description,
    url,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    inLanguage: LOCALES[lang].hreflang,
    isAccessibleForFree: true,
    publisher: { '@id': `${origin}/#organization` },
  };
}

/**
 * Stats behind the tier list / explorer, described as a Dataset (freshness via dateModified).
 * `withSample` adds the match count and window of `sync`, which is the tier list's headline sample (the
 * recency-weighted 7 days). The explorer's rows come from a capped, unweighted sample of the analysis
 * window's newest boards (meta-engine computeEntityStats), so it leaves the sample out instead of
 * claiming that one.
 */
function datasetJsonLd(lang: SiteLang, origin: string, url: string, sync: SeoSyncInfo | null | undefined, withSample = true) {
  const en = usesEn(lang);
  // A new set before its first synced ranked games still shows the bundled PBE preview rates
  if (tftData.provisional && !(sync?.matchesSampled && sync.matchesSampled > 0)) {
    return {
      '@type': 'Dataset',
      name: en ? `TFT Set ${SET_NUMBER} preview statistics (PBE)` : `Số liệu tạm tính ĐTCL Mùa ${SET_NUMBER} (PBE)`,
      description: en
        ? `Preview average placement, top 4 rate, win rate and pick rate of TFT Set ${SET_NUMBER} comps, champions and items from the PBE test server, patch ${PATCH}. Replaced by ranked-game statistics (Riot Games API) once the set has ranked games.`
        : `Hạng trung bình, tỉ lệ Top 4, tỉ lệ thắng và tỉ lệ chọn tạm tính từ máy chủ thử nghiệm (PBE) cho đội hình, tướng và trang bị ĐTCL Mùa ${SET_NUMBER}, bản ${PATCH}. Sẽ được thay bằng số liệu trận xếp hạng (Riot Games API) khi mùa có trận xếp hạng.`,
      url,
      inLanguage: LOCALES[lang].hreflang,
      isAccessibleForFree: true,
      license: `${origin}/legal#terms`,
      creator: { '@id': `${origin}/#organization` },
      variableMeasured: ['Average placement', 'Top 4 rate', 'Win rate', 'Pick rate'],
    };
  }
  return {
    '@type': 'Dataset',
    name: en ? `TFT Set ${SET_NUMBER} ranked match statistics` : `Thống kê trận xếp hạng ĐTCL Mùa ${SET_NUMBER}`,
    description: en
      ? `Average placement, top 4 rate, win rate and pick rate of TFT Set ${SET_NUMBER} comps, champions and items from ranked games of every rank, Iron to Challenger, across Riot servers with per-rank and per-server breakdowns (Riot Games API), patch ${PATCH}.`
      : `Hạng trung bình, tỉ lệ Top 4, tỉ lệ thắng và tỉ lệ chọn của đội hình, tướng và trang bị ĐTCL Mùa ${SET_NUMBER} từ các trận xếp hạng mọi rank, từ Sắt đến Thách Đấu, trên nhiều máy chủ, có lọc theo rank và máy chủ (Riot Games API), bản ${PATCH}.`,
    url,
    inLanguage: LOCALES[lang].hreflang,
    isAccessibleForFree: true,
    // Terms of use (free to read and cite with a link; game data belongs to Riot Games)
    license: `${origin}/legal#terms`,
    creator: { '@id': `${origin}/#organization` },
    variableMeasured: ['Average placement', 'Top 4 rate', 'Win rate', 'Pick rate'],
    ...(sync?.lastSyncAt ? { dateModified: sync.lastSyncAt } : {}),
    ...(withSample ? datasetSample(lang, sync) : {}),
  };
}

/**
 * The sample behind the Dataset, from the sync the page was rendered with: measurementTechnique names
 * the match count, temporalCoverage the analysed window (ISO interval ending at the last sync). Each is
 * left out when its numbers are missing.
 */
function datasetSample(lang: SiteLang, sync: SeoSyncInfo | null | undefined): Record<string, string> {
  const sample = sampleSentence(lang === 'vi' ? 'vi' : 'en', sync?.matchesSampled, sync?.windowDays, sync?.region, sync?.weightedWindow);
  if (!sample) return {};
  const out: Record<string, string> = {
    measurementTechnique:
      lang === 'vi'
        ? `Tổng hợp từ trận Xếp hạng lấy qua Riot Games API. ${sample}`
        : `Aggregated from Ranked games fetched through the Riot Games API. ${sample}`,
  };
  const end = sync?.lastSyncAt ? Date.parse(sync.lastSyncAt) : NaN;
  const days = sync?.windowDays;
  if (Number.isFinite(end) && days && days > 0) {
    const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
    out.temporalCoverage = `${iso(end - days * 86_400_000)}/${iso(end)}`;
  }
  return out;
}

/** " · Top 4 x% · TB 3.89" for a comp with ranked boards behind it, nothing for a seeded guide. */
function compNumbersHtml(lang: SiteLang, c: MetaComp): string {
  return hasObservedSample(c) ? ` · Top 4 ${c.top4Rate.toFixed(1)}% · ${copyOf(lang).avgShort(c.avgPlace.toFixed(2))}` : '';
}

/**
 * Home tier list lead: one self-contained answer (best comp + its numbers, the most played comp, data
 * source, last update) that search snippets and AI answers can quote as is. Same trust rule as the FAQ
 * (enough games), so a thin-sample comp is never called "the strongest". Followed by links to the
 * pages crawlers otherwise only reach through the JS menu. VI/EN only (the copy is not translated).
 */
function homeSummaryHtml(lang: SiteLang, comps: MetaComp[], sync: SeoSyncInfo | null | undefined): string {
  if (lang !== 'vi' && lang !== 'en') return '';
  const vi = lang === 'vi';
  const trusted = trustedComps(comps).filter(hasObservedSample);
  const best = trusted[0];
  const popular = [...trusted].sort((a, b) => b.pickRate - a.pickRate)[0];
  const time = formatSyncTime(sync?.lastSyncAt, lang);
  const parts: string[] = [];
  if (best) {
    const n = compName(lang, best);
    parts.push(
      vi
        ? `Đội hình mạnh nhất ĐTCL ${PATCH} lúc này là ${n} (bậc ${best.tier}): hạng trung bình ${best.avgPlace.toFixed(2)}, Top 4 ${best.top4Rate.toFixed(1)}%, Top 1 ${best.winRate.toFixed(1)}%.`
        : `The strongest TFT comp in patch ${PATCH} right now is ${n} (tier ${best.tier}): average placement ${best.avgPlace.toFixed(2)}, top 4 ${best.top4Rate.toFixed(1)}%, win ${best.winRate.toFixed(1)}%.`
    );
  }
  if (popular && popular !== best) {
    const n = compName(lang, popular);
    parts.push(
      vi
        ? `Đội hình được chơi nhiều nhất: ${n} (${popular.pickRate.toFixed(1)}% số bàn, TB ${popular.avgPlace.toFixed(2)}).`
        : `Most played: ${n} (${popular.pickRate.toFixed(1)}% of boards, avg ${popular.avgPlace.toFixed(2)}).`
    );
  }
  parts.push(
    vi
      ? `Số liệu tính từ trận Xếp hạng từ Vàng đến Thách Đấu (mức mặc định của bảng), thêm trận mới mỗi ${CRAWL_INTERVAL_MINUTES} phút${time ? `; cập nhật lần cuối ${time} (giờ Việt Nam)` : ''}. Bậc đội hình dựa trên hạng trung bình có hiệu chỉnh theo số trận.`
      : `Numbers come from ranked games from Gold to Challenger (the tier list default), with new games fetched every ${CRAWL_INTERVAL_MINUTES} minutes${time ? `; last update ${time} (Vietnam time)` : ''}. Tiers use average placement adjusted for sample size.`
  );
  // The PBE preview has no ranked sample: matchesSampled is 0 there, so the sentence is left out
  const sample = sampleSentence(lang, sync?.matchesSampled, sync?.windowDays, sync?.region, sync?.weightedWindow);
  if (sample) parts.push(sample);
  const links: Array<[string, string]> = [
    [buildSitePath({ lang, tab: 'comps', detail: null, set19: true }).pathname, vi ? `ĐTCL Mùa ${SET_NUMBER}: mở khóa tướng, tộc hệ` : `TFT Set ${SET_NUMBER}: unlocks and traits`],
    [pathFor(lang, 'explorer'), vi ? 'Thống kê tướng, trang bị, lõi' : 'Champion, item and augment stats'],
    [articlePath(lang, null), vi ? 'Tin tức & hướng dẫn ĐTCL' : 'TFT news and guides'],
    [buildSitePath({ lang, tab: 'comps', detail: null, faq: true }).pathname, vi ? 'Câu hỏi thường gặp & cách tính số liệu' : 'FAQ and how the numbers work'],
    [buildSitePath({ lang, tab: 'database', detail: null, hub: 'items' }).pathname, vi ? 'Công thức ghép đồ' : 'Item recipes'],
  ];
  return (
    para(parts.join(' ')) +
    `<p class="mt-2 text-[13px]">${links.map(([href, text]) => link(href, text)).join(' · ')}</p>`
  );
}

/** One of the home page's top comps, in the words its card shows (HomeMetaGuide) */
function topCompHtml(t: TopComp): string {
  const champ = (c: { apiName: string; name: string }) => link(pathFor('vi', 'database', { kind: 'unit', id: c.apiName }), c.name);
  const row = (label: string, html: string) => (html ? `<p class="mt-1 text-[13px] text-[#C9CDD4]">${label}: ${html}</p>` : '');
  return (
    `<h3 class="mt-4 text-[14px] font-semibold">${link(pathFor('vi', 'comps', { kind: 'comp', id: t.comp.id }), `Đội hình ${compName('vi', t.comp)}`)} <span class="text-[#848B98]">· Bậc ${escapeHtml(t.comp.tier)}${escapeHtml(compNumbersHtml('vi', t.comp))}</span></h3>` +
    row('Tướng', t.units.map((u) => `${champ(u.champ)}${u.unit.stars >= 3 ? ' 3 sao' : ''}`).join(', ')) +
    row('Tộc/Hệ', escapeHtml(t.traits)) +
    row(
      'Lên đồ',
      t.holders
        .map((h) => `${escapeHtml(h.champ.name)} cầm ${h.items.map((i) => `${i.count > 1 ? `${i.count} ` : ''}${escapeHtml(i.item.name)}`).join(', ')}`)
        .join('; ')
    ) +
    row('Cách chơi', escapeHtml(t.plan))
  );
}

/** "Meta TFT hôm nay" under the tier list: the text HomeMetaGuide shows; '' without enough ranked comps */
function homeMetaGuideHtml(comps: MetaComp[]): string {
  const g = homeMetaGuide(comps, PATCH, SET_NUMBER);
  if (!g) return '';
  const item = (c: MetaComp) => ({ href: pathFor('vi', 'comps', { kind: 'comp', id: c.id }), text: compName('vi', c) });
  return (
    section(g.summaryHeading, para(g.summary) + linkList(g.picks.map((p) => ({ ...item(p.comp), note: `${p.label}: ${p.value}${p.note ? ` (${p.note})` : ''}` })))) +
    (g.tops.length ? section(g.topHeading, para(g.topLead) + g.tops.map(topCompHtml).join('')) : '') +
    section(
      g.playHeading,
      `<ul class="mt-2 list-disc pl-5 text-[13px] text-[#C9CDD4] space-y-1">${g.plays
        .map((p) => `<li>${escapeHtml(p.situation)}: ${p.comps.map((c) => link(item(c).href, item(c).text)).join(', ')}</li>`)
        .join('')}</ul>`
    ) +
    section(
      g.readHeading,
      `<table class="mt-2 text-[13px] text-[#C9CDD4]"><tbody>${g.read
        .map((r) => `<tr><th scope="row" class="pr-3 text-left align-top font-semibold">${escapeHtml(r.term)}</th><td>${escapeHtml(r.meaning)}</td></tr>`)
        .join('')}</tbody></table>`
    ) +
    faqHtml(g.faq, g.faqHeading)
  );
}

/** "Vì sao nên xem đội hình ở metatft.cc": the four points HomeWhySection shows, in the page's language */
function homeWhyHtml(lang: SiteLang): string {
  const w = homeWhy(lang);
  const items = w.points
    .map((p) => `<li><h3 class="text-[14px] font-semibold text-[#E4E7EC]">${escapeHtml(p.title)}</h3>${para(p.text)}</li>`)
    .join('');
  return section(w.heading, `<ul class="mt-2 grid gap-3">${items}</ul>`);
}

/** The visible guide of a tool page (ToolPageGuide shows the same text); '' outside vi/en */
function toolGuideHtml(lang: SiteLang, key: ToolGuideKey): string {
  const guide = toolPageGuide(lang, key);
  if (!guide) return '';
  return guide.sections.map((s) => section(s.heading, para(s.text))).join('') + faqHtml(guide.faq, guide.faqHeading);
}

/** /items: what each component builds into (RecipeByComponent shows the same lists); '' outside vi/en */
function recipeGuideHtml(lang: SiteLang): string {
  const guide = recipeGuideCopy(lang);
  if (!guide) return '';
  const groups = recipeGroups().map(({ component, recipes }) => {
    const rows = recipes.map(({ other, result }) => {
      const to = itemLink(lang, result.apiName);
      return `<li>+ ${escapeHtml(loc(lang, other))} = ${to ? link(to.href, to.text) : escapeHtml(loc(lang, result))}</li>`;
    });
    return `<h3 class="mt-3 text-[14px] font-semibold text-[#E4E7EC]">${escapeHtml(guide.groupHeading(loc(lang, component)))}</h3><ul class="mt-1 grid gap-1 sm:grid-cols-2 text-[13px]">${rows.join('')}</ul>`;
  });
  return section(guide.heading, groups.join(''));
}

/** "trên Smeech · 34%": who holds the emblem in this comp and on how many of its boards */
function emblemRowNote(lang: SiteLang, row: EmblemCompRow): string {
  const holder = row.fits[0]?.holderId ? champById.get(row.fits[0].holderId) : undefined;
  const share = row.fits[0]?.share;
  const name = holder ? loc(lang, holder) : '';
  return [name && (entityPageGuide(lang)?.heldBy(name) ?? name), share ? `${Math.round(share * 100)}%` : ''].filter(Boolean).join(' · ');
}

/** The page's opening screen: every emblem with its first comp, the same rows the page draws */
function emblemListHtml(lang: SiteLang, comps: MetaComp[]): string {
  const rules = getEmblemRules(tftData.setNumber);
  if (!rules) return '';
  const { rows } = emblemOverview(emblemLabPool(comps), rules);
  return `<ul class="mt-2 grid gap-1 sm:grid-cols-2 text-[13px]">${rows
    .map(({ emblem, top }) => {
      const item = itemLink(lang, emblem.id);
      if (!item) return '';
      const note = top && emblemRowNote(lang, top);
      const comp = top && link(pathFor(lang, 'comps', { kind: 'comp', id: top.comp.id }), compName(lang, top.comp));
      return `<li>${link(item.href, item.text)}${comp ? `: ${comp}` : ''}${note ? ` <span class="text-[#848B98]">· ${escapeHtml(note)}</span>` : ''}</li>`;
    })
    .join('')}</ul>`;
}

function buildTabPage(
  lang: SiteLang,
  tab: PageTab,
  comps: MetaComp[],
  origin: string,
  sync: SeoSyncInfo | null | undefined
): PageParts {
  if (tab === 'emblemLab') {
    const copy = EMBLEM_LAB_SEO[lang];
    const supported = supportsEmblemLab(tftData.setNumber);
    const h1 = tabLabel(lang, tab);
    if (!supported) return { title: copy.title, h1, description: copy.unavailable, body: para(copy.unavailable) };
    return {
      title: copy.title,
      h1,
      description: copy.description,
      body: para(copy.description) + section(copy.listHeading, emblemListHtml(lang, comps)) + toolGuideHtml(lang, 'emblemLab'),
      extraJsonLd: [webApplicationJsonLd(lang, origin, tab, h1, copy.description)],
    };
  }
  if (tab === 'rollAcademy') {
    const copy = ROLL_ACADEMY_SEO[lang];
    return { ...copy, body: para(copy.description) + toolGuideHtml(lang, 'rollAcademy'), extraJsonLd: [webApplicationJsonLd(lang, origin, tab, copy.h1, copy.description)] };
  }
  const copy = copyOf(lang);
  const title = copy.tabTitle(COPY_CTX)[tab];
  const desc = copy.tabDesc(COPY_CTX)[tab];
  const base: PageParts = { title, description: desc, h1: title, body: para(desc) };
  if (tab === 'builder' || tab === 'tools' || tab === 'players') base.body += toolGuideHtml(lang, tab);
  if (tab === 'builder' || tab === 'tools') base.extraJsonLd = [webApplicationJsonLd(lang, origin, tab, title, desc)];

  if (tab === 'comps') {
    // Every comp the page lists, each with its champions, as the rows name them
    const ranked = sortComps(comps);
    base.h1 = copy.compsH1(COPY_CTX);
    base.body += homeSummaryHtml(lang, comps, sync);
    base.body += section(
      copy.compTierList,
      `<ol class="mt-2 grid gap-1 text-[13px] list-decimal pl-5">${ranked
        .map(
          (c) =>
            `<li>${link(pathFor(lang, 'comps', { kind: 'comp', id: c.id }), compName(lang, c))} <span class="text-[#848B98]">· ${escapeHtml(copy.tier)} ${escapeHtml(c.tier)}${escapeHtml(compNumbersHtml(lang, c))}</span><br>${escapeHtml(lineupNames(c, (champ) => loc(lang, champ)))}</li>`
        )
        .join('')}</ol>`
    );
    if (lang === 'vi') base.body += homeMetaGuideHtml(comps);
    base.body += homeWhyHtml(lang);
    const pageUrl = `${origin}${pathFor(lang, 'comps')}`;
    base.extraJsonLd = [
      {
        '@type': 'ItemList',
        name: base.h1,
        itemListOrder: 'https://schema.org/ItemListOrderAscending',
        numberOfItems: ranked.length,
        itemListElement: ranked.map((c, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: compName(lang, c),
          url: `${origin}${pathFor(lang, 'comps', { kind: 'comp', id: c.id })}`,
          description: hasObservedSample(c)
            ? `${copy.tier} ${c.tier} · ${copy.avgShort(c.avgPlace.toFixed(2))} · Top 4 ${c.top4Rate.toFixed(1)}% · Win ${c.winRate.toFixed(1)}% · Pick ${c.pickRate.toFixed(1)}%`
            : `${copy.tier} ${c.tier}`,
        })),
      },
      datasetJsonLd(lang, origin, pageUrl, sync),
    ];
  }

  if (tab === 'explorer') {
    base.extraJsonLd = [datasetJsonLd(lang, origin, `${origin}${pathFor(lang, 'explorer')}`, sync, false)];
  }

  if (tab === 'database' || tab === 'explorer') {
    const champs = [...playableChampions].sort((a, b) => a.cost - b.cost || loc(lang, a).localeCompare(loc(lang, b)));
    base.body += section(
      copy.champions,
      linkList(champs.map((c) => ({ ...champLink(lang, c.apiName)!, note: copy.gold(c.cost) })))
    );
    base.body += section(
      copy.traits,
      linkList(tftData.traits.map((t) => ({ href: pathFor(lang, 'database', { kind: 'trait', id: t.apiName }), text: loc(lang, t) })))
    );
    base.body += section(
      copy.craftableItems,
      linkList(
        listCanonicalEntityIds('item')
          .map((id) => itemById.get(id))
          .filter((it) => it && (it.category === 'craftable' || it.category === 'component'))
          .map((it) => itemLink(lang, it!.apiName))
          .filter(nonNull)
      )
    );
  }

  return base;
}

/** Champion page: its items in each comp and its base stats (both on the page as icons and numbers), in the languages with a guide */
function unitBuildsHtml(lang: SiteLang, id: string, name: string, comps: readonly MetaComp[]): string {
  const guide = entityPageGuide(lang);
  if (!guide) return '';
  const builds = comps
    .map((m) => ({ m, u: m.units.find((u) => u.champId === id) }))
    .filter((x) => (x.u?.items.length ?? 0) >= 2)
    .slice(0, 6)
    .map(({ m, u }) => {
      const items = u!.items.map((i) => itemLink(lang, i)).filter(nonNull);
      const unit = `${escapeHtml(name)}${u!.stars > 1 ? ` ${u!.stars}★` : ''}`;
      const comp = link(pathFor(lang, 'comps', { kind: 'comp', id: m.id }), compName(lang, m));
      return `<li>${comp}: ${guide.unitBuild(unit, items.map((i) => link(i.href, i.text)).join(', '))}</li>`;
    });
  const s = champById.get(id)?.stats;
  return (
    section(guide.unitBuilds(name), builds.length ? `<ul class="mt-2 grid gap-1 text-[13px]">${builds.join('')}</ul>` : '') +
    section(guide.unitStats(name), para(s ? guide.unitStatsLine(s) : ''))
  );
}

function buildUnitPage(lang: SiteLang, id: string, comps: MetaComp[]): PageParts | null {
  const c = champById.get(id);
  if (!c || c.isSummon) return null;
  const copy = copyOf(lang);
  const name = loc(lang, c);
  // champion.traits holds Vietnamese trait names; resolve each to the locale's trait name
  const traits = c.traits
    .map((vi) => {
      const t = traitByName.get(vi);
      return t ? loc(lang, t) : vi;
    })
    .filter(Boolean);
  const localizedChamp = activeTable?.champions[c.apiName];
  const abilityName =
    localizedChamp?.abilityName || (usesEn(lang) ? c.ability.nameEn || c.ability.name : c.ability.name);
  const abilityDesc = cleanText(
    localizedChamp?.abilityDesc || (usesEn(lang) ? c.ability.descEn || c.ability.desc : c.ability.desc)
  );
  const items = c.recommendedItems.map((iid) => itemLink(lang, iid)).filter(nonNull);
  const inComps = sortComps(comps.filter((m) => m.units.some((u) => u.champId === id))).slice(0, 12);

  const intro = copy.unitIntro(name, c.cost, traits, COPY_CTX);
  const itemsText = items.length ? copy.recommendedItemsText(items.map((i) => i.text)) : '';
  // Two units can share a name (Set 19: K/DA Akali and True Damage Akali): qualify the title and H1
  // with the first trait so the two pages never carry identical headings
  const sharesName = tftData.champions.some(
    (o) => o.apiName !== c.apiName && !o.isSummon && (o.nameEn || o.name) === (c.nameEn || c.name)
  );
  const headName = sharesName && traits[0] ? `${name} (${traits[0]})` : name;

  // Unlockable champions (vi): how to unlock leads the title, the snippet and the page
  const unlockCond = lang === 'vi' && copy.unitUnlockLead ? cleanText(c.unlockCondition ?? '') : '';
  const unlockLead = unlockCond && copy.unitUnlockLead ? copy.unitUnlockLead(name, unlockCond) : '';
  const compsLead =
    copy.unitCompsLead && inComps.length ? copy.unitCompsLead(name, inComps.slice(0, 2).map((m) => compName(lang, m)), COPY_CTX) : '';

  return {
    title: unlockLead && copy.unitUnlockTitle ? copy.unitUnlockTitle(headName, COPY_CTX) : copy.unitTitle(headName, COPY_CTX),
    // Without Riot's numbers the ability text has gaps ("deals (AD / AP) damage"): keep it out of
    // the search snippet and name the comps the champion is played in instead
    description: truncate(
      unlockLead
        ? `${unlockLead}${compsLead ? ` ${compsLead}` : ''} ${intro}${itemsText}`
        : compsLead
        ? // "đội hình <tướng>" searches: the comps first, then who the champion is and what to build
          `${compsLead} ${intro}${itemsText}`
        : c.ability.valuesMissing
          ? `${intro}${itemsText}${inComps.length ? ` ${copy.compsWith(name)}: ${inComps.slice(0, 3).map((m) => compName(lang, m)).join(', ')}.` : ''}`
          : `${intro}${itemsText} ${abilityName}: ${abilityDesc}`,
      158
    ),
    h1: copy.unitH1(headName, COPY_CTX),
    body:
      para(intro + itemsText) +
      (unlockLead && copy.howToUnlock ? section(copy.howToUnlock, para(unlockLead)) : '') +
      section(copy.traits, linkList(c.traits.map((t) => traitLinkByName(lang, t)).filter(nonNull))) +
      section(
        `${copy.ability}: ${abilityName}`,
        para(abilityDesc) + (c.ability.valuesMissing ? para(copy.abilityValuesPending) : '')
      ) +
      section(copy.recommendedItems, linkList(items)) +
      section(
        copy.compsWith(name),
        linkList(
          inComps.map((m) => ({
            href: pathFor(lang, 'comps', { kind: 'comp', id: m.id }),
            text: compName(lang, m),
            // Real numbers per comp make each champion page its own (thin, near-identical pages rank poorly)
            note:
              copy.compStatsNote && (m.gamesSampled ?? 0) > 0 && !m.lowSample
                ? copy.compStatsNote(m.tier, m.avgPlace, m.top4Rate)
                : `${copy.tier} ${m.tier}`,
          }))
        )
      ) +
      unitBuildsHtml(lang, id, name, inComps),
  };
}

/** Item stats are quoted only from a sample this large (the count itself is never shown). */
const ITEM_STATS_MIN_GAMES = 100;

function buildItemPage(
  lang: SiteLang,
  id: string,
  comps: MetaComp[],
  sync: SeoSyncInfo | null | undefined
): PageParts | null {
  const it = itemById.get(id);
  if (!it) return null;
  const name = loc(lang, it);
  const desc = locDesc(lang, it);
  const recipe = it.composition.map((cid) => itemLink(lang, cid)).filter(nonNull);
  const usedIn =
    it.category === 'component'
      ? tftData.items
          .filter((x) => x.composition.includes(it.apiName) && !x.apiName.startsWith('DA_'))
          .map((x) => itemLink(lang, x.apiName))
          .filter(nonNull)
      : [];
  const copy = copyOf(lang);
  const recipeText = recipe.length === 2 ? copy.recipeText(recipe[0].text, recipe[1].text) : '';
  // Components have one-line stats ("+10% Attack Speed"): name what they build into, so the
  // snippet answers "what does this make" instead of a 40-character description
  const usedInText = usedIn.length ? ` ${copy.buildsInto}: ${usedIn.slice(0, 5).map((l) => l.text).join(', ')}.` : '';

  // An emblem is rarely in a comp's listed build: its comps are Emblem Lab's answer for it (the same rows, order and
  // holder), so this page, the tool and the tier list never disagree
  const emblemRules = it.category === 'emblem' ? getEmblemRules(tftData.setNumber) : null;
  const emblemUses = (emblemRules ? findEmblemComps(emblemLabPool(comps), emblemRules, [it.apiName]).rows : []).slice(0, 8).map((row) => ({
    href: pathFor(lang, 'comps', { kind: 'comp', id: row.comp.id }),
    text: compName(lang, row.comp),
    note: emblemRowNote(lang, row),
  }));
  if (emblemRules) emblemUses.push({ href: pathFor(lang, 'emblemLab'), text: EMBLEM_LAB_LABEL[lang], note: '' });

  const guide = entityPageGuide(lang);
  let extra = guide ? '' : section(EMBLEM_LAB_SEO[lang].compsFor(name), linkList(emblemUses));
  if (guide) {
    const emblemTrait = it.emblemTraitName ? traitLinkByName(lang, it.emblemTraitName) : null;
    const stat = sync?.entityStats?.items.find((r) => r.id === it.apiName);
    const statsText =
      stat && stat.games >= ITEM_STATS_MIN_GAMES
        ? `${guide.itemStats(name, stat.tier, stat.avgPlace.toFixed(2), stat.top4Rate.toFixed(1), stat.winRate.toFixed(1))} ${guide.itemVsAverage(stat.avgPlace, itemsMeanOf(stat))}`
        : '';
    const holders = playableChampions
      .filter((c) => c.recommendedItems.includes(it.apiName))
      // Late-game holders first: they are who the item is usually built for
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 12)
      .map((c) => ({ ...champLink(lang, c.apiName)!, note: copy.gold(c.cost) }));
    // Artifacts and radiants: the same comps and holders the page and the tier list's "Đồ đang có" show
    const handedUses = compsForHandedItem(comps, it.apiName).map(({ comp, holders }) => {
      const holder = holders[0] ? champById.get(holders[0]) : undefined;
      return {
        href: pathFor(lang, 'comps', { kind: 'comp', id: comp.id }),
        text: compName(lang, comp),
        note: holder ? guide.heldBy(loc(lang, holder)) : '',
      };
    });
    const compUses = emblemUses.length ? emblemUses : handedUses.length ? handedUses : sortComps(comps)
      .flatMap((m) => {
        const holder = m.units.find((u) => u.items?.includes(it.apiName));
        const champ = holder ? champById.get(holder.champId) : undefined;
        return champ
          ? [{ href: pathFor(lang, 'comps', { kind: 'comp', id: m.id }), text: compName(lang, m), note: guide.heldBy(loc(lang, champ)) }]
          : [];
      })
      .slice(0, 8);
    const related = indexableItemIds()
      .map((rid) => itemById.get(rid)!)
      .filter((x) => x.category === it.category && x.apiName !== it.apiName)
      .slice(0, 12)
      .map((x) => itemLink(lang, x.apiName))
      .filter(nonNull);
    extra =
      (emblemTrait ? para(guide.emblemGrants(name, emblemTrait.text)) : '') +
      section(guide.inGames, para(statsText)) +
      section(guide.howToUse, para(guide.itemCategoryGuide[it.category] ?? '')) +
      (emblemTrait ? section(copy.traits, linkList([emblemTrait])) : '') +
      section(guide.holders(name), linkList(holders)) +
      section(guide.compsUsing(name), linkList(compUses)) +
      section(guide.relatedItems, linkList(related));
  }

  return {
    title: (it.category === 'emblem' ? copy.emblemTitle : copy.itemTitle)(name, COPY_CTX),
    description: truncate(
      withDescTail(lang, `${name}: ${sentence(lang, desc)}${recipeText}${usedInText}`, it.category === 'emblem' ? copy.emblemDescTail : copy.itemDescTail),
      158
    ),
    h1: copy.itemH1(name),
    body: para(desc) + section(copy.recipe, linkList(recipe)) + section(copy.buildsInto, linkList(usedIn)) + extra,
    // Quality gate on the source (VI) text so every locale agrees; CJK text is naturally shorter
    indexable: cleanText(it.desc).length >= 20,
  };
}

/** Canonical item ids that own an indexable page (the sitemap's item set). */
function indexableItemIds(): string[] {
  return listCanonicalEntityIds('item').filter((rid) => {
    const x = itemById.get(rid);
    return Boolean(x && cleanText(x.desc).length >= 20);
  });
}

function buildTraitPage(lang: SiteLang, id: string, comps: MetaComp[]): PageParts | null {
  const t = traitById.get(id);
  if (!t) return null;
  const name = loc(lang, t);
  // Same cleaning as the trait page/tooltip: no "(1) …" repeat of the intro, no score tables
  const descLines = cleanTraitDescLines(locRawDesc(lang, t)).map((l) => cleanText(l)).filter(Boolean);
  const desc = descLines.join(' ') || locDesc(lang, t);
  // Unique traits have only a "(1) …" line: keep its text, not the breakpoint marker
  const intro = (descLines[0] ?? desc).replace(/^\(\d+\)\s*/, '');
  const breakpoints = [...new Set(t.effects.map((e) => e.minUnits))].sort((a, b) => a - b);
  const champs = playableChampions
    .filter((c) => c.traits.includes(t.name) || (t.nameEn && c.traitsEn?.includes(t.nameEn)))
    .sort((a, b) => a.cost - b.cost);
  const copy = copyOf(lang);
  const bpText = breakpoints.length ? copy.breakpointsText(breakpoints) : '';
  const champText = champs.length ? copy.championsText(champs.map((c) => loc(lang, c))) : '';

  // The comps the page lists (TraitDetailPage: same function, same first 8). The head asks the static comps, which the
  // browser has too: it rebuilds the title without the live list, and the two must agree
  const inComps = traitCompStats(t, comps).comps.slice(0, 8).map((c) => c.comp);
  const hasComps = traitCompStats(t, META_COMPS).comps.length > 0;
  const lead = hasComps && inComps.length && copy.traitCompsLead ? copy.traitCompsLead(name, inComps.slice(0, 2).map((m) => compName(lang, m))) : '';

  return {
    title: (hasComps && copy.traitCompsTitle ? copy.traitCompsTitle : copy.traitTitle)(name, COPY_CTX),
    description: truncate(`${lead}${lead && ' '}${name}: ${sentence(lang, intro)}${bpText}${champText}`, 158),
    h1: (hasComps && copy.traitCompsH1 ? copy.traitCompsH1 : copy.traitH1)(name, COPY_CTX),
    body:
      para(desc) +
      para(bpText.trim()) +
      section(
        copy.traitComps?.(name) ?? '',
        copy.traitComps
          ? linkList(
              inComps.map((m) => ({
                href: pathFor(lang, 'comps', { kind: 'comp', id: m.id }),
                text: compName(lang, m),
                note: copy.compStatsNote && hasObservedSample(m) && !m.lowSample ? copy.compStatsNote(m.tier, m.avgPlace, m.top4Rate) : `${copy.tier} ${m.tier}`,
              }))
            )
          : ''
      ) +
      section(
        copy.traitChampions(name),
        linkList(champs.map((c) => ({ ...champLink(lang, c.apiName)!, note: copy.gold(c.cost) })))
      ),
  };
}

/** The text with a full stop unless it already ends a sentence: 。 in Japanese and Chinese */
function sentence(lang: SiteLang, text: string): string {
  const trimmed = text.trim();
  return /[.!?…。！？]$/.test(trimmed) ? trimmed : `${trimmed}${lang === 'ja' || lang === 'zh-tw' ? '。' : '.'}`;
}

/** Appends a locale's closing sentence to a description shorter than ~90 characters. */
function withDescTail(lang: SiteLang, text: string, tail: string | undefined): string {
  const trimmed = text.trim();
  return !tail || trimmed.length >= 90 ? trimmed : `${sentence(lang, trimmed)} ${tail}`;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * What may not touch a name in running text, before and after it: letters and digits where words are spaced. Korean
 * adds its particle to the name, Japanese only tells a katakana name from a longer one, Chinese has no word break.
 */
const NAME_EDGES: Partial<Record<SiteLang, readonly [string, string]>> = {
  ko: ['(?<![\\p{L}\\p{N}])', ''],
  ja: ['(?<![\\p{Script=Katakana}ー])', '(?![\\p{Script=Katakana}ー])'],
  'zh-tw': ['', ''],
};
const WORD_EDGES = ['(?<![\\p{L}\\p{N}])', '(?![\\p{L}\\p{N}])'] as const;

/**
 * Traits, items and champions whose names appear in an effect text ("Gain 1 Thief's Gloves" →
 * Thief's Gloves), as links. Whole names only, those under 3 characters skipped.
 */
function mentionedEntityLinks(lang: SiteLang, text: string, limit = 8) {
  const candidates = [
    ...tftData.traits.map((t) => ({ name: loc(lang, t), href: pathFor(lang, 'database', { kind: 'trait', id: t.apiName }) })),
    ...indexableItemIds().map((rid) => {
      const x = itemById.get(rid)!;
      return { name: loc(lang, x), href: pathFor(lang, 'database', { kind: 'item', id: x.apiName }) };
    }),
    ...playableChampions.map((c) => ({ name: loc(lang, c), href: pathFor(lang, 'database', { kind: 'unit', id: c.apiName }) })),
  ];
  const seen = new Set<string>();
  const out: Array<{ href: string; text: string }> = [];
  // A plain substring check first: compiling ~290 Unicode regexes cost an isolate ~215 ms on its first augment page
  // (31/12/2026), and nearly every name is absent from the text anyway
  const lowerText = text.toLowerCase();
  const [before, after] = NAME_EDGES[lang] ?? WORD_EDGES;
  // Longest names first, so "Thief's Gloves" wins over a shorter name inside it
  for (const c of candidates.sort((a, b) => b.name.length - a.name.length)) {
    if (out.length >= limit) break;
    if (c.name.length < 3 || seen.has(c.href) || !lowerText.includes(c.name.toLowerCase())) continue;
    if (!new RegExp(`${before}${escapeRegExp(c.name)}${after}`, 'iu').test(text)) continue;
    seen.add(c.href);
    out.push({ href: c.href, text: c.name });
  }
  return out;
}

function buildAugmentPage(lang: SiteLang, id: string, comps: MetaComp[], live: boolean): PageParts | null {
  const a = tftData.augments.find((x) => x.apiName === id);
  if (!a) return null;
  const name = loc(lang, a);
  const desc = locDesc(lang, a);
  const copy = copyOf(lang);
  const tierLabel = copy.augmentTier[a.tierLevel] ?? '';
  // Two different augments can share a Vietnamese name ("Nhân Bản" = Replication and Cloning); the vi title has no tier
  const sharesName = lang === 'vi' && tftData.augments.some((x) => x.name === a.name && x.tierLevel !== a.tierLevel);
  const titleName = sharesName ? `${name} (${tierLabel.replace(/^Lõi /, '')})` : name;
  const guide = entityPageGuide(lang);

  let body = para(`${tierLabel}. ${desc}`);
  if (guide) {
    const catKey = augmentCategoryKey(a.category);
    const catName = catKey ? guide.augmentCategoryName[catKey] : null;
    const stages = (a.stages ?? []).filter((st): st is AugmentStage => st in guide.augmentStageAdvice);
    // Real comp guides that pick this augment; the section (and its heading) is left out when none do
    const names = distinctCompNames(lang, compUniverse(comps, live), liveIds(comps, live));
    // Same list as the page (src/lib/augment-fit.ts)
    const general = isGeneralAugment(a.apiName) ? generalAugmentComps(a.apiName, comps) : [];
    const picking = (general.length ? general : compsPickingAugment(a.apiName, comps, live))
      .slice(0, 8)
      .map((m) => ({
        href: pathFor(lang, 'comps', { kind: 'comp', id: m.id }),
        text: names.get(m.id) ?? compName(lang, m),
        note: `${copy.tier} ${m.tier}`,
      }));
    const related = listCanonicalEntityIds('augment')
      .map((rid) => tftData.augments.find((x) => x.apiName === rid))
      .filter(
        (x): x is NonNullable<typeof x> =>
          Boolean(x) && x!.apiName !== a.apiName && x!.tierLevel === a.tierLevel && x!.category === a.category && cleanText(x!.desc).length >= 20
      )
      .slice(0, 12)
      .map((x) => ({ href: pathFor(lang, 'database', { kind: 'augment', id: x.apiName }), text: loc(lang, x) }));
    body =
      para(`${guide.augmentIntro(name, tierLabel, catName, SET_NUMBER, PATCH)} ${desc}`) +
      section(guide.howToUse, para(catKey ? guide.augmentCategoryGuide[catKey] : '') + para(guide.augmentTierGuide[a.tierLevel])) +
      section(guide.whenOffered, stages.length ? para(`${guide.augmentStages(stages)} ${guide.augmentStageAdvice[stages[0]]}`) : '') +
      section(guide.mentioned, linkList(mentionedEntityLinks(lang, desc))) +
      section(guide.compsUsing(name), linkList(picking)) +
      section(guide.relatedAugments(catName, tierLabel), linkList(related));
  }

  return {
    title: copy.augmentTitle(titleName, tierLabel, COPY_CTX),
    // Short effects ("Gain 2 gold") get a closing line so the snippet is not a bare fragment
    description: truncate(withDescTail(lang, `${name} (${tierLabel}): ${desc}`, copy.augmentDescTail), 158),
    h1: copy.augmentH1(name),
    body,
    // Quality gate on the source (VI) text so every locale agrees; CJK text is naturally shorter
    indexable: isAugmentIndexable(a, augmentsPickedByComps(comps, live)),
  };
}

/**
 * Comp page "game plan" from the comp's own data: play style, opening units, when to commit, components,
 * augments and how often the comp is contested. Every line is skipped when its data is missing, so a
 * bundled guide without ranked boards says no more than it knows. vi/en only (copy.compPlan).
 */
function compPlanHtml(lang: SiteLang, c: MetaComp): string {
  const plan = copyOf(lang).compPlan;
  if (!plan) return '';
  const vi = lang === 'vi';
  const champs = (ids: readonly string[]) => ids.map((id) => champLink(lang, id)).filter(nonNull);
  const items = (ids: readonly string[]) => ids.map((id) => itemLink(lang, id)).filter(nonNull);
  const augments = (c.bestAugments ?? [])
    .map((id) => tftData.augments.find((a) => a.apiName === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a && cleanText(a.desc).length >= 20))
    .map((a) => ({ href: pathFor(lang, 'database', { kind: 'augment', id: a.apiName }), text: loc(lang, a) }));
  const row = (label: string, links: Array<{ href: string; text: string }>) =>
    links.length ? `<li>${escapeHtml(label)}: ${links.map((l) => link(l.href, l.text)).join(', ')}</li>` : '';
  // whenToPlay is Vietnamese text written by the comp builder ("Shyvana 2★"): quoted on vi pages only
  const when = vi ? (c.whenToPlay ?? []).map((w) => cleanText(w)).filter(Boolean) : [];
  const rows = [
    row(plan.early, champs(c.earlyUnits ?? [])),
    when.length ? `<li>${escapeHtml(plan.when)}: ${escapeHtml(when.join('; '))}</li>` : '',
    row(plan.carousel, items(c.carouselPriority ?? [])),
    row(plan.augments, augments),
  ].join('');
  const cs = c.contestStats;
  const contest =
    hasObservedSample(c) && cs && cs.contestedGames >= 30 && Number.isFinite(cs.avgContested) && Number.isFinite(cs.avgAlone)
      ? plan.contest(cs.rate.toFixed(0), cs.avgContested.toFixed(2), cs.avgAlone.toFixed(2))
      : '';
  const style = c.playstyle && c.difficulty ? plan.style(c.playstyle, c.difficulty, c.contested) : '';
  if (!rows && !contest && !style) return '';
  return section(
    plan.heading,
    para(style) + (rows ? `<ul class="mt-2 list-disc pl-5 text-[13px] text-[#C9CDD4] space-y-1">${rows}</ul>` : '') + para(contest)
  );
}

function buildCompPage(
  lang: SiteLang,
  id: string,
  comps: MetaComp[],
  live: boolean,
  sync: SeoSyncInfo | null | undefined
): PageParts | null {
  const universe = compUniverse(comps, live);
  const c = universe.find((x) => x.id === id);
  if (!c) return null;
  const name = distinctCompNames(lang, universe, liveIds(comps, live)).get(c.id) ?? compName(lang, c);
  const copy = copyOf(lang);
  const subtitle = usesEn(lang) ? compText(c.subtitleEn || c.subtitle) : c.subtitle;
  const plan = holdRollLevelInGuide(usesEn(lang) ? COMP_COACHING_EN[c.id]?.guide ?? [] : c.guide, c.playstyle);
  const guide = usesEn(lang) ? plan.map((line) => compGuideLine(lang, line)) : plan;
  const units = [...c.units].sort((a, b) => (champById.get(a.champId)?.cost ?? 0) - (champById.get(b.champId)?.cost ?? 0));
  const carries = units.filter((u) => u.items.length >= 2);
  // A guide without ranked boards behind it gets its tier only, never placeholder numbers. Live numbers
  // name the server they come from: the app shows one server's (VN2 for crawlers), audit P2-14
  const statLine = hasObservedSample(c)
    ? copy.compStatLine(
        c.tier,
        c.avgPlace.toFixed(2),
        c.top4Rate.toFixed(1),
        c.winRate.toFixed(1),
        sync?.region ? copy.serverScope(sync.region) : undefined
      )
    : `${copy.tier} ${c.tier}.`;
  // The subtitle often already names the carries from real games ("Chủ lực: Malzahar, Alune, …");
  // adding the guide's own carry list after it printed "Chủ lực:" twice with two different lists
  const carryLabel = copy.carriesText(['§']).split('§')[0].trim();
  const subtitleNamesCarries = Boolean(carryLabel) && cleanText(subtitle).includes(carryLabel);
  const carryText =
    carries.length && !subtitleNamesCarries
      ? copy.carriesText(carries.map((u) => loc(lang, champById.get(u.champId) ?? { name: u.champId })))
      : '';

  return {
    title: copy.compTitle(name, COPY_CTX),
    description: truncate(
      `${copy.compDescLead ? `${copy.compDescLead(name, COPY_CTX)}. ` : `${name}: `}${cleanText(subtitle)}. ${statLine}${carryText}`,
      158
    ),
    h1: copy.compH1(name, COPY_CTX),
    body:
      para(`${cleanText(subtitle)}. ${statLine}`) +
      section(
        copy.champsAndItems,
        `<ul class="mt-2 grid gap-1 text-[13px]">${units
          .map((u) => {
            const cl = champLink(lang, u.champId);
            if (!cl) return '';
            const itemLinks = u.items.map((iid) => itemLink(lang, iid)).filter(nonNull);
            return `<li>${link(cl.href, cl.text)}${u.stars > 1 ? ` ${u.stars}★` : ''}${
              itemLinks.length ? ` <span class="text-[#848B98]">—</span> ${itemLinks.map((i) => link(i.href, i.text)).join(', ')}` : ''
            }</li>`;
          })
          .join('')}</ul>`
      ) +
      section(
        copy.howToPlay,
        guide.length
          ? `<ul class="mt-2 list-disc pl-5 text-[13px] text-[#C9CDD4] space-y-1">${guide.map((g) => `<li>${escapeHtml(cleanText(g))}</li>`).join('')}</ul>`
          : ''
      ) +
      compPlanHtml(lang, c),
    // A bundled guide the live list does not carry (unseen in ranked) still opens, but is not a current
    // comp: noindex and out of the sitemap (audit P2-14). Without a live list nothing can be judged.
    indexable: !live || comps.some((x) => x.id === c.id),
  };
}

// ---------------------------------------------------------------------------
// Assembly
// ---------------------------------------------------------------------------

/** The cheat sheet's tables as text (vi/en, the languages its page is indexed in): the same data the app draws. */
function cheatSheetHtml(lang: SiteLang): string {
  if (lang !== 'vi' && lang !== 'en') return '';
  const say = (vi: string, en: string) => (lang === 'vi' ? vi : en);
  const pct = (n: number) => `${lang === 'vi' ? String(n).replace('.', ',') : n}%`;
  const table = (heads: string[], rows: string[][]) =>
    `<table class="mt-2 text-[13px]"><thead><tr>${heads.map((h) => `<th scope="col" class="pr-4 text-left">${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
      .map((r) => `<tr>${r.map((c) => `<td class="pr-4">${escapeHtml(c)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table>`;
  const costs = [1, 2, 3, 4, 5];
  const { interestStepGold, interestMax, streak } = SET19_ECONOMY;
  return (
    section(
      say('Tỉ lệ ra tướng và XP', 'Shop odds and XP'),
      table(
        [say('Cấp', 'Level'), ...costs.map((c) => say(`${c} vàng`, `${c}-cost`)), say('XP lên cấp', 'XP to level up')],
        [
          ...Object.entries(SHOP_ODDS_BY_LEVEL).map(([level, odds]) => [level, ...odds.map((o) => pct(o)), String(XP_TO_NEXT_LEVEL[Number(level)] ?? '–')]),
          [say('Số bản', 'Pool'), ...costs.map((c) => String(POOL_SIZE_BY_COST[c])), ''],
        ]
      )
    ) +
    section(
      say('Vàng và máu', 'Gold and health'),
      para(say(`Lợi tức: mỗi ${interestStepGold} vàng đang giữ được thêm 1 vàng, tối đa ${interestMax}.`, `Interest: 1 gold per ${interestStepGold} saved, up to ${interestMax}.`)) +
        para(
          say('Chuỗi thắng hoặc thua: ', 'Win or loss streak: ') +
            streak.map((s) => say(`từ ${s.minStreak} trận +${s.gold} vàng`, `${s.minStreak} or more +${s.gold} gold`)).join(', ') + '.'
        ) +
        para(
          say('Máu mất khi thua (cộng 1 cho mỗi tướng địch còn sống): ', 'Health lost on a defeat (plus 1 per enemy left): ') +
            STAGE_DAMAGE.map((s) => say(`giai đoạn ${s.stage}: ${s.hp}`, `stage ${s.stage}: ${s.hp}`)).join(', ') + '.'
        )
    ) +
    section(
      say('Kỳ ngộ mở màn', 'Encounter odds'),
      table([say('Kỳ ngộ', 'Encounter'), say('Tỉ lệ', 'Chance'), say('Tác dụng', 'Effect')], ENCOUNTERS.map((e) => [e.name[lang], pct(e.pct), e.effect[lang]]))
    ) +
    section(
      say('Trong quả cầu có gì', 'Loot orbs'),
      ORBS.map((o) => {
        const name = { silver: say('Cầu bạc', 'Silver orb'), blue: say('Cầu xanh', 'Blue orb'), gold: say('Cầu vàng', 'Gold orb'), prismatic: say('Cầu kim cương', 'Prismatic orb') }[o.orb];
        return para(`${name}, ${o.when[lang].toLowerCase()}: ${o.rewards.map(([p, r]) => `${rewardText(r, lang)} (${pct(p)})`).join('; ')}.`);
      }).join('')
    ) +
    `<p class="mt-3 text-[13px]">${link(buildSitePath({ lang, tab: 'database', detail: null, hub: 'items' }).pathname, HUB_COPY[lang](COPY_CTX).items.h1)}</p>`
  );
}

/** /champions, /items, /traits, /augments, /tao-tac, /anh-sang: crawlable list pages linking every entity page; /universe: its description. */
function buildHubPage(lang: SiteLang, hub: EntityHub): PageParts {
  const copy = copyOf(lang);
  const hc = HUB_COPY[lang](COPY_CTX)[hub];
  let body = para(hc.description);
  if (hub === 'universe') body += toolGuideHtml(lang, 'universe');
  if (hub === 'cheat-sheet') body += cheatSheetHtml(lang) + toolGuideHtml(lang, 'cheatSheet');

  if (hub === 'champions') {
    for (const cost of [...new Set(playableChampions.map((c) => c.cost))].sort((a, b) => a - b)) {
      const champs = playableChampions
        .filter((c) => c.cost === cost)
        .sort((a, b) => loc(lang, a).localeCompare(loc(lang, b)));
      body += section(
        copy.gold(cost),
        linkList(
          champs.map((c) => ({
            ...champLink(lang, c.apiName)!,
            note: c.traits
              .map((vi) => {
                const t = traitByName.get(vi);
                return t ? loc(lang, t) : vi;
              })
              .join(', '),
          }))
        )
      );
    }
  } else if (hub === 'items') {
    const canonical = listCanonicalEntityIds('item')
      .map((id) => itemById.get(id))
      .filter(nonNull);
    const recipes = canonical.filter((it) => it.category === 'craftable' && it.composition.length === 2);
    body += section(
      copy.craftableItems,
      `<ul class="mt-2 grid gap-1 sm:grid-cols-2 text-[13px]">${recipes
        .map((it) => {
          const [a, b] = it.composition.map((cid) => itemLink(lang, cid));
          const self = itemLink(lang, it.apiName)!;
          return `<li>${link(self.href, self.text)}${
            a && b ? ` <span class="text-[#848B98]">= ${escapeHtml(a.text)} + ${escapeHtml(b.text)}</span>` : ''
          }</li>`;
        })
        .join('')}</ul>`
    );
    for (const cat of ['component', 'emblem', 'radiant', 'artifact'] as const) {
      const list = canonical.filter((it) => it.category === cat).map((it) => itemLink(lang, it.apiName)).filter(nonNull);
      if (list.length) body += section(copy.itemCategory[cat], linkList(list));
    }
    body += recipeGuideHtml(lang) + toolGuideHtml(lang, 'items');
  } else if (hub === 'traits') {
    body += linkList(
      tftData.traits.map((t) => ({
        href: pathFor(lang, 'database', { kind: 'trait', id: t.apiName }),
        text: loc(lang, t),
        note: [...new Set(t.effects.map((e) => e.minUnits))].sort((a, b) => a - b).join('/'),
      }))
    );
  } else if (hub === 'augments') {
    for (const tier of [3, 2, 1] as const) {
      const list = listCanonicalEntityIds('augment')
        .map((id) => tftData.augments.find((a) => a.apiName === id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a && a.tierLevel === tier && cleanText(a.desc).length >= 20))
        .map((a) => ({ href: pathFor(lang, 'database', { kind: 'augment', id: a.apiName }), text: loc(lang, a) }));
      if (list.length) body += section(copy.augmentTier[tier], linkList(list));
    }
    body += toolGuideHtml(lang, 'augments');
  } else if (hub === 'artifacts' || hub === 'radiant-items') {
    // The order is live and drawn by the app; the served text is every item of the group with what it does
    const kind = hub === 'artifacts' ? 'artifact' : 'radiant';
    const items = rankableItems(listCanonicalEntityIds('item').map((id) => itemById.get(id)).filter(nonNull), kind)
      .sort((a, b) => loc(lang, a).localeCompare(loc(lang, b)));
    body += section(copy.itemCategory[kind], linkList(items.map((it) => ({ ...itemLink(lang, it.apiName)!, note: locDesc(lang, it) }))));
    body += toolGuideHtml(lang, kind === 'artifact' ? 'artifacts' : 'radiantItems');
    const other = hub === 'artifacts' ? 'radiant-items' : 'artifacts';
    body += `<p class="mt-3 text-[13px]">${link(buildSitePath({ lang, tab: 'database', detail: null, hub: other }).pathname, HUB_COPY[lang](COPY_CTX)[other].h1)}</p>`;
  }

  return { title: hc.title, description: hc.description, h1: hc.h1, body };
}

/**
 * /legal: privacy, public player data, terms, data sources, contact. Title and description follow the
 * page locale (INFO_PAGE_COPY); the policy text is VI/EN, so other locales mark the English text lang="en".
 */
function buildLegalPage(lang: SiteLang): PageParts {
  const copy = legalCopy(lang);
  const head = INFO_PAGE_COPY[lang].legal;
  const textLang = lang === 'vi' || lang === 'en' ? '' : ' lang="en"';
  return {
    title: head.title,
    description: head.description,
    h1: head.title,
    body:
      para(copy.updated(LEGAL_UPDATED)) +
      copy.sections
        .map((sec) => `<section id="${sec.id}"${textLang}>${section(sec.title, sec.paragraphs.map((p) => para(p)).join(''))}</section>`)
        .join(''),
  };
}

/** /lien-he (VI) · /{lang}/contact: contact channels and community channels, in the page locale (INFO_PAGE_COPY). */
function buildContactPage(lang: SiteLang): PageParts {
  const copy = INFO_PAGE_COPY[lang].contact;
  const channels = socialChannelsFor(lang);
  return {
    title: copy.title,
    description: copy.description,
    h1: copy.h1,
    body:
      para(copy.intro) +
      linkList([
        { href: CONTACT_TELEGRAM_URL, text: `Telegram: ${CONTACT_TELEGRAM_LABEL}` },
        { href: `mailto:${LEGAL_CONTACT_EMAIL}`, text: `Email: ${LEGAL_CONTACT_EMAIL}` },
      ]) +
      (channels.length
        ? section(
            copy.community,
            linkList(channels.map((c) => ({ href: c.url!, text: `${c.name}${c.handle ? ` ${c.handle}` : ''}` })))
          )
        : ''),
  };
}

/**
 * /bai-di (VI) · /{lang}/offbeat-comps: the hand-picked off-meta comps, each with its hook, how it is played
 * and our TikTok guide video. Static data (offbeat-comps-set19.json), so the crawlable copy is the real list.
 */
function buildOffbeatPage(lang: SiteLang): PageParts {
  const vi = lang === 'vi';
  const copy = OFFBEAT_PAGE_COPY[lang];
  const comps = OFFBEAT_COMPS;
  const list = comps.length
    ? `<ol class="mt-3 grid gap-2 text-[13px] leading-snug text-[#C9CDD4] list-decimal pl-5">${comps
        .map((c) => {
          const en = COMP_COACHING_EN[c.id];
          const name = compName(lang, c);
          const hook = vi ? c.offbeat?.hook : compText(c.offbeat?.hookEn);
          const tip = vi ? c.guide?.[0] : compGuideLine(lang, (en?.guide ?? c.guide)?.[0] ?? '');
          const video =
            (c.offbeat?.videoUrl ? ` ${link(c.offbeat.videoUrl, vi ? 'Xem video' : copy?.video ?? 'Watch the video')}` : '') +
            (c.offbeat?.fbUrl ? ` ${link(c.offbeat.fbUrl, 'Facebook')}` : '');
          return `<li><strong class="text-[#E4E7EC]">${escapeHtml(name)}</strong>${hook ? `: ${escapeHtml(hook)}.` : ''}${tip ? ` ${escapeHtml(tip)}.` : ''}${video}</li>`;
        })
        .join('')}</ol>`
    : '';
  return {
    title: vi ? `Bài Dị ĐTCL Mùa ${SET_NUMBER} (${PATCH}): ${comps.length} Giáo Án Dị Có Video` : copy?.title(SET_NUMBER) ?? `Offbeat TFT Set ${SET_NUMBER} comps with guide videos`,
    description: vi
      ? `${comps.length} bài dị ĐTCL (DTCL) Mùa ${SET_NUMBER}, bản ${PATCH}: đội hình, đồ, đội đầu game, cách lên cấp và video hướng dẫn từng bài.`
      : copy?.description(comps.length, SET_NUMBER) ?? `${comps.length} offbeat TFT Set ${SET_NUMBER} comps: board, items, how to play and guide videos.`,
    h1: vi ? `Bài dị ĐTCL Mùa ${SET_NUMBER}` : copy?.h1(SET_NUMBER) ?? `Offbeat TFT Set ${SET_NUMBER} comps`,
    body:
      para(
        vi
          ? 'Giáo án lạ, nằm ngoài bảng xếp bậc. Mỗi bài có đội hình đầy đủ, đồ cho chủ lực, cách lên cấp, kèm video hướng dẫn trên TikTok.'
          : copy?.intro ?? 'Odd builds kept outside the tier list. Each comes with its full board, carry items and levelling plan, with our TikTok guide videos.'
      ) + list + toolGuideHtml(lang, 'offbeat'),
    indexable: comps.length > 0,
  };
}

/** /faq: the tier-list FAQ with live numbers, in the page's language. */
function buildFaqPage(lang: SiteLang, comps: MetaComp[], sync: SeoSyncInfo | null | undefined): PageParts | null {
  const phrases = (homeFaqPhrases as Partial<Record<SiteLang, Record<string, string>>>)[lang];
  const faq = buildHomeFaq({
    lang,
    phrases: (en) => phrases?.[en],
    compName: (c) => compName(lang, c),
    entityName: (e) => loc(lang, e),
    comps,
    patch: PATCH,
    matchesSampled: sync?.matchesSampled,
    windowDays: sync?.windowDays,
    weightedWindow: sync?.weightedWindow,
    ladderPlayers: sync?.ladderPlayers,
    region: sync?.region,
    lastSyncAt: sync?.lastSyncAt,
    pbeSet: PBE_SET?.setNumber ?? null,
    units: sync?.entityStats?.units,
    items: sync?.entityStats?.items,
    augments: sync?.entityStats?.augments,
  });
  const head = INFO_PAGE_COPY[lang].faq;
  return {
    title: head.title,
    // No ranked-data claim: the browser rebuilds this head without the sync status, so it must hold
    // both before and after a new set's first ranked games (the answers themselves say which applies)
    description: head.description,
    h1: head.h1,
    body: faqHtml(faq, head.h1),
    extraJsonLd: [faqJsonLd(faq)],
  };
}

const NEWS_COPY: Record<SiteLang, { title: string; h1: string; description: string; sources: string; related: string; all: string }> = {
  vi: {
    title: 'Tin tức ĐTCL: bản cập nhật, mùa mới và hướng dẫn',
    h1: 'Bài viết mới nhất',
    description:
      'Tóm tắt bản cập nhật ĐTCL, tổng quan mùa mới và hướng dẫn chơi Đấu Trường Chân Lý, viết bởi MetaTFT.cc dựa trên nguồn chính thức của Riot.',
    sources: 'Nguồn chính thức',
    related: 'Bài viết liên quan',
    all: 'Tất cả bài viết',
  },
  en: {
    title: 'TFT articles: patch summaries, new sets and guides',
    h1: 'Latest articles',
    description: 'TFT patch summaries, new set overviews and guides by MetaTFT.cc, based on official Riot sources.',
    sources: 'Official sources',
    related: 'Related articles',
    all: 'All articles',
  },
  ko: {
    title: '롤토체스 아티클: 패치 요약, 새 시즌, 가이드',
    h1: '최신 아티클',
    description: 'MetaTFT.cc가 Riot 공식 자료를 바탕으로 정리한 롤토체스 패치 요약, 새 시즌 소개, 가이드.',
    sources: '공식 출처',
    related: '관련 아티클',
    all: '모든 아티클',
  },
  ja: {
    title: 'TFT記事：パッチ要約・新セット・ガイド',
    h1: '最新記事',
    description: 'Riot公式情報をもとにMetaTFT.ccがまとめたTFTのパッチ要約、新セット紹介、ガイド。',
    sources: '公式ソース',
    related: '関連記事',
    all: 'すべての記事',
  },
  'zh-tw': {
    title: '聯盟戰棋文章：更新摘要、新賽季與攻略',
    h1: '最新文章',
    description: 'MetaTFT.cc 根據 Riot 官方資料整理的聯盟戰棋更新摘要、新賽季介紹與攻略。',
    sources: '官方來源',
    related: '相關文章',
    all: '所有文章',
  },
  th: {
    title: 'บทความ TFT: สรุปแพตช์ เซ็ตใหม่ และคู่มือ',
    h1: 'บทความล่าสุด',
    description: 'สรุปแพตช์ TFT ภาพรวมเซ็ตใหม่ และคู่มือ โดย MetaTFT.cc จากข้อมูลทางการของ Riot',
    sources: 'แหล่งข้อมูลทางการ',
    related: 'บทความที่เกี่ยวข้อง',
    all: 'บทความทั้งหมด',
  },
  id: {
    title: 'Artikel TFT: ringkasan patch, set baru, dan panduan',
    h1: 'Artikel terbaru',
    description: 'Ringkasan patch TFT, ulasan set baru, dan panduan dari MetaTFT.cc berdasarkan sumber resmi Riot.',
    sources: 'Sumber resmi',
    related: 'Artikel terkait',
    all: 'Semua artikel',
  },
  'pt-br': {
    title: 'Artigos de TFT: resumos de atualização, novos sets e guias',
    h1: 'Artigos recentes',
    description: 'Resumos de atualizações de TFT, visões gerais de novos sets e guias do MetaTFT.cc, com base nas fontes oficiais da Riot.',
    sources: 'Fontes oficiais',
    related: 'Artigos relacionados',
    all: 'Todos os artigos',
  },
  es: {
    title: 'Artículos de TFT: resúmenes de parches, nuevos sets y guías',
    h1: 'Artículos recientes',
    description: 'Resúmenes de parches de TFT, presentaciones de nuevos sets y guías de MetaTFT.cc, basados en fuentes oficiales de Riot.',
    sources: 'Fuentes oficiales',
    related: 'Artículos relacionados',
    all: 'Todos los artículos',
  },
};
const newsCopy = (lang: SiteLang) => NEWS_COPY[lang];

/**
 * "08/12/2026" in Vietnamese, the locale's own short date elsewhere ("Dec 8, 2026"): the same output as
 * the app's formatArticleDate (article-ui.tsx, a React module the Worker does not import). /en printed
 * "08/12/2026", which reads as 12 August (audit P3-16).
 */
function formatPageDate(iso: string, lang: SiteLang): string {
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!(d && m && y)) return iso;
  if (lang === 'vi') return `${d}/${m}/${y}`;
  try {
    return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC', calendar: 'gregory' }).format(
      Date.UTC(Number(y), Number(m) - 1, Number(d))
    );
  } catch {
    return `${d}/${m}/${y}`;
  }
}

function articlePath(lang: SiteLang, slug: string | null): string {
  return buildSitePath({ lang, tab: 'comps', detail: null, news: { slug } }).pathname;
}

type LocalizedMetaMap = Record<string, Pick<LocalizedArticleMeta, 'title' | 'description' | 'coverLabel'>>;

/** Translated metadata for the page's language: what the server passed, else what the browser registered. */
function localizedMetaFor(lang: SiteLang, given?: LocalizedMetaMap): LocalizedMetaMap {
  return lang === 'vi' ? {} : given ?? localizedMetaRegistry.get(lang) ?? {};
}

/**
 * /news: the articles readable in `lang`, newest first (translated titles where they exist). Foreign hubs
 * listed untranslated articles under their Vietnamese titles (SEO audit 10/12/2026 #1); the app's hub
 * applies the same rule (articlesInLang).
 */
function buildNewsListPage(lang: SiteLang, origin: string, all: readonly ArticleMeta[], localized: LocalizedMetaMap): PageParts {
  const copy = newsCopy(lang);
  const shown = articlesInLang(all, lang).map((a) => localizeArticleMeta(a, localized[a.slug]));
  const items = shown.map(
    (a) =>
      `<li class="mt-3"><a href="${escapeHtml(articlePath(lang, a.slug))}" class="text-[15px] font-semibold text-[#F5D388] hover:underline">${escapeHtml(a.title)}</a><p class="mt-1 text-[13px] text-[#C9CDD4]">${escapeHtml(a.description)}</p><p class="mt-1 text-[12px] text-[#848B98]">${escapeHtml(articleCategoryLabel(a.category, lang))} · ${escapeHtml(formatPageDate(a.publishedAt, lang))}</p></li>`
  ).join('');
  return {
    title: copy.title,
    description: copy.description,
    h1: copy.h1,
    body: para(copy.description) + `<ul class="mt-2">${items}</ul>`,
    extraJsonLd: [
      {
        '@type': 'CollectionPage',
        name: copy.title,
        url: `${origin}${articlePath(lang, null)}`,
        inLanguage: LOCALES[lang].hreflang,
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: shown.map((a, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            // Every listed article reads in this language (articlesInLang)
            url: `${origin}${articlePath(lang, a.slug)}`,
            name: a.title,
          })),
        },
      },
    ],
  };
}

/** /news/{slug}: the article itself (body only when the server passed the Markdown). */
function buildArticlePage(
  lang: SiteLang,
  slug: string,
  markdown: string | null | undefined,
  origin: string,
  autoMeta: ArticleMeta | null | undefined,
  localized: LocalizedMetaMap,
  translatedBody: boolean,
  sectionModifiedAt: string | undefined
): PageParts | null {
  const base = articleBySlug(slug) ?? (autoMeta?.slug === slug ? autoMeta : undefined);
  if (!base) return null;
  const translated = lang !== 'vi' && Boolean(localized[slug]);
  const meta = translated ? localizeArticleMeta(base, localized[slug]) : base;
  // The page's own language when translated; otherwise the Vietnamese original is what it holds
  const contentLang: SiteLang = translated ? lang : 'vi';
  const copy = newsCopy(lang);
  const own = meta.updatedAt || meta.publishedAt;
  // A mid-patch section merged into the notes updates this page: the 19.1 notes said "modified 02/12"
  // after three sections up to 8/12 (SEO audit 10/12/2026 #3, P3-14). The later time wins.
  const sectionAt =
    sectionModifiedAt && Date.parse(sectionModifiedAt) > Date.parse(withVnZone(own) ?? '') ? sectionModifiedAt : undefined;
  const modified = sectionAt ?? own;
  const image = absoluteCover(meta.cover, origin);
  const rendered = markdown
    ? renderArticleMarkdown(markdown, {
        entityIcon: articleEntityIcon,
        localizeHref: (href) => localizeArticleHref(href, translatedBody ? lang : 'vi'),
      })
    : null;
  // Riot links in the reader's Riot locale, English titles instead of Vietnamese ones (same as the app)
  const shownSources = localizeArticleSources(meta.sources, lang);
  const articleUrl = `${origin}${articlePath(contentLang, slug)}`;
  const inLanguage = LOCALES[contentLang].hreflang;
  // Google needs name, thumbnailUrl and uploadDate. The real upload date is unknown, so the article's
  // publish date stands in; contentUrl is left out (it must be a media file, a YouTube page is not).
  const videoNodes = (rendered?.videos ?? []).map((v) => ({
    '@type': 'VideoObject',
    '@id': `${articleUrl}#video-${v.id}`,
    name: v.title || meta.title,
    description: meta.description,
    thumbnailUrl: [youtubeThumbUrl(v.id)],
    uploadDate: meta.publishedAt,
    embedUrl: `https://www.youtube.com/embed/${v.id}`,
    inLanguage,
  }));
  const byline = `<p class="mt-1 text-[12px] text-[#848B98]">${escapeHtml(articleCategoryLabel(meta.category, lang))} · ${escapeHtml(formatPageDate(meta.publishedAt, lang))} · ${escapeHtml(meta.author || BRAND_NAME)}</p>`;
  const sources = shownSources.length
    ? section(
        copy.sources,
        `<ul class="mt-2 text-[13px]">${shownSources
          .map((src) => `<li><a href="${escapeHtml(src.url)}" rel="noopener" class="text-[#F5D388] hover:underline">${escapeHtml(src.title)}</a></li>`)
          .join('')}</ul>`
      )
    : '';
  return {
    title: meta.title,
    description: truncate(meta.description, 158),
    h1: meta.title,
    body:
      byline +
      (rendered ? `<div class="article-prose mt-4">${rendered.html}</div>` : para(meta.description)) +
      sources +
      section(copy.all, link(articlePath(lang, null), copy.all)),
    ogImage: image,
    ogType: 'article',
    articleTimes: { published: meta.publishedAt, modified },
    extraJsonLd: [
      {
        '@type': meta.category === 'guide' ? 'Article' : 'NewsArticle',
        '@id': `${articleUrl}#article`,
        headline: meta.title,
        description: meta.description,
        image: [image],
        datePublished: withVnZone(meta.publishedAt),
        dateModified: sectionAt ?? withVnZone(own),
        inLanguage,
        ...(translated ? { translationOfWork: { '@id': `${origin}${articlePath('vi', slug)}#article` } } : {}),
        // Inline name + url: Google resolves a bare @id inside the graph, simpler readers (AI crawlers) don't
        author: meta.author
          ? { '@type': 'Person', name: meta.author }
          : { '@type': 'Organization', '@id': `${origin}/#organization`, name: SITE_ENTITY_NAME, url: `${origin}/` },
        publisher: { '@type': 'Organization', '@id': `${origin}/#organization`, name: SITE_ENTITY_NAME, url: `${origin}/` },
        mainEntityOfPage: articleUrl,
        ...(meta.tags?.length ? { keywords: meta.tags.join(', ') } : {}),
        ...(rendered ? { wordCount: rendered.words } : {}),
        ...(shownSources.length ? { isBasedOn: shownSources.map((src) => src.url) } : {}),
        ...(videoNodes.length ? { video: videoNodes.map((v) => ({ '@id': v['@id'] })) } : {}),
      },
      ...videoNodes,
    ],
  };
}

/**
 * Where /pbe (any locale prefix) goes while no set is on the PBE: the same locale's tier list, so
 * the indexed hub URL never turns into a 404. 302 rather than 301 because the hub returns with the
 * next PBE set, and browsers cache a 301 for good. null when /pbe is a real page or the path isn't /pbe.
 */
export function retiredPbeRedirect(pathname: string): string | null {
  if (PBE_SET) return null;
  const route = parseSitePath(pathname);
  if (!route?.pbe) return null;
  return buildSitePath({ ...route, pbe: false }).pathname;
}

/** /pbe: next-set tier list from the bundled PBE dataset (VI/EN). */
function buildPbePage(lang: SiteLang): PageParts | null {
  if (!PBE_SET) return null;
  const data = datasetForSet(PBE_SET.setNumber);
  const comps = compsForSet(PBE_SET.setNumber) ?? [];
  if (!data) return null;
  const pc = PBE_COPY[lang] ?? PBE_COPY.en!;
  const en = lang !== 'vi';
  const set = PBE_SET.setNumber;
  const patch = PBE_SET.patch;
  const ranked = rankComps(comps).slice(0, 40);
  const champs = data.champions.filter((c) => !c.isSummon).sort((a, b) => a.cost - b.cost);
  const copy = copyOf(lang);
  return {
    title: pc.title(set, patch),
    description: truncate(pc.description(set, patch, comps.length), 158),
    h1: pc.h1(set, patch),
    body:
      para(pc.description(set, patch, comps.length)) +
      para(pc.provisional) +
      section(
        pc.comps,
        `<ol class="mt-2 grid gap-1 text-[13px] list-decimal pl-5">${ranked
          .map(
            (c) =>
              `<li>${escapeHtml(en ? c.nameEn || c.name : c.name)} <span class="text-[#848B98]">· ${escapeHtml(copy.tier)} ${escapeHtml(c.tier)}${escapeHtml(compNumbersHtml(lang, c))}</span></li>`
          )
          .join('')}</ol>`
      ) +
      section(
        pc.champions,
        `<ul class="mt-2 grid gap-1 sm:grid-cols-2 lg:grid-cols-3 text-[13px] text-[#C9CDD4]">${champs
          .map(
            (c) =>
              `<li>${escapeHtml(en ? c.nameEn || c.name : c.name)} <span class="text-[#848B98]">· ${escapeHtml(copy.gold(c.cost))} · ${escapeHtml((en ? c.traitsEn || c.traits : c.traits).join(', '))}</span></li>`
          )
          .join('')}</ul>`
      ),
  };
}

/**
 * /set-19: Set 19 launch landing. Crawlable list of every unlock condition (from the Set 19
 * dataset), the "what's new" blocks, the band traits, plus WebPage and ItemList JSON-LD (VI/EN).
 * Null until the Set 19 dataset is loaded (Worker: loadAllSetBundles; browser: the page loads it).
 */
function buildSet19Page(lang: SiteLang, origin: string): PageParts | null {
  const data = datasetForSet(19);
  if (!data) return null;
  const copy = set19SeoCopy(lang);
  const en = lang !== 'vi';
  const unlocks = buildUnlockables(data).map((u) =>
    activeTable
      ? {
          ...u,
          nameEn: loc(lang, u),
          conditionEn: activeTable.champions[u.apiName]?.unlock ?? u.conditionEn,
          traits: u.traits.map((t) => ({ ...t, nameEn: compText(t.nameEn) })),
        }
      : u
  );
  const bands = buildBands(data);
  if (unlocks.length === 0) return null;
  const url = `${origin}${buildSitePath({ lang, tab: 'comps', detail: null, set19: true }).pathname}`;
  const description = truncate(copy.description(unlocks.length), 158);
  const sub = (text: string) => `<h3 class="mt-4 text-[14px] font-semibold text-[#E4E7EC]">${escapeHtml(text)}</h3>`;
  const unlockHtml = `<ol class="mt-3 grid gap-2 text-[13px] leading-snug text-[#C9CDD4] list-decimal pl-5">${unlocks
    .map((u) => {
      const traits = u.traits.map((t) => (en ? t.nameEn : t.name)).join(', ');
      // Link each unlockable to its champion page (internal links; both Akalis have their own URL)
      const cl = champLink(lang, u.apiName);
      const nameHtml = cl
        ? `<strong class="text-[#E4E7EC]">${link(cl.href, cl.text)}</strong>`
        : `<strong class="text-[#E4E7EC]">${escapeHtml(en ? u.nameEn : u.name)}</strong>`;
      return `<li>${nameHtml} <span class="text-[#848B98]">· ${escapeHtml(copy.costLabel(u.cost))} · ${escapeHtml(traits)}</span>: ${escapeHtml(en ? u.conditionEn : u.condition)}</li>`;
    })
    .join('')}</ol>`;
  const bandHtml = `<ul class="mt-3 grid gap-2 text-[13px] leading-snug text-[#C9CDD4]">${bands
    .map((b) => {
      const mech = BAND_MECHANICS[b.nameEn];
      // ko/ja/…: Riot's localized trait name and intro from the locale table, when it has them
      const localized = tableEntry(b.apiName);
      const blurb = localized?.desc ? localized.desc.split('\n\n')[0] : mech ? (en ? mech.en : mech.vi) : '';
      const names = b.champions.map((c) => loc(lang, c)).join(', ');
      return `<li><strong class="text-[#E4E7EC]">${escapeHtml(loc(lang, b))}</strong> <span class="text-[#848B98]">(${escapeHtml(b.breakpoints.join('/'))})</span>${blurb ? ` ${escapeHtml(/[.。!！?？]$/.test(blurb) ? blurb : `${blurb}.`)}` : ''} <span class="text-[#848B98]">${escapeHtml(names)}</span></li>`;
    })
    .join('')}</ul>`;
  return {
    title: copy.title,
    description,
    h1: copy.h1,
    ogImage: SET19_KEY_ART.wide,
    body:
      para(copy.intro(countUnits(data), unlocks.length)) +
      para(copy.provisional) +
      section(copy.unlockHeading, para(copy.unlockLead) + unlockHtml) +
      section(copy.newHeading, copy.new.map((b) => sub(b.title) + para(b.text)).join('')) +
      section(copy.bandsHeading, bandHtml) +
      section(
        copy.moreHeading,
        linkList([
          { href: buildSitePath({ lang, tab: 'comps', detail: null }).pathname, text: copy.compsLink },
          { href: buildSitePath({ lang, tab: 'comps', detail: null, news: { slug: SET19_ARTICLE_SLUG } }).pathname, text: copy.articleLink },
        ])
      ),
    extraJsonLd: [
      {
        '@type': 'WebPage',
        '@id': `${url}#webpage`,
        url,
        name: copy.h1,
        description,
        inLanguage: LOCALES[lang].hreflang,
        isPartOf: { '@id': `${origin}/#website` },
        primaryImageOfPage: { '@type': 'ImageObject', url: absoluteCover(SET19_KEY_ART.wide, origin) },
        about: { '@type': 'Thing', name: en ? 'Teamfight Tactics Set 19: Prismatic Tour' : 'Đấu Trường Chân Lý Mùa 19: Nhạc Hội Muôn Màu' },
        mainEntity: { '@id': `${url}#unlocks` },
      },
      {
        '@type': 'ItemList',
        '@id': `${url}#unlocks`,
        name: copy.itemListName,
        numberOfItems: unlocks.length,
        itemListOrder: 'https://schema.org/ItemListUnordered',
        itemListElement: unlocks.map((u, i) => {
          const splash = getChampionArtRecordForSet(19, u.apiName, 'splash');
          return {
            '@type': 'ListItem',
            position: i + 1,
            name: en ? u.nameEn : u.name,
            description: en ? u.conditionEn : u.condition,
            image: splash ? absoluteCover(splash.url, origin) : undefined,
          };
        }),
      },
    ],
  };
}

/** Title / h1 / description of the ladder page in the other locales (body copy falls back to English). */
const LEADERBOARD_HEAD: Partial<Record<SiteLang, { title: string; h1: string; description: string }>> = {
  ko: {
    title: '롤토체스 랭킹: 서버별 챌린저 순위',
    h1: '롤토체스 챌린저 랭킹',
    description: 'Riot Games API에서 가져온 실시간 롤토체스 랭킹: 베트남, 한국, 북미, 유럽 서부 등 서버별 챌린저 플레이어의 LP, 승률, 프로필.',
  },
  ja: {
    title: 'TFT ランキング：サーバー別チャレンジャー順位',
    h1: 'TFT チャレンジャーランキング',
    description: 'Riot Games APIから取得したリアルタイムのTFTランキング：ベトナム、韓国、北米、EU西など各サーバーのチャレンジャーのLP、勝率、プロフィール。',
  },
  'zh-tw': {
    title: '聯盟戰棋排行榜：各伺服器菁英排名',
    h1: '聯盟戰棋菁英排行榜',
    description: '來自 Riot Games API 的即時聯盟戰棋排行榜：越南、韓國、北美、歐西等伺服器的菁英玩家 LP、勝率與個人資料。',
  },
  th: {
    title: 'ลีดเดอร์บอร์ด TFT: อันดับชาเลนเจอร์ทุกเซิร์ฟเวอร์',
    h1: 'ลีดเดอร์บอร์ดชาเลนเจอร์ TFT',
    description: 'ลีดเดอร์บอร์ด TFT แบบเรียลไทม์จาก Riot Games API: ผู้เล่นชาเลนเจอร์ของเวียดนาม เกาหลี อเมริกาเหนือ ยุโรปตะวันตก และอื่น ๆ พร้อม LP อัตราชนะ และโปรไฟล์',
  },
  id: {
    title: 'Papan Peringkat TFT: Challenger di Setiap Server',
    h1: 'Papan peringkat Challenger TFT',
    description: 'Papan peringkat TFT langsung dari Riot Games API: pemain Challenger teratas di Vietnam, Korea, NA, EUW, dan lainnya, lengkap dengan LP, win rate, dan profil.',
  },
  'pt-br': {
    title: 'Ranking de TFT: Desafiantes de Cada Servidor',
    h1: 'Ranking de Desafiantes do TFT',
    description: 'Ranking de TFT ao vivo pela API da Riot Games: os melhores Desafiantes do Vietnã, Coreia, NA, EUW e outros servidores, com PDL, taxa de vitória e perfis.',
  },
  es: {
    title: 'Clasificación de TFT: Retadores de Cada Servidor',
    h1: 'Clasificación de Retadores de TFT',
    description: 'Clasificación de TFT en vivo desde la API de Riot Games: los mejores Retadores de Vietnam, Corea, NA, EUW y más servidores, con PL, tasa de victorias y perfiles.',
  },
};

const LEADERBOARD_COPY = {
  vi: {
    title: 'Bảng Xếp Hạng ĐTCL: Top Thách Đấu TFT Việt Nam',
    h1: 'Bảng xếp hạng ĐTCL Thách Đấu',
    description:
      'Bảng xếp hạng Đấu Trường Chân Lý (TFT) trực tiếp từ Riot Games: top Thách Đấu server Việt Nam, Hàn Quốc, NA, EU… kèm LP, tỉ lệ thắng và hồ sơ từng kỳ thủ.',
    intro:
      'Bảng xếp hạng lấy trực tiếp từ Riot Games API: kỳ thủ Thách Đấu (hoặc Đại Cao Thủ, Cao Thủ khi server chưa có Thách Đấu) xếp theo LP. Chọn server để xem top Việt Nam (VN2), Hàn Quốc, Nhật, NA, EU và các khu vực khác, rồi bấm vào tên để mở hồ sơ, lịch sử đấu và đội hình hay chơi.',
    players: 'Kỳ thủ cao thủ chơi nhiều nhất gần đây',
    related: 'Xem thêm',
    comps: 'Đội hình meta đang mạnh',
    lookup: 'Tra cứu kỳ thủ theo Riot ID',
  },
  en: {
    title: 'TFT Leaderboard: Challenger Ladder for Vietnam & Every Server',
    h1: 'TFT Challenger leaderboard',
    description:
      'Live Teamfight Tactics leaderboard from the Riot Games API: top Challenger players in Vietnam, Korea, NA, EUW and more, with LP, win rate and player profiles.',
    intro:
      'The ladder comes straight from the Riot Games API: Challenger players (or Grandmaster and Master on servers without Challengers yet) ranked by LP. Pick a server to see the top of Vietnam (VN2), Korea, Japan, NA, EUW and other regions, then open any name for the profile, match history and favourite comps.',
    players: 'Most active high-elo players lately',
    related: 'See also',
    comps: 'Current meta comps',
    lookup: 'Look up a player by Riot ID',
  },
} as const;

/** /leaderboards: ladder intro plus crawlable links to known high-elo profiles (VI/EN). */
function buildLeaderboardPage(
  lang: SiteLang,
  players: ReadonlyArray<{ region: string; riotId: string }>
): PageParts {
  const c = lang === 'vi' ? LEADERBOARD_COPY.vi : { ...LEADERBOARD_COPY.en, ...LEADERBOARD_HEAD[lang] };
  const profileLinks = players.slice(0, 60).flatMap((p) => {
    const href = buildSitePath({ lang, tab: 'players', detail: null, player: p }).pathname;
    return href.includes('/players/') ? [{ href, text: p.riotId, note: p.region }] : [];
  });
  return {
    title: c.title,
    description: truncate(c.description, 158),
    h1: c.h1,
    body:
      para(c.intro) +
      section(c.players, linkList(profileLinks)) +
      section(
        c.related,
        linkList([
          { href: pathFor(lang, 'comps'), text: c.comps },
          { href: pathFor(lang, 'players'), text: c.lookup },
        ])
      ),
  };
}

function buildPlayerPage(
  lang: SiteLang,
  ref: { region: string; riotId: string },
  data: PlayerSeoData | null | undefined,
  comps: MetaComp[],
  inIndexSet: boolean | undefined
): PageParts {
  const copy = PLAYER_COPY[lang];
  const riotId = data?.riotId || ref.riotId;
  const base: PageParts = {
    title: copy.title(riotId, ref.region),
    description: copy.noData(riotId, ref.region),
    h1: copy.h1(riotId),
    body: para(copy.noData(riotId, ref.region)),
    indexable: false,
  };
  if (!data || data.games === 0) {
    if (data?.tierName) base.body += para(copy.rank(localizeTierName(data.tierName, lang), data.lp ?? 0));
    return base;
  }
  const intro = copy.intro(
    riotId,
    ref.region,
    data.avgPlace.toFixed(2),
    data.top4Rate.toFixed(1),
    data.winRate.toFixed(1)
  );
  const rank = data.tierName ? ` ${copy.rank(localizeTierName(data.tierName, lang), data.lp ?? 0)}` : '';
  const compLinks = data.topComps
    .map((tc) => {
      const c = comps.find((x) => x.id === tc.id) ?? META_COMPS.find((x) => x.id === tc.id);
      if (!c) return null;
      return {
        href: pathFor(lang, 'comps', { kind: 'comp', id: c.id }),
        text: compName(lang, c),
        // Average placement only: match counts are never shown publicly
        note: copyOf(lang).avgShort(tc.avgPlace.toFixed(2)),
      };
    })
    .filter(nonNull);
  const champLinks = data.topUnits
    .map((u) => {
      const l = champLink(lang, u.apiName);
      return l ?? null;
    })
    .filter(nonNull);
  return {
    title: copy.title(riotId, ref.region),
    description: truncate(`${intro}${rank}`, 158),
    h1: copy.h1(riotId),
    body:
      para(`${intro}${rank}`) +
      section(copy.recentPlacements, para(data.recentPlacements.map((p) => `#${p}`).join(' · '))) +
      section(copy.mostPlayedComps, linkList(compLinks)) +
      section(copy.mostPlayedChampions, linkList(champLinks)),
    indexable: data.games >= PLAYER_INDEX_MIN_GAMES && inIndexSet !== false,
  };
}

const DETAIL_HUB = { unit: 'champions', item: 'items', trait: 'traits', augment: 'augments' } as const;

function breadcrumbs(lang: SiteLang, route: SiteRoute, leafName: string | null): Array<{ name: string; path: string }> {
  const crumbs = [{ name: BRAND_NAME, path: pathFor(lang, 'comps') }];
  if (route.news) {
    crumbs.push({ name: newsCopy(lang).h1, path: articlePath(lang, null) });
    if (route.news.slug && leafName) crumbs.push({ name: leafName, path: articlePath(lang, route.news.slug) });
    return crumbs;
  }
  if (route.tab !== 'comps') crumbs.push({ name: tabLabel(lang, route.tab), path: pathFor(lang, route.tab) });
  // Champion / item / trait / augment pages sit under their own list page (/champions …), not just /database
  const detailHub = route.detail ? DETAIL_HUB[route.detail.kind as keyof typeof DETAIL_HUB] : undefined;
  if (detailHub) {
    crumbs.push({
      name: HUB_COPY[lang](COPY_CTX)[detailHub].h1,
      path: buildSitePath({ lang, tab: 'database', detail: null, hub: detailHub }).pathname,
    });
  }
  if ((route.detail || route.player || route.hub || route.pbe || route.set19 || route.leaderboard || route.legal || route.faq || route.contact || route.offbeat) && leafName) {
    crumbs.push({ name: leafName, path: buildSitePath(route).pathname });
  }
  return crumbs;
}

/** Longest <title> that still gets the brand suffix; Google cuts titles at about 60 characters. */
const BRANDED_TITLE_MAX = 60;

/**
 * Adds the "| MetaTFT.cc" suffix only when it still fits: a long page title keeps its keywords
 * visible instead of being cut off in results (Google shows the site name separately).
 * Titles that already name the brand (home, /pbe) are left as they are.
 */
/**
 * Titles past ~60 characters get cut by Google mid-phrase (news titles ran 65–97, their translations
 * more). Keep the clause before the last ":", " – " or "," that still leaves a full title.
 */
function fitTitle(title: string, max = 62): string {
  if (title.length <= max) return title;
  const head = title.slice(0, max);
  const cut = Math.max(head.lastIndexOf(': '), head.lastIndexOf(' – '), head.lastIndexOf(' - '), head.lastIndexOf(', '));
  return cut >= 30 ? title.slice(0, cut).trim() : title;
}

function withBrand(rawTitle: string): string {
  const title = fitTitle(rawTitle);
  if (/metatft/i.test(title)) return title;
  const branded = `${title} | ${BRAND_NAME}`;
  return branded.length <= BRANDED_TITLE_MAX ? branded : title;
}

function notFoundSeo(lang: SiteLang, origin: string): PageSeo {
  const title = copyOf(lang).notFound;
  return {
    status: 404,
    lang,
    title: withBrand(title),
    description: copyOf(lang).tabDesc(COPY_CTX).comps,
    canonical: `${origin}${pathFor(lang, 'comps')}`,
    alternates: null,
    hreflangLangs: [],
    robots: 'noindex, follow',
    ogImage: `${origin}/brand/og-default.jpg`,
    jsonLd: [],
    bodyHtml: `<div class="max-w-[1120px] mx-auto px-5 py-8"><h1 class="text-[22px] font-bold text-[#F3F4F6]">${escapeHtml(title)}</h1>${mainNav(lang)}</div>`,
  };
}

export function buildPageSeo(input: BuildPageSeoInput): PageSeo {
  const lang = langFromPathname(input.pathname);
  activeTable = lang !== 'vi' && lang !== 'en' ? input.entityTables?.(lang) ?? null : null;
  try {
    return buildPageSeoInner(input);
  } finally {
    activeTable = null;
  }
}

function buildPageSeoInner(input: BuildPageSeoInput): PageSeo {
  const { pathname, origin, comps: liveComps } = input;
  let route = parseSitePath(pathname);
  if (!route) return notFoundSeo(langFromPathname(pathname), origin);

  const { lang } = route;
  const live = Boolean(liveComps && liveComps.length > 0);
  const comps = live && liveComps ? liveComps : META_COMPS;
  // A variant folded into another comp (archetype-merge): render that comp, canonical to its URL
  const askedId = route.detail?.kind === 'comp' ? route.detail.id : null;
  if (askedId && !comps.some((c) => c.id === askedId)) {
    const home = findCompOrMergeHome(comps, askedId);
    if (home) route = { ...route, detail: { kind: 'comp', id: home.id } };
  }

  let parts: PageParts | null;
  if (route.player) {
    parts = buildPlayerPage(lang, route.player, input.player, comps, input.playerIndexable);
  } else if (route.legal) {
    parts = buildLegalPage(lang);
  } else if (route.faq) {
    parts = buildFaqPage(lang, comps, input.sync);
  } else if (route.contact) {
    parts = buildContactPage(lang);
  } else if (route.offbeat) {
    parts = buildOffbeatPage(lang);
  } else if (route.news) {
    const localized = localizedMetaFor(lang, input.articleLocalizedMeta);
    parts = route.news.slug
      ? buildArticlePage(lang, route.news.slug, input.articleMarkdown, origin, input.articleMeta, localized, input.articleTranslated === true, input.articleModifiedAt)
      : buildNewsListPage(lang, origin, mergeArticles(input.autoArticles), localized);
  } else if (route.set19) {
    parts = buildSet19Page(lang, origin);
  } else if (route.pbe) {
    parts = buildPbePage(lang);
  } else if (route.leaderboard) {
    parts = buildLeaderboardPage(lang, input.leaderboardPlayers ?? []);
  } else if (route.hub) {
    parts = buildHubPage(lang, route.hub);
  } else if (!route.detail) {
    parts = buildTabPage(lang, route.tab, comps, origin, input.sync);
  } else {
    const d = route.detail;
    parts =
      d.kind === 'unit'
        ? buildUnitPage(lang, d.id, comps)
        : d.kind === 'item'
          ? buildItemPage(lang, d.id, comps, input.sync)
          : d.kind === 'trait'
            ? buildTraitPage(lang, d.id, comps)
            : d.kind === 'augment'
              ? buildAugmentPage(lang, d.id, comps, live)
              : buildCompPage(lang, d.id, comps, live, input.sync);
  }
  if (!parts) return notFoundSeo(lang, origin);

  const canonicalPath = buildSitePath(route).pathname;
  const alternates = alternatePaths(route);
  const pageLangs = routeIndexableLangs(route, input.articleMeta?.langs);
  const pageIndexable = parts.indexable !== false && pageLangs.includes(lang);
  const leafName =
    route.detail || route.player
      ? parts.h1.split(' – ')[0]
      : route.hub || route.pbe || route.set19 || route.leaderboard || route.legal || route.faq || route.contact || route.offbeat || route.news?.slug
        ? parts.h1
        : null;
  const crumbs = breadcrumbs(lang, route, leafName);

  // Articles share their cover, comps their own card (worker /og/comp/…), every other page the branded image
  const ogImage = parts.ogImage
    ? absoluteCover(parts.ogImage, origin)
    : route.detail?.kind === 'comp'
      ? `${origin}${compCardPath(route.detail.id, input.sync?.region ?? DEFAULT_URL_REGION, lang === 'vi' ? 'vi' : 'en')}`
      : `${origin}/brand/og-default.jpg`;

  // One @graph: site entity + organization on every page, page-specific nodes after them
  const jsonLd: Record<string, unknown>[] = [
    {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: SITE_ENTITY_NAME,
      alternateName: SITE_ALTERNATE_NAMES,
      url: `${origin}/`,
      inLanguage: LOCALES[lang].hreflang,
      publisher: { '@id': `${origin}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${origin}/#organization`,
      name: SITE_ENTITY_NAME,
      alternateName: SITE_ALTERNATE_NAMES,
      url: `${origin}/`,
      logo: { '@type': 'ImageObject', url: `${origin}/logo.png`, width: 512, height: 512 },
      image: `${origin}/logo.png`,
      disambiguatingDescription: SITE_DISAMBIGUATION[lang === 'vi' ? 'vi' : 'en'],
      knowsAbout: ['Teamfight Tactics', 'Đấu Trường Chân Lý', `TFT Set ${SET_NUMBER}`],
      sameAs: SITE_SAME_AS,
    },
  ];
  if (crumbs.length > 1) {
    jsonLd.push({
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: c.name,
        item: `${origin}${c.path}`,
      })),
    });
  }
  if (parts.extraJsonLd) jsonLd.push(...parts.extraJsonLd);

  const crumbsLabel = route.tab === 'emblemLab' ? EMBLEM_LAB_SEO[lang].breadcrumbsLabel : 'Breadcrumb';
  const crumbHtml =
    crumbs.length > 1
      ? `<nav aria-label="${escapeHtml(crumbsLabel)}" class="text-[12px] text-[#848B98]">${crumbs
          .map((c, i) => (i === crumbs.length - 1 ? escapeHtml(c.name) : link(c.path, c.name)))
          .join(' <span aria-hidden="true">/</span> ')}</nav>`
      : '';

  const main = `<h1 class="mt-2 text-[22px] font-bold text-[#F3F4F6]">${escapeHtml(
    parts.h1
  )}</h1>${parts.body}`;
  const bodyHtml = `<div class="max-w-[1120px] mx-auto px-3 sm:px-5 py-6">${crumbHtml}${route.tab === 'emblemLab' ? `<main>${main}</main>` : main}${mainNav(lang)}</div>`;

  return {
    status: 200,
    lang,
    title: withBrand(parts.title),
    description: parts.description,
    canonical: `${origin}${canonicalPath}`,
    alternates,
    hreflangLangs: pageIndexable ? pageLangs : [],
    robots: pageIndexable ? 'index, follow, max-image-preview:large' : 'noindex, follow',
    ogImage,
    ogType: parts.ogType ?? 'website',
    articleTimes: parts.articleTimes,
    jsonLd,
    bodyHtml,
  };
}

// ---------------------------------------------------------------------------
// HTML injection
// ---------------------------------------------------------------------------

/** Escapes JSON for safe embedding inside <script type="application/ld+json">. */
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

/**
 * hreflang x-default: the page for searchers whose language has no version of its own. English when the
 * cluster has an English page (a Korean or German searcher reads English sooner than Vietnamese), else
 * the Vietnamese root. Shared by the <head>, the client head sync and the sitemaps.
 */
export function xDefaultPath(alternates: Record<SiteLang, string>, langs: readonly SiteLang[]): string {
  return langs.includes('en') ? alternates.en : alternates.vi;
}

export function renderSeoHead(seo: PageSeo, origin: string): string {
  const t = escapeHtml(seo.title);
  const d = escapeHtml(seo.description);
  const img = escapeHtml(seo.ogImage);
  const lines = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonical)}" />`,
  ];
  // Tells the client app to show its 404 view instead of rerouting to the tier list
  if (seo.status === 404 && !seo.clientResolves) lines.push(`<meta name="mt-status" content="404" />`);
  // hreflang only links indexable locales — pointing Google at noindex pages invalidates the cluster
  if (seo.alternates && seo.hreflangLangs.length > 1) {
    for (const l of seo.hreflangLangs) {
      lines.push(
        `<link rel="alternate" hreflang="${LOCALES[l].hreflang}" href="${escapeHtml(`${origin}${seo.alternates[l]}`)}" />`
      );
    }
    lines.push(
      `<link rel="alternate" hreflang="x-default" href="${escapeHtml(`${origin}${xDefaultPath(seo.alternates, seo.hreflangLangs)}`)}" />`
    );
  }
  lines.push(
    `<meta property="og:type" content="${seo.ogType ?? 'website'}" />`,
    `<meta property="og:site_name" content="${escapeHtml(BRAND_NAME)}" />`,
    `<meta property="og:locale" content="${LOCALES[seo.lang].ogLocale}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonical)}" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:image" content="${img}" />`,
    // Our own images have known dimensions; article covers vary
    ...(seo.ogImage.endsWith('/brand/og-default.jpg') || seo.ogImage.startsWith(`${origin}${SHARE_CARD_PREFIX}`)
      ? [`<meta property="og:image:width" content="1200" />`, `<meta property="og:image:height" content="630" />`]
      : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${img}" />`
  );
  if (seo.articleTimes) {
    lines.push(
      `<meta property="article:published_time" content="${escapeHtml(seo.articleTimes.published)}" />`,
      `<meta property="article:modified_time" content="${escapeHtml(seo.articleTimes.modified)}" />`
    );
  }
  if (seo.jsonLd.length) {
    lines.push(
      `<script type="application/ld+json">${jsonForScript({ '@context': 'https://schema.org', '@graph': seo.jsonLd })}</script>`
    );
  }
  return lines.join('\n    ');
}

const SEO_BLOCK = /<!--seo:start-->[\s\S]*?<!--seo:end-->/;

/**
 * Replaces the default head block (between <!--seo:start--> and <!--seo:end-->),
 * sets <html lang> and pre-renders crawlable content into #root.
 * React's createRoot() replaces #root children on mount, so no hydration mismatch is possible.
 */
export function injectSeoIntoHtml(html: string, seo: PageSeo, origin: string): string {
  return html
    .replace(SEO_BLOCK, `<!--seo:start-->\n    ${renderSeoHead(seo, origin)}\n    <!--seo:end-->`)
    .replace(/<html([^>]*)\slang="[^"]*"/i, `<html$1 lang="${LOCALES[seo.lang].htmlLang}"`)
    .replace(/<div id="root"><\/div>/, `<div id="root">${seo.bodyHtml}</div>`);
}

/** True for paths that should be answered with a rendered HTML page (not a static file or API). */
/**
 * A bài dị is a row of /bai-di, not a page: "/comps/baidi-…" (typed, or written by an assistant that links every
 * comp the same way) goes to its open row, or to the list when that one was taken off. Null for other paths.
 */
export function offbeatRowPath(pathname: string): string | null {
  const m = pathname.match(/^(?:\/([a-z-]+))?\/comps\/(baidi-[a-z0-9-]+)$/i);
  if (!m) return null;
  const lang = langFromPathname(pathname);
  if (m[1] && m[1].toLowerCase() !== 'vi' && lang === 'vi') return null;
  const id = m[2].toLowerCase();
  const list = buildSitePath({ lang, tab: 'comps', detail: null, offbeat: true }).pathname;
  return OFFBEAT_COMPS.some((c) => c.id === id) ? `${list}?comp=${id}` : list;
}

export function isPagePath(pathname: string): boolean {
  if (pathname.startsWith('/api/')) return false;
  const last = pathname.split('/').pop() ?? '';
  return !last.includes('.');
}

// ---------------------------------------------------------------------------
// sitemap.xml & robots.txt
// ---------------------------------------------------------------------------

function sitemapRoutes(comps: MetaComp[], articles: readonly ArticleMeta[], live: boolean): SiteRoute[] {
  const routes: SiteRoute[] = ALL_PAGE_TABS.map((tab) => ({ lang: 'vi' as const, tab, detail: null }));
  for (const hub of ENTITY_HUBS) routes.push({ lang: 'vi', tab: 'database', detail: null, hub });
  if (PBE_SET) routes.push({ lang: 'vi', tab: 'comps', detail: null, pbe: true });
  routes.push({ lang: 'vi', tab: 'comps', detail: null, set19: true });
  routes.push({ lang: 'vi', tab: 'players', detail: null, leaderboard: true });
  routes.push({ lang: 'vi', tab: 'comps', detail: null, legal: true });
  routes.push({ lang: 'vi', tab: 'comps', detail: null, faq: true });
  routes.push({ lang: 'vi', tab: 'comps', detail: null, contact: true });
  if (OFFBEAT_COMPS.length > 0) routes.push({ lang: 'vi', tab: 'comps', detail: null, offbeat: true });
  routes.push({ lang: 'vi', tab: 'comps', detail: null, news: { slug: null } });
  for (const a of articles) routes.push({ lang: 'vi', tab: 'comps', detail: null, news: { slug: a.slug } });
  // Variants folded into another comp (archetype-merge) canonicalize to it: not listed on their own.
  // Only comps on the live list: a bundled guide the live engine did not list is noindex (buildCompPage)
  const foldedIds = new Set(comps.flatMap((c) => c.mergedIds ?? []));
  const compIds = new Set(comps.map((c) => c.id).filter((id) => !foldedIds.has(id)));
  for (const id of compIds) routes.push({ lang: 'vi', tab: 'comps', detail: { kind: 'comp', id } });
  for (const id of listCanonicalEntityIds('unit')) routes.push({ lang: 'vi', tab: 'database', detail: { kind: 'unit', id } });
  for (const id of listCanonicalEntityIds('trait')) routes.push({ lang: 'vi', tab: 'database', detail: { kind: 'trait', id } });
  for (const id of listCanonicalEntityIds('item')) {
    const it = itemById.get(id);
    if (it && cleanText(it.desc).length >= 20) routes.push({ lang: 'vi', tab: 'database', detail: { kind: 'item', id } });
  }
  // Same gate as the augment page (isAugmentIndexable)
  const picked = augmentsPickedByComps(comps, live);
  for (const id of listCanonicalEntityIds('augment')) {
    const a = tftData.augments.find((x) => x.apiName === id);
    if (a && isAugmentIndexable(a, picked)) routes.push({ lang: 'vi', tab: 'database', detail: { kind: 'augment', id } });
  }
  return routes;
}

/**
 * Per-locale sitemap: only that locale's URLs as <loc>, each with the full hreflang cluster.
 * Returns null for a locale that is not indexable (→ 404).
 */
/** A locale that has its own /sitemaps/{locale}.xml. */
export function isSitemapLocale(locale: string): boolean {
  return (INDEXABLE_LANGS as readonly string[]).includes(locale);
}

export function buildLocaleSitemapXml(
  origin: string,
  locale: string,
  liveComps?: MetaComp[],
  players: ReadonlyArray<{ region: string; riotId: string }> = [],
  sync?: SeoSyncInfo | null,
  autoArticles: ArticleMeta[] = []
): string | null {
  if (!(INDEXABLE_LANGS as readonly string[]).includes(locale)) return null;
  const lang = locale as SiteLang;
  const live = Boolean(liveComps && liveComps.length > 0);
  const comps = live && liveComps ? liveComps : META_COMPS;
  const lastmod = (tftData.generatedAt || '').slice(0, 10);
  // Live pages change with each match sync; fall back to today when the sync time is unknown
  const today = (sync?.lastSyncAt || new Date().toISOString()).slice(0, 10);
  const urls: string[] = [];
  // A comp id or Riot ID without a public slug falls back to its parent path ("/", "/players"): list each URL once
  const seenLocs = new Set<string>();
  const playerRoutes: SiteRoute[] = players.map((p) => ({ lang: 'vi', tab: 'players', detail: null, player: p }));
  const articles = mergeArticles(autoArticles);
  // lastmod of the hub and of the patch notes follows only what this locale's page shows: a
  // Vietnamese-only mid-patch article must not move /en lastmod while /en dateModified stays put
  const readable = articlesInLang(articles, lang);
  for (const route of [...sitemapRoutes(comps, articles, live), ...playerRoutes]) {
    const slug = route.news?.slug;
    const langs = routeIndexableLangs(route, slug ? articles.find((a) => a.slug === slug)?.langs : undefined);
    if (!langs.includes(lang)) continue;
    const alt = alternatePaths(route);
    if (seenLocs.has(alt[lang])) continue;
    seenLocs.add(alt[lang]);
    const altLinks = [
      ...langs.map(
        (l) => `<xhtml:link rel="alternate" hreflang="${LOCALES[l].hreflang}" href="${escapeHtml(origin + alt[l])}"/>`
      ),
      `<xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(origin + xDefaultPath(alt, langs))}"/>`,
    ].join('');
    // Only pages that print live numbers change with every sync (tier list, stats, comps, emblems, profiles,
    // ladder). Static pages (legal, faq copy, contact, tools, builder, set page, hubs) and entity
    // pages change with the dataset — stamping them "today" taught Google to ignore our lastmod.
    const isStatic =
      route.legal || route.contact || route.offbeat || route.set19 || route.pbe || route.hub || route.tab === 'database' ||
      route.tab === 'rollAcademy' || route.tab === 'builder' || route.tab === 'tools' ||
      (route.tab === 'players' && !route.player && !route.leaderboard);
    const isLive =
      route.detail?.kind === 'comp' || Boolean(route.player) || Boolean(route.leaderboard) || Boolean(route.faq) ||
      (!route.detail && !isStatic);
    const article = route.news?.slug ? articles.find((a) => a.slug === route.news?.slug) : null;
    const newestArticle = readable[0];
    // Patch notes change with each mid-patch article published under them (SEO audit 10/12/2026 #3)
    const mod = article
      ? [article.updatedAt || article.publishedAt, midpatchUpdatedOn(article.slug, readable)].filter(Boolean).sort().pop()
      : route.news
        ? newestArticle?.updatedAt || newestArticle?.publishedAt || today
        : isLive
          ? today
          : lastmod;
    urls.push(`<url><loc>${escapeHtml(origin + alt[lang])}</loc>${mod ? `<lastmod>${mod}</lastmod>` : ''}${altLinks}</url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

/** /sitemap.xml: a sitemap index pointing at one sitemap per indexable locale. */
export function buildSitemapIndexXml(origin: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const entries = INDEXABLE_LANGS.map(
    (l) => `<sitemap><loc>${escapeHtml(`${origin}/sitemaps/${l}.xml`)}</loc><lastmod>${today}</lastmod></sitemap>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</sitemapindex>\n`;
}

/**
 * Crawl budget: filter/state query variants of a page are canonicalized to the clean URL anyway,
 * so crawlers skip them. Builder share links (?build=) stay crawlable for social previews.
 */
/**
 * /llms.txt (llmstxt.org): a short Markdown map of the site for AI assistants and answer engines.
 * English URLs, since most assistants answer in English; the Vietnamese root is listed as primary.
 * States the total sample of the analysed window when known; per-comp match counts are never listed.
 */
export function buildLlmsTxt(
  origin: string,
  liveComps?: MetaComp[],
  autoArticles?: ArticleMeta[],
  sync?: SeoSyncInfo | null
): string {
  const comps = rankComps(liveComps && liveComps.length > 0 ? liveComps : META_COMPS).slice(0, 10);
  const updated = sync?.lastSyncAt ? new Date(sync.lastSyncAt).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
  // "Based on 127,310 ranked matches from the last 7 days." (absent while the numbers are unknown)
  const sample = sampleSentence('en', sync?.matchesSampled, sync?.windowDays, sync?.region, sync?.weightedWindow);
  const vi = (route: Omit<SiteRoute, 'lang'>) => origin + buildSitePath({ ...route, lang: 'vi' }).pathname;
  const en = (route: Omit<SiteRoute, 'lang'>) => origin + buildSitePath({ ...route, lang: 'en' }).pathname;
  const hubLabel: Record<(typeof ENTITY_HUBS)[number], string> = {
    champions: 'traits, ability and recommended items',
    items: 'recipes and stats',
    traits: 'breakpoints and champions',
    augments: 'descriptions by tier',
    artifacts: 'artifact tier list from ranked games, with the champions that hold each one best',
    'radiant-items': 'radiant item tier list from ranked games, with the champions that hold each one best',
    'cheat-sheet': 'shop odds, XP, gold, stage damage, round schedule, augment tiers, encounter odds and orb loot on one page',
    universe: 'tacticians, arenas, booms, portals and game modes',
  };
  const lines = [
    '# MetaTFT.cc',
    '',
    `> Teamfight Tactics (TFT, Vietnamese: Đấu Trường Chân Lý / ĐTCL) stats for Set ${SET_NUMBER}${PATCH ? `, patch ${PATCH}` : ''}: a meta comp tier list, champion builds, items, traits and augments, calculated from ranked games of every rank (Iron to Challenger, filterable per rank) fetched through the Riot Games API. Primary language Vietnamese (${origin}/), also available in English, Korean, Japanese, Traditional Chinese, Thai, Indonesian, Portuguese (Brazil) and Spanish.`,
    '',
    `Tiers (S+, S, A, B, C, D) rank comps by average placement, shrunk toward the mean for small samples and blended 30% with the consensus of public tier lists; only ranked games of the current set count. New games are fetched every ${CRAWL_INTERVAL_MINUTES} minutes.`,
    ...(sample ? ['', sample] : []),
    ...(updated ? ['', `Last data update: ${updated}`] : []),
    '',
    '## Tiếng Việt (primary)',
    `- [Đội hình mạnh nhất ĐTCL Mùa ${SET_NUMBER}](${origin}/): tier list đội hình, hạng trung bình, tỉ lệ Top 4`,
    `- [Thống kê tướng, trang bị, lõi](${vi({ tab: 'explorer', detail: null })})`,
    `- [Câu hỏi thường gặp và cách tính số liệu](${vi({ tab: 'comps', detail: null, faq: true })})`,
    `- [Tin tức và hướng dẫn ĐTCL](${origin}${articlePath('vi', null)})`,
    '',
    '## Main pages',
    `- [Meta comps tier list](${en({ tab: 'comps', detail: null })}): best TFT comps right now, ranked S+ to D`,
    `- [Stats](${en({ tab: 'explorer', detail: null })}): average placement, top 4 rate and win rate of champions and items, plus augment descriptions`,
    `- [Team builder](${en({ tab: 'builder', detail: null })}): plan a board with trait breakpoints`,
    ...(supportsEmblemLab(SET_NUMBER) ? [`- [Comps by emblem](${en({ tab: 'emblemLab', detail: null })}): which comp to play with one to three emblems and which champion holds each`] : []),
    `- [Player lookup](${en({ tab: 'players', detail: null })}): profiles and recent games by Riot ID`,
    `- [Tools](${en({ tab: 'tools', detail: null })}): roll odds and augment helpers`,
    `- [Set 19 Prismatic Tour](${en({ tab: 'comps', detail: null, set19: true })}): launch page with every champion unlock condition and the band traits`,
    ...(PBE_SET ? [`- [Set ${PBE_SET.setNumber} PBE comps](${en({ tab: 'comps', detail: null, pbe: true })}): early comps from the test server (provisional)`] : []),
    '',
    '## Game data',
    ...ENTITY_HUBS.map((hub) => `- [${hub[0].toUpperCase()}${hub.slice(1)}](${en({ tab: 'database', detail: null, hub })}): ${hubLabel[hub]}`),
    '',
    '## Top comps right now',
    ...comps.map((c) => `- [${c.nameEn || c.name}](${en({ tab: 'comps', detail: { kind: 'comp', id: c.id } })}): tier ${c.tier}`),
    '',
    '## Articles (Vietnamese)',
    ...mergeArticles(autoArticles).filter((a) => !a.unfeatured).slice(0, 10).map((a) => `- [${a.title}](${origin}${articlePath('vi', a.slug)}): ${a.description}`),
    '',
    '## About',
    `- [FAQ and methodology](${en({ tab: 'comps', detail: null, faq: true })})`,
    `- [Privacy, terms and data sources](${en({ tab: 'comps', detail: null, legal: true })})`,
    `- [Contact and community channels](${en({ tab: 'comps', detail: null, contact: true })})`,
    `- MetaTFT.cc isn't endorsed by Riot Games. Game data: Riot Games API, CommunityDragon, Riot Data Dragon.`,
    '',
  ];
  return lines.join('\n');
}

/**
 * Read-only data the pages load while they render. Googlebot renders pages and obeys robots.txt for
 * those fetches too: with all of /api/ blocked it saw "no comp matches these filters", "article not
 * found", "player not found" and "—" for every stat (10/12/2026). The longest matching rule wins, so
 * these beat `Disallow: /api/` and the query-parameter rules below. Paid or write endpoints (AI, sync,
 * images) stay blocked; player lookups answer crawlers from stored games only (no Riot call).
 */
export const CRAWLABLE_API_PREFIXES = [
  '/api/tft/comps',
  '/api/tft/stats',
  '/api/tft/insights',
  '/api/tft/tier-changes',
  '/api/tft/ladder-comps',
  '/api/tft/disabled-augments',
  '/api/tft/offbeat-likes',
  '/api/tft/player/',
  '/api/tft/rank-history',
  '/api/riot/leaderboard',
  '/api/news/',
] as const;

/** Rules for every crawler. A named group replaces this one instead of adding to it, so each group repeats them. */
const ROBOTS_RULES = [
  'Allow: /',
  ...CRAWLABLE_API_PREFIXES.map((p) => `Allow: ${p}`),
  'Disallow: /api/',
  'Disallow: /*?*region=',
  'Disallow: /*?*tier=',
  'Disallow: /*?*set=',
  'Disallow: /*?*sort=',
  'Disallow: /*?*filter=',
  'Disallow: /*?*detail=',
  'Disallow: /*?*lang=',
];

export function buildRobotsTxt(origin: string): string {
  return [
    'User-agent: *',
    ...ROBOTS_RULES,
    '',
    // Ahrefs reads links, not pictures: its bot was ~46% of the CPU spent drawing share cards (~0.8 s each, 31/12/2026).
    // Crawlers that show the card (Facebook, Zalo, Google…) keep the general rules.
    'User-agent: AhrefsBot',
    ...ROBOTS_RULES,
    `Disallow: ${SHARE_CARD_PREFIX}`,
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}
