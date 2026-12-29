/**
 * Browser side of the artifact / radiant tier list: the item answers of the six servers, asked for once and kept, and
 * the numbers of one champion when a player picks it. Only unfiltered /api/tft/stats answers and the stored
 * unit-items insight are read (both are cached at the edge); a `withUnit` / `withItem` filter would make the database
 * read every board again.
 */
import { ACTIVE_SET_NUMBER } from '../../data/set-registry';
import { REGION_CODES, type EntityStatRow } from '../../types/tft';
import { fetchEntityStats } from '../../utils/apiClient';
import { fetchItemHolders, fetchUnitItems } from './insights-client';
import { baseHolders, championPicks, sampleOf, type BaseHolder, type ChampionItemAnswer, type ChampionPick } from './special-item-tiers';

/** The server refreshes these answers every 10 minutes at most */
const TTL_MS = 10 * 60_000;

export interface SpecialItemsData {
  answers: EntityStatRow[][];
  matches: number;
  days: number;
}

const kept = new Map<string, { at: number; value: Promise<unknown> }>();

/** One request per key while it is fresh; an answer of null (nothing loaded) is not kept, so the next ask retries */
function keep<T>(key: string, load: () => Promise<T | null>): Promise<T | null> {
  const fullKey = `${ACTIVE_SET_NUMBER}:${key}`;
  const hit = kept.get(fullKey);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T | null>;
  const value = load()
    .catch(() => null)
    .then((data) => {
      if (data === null) kept.delete(fullKey);
      return data;
    });
  kept.set(fullKey, { at: Date.now(), value });
  return value;
}

async function loadServers(type: 'items' | 'units') {
  const all = await Promise.all(REGION_CODES.map(async (region) => ({ region, ...(await fetchEntityStats({ type, region })) })));
  return all.filter((a) => !a.failure && a.rows.length > 0);
}

/** null: not one server answered. A server that failed is left out; the numbers then rest on the others. */
export const loadSpecialItems = (): Promise<SpecialItemsData | null> =>
  keep('items', async () => {
    const servers = await loadServers('items');
    if (servers.length === 0) return null;
    return {
      answers: servers.map((s) => s.rows),
      ...sampleOf(servers.map((s) => ({ rows: s.rows, matchesSampled: s.sync.matchesSampled, windowDays: s.sync.windowDays }))),
    };
  });

/** Who gains most from the normal version of a radiant; one small stored answer per item (~600 bytes, edge cached) */
export const loadBaseHolders = (baseId: string, isChampion: (id: string) => boolean): Promise<BaseHolder[] | null> =>
  keep(`base:${baseId}`, async () => {
    const insight = await fetchItemHolders(baseId);
    return insight && baseHolders(insight.units, isChampion);
  });

/** Boards of every champion per server: what its items' shares are shares of */
const loadChampionGames = () =>
  keep('units', async () => {
    const servers = await loadServers('units');
    if (servers.length === 0) return null;
    return new Map(servers.map((s) => [s.region, new Map(s.rows.map((r) => [r.id, r.games]))]));
  });

/** Which of `ids` suit this champion (null: could not be loaded; []: none stands out on enough boards) */
export async function loadChampionPicks(championId: string, ids: readonly string[]): Promise<ChampionPick[] | null> {
  const answers = await keep(`champion:${championId}`, async () => {
    const [games, insights] = await Promise.all([
      loadChampionGames(),
      Promise.all(REGION_CODES.map(async (region) => ({ region, data: await fetchUnitItems(championId, region) }))),
    ]);
    if (!games) return null;
    const found: ChampionItemAnswer[] = [];
    for (const { region, data } of insights) {
      const championGames = games.get(region)?.get(championId) ?? 0;
      // Unadjusted payloads compare with the champion holding fewer items: every item looks good there
      if (data?.adjusted && championGames > 0) found.push({ championGames, items: data.items });
    }
    return found.length > 0 ? found : null;
  });
  return answers && championPicks(answers, ids);
}
