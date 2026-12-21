/**
 * Pooled (GLOBAL) detail blocks for comps that are thin on their own server, read from the GLOBAL tier list
 * already built for the same rank bracket instead of re-summing comp_day_details for every server.
 *
 * Until 14/12/2026 each server rebuild with one thin comp (DETAIL_MIN_BOARDS) re-read the GLOBAL totals:
 * ~480 of the ~560 rebuilds a day (brackets every 3 h from 14/12), 2.5–3M D1 rows each = ~2B rows a day,
 * 84% of all D1 reads and ~$2 a day past the Workers Paid allowance. The GLOBAL rebuild already turns those
 * same totals into each comp's detail blocks and stores them: borrowing them costs one D1 row.
 */
import type { MetaComp } from '../../types/tft';
import type { DetailBlocks } from './comp-detail-blocks';

/** A GLOBAL tier list older than this is not borrowed from (its bracket keeps failing to rebuild) */
export const GLOBAL_POOL_MAX_AGE_MS = 2 * 86_400_000;

type PoolSource = Pick<MetaComp, 'id' | 'clusterIds' | 'analysedBoards' | 'starRates' | 'bisDeltas' | 'itemDeltas' | 'emblemUse' | 'detailScope'>;

/**
 * Cluster id → the detail blocks of the GLOBAL comp it belongs to (its own id and every cluster folded into
 * it). Comps without detail blocks are left out; a cluster in two comps keeps the one with more boards.
 */
export function globalDetailPool(globalComps: readonly PoolSource[]): Map<string, DetailBlocks> {
  const pool = new Map<string, DetailBlocks>();
  for (const c of globalComps) {
    const boards = c.analysedBoards ?? 0;
    if (boards <= 0 || c.detailScope || !c.starRates || !c.bisDeltas || !c.itemDeltas) continue;
    const blocks: DetailBlocks = {
      analysedBoards: boards,
      starRates: c.starRates,
      bisDeltas: c.bisDeltas,
      itemDeltas: c.itemDeltas.map((d) => ({ ...d, holders: d.holders ?? [] })),
      // As the GLOBAL comp has it: a GLOBAL row built before emblemUse existed lends "not measured" (undefined),
      // so the borrowing comp drops its own server's emblems rather than show them as global numbers
      emblemUse: Array.isArray(c.emblemUse) ? c.emblemUse : undefined,
    };
    for (const id of new Set([c.id, ...(c.clusterIds ?? [])])) {
      if ((pool.get(id)?.analysedBoards ?? 0) < boards) pool.set(id, blocks);
    }
  }
  return pool;
}

/** The pooled blocks for a server comp: the GLOBAL comp matching its id or one of its clusters, most boards first */
export function pooledDetailFor(pool: ReadonlyMap<string, DetailBlocks>, compId: string, clusterIds: Iterable<string>): DetailBlocks | undefined {
  let best: DetailBlocks | undefined;
  for (const id of new Set([compId, ...clusterIds])) {
    const g = pool.get(id);
    if (g && g.analysedBoards > (best?.analysedBoards ?? 0)) best = g;
  }
  return best;
}
