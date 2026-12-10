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
