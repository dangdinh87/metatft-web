import { useCallback, useEffect, useMemo, useState } from 'react';
import { isThinComp } from '../../lib/consensus/rare-comp';
import { useLanguage } from '../../lib/i18n/LanguageContext';
import type { MetaComp } from '../../types/tft';
import { answerQuery, chipNeeds, parseCompQuery, type Lexicon, type ParsedQuery, type QueryAnswer, type QueryNeed } from './comp-query';
import { compHits, compLexicon } from './comp-query-index';
import type { SearchChip } from './comp-search-suggest';

const NOTHING: ParsedQuery = { needs: [], unknown: [], counter: false };
const NO_MATCH: QueryAnswer = { matches: new Map(), partial: false };
/** One slice of the first pass over the comps: short enough to leave taps and typing alone */
const SLICE_MS = 6;

export interface CompSearch {
  /** Null until the box is used once: nobody pays for the index before that */
  lexicon: Lexicon | null;
  parsed: ParsedQuery;
  /** Chips and typed words together */
  needs: QueryNeed[];
  /** The box asks for something (words that name nothing included) */
  active: boolean;
  answer: QueryAnswer;
  /** Call when the box gets the focus: reads the comps in slices so the first letters find the index ready */
  prepare: () => void;
}

/**
 * The season's names as the listed comps use them, built when the box is first used: at once if something is typed,
 * otherwise in slices after `prepare`.
 */
export function useCompLexicon(allComps: readonly MetaComp[], typed: boolean): { lexicon: Lexicon | null; prepare: () => void } {
  const { locale, locName } = useLanguage();
  const [wanted, setWanted] = useState(false);
  const [read, setRead] = useState<readonly MetaComp[] | null>(null);
  const prepare = useCallback(() => setWanted(true), []);

  useEffect(() => {
    if (!wanted || typed || read === allComps) return;
    let i = 0;
    let timer = 0;
    const slice = () => {
      const until = performance.now() + SLICE_MS;
      while (i < allComps.length && performance.now() < until) compHits(allComps[i++]);
      if (i < allComps.length) timer = window.setTimeout(slice, 8);
      else setRead(allComps);
    };
    timer = window.setTimeout(slice, 60);
    return () => window.clearTimeout(timer);
  }, [wanted, typed, read, allComps]);

  const ready = typed || read === allComps;
  const lexicon = useMemo(
    () => (ready ? compLexicon(allComps, locName) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- locName is a new function each render; `locale` says when it changes
    [ready, allComps, locale]
  );
  return { lexicon, prepare };
}

/**
 * The comp list's search: words (settled, see useDebouncedSearch) and picked chips against `comps`, the ones the
 * other filters leave.
 */
export function useCompSearch(allComps: readonly MetaComp[], comps: readonly MetaComp[], query: string, chips: readonly SearchChip[]): CompSearch {
  const { lexicon, prepare } = useCompLexicon(allComps, query.trim() !== '' || chips.length > 0);
  const parsed = useMemo(() => (lexicon ? parseCompQuery(query, lexicon) : NOTHING), [query, lexicon]);
  const needs = useMemo(() => (lexicon ? [...chipNeeds(chips, lexicon), ...parsed.needs] : []), [chips, parsed, lexicon]);
  const answer = useMemo(
    () => (needs.length > 0 ? answerQuery(comps.map((c) => ({ id: c.id, hits: compHits(c), thin: isThinComp(c) })), needs) : NO_MATCH),
    [comps, needs]
  );
  return { lexicon, parsed, needs, active: needs.length > 0 || parsed.unknown.length > 0, answer, prepare };
}
