/**
 * Stable, human-readable URL slugs for TFT entities (champions, items, traits, augments).
 *
 * - Public URLs use the English name for every locale ("Infinity Edge" → "infinity-edge").
 * - The 'vi' index (from VN names without diacritics) is kept only to resolve old links.
 * - Entities sharing a name (DA_* aliases, legacy-set augment copies) collapse onto ONE slug that
 *   resolves to a single preferred apiName, so we never publish duplicate pages.
 * - Different entities that only share a name get their own slug: units by their distinct trait
 *   (K/DA Akali "akali", True Damage Akali "akali-true-damage"), augments by tier
 *   ("blind-box" / "blind-box-gold"). "+" reads as "plus" ("cognitive-tax-plus").
 */
import { tftData } from '../../data/gameData';
import type { TftSetDataset } from '../../types/tft';
import type { ContentLang } from './site-config';

export type SluggedEntityKind = 'unit' | 'item' | 'trait' | 'augment';

interface NamedEntity {
  apiName: string;
  name: string;
  nameEn?: string;
  /** units: tells two same-name units apart (Set 19 has two Akalis) */
  traits?: readonly string[];
  traitsEn?: readonly string[];
  /** augments: same name, different effect = a different augment (e.g. Blind Box tiers) */
  descEn?: string;
  tierLevel?: number;
}

interface SlugIndex {
  /** slug → preferred apiName */
  slugToId: Map<string, string>;
  /** any apiName (including collapsed duplicates) → slug */
  idToSlug: Map<string, string>;
  /** Slugs from before "+" became "plus" (e.g. 'invested' for Invested+), still resolving so old links
   *  keep landing on the augment (then 301 to the canonical slug); never listed in sitemaps */
  legacySlugToId: Map<string, string>;
}

export function slugify(raw: string, keepPlus = true): string {
  return raw
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    // "Cognitive Tax+" and "Cognitive Tax" are different augments: keep the plus in the slug
    .replace(/\+/g, keepPlus ? ' plus ' : ' ')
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

const AUGMENT_TIER_SLUG: Record<number, string> = { 1: 'silver', 2: 'gold', 3: 'prismatic' };

/**
 * What makes two same-name entities the SAME thing (an alias) rather than different ones. Only units
 * and augments can be different-but-same-name; items and traits always collapse (DA_* aliases).
 */
function identity(e: NamedEntity, kind: SluggedEntityKind): string {
  if (kind === 'unit') return [...(e.traitsEn ?? e.traits ?? [])].sort().join('|');
  if (kind === 'augment') return `${e.tierLevel ?? ''}|${e.descEn ?? ''}`;
  return '';
}

/** Suffix for a same-name entity that is not the base one: its first trait the base lacks, or its tier. */
function disambiguator(e: NamedEntity, base: NamedEntity, lang: ContentLang): string {
  const traits = lang === 'en' ? e.traitsEn ?? e.traits : e.traits ?? e.traitsEn;
  const baseTraits = new Set(lang === 'en' ? base.traitsEn ?? base.traits : base.traits ?? base.traitsEn);
  const distinct = traits?.find((t) => !baseTraits.has(t));
  if (distinct) return slugify(distinct);
  if (e.tierLevel && e.tierLevel !== base.tierLevel) return AUGMENT_TIER_SLUG[e.tierLevel] ?? `t${e.tierLevel}`;
  // Same name and tier, stronger version (Blind Box / Blind Box+ / Blind Box++ in the data's ids)
  if (/PlusPlus$/.test(e.apiName)) return 'plus-plus';
  if (/Plus$/.test(e.apiName)) return 'plus';
  return '';
}

function buildIndex(
  entities: readonly NamedEntity[],
  lang: ContentLang,
  setNumber: number,
  kind: SluggedEntityKind
): SlugIndex {
  const groups = new Map<string, NamedEntity[]>();
  for (const e of entities) {
    const base = slugify(lang === 'en' ? e.nameEn || e.name : e.name) || slugify(e.apiName);
    const list = groups.get(base);
    if (list) list.push(e);
    else groups.set(base, [e]);
  }
  const byScore = (a: NamedEntity, b: NamedEntity) =>
    preferenceScore(a.apiName, setNumber) - preferenceScore(b.apiName, setNumber);
  const slugToId = new Map<string, string>();
  const idToSlug = new Map<string, string>();
  const claim = (slug: string, members: NamedEntity[]) => {
    const preferred = [...members].sort(byScore)[0];
    slugToId.set(slug, preferred.apiName);
    for (const m of members) idToSlug.set(m.apiName, slug);
  };
  for (const [slug, members] of groups) {
    // Same identity = aliases of one entity (one slug); a different identity = a different entity
    const clusters = new Map<string, NamedEntity[]>();
    for (const m of members) {
      const key = identity(m, kind);
      const list = clusters.get(key);
      if (list) list.push(m);
      else clusters.set(key, [m]);
    }
    if (clusters.size === 1) {
      claim(slug, members);
      continue;
    }
    // The cluster holding the overall preferred id keeps the plain slug; the others get a suffix
    const ordered = [...clusters.values()].sort((a, b) => byScore([...a].sort(byScore)[0], [...b].sort(byScore)[0]));
    const baseEntity = [...ordered[0]].sort(byScore)[0];
    claim(slug, ordered[0]);
    ordered.slice(1).forEach((cluster, i) => {
      const lead = [...cluster].sort(byScore)[0];
      const suffix = disambiguator(lead, baseEntity, lang) || String(i + 2);
      let candidate = `${slug}-${suffix}`;
      // Never take a slug another entity already owns
      for (let n = 2; groups.has(candidate) || slugToId.has(candidate); n++) candidate = `${slug}-${suffix}-${n}`;
      claim(candidate, cluster);
    });
  }
  // Old-style slugs ("+" dropped) that no current slug owns: resolve them to their best entity
  const legacySlugToId = new Map<string, string>();
  for (const e of [...entities].sort(byScore)) {
    const old = slugify(lang === 'en' ? e.nameEn || e.name : e.name, false) || slugify(e.apiName, false);
    if (!slugToId.has(old) && !legacySlugToId.has(old)) legacySlugToId.set(old, e.apiName);
  }
  return { slugToId, idToSlug, legacySlugToId };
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
    idx = buildIndex(ENTITY_SOURCES[kind](dataset), lang, dataset.setNumber, kind);
    indexCache.set(key, idx);
  }
  return idx;
}

export function entityIdFromSlug(
  kind: SluggedEntityKind,
  slug: string,
  lang: ContentLang
): string | undefined {
  const idx = getIndex(kind, lang);
  return idx.slugToId.get(slug) ?? idx.legacySlugToId.get(slug);
}

const looseCache = new Map<string, Map<string, string | null>>();

/**
 * The slug a hyphen-less spelling means ("leesin" → "lee-sin", "infinityedge" → "infinity-edge"): people type
 * names that way, and other TFT sites link them that way. Undefined when it is not one of ours or two
 * entities would share the spelling.
 */
export function entitySlugFromLooseSlug(kind: SluggedEntityKind, slug: string): string | undefined {
  const key = `${tftData.setNumber}:${kind}`;
  let loose = looseCache.get(key);
  if (!loose) {
    loose = new Map();
    for (const s of getIndex(kind, 'en').slugToId.keys()) {
      const bare = s.replace(/-/g, '');
      loose.set(bare, loose.has(bare) ? null : s);
    }
    looseCache.set(key, loose);
  }
  return loose.get(slug.toLowerCase().replace(/-/g, '')) ?? undefined;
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
