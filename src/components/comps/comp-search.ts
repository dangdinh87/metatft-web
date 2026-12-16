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
function termMatches(
  haystack: string,
  term: string,
  loose?: ReadonlySet<string>,
  typos?: ReadonlyMap<string, ReadonlySet<string>>
): boolean {
  const near = typos?.get(term);
  if (near) {
    for (const w of near) if (haystack.includes(` ${w} `)) return true;
    return false;
  }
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
export function matchesAllTerms(
  haystack: string,
  terms: readonly string[],
  loose?: ReadonlySet<string>,
  typos?: ReadonlyMap<string, ReadonlySet<string>>
): boolean {
  return terms.every((term) => termMatches(haystack, term, loose, typos));
}

/** How many terms appear in the haystack; used to rank comps whose own name matches the query. */
export function countMatchingTerms(
  haystack: string,
  terms: readonly string[],
  loose?: ReadonlySet<string>,
  typos?: ReadonlyMap<string, ReadonlySet<string>>
): number {
  let count = 0;
  for (const term of terms) if (termMatches(haystack, term, loose, typos)) count += 1;
  return count;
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

/**
 * Misspelt terms (owner 15/12/2026: "search vane phải ra được vayne"): a term of 4+ letters that sits in no
 * haystack at all is read as the closest words the haystacks do hold, within typoBudget. Terms that match
 * as typed are left alone, so a typo never widens a search that already works.
 */
export function typoTerms(haystacks: Iterable<string>, terms: readonly string[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const pending = terms.filter((t) => typoBudget(t.length) > 0);
  if (pending.length === 0) return out;
  const words = new Set<string>();
  const missing = new Set(pending);
  for (const hay of haystacks) {
    for (const t of missing) if (hay.includes(t)) missing.delete(t);
    for (const w of hay.split(' ')) if (w.length >= 3) words.add(w);
  }
  for (const t of missing) {
    const budget = typoBudget(t.length);
    let best = budget + 1;
    let near = new Set<string>();
    for (const w of words) {
      const d = editDistanceWithin(t, w, budget);
      if (d < best) {
        best = d;
        near = new Set([w]);
      } else if (d === best && d <= budget) near.add(w);
    }
    if (best <= budget) out.set(t, near);
    else {
      // No word within the typo budget: words it reads as with letters left out ("reton" → renekton)
      const skipped = new Set([...words].filter((w) => skippedLettersMatch(t, w)));
      if (skipped.size > 0) out.set(t, skipped);
    }
  }
  return out;
}
