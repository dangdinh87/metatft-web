import { EMBLEM_FINDER } from './emblem-finder';
import { canonicalEmblemId, type EmblemRules } from './emblem-rules';
import { EMBLEM_PARAM, EMBLEM_PLANNER_PARAMS } from './url-params';

/** Riot apiNames only: anything else in a link is ignored before any lookup */
const SAFE_ID = /^[A-Za-z0-9_]{1,96}$/;

/**
 * The emblems a link selects: `?emblem=a,b` (a repeated id is a second copy), at most EMBLEM_FINDER.maxEmblems,
 * ids the set knows only, aliases resolved (Riot's placeholder Prodigy id). Old links repeat the parameter
 * (`?emblem=a&emblem=b`); both forms read.
 */
export function readEmblemSelection(search: string, rules: EmblemRules): string[] {
  const { maxEmblems } = EMBLEM_FINDER;
  const raw = new URLSearchParams(search).getAll(EMBLEM_PARAM).flatMap((value) => value.split(','));
  return raw
    .slice(0, maxEmblems * 4)
    .map((id) => id.trim())
    .flatMap((id) => (SAFE_ID.test(id) ? canonicalEmblemId(rules, id) ?? [] : []))
    .slice(0, maxEmblems);
}

/**
 * `url` with the selection written as one `emblem` parameter (comma-separated, left out when empty) and the
 * old planner's parameters removed. Everything else (tier, region, set) is kept.
 */
export function writeEmblemSelection(url: URL, selection: readonly string[]): URL {
  const result = new URL(url);
  for (const key of EMBLEM_PLANNER_PARAMS) result.searchParams.delete(key);
  if (selection.length) result.searchParams.set(EMBLEM_PARAM, selection.slice(0, EMBLEM_FINDER.maxEmblems).join(','));
  return result;
}
