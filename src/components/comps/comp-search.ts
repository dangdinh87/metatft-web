/**
 * Fast multi-term search for the comp list.
 *
 * - Accent-insensitive: "thuat su" matches "Thuật Sư", "d" matches "đ".
 * - Every query term must match somewhere in the comp (AND), so "ahri thuat su fast 8" narrows down.
 * - Each comp's searchable text is normalized once (see buildCompSearchIndex) and reused on every keystroke.
 */
export function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9★]+/g, ' ')
    .trim();
}

/** Splits a query into normalized terms; commas, plus signs and spaces all separate terms. */
export function parseSearchTerms(query: string): string[] {
  return normalizeSearchText(query.replace(/[,+]/g, ' '))
    .split(' ')
    .filter(Boolean);
}

/** Joins every searchable string of one comp into a single normalized haystack. */
export function buildSearchHaystack(parts: ReadonlyArray<string | undefined | null>): string {
  return ` ${parts
    .filter((p): p is string => Boolean(p))
    .map(normalizeSearchText)
    .join(' ')} `;
}

/** A term matches as a word prefix, or anywhere in the text once it has 3+ chars. */
function termMatches(haystack: string, term: string): boolean {
  return term.length >= 3 ? haystack.includes(term) : haystack.includes(` ${term}`);
}

/** True when every term appears in the haystack. */
export function matchesAllTerms(haystack: string, terms: readonly string[]): boolean {
  return terms.every((term) => termMatches(haystack, term));
}

/** How many terms appear in the haystack; used to rank comps whose own name matches the query. */
export function countMatchingTerms(haystack: string, terms: readonly string[]): number {
  let count = 0;
  for (const term of terms) if (termMatches(haystack, term)) count += 1;
  return count;
}
