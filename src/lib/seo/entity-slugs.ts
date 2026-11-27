/**
 * Stable, human-readable URL slugs for TFT entities (champions, items, traits, augments).
 *
 * - Public URLs use the English name for every locale ("Infinity Edge" → "infinity-edge").
 * - The 'vi' index (from VN names without diacritics) is kept only to resolve old links.
 * - Entities sharing a name (DA_* aliases, legacy-set augment copies) collapse onto ONE slug that
 *   resolves to a single preferred apiName, so we never publish duplicate pages.
 */
import { tftData } from '../../data/gameData';
import type { TftSetDataset } from '../../types/tft';
import type { ContentLang } from './site-config';

export type SluggedEntityKind = 'unit' | 'item' | 'trait' | 'augment';

interface NamedEntity {
  apiName: string;
  name: string;
  nameEn?: string;
}

interface SlugIndex {
  /** slug → preferred apiName */
  slugToId: Map<string, string>;
  /** any apiName (including collapsed duplicates) → slug */
  idToSlug: Map<string, string>;
}

export function slugify(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Lower score wins: real TFT_* ids beat DA_* aliases, current set beats legacy sets, short beats long. */
function preferenceScore(apiName: string, setNumber: number): number {
  let score = apiName.length;
  if (apiName.startsWith('DA_')) score += 1000;
  if (!apiName.includes(`TFT${setNumber}`)) score += 100;
  return score;
}

function buildIndex(entities: readonly NamedEntity[], lang: ContentLang, setNumber: number): SlugIndex {
  const groups = new Map<string, string[]>();
  for (const e of entities) {
    const base = slugify(lang === 'en' ? e.nameEn || e.name : e.name) || slugify(e.apiName);
    const list = groups.get(base);
    if (list) list.push(e.apiName);
    else groups.set(base, [e.apiName]);
  }
  const slugToId = new Map<string, string>();
  const idToSlug = new Map<string, string>();
  for (const [slug, ids] of groups) {
    const preferred = [...ids].sort((a, b) => preferenceScore(a, setNumber) - preferenceScore(b, setNumber))[0];
    slugToId.set(slug, preferred);
    for (const id of ids) idToSlug.set(id, slug);
  }
  return { slugToId, idToSlug };
}

const ENTITY_SOURCES: Record<SluggedEntityKind, (d: TftSetDataset) => readonly NamedEntity[]> = {
  unit: (d) => d.champions.filter((c) => !c.isSummon),
  item: (d) => d.items,
  trait: (d) => d.traits,
  augment: (d) => d.augments,
};

/** Keyed by set too: the browser can switch sets in place, and each set keeps its own slugs. */
const indexCache = new Map<string, SlugIndex>();

function getIndex(kind: SluggedEntityKind, lang: ContentLang, dataset: TftSetDataset = tftData): SlugIndex {
  const key = `${dataset.setNumber}:${kind}:${lang}`;
  let idx = indexCache.get(key);
  if (!idx) {
    idx = buildIndex(ENTITY_SOURCES[kind](dataset), lang, dataset.setNumber);
    indexCache.set(key, idx);
  }
  return idx;
}

export function entityIdFromSlug(
  kind: SluggedEntityKind,
  slug: string,
  lang: ContentLang
): string | undefined {
  return getIndex(kind, lang).slugToId.get(slug);
}

export function entitySlugFromId(
  kind: SluggedEntityKind,
  id: string,
  lang: ContentLang
): string | undefined {
  const idx = getIndex(kind, lang);
  const direct = idx.idToSlug.get(id);
  if (direct) return direct;
  // Items may arrive as DA_* aliases that are not in the item list itself
  if (kind === 'item') {
    const canonical = tftData.itemAliases?.[id];
    if (canonical) return idx.idToSlug.get(canonical);
  }
  return undefined;
}

/** All canonical (preferred) apiNames that own a slug — used for sitemap generation. */
export function listCanonicalEntityIds(kind: SluggedEntityKind): string[] {
  return [...getIndex(kind, 'en').slugToId.values()];
}

/**
 * Builds every slug index now. The browser rewrites the dataset's English names in place for
 * locales like ko/ja (see i18n/entity-locale.ts), so indexes must be built from the original
 * English names before that happens — otherwise /es/items/infinity-edge would stop resolving.
 */
export function primeSlugIndexes(dataset: TftSetDataset = tftData): void {
  for (const kind of Object.keys(ENTITY_SOURCES) as SluggedEntityKind[]) {
    getIndex(kind, 'vi', dataset);
    getIndex(kind, 'en', dataset);
  }
}
