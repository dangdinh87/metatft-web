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

/**
 * A term matches as a word prefix, or anywhere in the text once it has 3+ chars. A 2-char term listed in
 * `loose` (see looseTerms) matches anywhere too.
 */
function termMatches(haystack: string, term: string, loose?: ReadonlySet<string>): boolean {
  return term.length >= 3 || loose?.has(term) ? haystack.includes(term) : haystack.includes(` ${term}`);
}

/**
 * 2-char terms that start no word in any haystack, so they may match mid-word instead: "um" starts nothing
 * but sits in Braum and Amumu (owner 14/12/2026: "braum mà search um ko ra?"). Terms that do start words
 * stay strict, or "an" would match nearly every comp. 1-char terms always stay word starts.
 */
export function looseTerms(haystacks: Iterable<string>, terms: readonly string[]): Set<string> {
  const pending = terms.filter((t) => t.length === 2);
  const loose = new Set(pending);
  if (pending.length === 0) return loose;
  for (const hay of haystacks) {
    for (const t of loose) if (hay.includes(` ${t}`)) loose.delete(t);
    if (loose.size === 0) break;
  }
  return loose;
}

/** True when every term appears in the haystack. */
export function matchesAllTerms(haystack: string, terms: readonly string[], loose?: ReadonlySet<string>): boolean {
  return terms.every((term) => termMatches(haystack, term, loose));
}

/** How many terms appear in the haystack; used to rank comps whose own name matches the query. */
export function countMatchingTerms(haystack: string, terms: readonly string[], loose?: ReadonlySet<string>): number {
  let count = 0;
  for (const term of terms) if (termMatches(haystack, term, loose)) count += 1;
  return count;
}
