/**
 * Plain text search over one string per entry (the augment picker), and the word distances every search box shares.
 * The comp list's own search reads what the words mean instead: comp-query.ts.
 *
 * - Accent-insensitive: "thuat su" matches "Thuật Sư", "d" matches "đ".
 * - Every query term must match somewhere in the entry (AND).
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

/** Joins every searchable string of one entry into a single normalized haystack. */
export function buildSearchHaystack(parts: ReadonlyArray<string | undefined | null>): string {
  return ` ${parts
    .filter((p): p is string => Boolean(p))
    .map(normalizeSearchText)
    .join(' ')} `;
}

/** True when every term appears in the haystack: as a word prefix, or anywhere in it once the term has 3+ letters. */
export function matchesAllTerms(haystack: string, terms: readonly string[]): boolean {
  return terms.every((term) => haystack.includes(term.length >= 3 ? term : ` ${term}`));
}

/**
 * Edit distance of two short words (insert, delete, replace, swap of neighbours), or max + 1 once it is
 * sure to pass `max`: "vane" → "vayne" = 1, "yasou" → "yasuo" = 1.
 */
export function editDistanceWithin(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
    prev2.splice(0, prev2.length, ...prev);
    prev = cur;
  }
  return prev[b.length];
}

/** Typos tolerated for a word this long: none under 4 letters (too many near misses), 1 up to 5, then 2. */
export const typoBudget = (len: number): number => (len < 4 ? 0 : len <= 5 ? 1 : 2);

/**
 * A word typed with letters left out (owner 16/12/2026: "reton ko ra renekton"; three letters short is past any typo
 * budget): 4+ letters, the word starts with the same letter, every typed letter appears in it in order, and the word is
 * at most twice as long (sparse letters across a long word would hit almost anything).
 */
export function skippedLettersMatch(term: string, word: string): boolean {
  if (term.length < 4 || word.length < term.length || word.length > term.length * 2 || word[0] !== term[0]) return false;
  let i = 0;
  for (const ch of word) if (ch === term[i]) i++;
  return i === term.length;
}
