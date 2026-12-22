import { EMBLEM_FINDER } from './emblem-finder';
import { canonicalEmblemId, type EmblemRules } from './emblem-rules';
import { EMBLEM_PARAM, EMBLEM_PLANNER_PARAMS, EMBLEM_VIEW_PARAM } from './url-params';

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
 * old planner's parameters removed. Everything else (tier, region, set, the page's tab) is kept.
 */
export function writeEmblemSelection(url: URL, selection: readonly string[]): URL {
  const result = new URL(url);
  for (const key of EMBLEM_PLANNER_PARAMS) if (key !== EMBLEM_VIEW_PARAM) result.searchParams.delete(key);
  if (selection.length) result.searchParams.set(EMBLEM_PARAM, selection.slice(0, EMBLEM_FINDER.maxEmblems).join(','));
  return result;
}

/** The page's tab: 'build' = "Tự xếp đội" (`?view=build`), anything else = "Đội có số liệu" */
export type EmblemLabView = 'data' | 'build';

export function readEmblemView(search: string): EmblemLabView {
  return new URLSearchParams(search).get(EMBLEM_VIEW_PARAM) === 'build' ? 'build' : 'data';
}

/** `url` with the tab written (the default tab leaves the parameter out) */
export function writeEmblemView(url: URL, view: EmblemLabView): URL {
  const result = new URL(url);
  if (view === 'build') result.searchParams.set(EMBLEM_VIEW_PARAM, 'build');
  else result.searchParams.delete(EMBLEM_VIEW_PARAM);
  return result;
}
