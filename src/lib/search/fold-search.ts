/**
 * Accent-insensitive search for the data tables (/champions, /traits, /items, /augments, /stats).
 * Audit 10/12/2026 P2-23: they matched with `toLowerCase().includes(q)`, so "phap su" found nothing
 * while "pháp sư" found Pháp Sư; the comp list and ⌘K already folded accents (comp-search.ts).
 *
 * Same folding as normalizeSearchText (comp-search.ts) for Latin text: lowercase, Vietnamese marks and
 * "đ" gone, punctuation → one space. Unlike it, letters of every script stay, so a Korean, Japanese or
 * Thai query still matches its own names. Both sides go through the same function, so Hangul /
 * kana decomposed by NFD still line up. Player nicknames ("ie", "cuong dao") come from tft-aliases.
 */
import { aliasesOf } from '../tft-aliases';

const folded = new Map<string, string>();
const CACHE_MAX = 6000;

export function foldSearch(raw: string | null | undefined): string {
  if (!raw) return '';
  const hit = folded.get(raw);
  if (hit !== undefined) return hit;
  const out = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  if (folded.size >= CACHE_MAX) folded.clear();
  folded.set(raw, out);
  return out;
}

/** True when the folded query appears in any of the fields. An empty query matches everything. */
export function textMatchesSearch(query: string, fields: ReadonlyArray<string | null | undefined>): boolean {
  const q = foldSearch(query);
  if (!q) return true;
  return fields.some((f) => foldSearch(f).includes(q));
}

/** textMatchesSearch plus the entity's player nicknames (aliases are keyed by its English name). */
export function entityMatchesSearchText(
  query: string,
  entity: { name: string; nameEn?: string },
  fields: ReadonlyArray<string | null | undefined>
): boolean {
  return textMatchesSearch(query, [...fields, ...aliasesOf(entity)]);
}

/**
 * How well a query hits an entity, to order a data table's results (best first); -1 = no hit.
 *   0  a word of a name starts with it ("gar" → Garen; "ksante" → K'Sante run together)
 *   1  a player nickname starts with it ("mf", "ie")
 *   2  it sits inside a name ("um" → Braum, Amumu): 2+ Latin letters
 *   3  a word of another field (trait, ability, description) starts with it
 *   4  it sits inside another field: 3+ Latin letters only
 * Owner 14/12/2026 on /champions: "an" listed 62 of 94 champions (it sits inside half the ability names)
 * with Annie lost in the middle, and "ks" put K'Sante 5th. Scripts without spaces between words
 * (Chinese, Japanese, Thai…) keep matching anywhere, as before.
 */
export function searchRank(
  query: string,
  entity: { name: string; nameEn?: string },
  names: ReadonlyArray<string | null | undefined>,
  others: ReadonlyArray<string | null | undefined> = []
): number {
  const q = foldSearch(query);
  if (!q) return 0;
  const latin = /^[a-z0-9 ]+$/.test(q);
  const compactQ = q.replace(/ /g, '');
  const wordStart = (f: string) => ` ${f}`.includes(` ${q}`);
  const nameFields = names.map(foldSearch).filter(Boolean);
  if (nameFields.some((f) => wordStart(f) || f.replace(/ /g, '').startsWith(compactQ))) return 0;
  if (aliasesOf(entity).some((a) => wordStart(foldSearch(a)))) return 1;
  if ((!latin || q.length >= 2) && nameFields.some((f) => f.includes(q))) return 2;
  const otherFields = others.map(foldSearch).filter(Boolean);
  if (otherFields.some(wordStart)) return 3;
  if ((!latin || q.length >= 3) && otherFields.some((f) => f.includes(q))) return 4;
  return -1;
}

/**
 * The worst searchRank a result may have and still show, given the ranks every hit got (see rankBySearch:
 * a 1–2 letter Latin query keeps only its best tier). For tables that keep their own sort order.
 */
export function searchRankCeiling(query: string, ranks: Iterable<number>): number {
  const q = foldSearch(query);
  if (!(q.length <= 2 && /^[a-z0-9]+$/.test(q))) return Infinity;
  let best = Infinity;
  for (const r of ranks) if (r >= 0 && r < best) best = r;
  return best <= 1 ? 1 : best === 2 ? 2 : Infinity;
}

/**
 * The entities a query hits, best rank first; equal ranks keep the list's own order.
 * A 1–2 letter Latin query keeps only its best tier: name / nickname starts (ranks 0–1), else names
 * holding it (2: "um" → Braum), else other text (3–4). Folded Vietnamese makes "an" start or sit in half
 * the words there are (ánh, ăn, ấn, thần, bản…): items "an" listed 119 of 146 counting descriptions.
 */
export function rankBySearch<T>(query: string, list: ReadonlyArray<T>, rankOf: (item: T) => number): T[] {
  const q = foldSearch(query);
  // No query: keep the list's order, minus what rankOf rules out (-1, e.g. a level filter folded into it)
  if (!q) return list.filter((item) => rankOf(item) >= 0);
  const hits = list
    .map((item, index) => ({ item, index, rank: rankOf(item) }))
    .filter((x) => x.rank >= 0);
  const ceiling = searchRankCeiling(q, hits.map((x) => x.rank));
  const kept = hits.filter((x) => x.rank <= ceiling);
  return kept.sort((a, b) => a.rank - b.rank || a.index - b.index).map((x) => x.item);
}
